/**
 * MOZFÁCIL — MOTO SEGURO MF SMS Dispatch Route (`/api/moto-seguro-sms`)
 *
 * Pure ESM server route (no `firebase-admin` IAM dependency).
 * Verifies the caller's Firebase ID token via Identity Toolkit REST API and
 * reads Firestore documents using the caller's Bearer token against the
 * configured database in `firebase-applet-config.json` (respecting `firestore.rules`).
 *
 * Uses server-side SMS credentials (`SMS_GATEWAY_WEBHOOK_URL` or Twilio `TWILIO_*`)
 * strictly from `process.env`. Never hardcodes credentials and never fabricates delivery
 * success when external SMS gateway is not configured.
 */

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
    firestoreDatabaseId:
      process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || '(default)',
  };
  return cachedFirebaseConfig;
}

const dedupMemoryCache = new Map();
const DEDUP_TTL_MS = 24 * 60 * 60 * 1000;

export function buildDeduplicationKey(tripId, targetPhoneE164, alertType) {
  return `sms_${tripId}_${targetPhoneE164}_${alertType}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

function checkMemoryDeduplication(key) {
  const expiresAt = dedupMemoryCache.get(key);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    dedupMemoryCache.delete(key);
    return false;
  }
  return true;
}

function markMemoryDeduplication(key) {
  dedupMemoryCache.set(key, Date.now() + DEDUP_TTL_MS);
}

async function checkPersistentDeduplication(dedupKey, idToken) {
  if (checkMemoryDeduplication(dedupKey)) return true;
  const existingLog = await getFirestoreDocAsUser(`moto_seguro_sms_logs/${dedupKey}`, idToken);
  if (existingLog && existingLog.status === 'sent') {
    markMemoryDeduplication(dedupKey);
    return true;
  }
  return false;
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
    const values = val.arrayValue?.values || [];
    return values.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields = val.mapValue?.fields || {};
    const obj = {};
    for (const [k, v] of Object.entries(fields)) {
      obj[k] = decodeFirestoreValue(v);
    }
    return obj;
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
    return { arrayValue: { values: val.filter((v) => v !== undefined).map(encodeFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

async function upsertSmsLogAsUser(logId, payload, idToken) {
  try {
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
    if (!projectId) return;

    const cleanId = logId.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(databaseId)}/documents/moto_seguro_sms_logs/${encodeURIComponent(cleanId)}`;

    const fields = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v !== undefined) fields[k] = encodeFirestoreValue(v);
    }
    await fetch(url, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });
  } catch {
    // Non-blocking audit persistence
  }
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

async function getFirestoreDocAsUser(docPath, idToken) {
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
  if (!projectId) return null;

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
  if (!resp.ok) return null;
  const docJson = await resp.json();
  return decodeFirestoreDoc(docJson);
}

async function getTrustedContact(uid, idToken) {
  const details = await getFirestoreDocAsUser(`users/${uid}/private_identity/details`, idToken);
  return details?.trustedContact || null;
}

async function getTripData(tripId, idToken) {
  return getFirestoreDocAsUser(`moto_seguro_trips/${tripId}`, idToken);
}

async function getPassengerPrivate(passengerUid, idToken) {
  return getFirestoreDocAsUser(`users/${passengerUid}/private_identity/details`, idToken);
}

function buildTimestampLabel(iso) {
  if (!iso) return new Date().toISOString().replace('T', ' ').slice(0, 19);
  return new Date(iso).toLocaleString('pt-MZ', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Africa/Maputo',
  });
}

function buildTripLocationString(trip) {
  const gpsAuthorized = trip.gpsAuthorizedByDriver && trip.gpsEnabled;
  const coords = trip.lastGpsCoords || trip.initialGpsCoords;
  if (gpsAuthorized && coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng)) {
    return `Lat: ${coords.lat.toFixed(6)}, Lng: ${coords.lng.toFixed(6)}`;
  }
  if (trip.origin || trip.destination) {
    return `${trip.origin || '—'} → ${trip.destination || '—'} (GPS não partilhado)`;
  }
  return 'Localização não disponível (GPS não partilhado)';
}

function buildDriverShareMessage(trip, privateDetails) {
  const location = buildTripLocationString(trip);
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  const driverPhone = privateDetails?.primaryPhoneE164 || trip.driverPhone || '';
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a utilizar o serviço de transporte:',
    '',
    `Motorista: ${trip.driverName}`,
    `Serviço: ${trip.driverVehicleType}`,
    `Matrícula: ${trip.driverPlateNumber}`,
    `Marca/Modelo: ${trip.driverVehicleBrand} ${trip.driverVehicleModel}`,
    `Contacto: ${driverPhone}`,
    '',
    `Localização: ${location}`,
    `Data/Hora: ${timestamp}`,
    '',
    'Partilhado via MozFácil para minha segurança.',
  ].join('\n');
}

