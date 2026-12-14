/**
 * MOZFÁCIL — MOTO SEGURO MF Family Tracking Route (`/api/moto-seguro-family-tracking`)
 *
 * Manages per-trip cryptographically random family tracking links with:
 * - Server-generated 192-bit CSPRNG token (raw token never stored in Firestore)
 * - SHA-256 token hash as document ID (`moto_seguro_family_links/{tokenHash}`)
 * - Persistent expiration and instant revocation
 * - Minimal authorized read-only projection (zero BI, zero credits, zero private contacts)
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

const revokedTokenHashes = new Set();

export function hashFamilyTrackingToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken || '').trim()).digest('hex');
}

export function generateServerFamilyToken() {
  const rawToken = `mftrk_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = hashFamilyTrackingToken(rawToken);
  return { rawToken, tokenHash };
}

export function sanitizeFamilyPortalView(doc) {
  if (!doc) return null;
  const rawAlerts = Array.isArray(doc.alerts) ? doc.alerts : [];
  return {
    tripId: String(doc.tripId || ''),
    tripCode: String(doc.tripCode || ''),
    state: String(doc.state || ''),
    origin: String(doc.origin || ''),
    destination: String(doc.destination || ''),
    driverName: String(doc.driverName || ''),
    driverVehicleType: String(doc.driverVehicleType || 'Moto Táxi'),
    driverVehicleBrand: String(doc.driverVehicleBrand || ''),
    driverVehicleModel: String(doc.driverVehicleModel || ''),
    driverPlateNumber: String(doc.driverPlateNumber || ''),
    driverOperationalPhone: String(doc.driverOperationalPhone || ''),
    passengerName: String(doc.passengerName || ''),
    gpsStatus: String(doc.gpsStatus || 'A aguardar leitura GPS'),
    lastKnownGps: doc.lastKnownGps || null,
    startedAtIso: doc.startedAtIso || null,
    completedAtIso: doc.completedAtIso || null,
    expiresAtMs: Number(doc.expiresAtMs || 0),
    updatedAtMs: Number(doc.updatedAtMs || 0),
    alerts: rawAlerts.map((a) => ({
      id: String(a.id || ''),
      type: String(a.type || ''),
      severity: String(a.severity || 'warning'),
      title: String(a.title || ''),
      createdAtIso: String(a.createdAtIso || ''),
      resolved: Boolean(a.resolved),
    })),
  };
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
  if (!apiKey) throw new Error('Firebase API key not configured.');
  const resp = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!resp.ok) throw new Error('Token inválido.');
  const data = await resp.json();
  const user = Array.isArray(data?.users) ? data.users[0] : null;
  if (!user || !user.localId) throw new Error('Utilizador não encontrado.');
  return { uid: String(user.localId) };
}

async function getRawFirestoreDoc(docPath, idToken = '') {
  const { projectId, databaseId } = getProjectAndDb();
  if (!projectId) return { exists: false, status: 500, data: null, updateTime: null };

  const cleanPath = docPath.replace(/^\/+/, '');
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents/${cleanPath}`;

  const headers = { Accept: 'application/json' };
  if (idToken) headers.Authorization = `Bearer ${idToken}`;

  const resp = await fetch(url, { method: 'GET', headers });
  if (!resp.ok) {
    return { exists: false, status: resp.status, data: null, updateTime: null };
  }
  const json = await resp.json();
  return {
    exists: true,
    status: 200,
    data: decodeFirestoreDoc(json),
    updateTime: json.updateTime || null,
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
    throw new Error(`Firestore commit error HTTP ${resp.status}: ${errBody}`);
  }
  return resp.json();
}

export default async function motoSeguroFamilyTrackingHandler(req, res) {
  if (req.method === 'GET') {
    const rawToken = String(req.query?.token || '').trim();
    const expectedTripId = String(req.query?.tripId || '').trim();

    if (!rawToken || rawToken.length < 24 || rawToken.length > 200) {
      res.status(400).json({
        authorized: false,
        errorCode: 'INVALID_TOKEN_FORMAT',
        error: 'Link de acompanhamento inválido.',
      });
      return;
    }

    const tokenHash = hashFamilyTrackingToken(rawToken);
    if (revokedTokenHashes.has(tokenHash)) {
      res.status(410).json({
        authorized: false,
        errorCode: 'REVOKED',
        error: 'O acesso a este link de acompanhamento foi revogado.',
      });
      return;
    }

    const authHeader = req.headers?.authorization || '';
    const optionalIdToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

    const linkDoc = await getRawFirestoreDoc(
      `moto_seguro_family_links/${tokenHash}`,
      optionalIdToken
    );

    if (!linkDoc.exists || !linkDoc.data) {
      res.status(403).json({
        authorized: false,
        errorCode: 'INVALID_OR_REVOKED',
        error: 'Link de acompanhamento inválido, expirado ou revogado.',
      });
      return;
    }

    const data = linkDoc.data;
    if (data.revoked === true) {
      revokedTokenHashes.add(tokenHash);
      res.status(410).json({
        authorized: false,
        errorCode: 'REVOKED',
        error: 'O acesso a este link de acompanhamento foi revogado.',
      });
      return;
    }

    if (Date.now() > Number(data.expiresAtMs || 0)) {
      res.status(410).json({
        authorized: false,
        errorCode: 'EXPIRED',
        error: 'Este link de acompanhamento expirou.',
      });
      return;
    }

    if (expectedTripId && data.tripId !== expectedTripId) {
      res.status(403).json({
        authorized: false,
        errorCode: 'TRIP_MISMATCH',
        error: 'Este link não corresponde à viagem solicitada.',
      });
      return;
    }

    res.status(200).json({
      authorized: true,
      readOnlyView: sanitizeFamilyPortalView(data),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    res.status(401).json({ ok: false, error: 'Autenticação obrigatória.' });
    return;
  }
  const idToken = authHeader.slice(7);

  let actorUid = '';
  try {
    const verified = await verifyFirebaseIdToken(idToken);
    actorUid = verified.uid;
  } catch {
    res.status(401).json({ ok: false, error: 'Token de autenticação inválido.' });
    return;
  }

  const body = req.body || {};
  const action = String(body.action || 'generate');
  const tripId = String(body.tripId || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  if (!tripId) {
    res.status(400).json({ ok: false, error: 'ID da viagem obrigatório.' });
    return;
  }

  const tripDoc = await getRawFirestoreDoc(`moto_seguro_trips/${tripId}`, idToken);
  if (!tripDoc.exists || !tripDoc.data) {
    res.status(404).json({ ok: false, error: 'Viagem não encontrada.' });
    return;
  }
  const trip = tripDoc.data;
  if (trip.driverUserId !== actorUid && trip.passengerUserId !== actorUid) {
    res.status(403).json({ ok: false, error: 'Apenas participantes da viagem podem gerir o link familiar.' });
    return;
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (action === 'revoke') {
    const targetLinkId = String(body.linkId || trip.familyTrackingLink?.linkId || '').trim();
    if (!/^[a-f0-9]{64}$/.test(targetLinkId)) {
      res.status(400).json({ ok: false, error: 'Identificador de link inválido para revogação.' });
      return;
    }
    const reason = String(body.reason || 'Revogado pelo titular da viagem').slice(0, 200);
    revokedTokenHashes.add(targetLinkId);

    const existingLinkDoc = await getRawFirestoreDoc(
      `moto_seguro_family_links/${targetLinkId}`,
      idToken
    );

    const writes = [];
    if (existingLinkDoc.exists) {
      const linkRevokeFields = {
        revoked: true,
        revokedAtIso: nowIso,
        revokedByUid: actorUid,
        revokedReason: reason,
        updatedAtMs: nowMs,
      };
      writes.push({
        update: {
          name: docResourceName(`moto_seguro_family_links/${targetLinkId}`),
          fields: encodeFirestoreFields(linkRevokeFields),
        },
        updateMask: { fieldPaths: Object.keys(linkRevokeFields) },
      });
    }

    const tripMeta = {
      ...(trip.familyTrackingLink || {
        linkId: targetLinkId,
        createdAtMs: nowMs,
        expiresAtMs: nowMs,
      }),
      status: 'revoked',
      revokedAtIso: nowIso,
      revokedByUid: actorUid,
      revokedReason: reason,
    };

    writes.push({
      update: {
        name: docResourceName(`moto_seguro_trips/${tripId}`),
        fields: encodeFirestoreFields({
          familyTrackingLink: tripMeta,
          updatedAtMs: nowMs,
          updatedAtIso: nowIso,
        }),
      },
      updateMask: { fieldPaths: ['familyTrackingLink', 'updatedAtMs', 'updatedAtIso'] },
      ...(tripDoc.updateTime ? { currentDocument: { updateTime: tripDoc.updateTime } } : {}),
    });

    await commitFirestoreWrites(writes, idToken);
    res.status(200).json({
      ok: true,
      status: 'revoked',
      linkId: targetLinkId,
      revokedAtIso: nowIso,
    });
    return;
  }

  if (trip.state === 'Viagem cancelada' || trip.state === 'Viagem concluída') {
    res.status(409).json({
      ok: false,
      error: 'Não é possível gerar novo link familiar após o encerramento ou cancelamento da viagem.',
    });
    return;
  }

  // Fetch public driver phone safely from public driver projection if available
  let driverOperationalPhone = '';
  if (trip.driverId) {
    const providerDoc = await getRawFirestoreDoc(`txopela_providers/${trip.driverId}`, idToken);
    if (providerDoc.exists && providerDoc.data) {
      driverOperationalPhone = String(providerDoc.data.phone || providerDoc.data.whatsapp || '');
    }
  }

  const { rawToken, tokenHash } = generateServerFamilyToken();
  const expiresAtMs = nowMs + 24 * 60 * 60 * 1000;
  const previousLinkId = trip.familyTrackingLink?.linkId;

  const gpsCoords = trip.lastGpsCoords || trip.initialGpsCoords || null;
  const gpsStatus = trip.gpsAuthorizedByDriver && trip.gpsEnabled
    ? gpsCoords
      ? 'Localização activa'
      : 'A aguardar leitura GPS'
    : 'GPS não autorizado ou indisponível';

  const familyLinkRecord = {
    id: tokenHash,
    tripId: trip.id,
    tripCode: trip.tripCode,
    driverUserId: trip.driverUserId,
    passengerUserId: trip.passengerUserId,
    state: trip.state,
    origin: trip.origin || '',
    destination: trip.destination || '',
    driverName: trip.driverName || '',
    driverVehicleType: trip.driverVehicleType || 'Moto Táxi',
    driverVehicleBrand: trip.driverVehicleBrand || '',
    driverVehicleModel: trip.driverVehicleModel || '',
    driverPlateNumber: trip.driverPlateNumber || '',
    driverOperationalPhone,
    passengerName: trip.passengerName || '',
    gpsStatus,
    lastKnownGps: gpsCoords,
    startedAtIso: trip.startedAtIso || null,
    completedAtIso: trip.completedAtIso || null,
    alerts: Array.isArray(trip.alerts)
      ? trip.alerts.map((a) => ({
          id: String(a.id || ''),
          type: String(a.type || ''),
          severity: String(a.severity || 'warning'),
          title: String(a.title || ''),
          createdAtIso: String(a.createdAtIso || ''),
          resolved: Boolean(a.resolved),
        }))
      : [],
    revoked: false,
    createdByUid: actorUid,
    expiresAtMs,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  const tripLinkMeta = {
    linkId: tokenHash,
    status: 'active',
    createdAtMs: nowMs,
    expiresAtMs,
    createdByUid: actorUid,
  };

  const writes = [];
  if (previousLinkId && /^[a-f0-9]{64}$/.test(previousLinkId) && previousLinkId !== tokenHash) {
    revokedTokenHashes.add(previousLinkId);
    const prevDoc = await getRawFirestoreDoc(`moto_seguro_family_links/${previousLinkId}`, idToken);
    if (prevDoc.exists) {
      const revokePrev = {
        revoked: true,
        revokedAtIso: nowIso,
        revokedByUid: actorUid,
        revokedReason: 'Substituído por novo link emitido pelo titular',
        updatedAtMs: nowMs,
      };
      writes.push({
        update: {
          name: docResourceName(`moto_seguro_family_links/${previousLinkId}`),
          fields: encodeFirestoreFields(revokePrev),
        },
        updateMask: { fieldPaths: Object.keys(revokePrev) },
      });
    }
  }

  writes.push(
    {
      update: {
        name: docResourceName(`moto_seguro_family_links/${tokenHash}`),
        fields: encodeFirestoreFields(familyLinkRecord),
      },
      currentDocument: { exists: false },
    },
    {
      update: {
        name: docResourceName(`moto_seguro_trips/${tripId}`),
        fields: encodeFirestoreFields({
          familyTrackingLink: tripLinkMeta,
          updatedAtMs: nowMs,
          updatedAtIso: nowIso,
        }),
      },
      updateMask: { fieldPaths: ['familyTrackingLink', 'updatedAtMs', 'updatedAtIso'] },
      ...(tripDoc.updateTime ? { currentDocument: { updateTime: tripDoc.updateTime } } : {}),
    }
  );

  await commitFirestoreWrites(writes, idToken);

  res.status(200).json({
    ok: true,
    linkId: tokenHash,
    trackingUrl: `/?viagem_protegida=${encodeURIComponent(rawToken)}`,
    expiresAtMs,
  });
}
