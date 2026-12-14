/**
 * MOZFÁCIL — MOTO SEGURO MF Server PIN Confirmation Route (`/api/moto-seguro-pin`)
 *
 * Pure ESM endpoint without `firebase-admin` IAM dependency.
 * Verifies Firebase ID token via Identity Toolkit REST API and commits
 * atomic PIN verification + state transition + 1 R Round issuance via
 * Firestore REST `:commit` using optimistic concurrency preconditions (`updateTime` / `exists: false`).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cachedFirebaseConfig = null;
function getFirebaseConfig() {
  if (cachedFirebaseConfig) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      cachedFirebaseConfig = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      return cachedFirebaseConfig;
    }
  } catch {
    // Fallback to environment variables
  }
  cachedFirebaseConfig = {
    projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || '',
    apiKey: process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '',
    firestoreDatabaseId: process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)',
  };
  return cachedFirebaseConfig;
}

function getProjectAndDb() {
  const cfg = getFirebaseConfig();
  const projectId = (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.GCLOUD_PROJECT ||
    cfg.projectId ||
    ''
  ).trim();
  const databaseId = (
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    cfg.firestoreDatabaseId ||
    '(default)'
  ).trim();
  return { projectId, databaseId };
}

export function hashTripPinServer(tripId, pin, salt) {
  const cleanPin = String(pin ?? '').replace(/\D+/g, '').trim();
  return crypto.createHash('sha256').update(`mz_pin:${tripId}:${cleanPin}:${salt}`).digest('hex');
}

export function timingSafeHexEquals(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function decodeFirestoreValue(val) {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('nullValue' in val) return null;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const out = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

function decodeFirestoreDoc(docJson) {
  if (!docJson || !docJson.fields) return null;
  const obj = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    obj[k] = decodeFirestoreValue(v);
  }
  return obj;
}

function encodeFirestoreValue(val) {
  if (val === null) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { nullValue: null };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.filter((v) => v !== undefined).map(encodeFirestoreValue),
      },
    };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function encodeFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = encodeFirestoreValue(v);
    }
  }
  return fields;
}

async function verifyFirebaseIdToken(idToken) {
  const cfg = getFirebaseConfig();
  const apiKey = (
    process.env.FIREBASE_API_KEY ||
    process.env.VITE_FIREBASE_API_KEY ||
    cfg.apiKey ||
    ''
  ).trim();
  if (!apiKey) {
    throw new Error('Firebase API key not configured.');
  }
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) {
    throw new Error('Token de autenticação inválido.');
  }
  const data = await resp.json();
  const user = Array.isArray(data?.users) ? data.users[0] : null;
  if (!user || !user.localId) {
    throw new Error('Utilizador não encontrado para este token.');
  }
  return { uid: String(user.localId), email: user.email || null };
}

async function getRawFirestoreDoc(docPath, idToken) {
  const { projectId, databaseId } = getProjectAndDb();
  if (!projectId) return { exists: false, data: null, updateTime: null, name: '' };

  const cleanPath = docPath.replace(/^\/+/, '');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${cleanPath}`;

  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
    },
  });
  if (resp.status === 404) {
    return { exists: false, data: null, updateTime: null, name: '' };
  }
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore read failed (${resp.status}): ${errText}`);
  }
  const json = await resp.json();
  return {
    exists: true,
    data: decodeFirestoreDoc(json),
    updateTime: json.updateTime || null,
    name: json.name || '',
  };
}

function docResourceName(docPath) {
  const { projectId, databaseId } = getProjectAndDb();
  return `projects/${projectId}/databases/${databaseId}/documents/${docPath.replace(/^\/+/, '')}`;
}

async function commitFirestoreWrites(writes, idToken) {
  const { projectId, databaseId } = getProjectAndDb();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents:commit`;

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (!resp.ok) {
    const errBody = await resp.text().catch(() => '');
    const err = new Error(`Firestore commit error HTTP ${resp.status}: ${errBody}`);
    err.httpStatus = resp.status;
    err.body = errBody;
    throw err;
  }
  return resp.json();
}

export function evaluateServerPinVerification({
  trip,
  pinSecret,
  roundExists,
  actorDriverUserId,
  enteredPin,
  nowMs = Date.now(),
}) {
  const cleanPin = String(enteredPin ?? '').replace(/\D+/g, '').trim();
  const nowIso = new Date(nowMs).toISOString();

  if (!trip || !pinSecret) {
    return {
      ok: false,
      httpStatus: 404,
      errorCode: 'NOT_FOUND',
      message: 'Registo da viagem ou PIN não encontrado.',
    };
  }

  if (trip.driverUserId !== actorDriverUserId) {
    return {
      ok: false,
      httpStatus: 403,
      errorCode: 'UNAUTHORIZED',
      message: 'Apenas o motociclista titular desta viagem pode confirmar o PIN.',
    };
  }

  if (trip.state !== 'Aguardando PIN') {
    return {
      ok: false,
      httpStatus: 409,
      errorCode: 'INVALID_STATE',
      message: `A viagem não está a aguardar confirmação de PIN (estado actual: ${trip.state}).`,
    };
  }

  if (pinSecret.used || pinSecret.invalidated) {
    return {
      ok: false,
      httpStatus: 409,
      errorCode: 'PIN_USED_OR_INVALIDATED',
      message: 'Este PIN já foi utilizado ou invalidado. Solicite novo PIN ou nova viagem.',
    };
  }

  if (nowMs > Number(pinSecret.expiresAtMs || 0)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'PIN_EXPIRED',
      message: 'O PIN expirou. Clique em Reenviar PIN para gerar um novo código para o passageiro.',
    };
  }

  const maxAttempts = Number(pinSecret.maxAttempts || 3);
  const currentAttempts = Number(pinSecret.attempts || 0);
  if (currentAttempts >= maxAttempts) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'MAX_ATTEMPTS_EXCEEDED',
      message: 'Limite máximo de 3 tentativas atingido. Solicite o reenvio de um novo PIN.',
    };
  }

  if (!/^\d{4}$/.test(cleanPin)) {
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'PIN_FORMAT_INVALID',
      message: 'Introduza o PIN numérico de 4 dígitos fornecido pelo passageiro.',
    };
  }

  const candidateHash = hashTripPinServer(trip.id, cleanPin, pinSecret.pinSalt);
  if (!timingSafeHexEquals(candidateHash, pinSecret.pinHash)) {
    const nextAttempts = currentAttempts + 1;
    const remaining = Math.max(0, maxAttempts - nextAttempts);
    const shouldInvalidate = nextAttempts >= maxAttempts;
    return {
      ok: false,
      httpStatus: 400,
      errorCode: 'PIN_INCORRECT',
      shouldPersistAttempt: true,
      nextPinFields: {
        attempts: nextAttempts,
        invalidated: shouldInvalidate,
        updatedAtMs: nowMs,
      },
      attempts: nextAttempts,
      maxAttempts,
      message:
        remaining > 0
          ? `PIN incorrecto. Restam ${remaining} tentativa(s).`
          : 'PIN incorrecto. Limite de 3 tentativas atingido; reenvie um novo PIN.',
    };
  }

  const history = Array.isArray(trip.stateHistory) ? [...trip.stateHistory] : [];
  history.push(
    {
      fromState: 'Aguardando PIN',
      toState: 'PIN confirmado',
      actorUid: actorDriverUserId,
      actorRole: 'MOTOCICLISTA',
      note: 'PIN de 4 dígitos validado no servidor.',
      timestampIso: nowIso,
    },
    {
      fromState: 'PIN confirmado',
      toState: 'Aguardando confirmação de segurança',
      actorUid: 'sistema',
      actorRole: 'SISTEMA',
      note: 'Viagem pronta para confirmação visual, capacete e autorização de partilha.',
      timestampIso: nowIso,
    }
  );

  const shouldCreateRound = !trip.roundAwarded && !roundExists;
  const roundEntry = shouldCreateRound
    ? {
        id: `round_${trip.id}`,
        tripId: trip.id,
        tripCode: trip.tripCode,
        driverProviderId: trip.driverId,
        driverUserId: trip.driverUserId,
        driverMfCode: trip.driverMfCode,
        passengerMfCode: trip.passengerMfCode,
        delta: 1,
        status: 'awarded',
        reason: 'Viagem elegível confirmada por PIN único (1 R)',
        tripStateSnapshot: 'PIN confirmado',
        awardedAtIso: nowIso,
        createdAtMs: nowMs,
      }
    : null;

  const updatedTrip = {
    ...trip,
    state: 'Aguardando confirmação de segurança',
    pinConfirmedAtIso: nowIso,
    roundAwarded: true,
    roundAwardedAtIso: trip.roundAwardedAtIso || nowIso,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: history,
  };

  return {
    ok: true,
    httpStatus: 200,
    updatedTrip,
    nextPinFields: {
      used: true,
      updatedAtMs: nowMs,
    },
    roundEntry,
    message: 'PIN confirmado com sucesso no servidor. +1 R atribuído ao motociclista.',
  };
}

export default async function motoSeguroPinHandler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, message: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    res.status(401).json({
      ok: false,
      errorCode: 'UNAUTHENTICATED',
      message: 'Autenticação obrigatória para validar o PIN no servidor.',
    });
    return;
  }

  const idToken = authHeader.slice(7);
  let actorUid = '';
  try {
    const verified = await verifyFirebaseIdToken(idToken);
    actorUid = verified.uid;
  } catch {
    res.status(401).json({
      ok: false,
      errorCode: 'INVALID_TOKEN',
      message: 'Token de autenticação inválido.',
    });
    return;
  }

  const body = req.body || {};
  const tripId = String(body.tripId || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  const enteredPin = String(body.enteredPin || '');
  if (!tripId) {
    res.status(400).json({ ok: false, errorCode: 'MISSING_TRIP_ID', message: 'ID da viagem em falta.' });
    return;
  }

  try {
    const [tripDoc, pinDoc, roundDoc] = await Promise.all([
      getRawFirestoreDoc(`moto_seguro_trips/${tripId}`, idToken),
      getRawFirestoreDoc(`moto_seguro_trip_pins/${tripId}`, idToken),
      getRawFirestoreDoc(`moto_seguro_rounds/round_${tripId}`, idToken).catch(() => ({
        exists: false,
      })),
    ]);

    const evalRes = evaluateServerPinVerification({
      trip: tripDoc.data,
      pinSecret: pinDoc.data,
      roundExists: roundDoc.exists,
      actorDriverUserId: actorUid,
      enteredPin,
    });

    if (!evalRes.ok) {
      if (evalRes.shouldPersistAttempt && pinDoc.updateTime) {
        try {
          await commitFirestoreWrites(
            [
              {
                update: {
                  name: docResourceName(`moto_seguro_trip_pins/${tripId}`),
                  fields: encodeFirestoreFields(evalRes.nextPinFields),
                },
                updateMask: { fieldPaths: Object.keys(evalRes.nextPinFields) },
                currentDocument: { updateTime: pinDoc.updateTime },
              },
            ],
            idToken
          );
        } catch {
          // Concurrent update check: let caller retry cleanly
        }
      }
      res.status(evalRes.httpStatus || 400).json({
        ok: false,
        errorCode: evalRes.errorCode,
        attempts: evalRes.attempts,
        maxAttempts: evalRes.maxAttempts,
        message: evalRes.message,
      });
      return;
    }

    const tripFieldsToUpdate = {
      state: evalRes.updatedTrip.state,
      pinConfirmedAtIso: evalRes.updatedTrip.pinConfirmedAtIso,
      roundAwarded: evalRes.updatedTrip.roundAwarded,
      roundAwardedAtIso: evalRes.updatedTrip.roundAwardedAtIso,
      updatedAtMs: evalRes.updatedTrip.updatedAtMs,
      updatedAtIso: evalRes.updatedTrip.updatedAtIso,
      stateHistory: evalRes.updatedTrip.stateHistory,
    };

    const writes = [
      {
        update: {
          name: docResourceName(`moto_seguro_trip_pins/${tripId}`),
          fields: encodeFirestoreFields(evalRes.nextPinFields),
        },
        updateMask: { fieldPaths: Object.keys(evalRes.nextPinFields) },
        currentDocument: { updateTime: pinDoc.updateTime },
      },
      {
        update: {
          name: docResourceName(`moto_seguro_trips/${tripId}`),
          fields: encodeFirestoreFields(tripFieldsToUpdate),
        },
        updateMask: { fieldPaths: Object.keys(tripFieldsToUpdate) },
        currentDocument: { updateTime: tripDoc.updateTime },
      },
    ];

    if (evalRes.roundEntry) {
      writes.push({
        update: {
          name: docResourceName(`moto_seguro_rounds/${evalRes.roundEntry.id}`),
          fields: encodeFirestoreFields(evalRes.roundEntry),
        },
        currentDocument: { exists: false },
      });
    }

    await commitFirestoreWrites(writes, idToken);

    res.status(200).json({
      ok: true,
      message: evalRes.message,
      trip: evalRes.updatedTrip,
      roundAwarded: evalRes.roundEntry,
    });
  } catch (err) {
    const status = err?.httpStatus;
    const bodyText = String(err?.body || '');
    if (
      status === 409 ||
      bodyText.includes('FAILED_PRECONDITION') ||
      bodyText.includes('ABORTED') ||
      bodyText.includes('ALREADY_EXISTS')
    ) {
      res.status(409).json({
        ok: false,
        errorCode: 'CONCURRENCY_CONFLICT',
        message: 'Confirmação concorrente detectada. A viagem já foi actualizada.',
      });
      return;
    }
    res.status(500).json({
      ok: false,
      errorCode: 'SERVER_ERROR',
      message: err instanceof Error ? err.message : 'Erro interno ao validar o PIN no servidor.',
    });
  }
}