function buildPassengerAlertMessage(trip) {
  const location = buildTripLocationString(trip);
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a utilizar o seguinte motorista:',
    '',
    `Motorista: ${trip.driverName}`,
    `Matrícula: ${trip.driverPlateNumber}`,
    `Veículo: ${trip.driverVehicleBrand} ${trip.driverVehicleModel}`,
    `Contacto: ${trip.driverPhone || ''}`,
    '',
    'Viagem:',
    `Partida: ${trip.origin}`,
    `Destino: ${trip.destination}`,
    `GPS: ${location}`,
    `Código: ${trip.tripCode}`,
    `Data/Hora: ${timestamp}`,
    '',
    'Acompanhe esta viagem através da informação partilhada pelo MozFácil.',
  ].join('\n');
}

function buildDriverAlertMessage(trip, passengerPrivate, includePassengerPhone) {
  const location = buildTripLocationString(trip);
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  const passengerPhone =
    includePassengerPhone && passengerPrivate?.primaryPhoneE164
      ? passengerPrivate.primaryPhoneE164
      : 'Não autorizado';
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a realizar um transporte para:',
    '',
    `Passageiro: ${trip.passengerName}`,
    `Contacto: ${passengerPhone}`,
    '',
    'Viagem:',
    `Partida: ${trip.origin}`,
    `Destino: ${trip.destination}`,
    `GPS: ${location}`,
    `Código: ${trip.tripCode}`,
    `Data/Hora: ${timestamp}`,
    '',
    'Informação partilhada para acompanhamento de segurança.',
  ].join('\n');
}

function buildSosSmsMessage(trip) {
  const location = buildTripLocationString(trip);
  return [
    '🚨 EMERGÊNCIA SOS — MOZFÁCIL',
    `Viagem ${trip.tripCode}: ${trip.origin} → ${trip.destination}`,
    `Motorista: ${trip.driverName} (${trip.driverPlateNumber})`,
    `Localização: ${location}`,
    `Hora: ${buildTimestampLabel(new Date().toISOString())}`,
  ].join('\n');
}

function buildTripCompletedMessage(trip) {
  return [
    '✅ VIAGEM CONCLUÍDA — MOZFÁCIL',
    `A viagem ${trip.tripCode} (${trip.origin} → ${trip.destination}) foi encerrada.`,
    `Hora: ${buildTimestampLabel(trip.completedAtIso || new Date().toISOString())}`,
  ].join('\n');
}

export async function sendSmsViaGateway(targetPhoneE164, message, tripId, tripCode, alertType) {
  const webhookUrl = (process.env.SMS_GATEWAY_WEBHOOK_URL || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_SMS_FROM || '').trim();

  if (webhookUrl) {
    try {
      const gwResp = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.SMS_GATEWAY_TOKEN
            ? { Authorization: `Bearer ${process.env.SMS_GATEWAY_TOKEN}` }
            : {}),
        },
        body: JSON.stringify({ to: targetPhoneE164, message, tripId, tripCode, alertType }),
      });
      if (!gwResp.ok) {
        return {
          sent: false,
          status: 'failed',
          provider: 'sms_webhook',
          errorMessage: `Fornecedor SMS devolveu erro HTTP ${gwResp.status}.`,
        };
      }
      return { sent: true, status: 'sent', provider: 'sms_webhook' };
    } catch (err) {
      return {
        sent: false,
        status: 'failed',
        provider: 'sms_webhook',
        errorMessage: err instanceof Error ? err.message : 'Falha de rede no fornecedor SMS.',
      };
    }
  }

  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const form = new URLSearchParams();
      form.append('To', targetPhoneE164);
      form.append('From', twilioFrom);
      form.append('Body', message);
      const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const twResp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      if (!twResp.ok) {
        return {
          sent: false,
          status: 'failed',
          provider: 'twilio_sms',
          errorMessage: `Twilio devolveu estado HTTP ${twResp.status}.`,
        };
      }
      return { sent: true, status: 'sent', provider: 'twilio_sms' };
    } catch (err) {
      return {
        sent: false,
        status: 'failed',
        provider: 'twilio_sms',
        errorMessage: err instanceof Error ? err.message : 'Falha de rede ao contactar Twilio.',
      };
    }
  }

  return {
    sent: false,
    status: 'unavailable',
    provider: 'unconfigured',
    errorMessage: 'Canal SMS externo não configurado.',
  };
}

function resolveActorAndAlertType(body) {
  const recipientRole = String(body.recipientRole || '');
  let actorRole = String(body.actorRole || '');
  let alertType = String(body.alertType || '');

  if (!actorRole) {
    if (recipientRole === 'driver_trusted_contact' || recipientRole === 'CONTACTO_CONFIANCA_MOTOCICLISTA' || recipientRole === 'PASSAGEIRO_PIN') {
      actorRole = 'MOTOCICLISTA';
    } else if (recipientRole === 'passenger_trusted_contact' || recipientRole === 'CONTACTO_CONFIANCA_PASSAGEIRO') {
      actorRole = 'PASSAGEIRO';
    }
  }

  if (!alertType) {
    if (recipientRole === 'PASSAGEIRO_PIN') {
      alertType = 'pin_code';
    } else if (recipientRole === 'driver_trusted_contact' || recipientRole === 'CONTACTO_CONFIANCA_MOTOCICLISTA') {
      alertType = 'driver_alert';
    } else if (recipientRole === 'passenger_trusted_contact' || recipientRole === 'CONTACTO_CONFIANCA_PASSAGEIRO') {
      alertType = 'passenger_alert';
    }
  }

  return { recipientRole, actorRole, alertType };
}

export default async function motoSeguroSmsHandler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ sent: false, status: 'failed', errorMessage: 'Method not allowed' });
    return;
  }

  const authHeader = req.headers?.authorization || '';
  if (!authHeader.startsWith('Bearer ') || authHeader.length < 20) {
    res.status(401).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Autenticação obrigatória para despacho de SMS.',
    });
    return;
  }

  const idToken = authHeader.slice(7);
  let actorUid = '';
  try {
    const verified = await verifyFirebaseIdToken(idToken);
    actorUid = verified.uid;
  } catch {
    res
      .status(401)
      .json({ sent: false, status: 'failed', errorMessage: 'Token de autenticação inválido.' });
    return;
  }

  const body = req.body || {};
  const tripId = body.tripId;
  const tripCode = body.tripCode;
  const { recipientRole, actorRole, alertType } = resolveActorAndAlertType(body);

  if (!tripId || !tripCode || !actorRole || !alertType) {
    res.status(400).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Dados incompletos para envio de alerta de segurança.',
    });
    return;
  }

  const trip = await getTripData(tripId, idToken);
  if (!trip) {
    res.status(404).json({ sent: false, status: 'failed', errorMessage: 'Viagem não encontrada.' });
    return;
  }

  if (trip.tripCode !== tripCode) {
    res
      .status(400)
      .json({ sent: false, status: 'failed', errorMessage: 'Código da viagem inválido.' });
    return;
  }

  const isPassenger = trip.passengerUserId === actorUid;
  const isDriver = trip.driverUserId === actorUid;
  if ((actorRole === 'PASSAGEIRO' && !isPassenger) || (actorRole === 'MOTOCICLISTA' && !isDriver)) {
    res.status(403).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Utilizador não participa nesta viagem.',
    });
    return;
  }

  // Handle PASSAGEIRO_PIN safely: driver cannot read passenger private phone under firestore.rules;
  // check gateway configuration honestly and never fabricate delivery.
  if (recipientRole === 'PASSAGEIRO_PIN' || alertType === 'pin_code') {
    const hasGateway = Boolean(
      (process.env.SMS_GATEWAY_WEBHOOK_URL || '').trim() ||
        ((process.env.TWILIO_ACCOUNT_SID || '').trim() &&
          (process.env.TWILIO_AUTH_TOKEN || '').trim() &&
          (process.env.TWILIO_SMS_FROM || '').trim())
    );
    if (!hasGateway) {
      res.status(200).json({
        sent: false,
        status: 'unavailable',
        provider: 'unconfigured',
        errorMessage: 'Canal SMS externo não configurado. O passageiro visualiza o PIN na aplicação.',
      });
      return;
    }

    const passengerPrivate = isPassenger
      ? await getPassengerPrivate(trip.passengerUserId, idToken)
      : null;
    const passengerPhone = passengerPrivate?.primaryPhoneE164 || '';
    if (!passengerPhone) {
      res.status(200).json({
        sent: false,
        status: 'unavailable',
        provider: 'server_privacy_guard',
        errorMessage:
          'Telefone privado do passageiro protegido por privacidade; o passageiro acede ao PIN directamente na sua sessão segura.',
      });
      return;
    }

    const pinDedupKey = buildDeduplicationKey(tripId, passengerPhone, `pin_${trip.pinResendCount || 0}`);
    if (await checkPersistentDeduplication(pinDedupKey, idToken)) {
      res.status(200).json({
        sent: true,
        status: 'deduplicated',
        provider: 'persistent_dedup',
        deduplicated: true,
      });
      return;
    }

    const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Mensagem PIN em falta.' });
      return;
    }
    const smsResult = await sendSmsViaGateway(passengerPhone, message, tripId, tripCode, alertType);
    if (smsResult.sent) {
      markMemoryDeduplication(pinDedupKey);
    }
    await upsertSmsLogAsUser(
      pinDedupKey,
      {
        id: pinDedupKey,
        tripId,
        tripCode,
        recipientRole: 'PASSAGEIRO_PIN',
        ownerUid: actorUid,
        status: smsResult.status,
        provider: smsResult.provider,
        ...(smsResult.errorMessage ? { errorMessage: smsResult.errorMessage } : {}),
        attemptCount: 1,
        createdAtIso: new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      },
      idToken
    );
    res.status(200).json({
      sent: smsResult.sent,
      status: smsResult.status,
      provider: smsResult.provider,
      errorMessage: smsResult.errorMessage,
    });
    return;
  }

  let trustedContact;
  let includePassengerPhone = false;

  if (actorRole === 'PASSAGEIRO') {
    const consent = trip.passengerSharingConsent;
    if (!consent || !consent.authorized) {
      res.status(400).json({
        sent: false,
        status: 'failed',
        errorMessage: 'Partilha não autorizada pelo passageiro.',
      });
      return;
    }
    trustedContact = await getTrustedContact(actorUid, idToken);
  } else if (actorRole === 'MOTOCICLISTA') {
    const consent = trip.driverSharingConsent;
    if (!consent || !consent.authorized) {
      res.status(400).json({
        sent: false,
        status: 'failed',
        errorMessage: 'Partilha não autorizada pelo motociclista.',
      });
      return;
    }
    trustedContact = await getTrustedContact(actorUid, idToken);
    includePassengerPhone = body.includePassengerPhone === true;
  } else {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Papel de actor inválido.' });
    return;
  }

  if (!trustedContact || trustedContact.status !== 'confirmed' || !trustedContact.phoneE164) {
    res.status(400).json({
      sent: false,
      status: 'failed',
      errorMessage: 'Pessoa de Confiança não configurada ou não confirmada.',
    });
    return;
  }

  const targetPhoneE164 = trustedContact.phoneE164;
  const dedupKey = buildDeduplicationKey(tripId, targetPhoneE164, alertType);
  if (await checkPersistentDeduplication(dedupKey, idToken)) {
    res.status(200).json({
      sent: true,
      status: 'deduplicated',
      provider: 'persistent_dedup',
      deduplicated: true,
    });
    return;
  }

  let message = '';
  if (alertType === 'driver_share') {
    message = buildDriverShareMessage(trip, null);
  } else if (alertType === 'passenger_alert') {
    message = buildPassengerAlertMessage(trip);
  } else if (alertType === 'driver_alert') {
    const passengerPrivate = await getPassengerPrivate(trip.passengerUserId, idToken);
    message = buildDriverAlertMessage(trip, passengerPrivate, includePassengerPhone);
  } else if (alertType === 'SOS_ALERT') {
    message = buildSosSmsMessage(trip);
  } else if (alertType === 'TRIP_COMPLETED') {
    message = buildTripCompletedMessage(trip);
  } else {
    res
      .status(400)
      .json({ sent: false, status: 'failed', errorMessage: 'Tipo de alerta inválido.' });
    return;
  }

  const smsResult = await sendSmsViaGateway(targetPhoneE164, message, tripId, tripCode, alertType);
  if (smsResult.status === 'sent') {
    markMemoryDeduplication(dedupKey);
  }

  const nowIso = new Date().toISOString();
  await upsertSmsLogAsUser(
    dedupKey,
    {
      id: dedupKey,
      tripId,
      tripCode,
      recipientRole:
        recipientRole ||
        (actorRole === 'PASSAGEIRO'
          ? 'CONTACTO_CONFIANCA_PASSAGEIRO'
          : 'CONTACTO_CONFIANCA_MOTOCICLISTA'),
      ownerUid: actorUid,
      status: smsResult.status,
      provider: smsResult.provider,
      ...(smsResult.errorMessage ? { errorMessage: smsResult.errorMessage } : {}),
      attemptCount: 1,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    idToken
  );

  res.status(200).json({
    sent: smsResult.status === 'sent',
    status: smsResult.status,
    provider: smsResult.provider,
    errorMessage: smsResult.errorMessage,
  });
}
