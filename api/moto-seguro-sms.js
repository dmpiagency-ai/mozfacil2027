/**
 * MOZFÁCIL — MOTO SEGURO MF SMS Dispatch Route (`/api/moto-seguro-sms`)
 *
 * Uses server-side SMS credentials (`SMS_GATEWAY_WEBHOOK_URL` or Twilio `TWILIO_*`)
 * strictly from `process.env`. Never hardcodes credentials and never fabricates delivery
 * success when external SMS gateway is not configured.
 *
 * SECURITY: Validates Firebase ID token (Admin SDK), trip participation, consent,
 * trusted contact confirmation, and builds message server-side. Deduplication via
 * tripId + targetPhoneE164 + alertType key. Writes audit log.
 */

const admin = require('firebase-admin');

if (!admin.apps.length) {
  try {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      projectId: process.env.VITE_FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT,
    });
  } catch (e) {
    console.warn('[moto-seguro-sms] Firebase Admin SDK init failed:', e.message);
  }
}

const db = admin.firestore();

function buildDeduplicationKey(tripId, targetPhoneE164, alertType) {
  return `safety_${tripId}_${targetPhoneE164}_${alertType}`.replace(/[^a-zA-Z0-9_]/g, '_');
}

async function checkDeduplication(key) {
  const ref = db.collection('moto_seguro_sms_dedup').doc(key);
  const snap = await ref.get();
  return snap.exists;
}

async function markDeduplication(key, ttlMs = 24 * 60 * 60 * 1000) {
  const ref = db.collection('moto_seguro_sms_dedup').doc(key);
  await ref.set({ createdAt: admin.firestore.FieldValue.serverTimestamp(), ttlMs });
}

async function writeAuditLog(data) {
  try {
    await db.collection('moto_seguro_audit_logs').add({
      ...data,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  } catch (e) {
    console.error('[moto-seguro-sms] Audit log write failed:', e.message);
  }
}

async function getTrustedContact(uid) {
  const ref = db.collection('users').doc(uid).collection('private_identity').doc('details');
  const snap = await ref.get();
  if (!snap.exists) return null;
  return snap.data()?.trustedContact || null;
}

async function getTripData(tripId) {
  const ref = db.collection('moto_seguro_trips').doc(tripId);
  const snap = await ref.get();
  return snap.exists ? snap.data() : null;
}

async function getPassengerPrivate(passengerUid) {
  const ref = db.collection('users').doc(passengerUid).collection('private_identity').doc('details');
  const snap = await ref.get();
  return snap.exists ? snap.data() : null;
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

function buildPassengerAlertMessage(trip, privateDetails) {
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
  const passengerPhone = includePassengerPhone && passengerPrivate?.primaryPhoneE164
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

async function sendSmsViaGateway(targetPhoneE164, message, tripId, tripCode, alertType) {
  const webhookUrl = (process.env.SMS_GATEWAY_WEBHOOK_URL || '').trim();
  const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = (process.env.TWILIO_SMS_FROM || '').trim();

  if (webhookUrl) {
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
      return { sent: false, status: 'failed', provider: 'sms_webhook', errorMessage: `Fornecedor SMS devolveu erro HTTP ${gwResp.status}.` };
    }
    return { sent: true, status: 'sent', provider: 'sms_webhook' };
  }

  if (twilioSid && twilioToken && twilioFrom) {
    const form = new URLSearchParams();
    form.append('To', targetPhoneE164);
    form.append('From', twilioFrom);
    form.append('Body', message);
    const basicAuth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
    const twResp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${basicAuth}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }
    );
    if (!twResp.ok) {
      return { sent: false, status: 'failed', provider: 'twilio_sms', errorMessage: `Twilio devolveu estado HTTP ${twResp.status}.` };
    }
    return { sent: true, status: 'sent', provider: 'twilio_sms' };
  }

  return { sent: false, status: 'unavailable', provider: 'unconfigured', errorMessage: 'Canal SMS externo não configurado.' };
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
  let decodedToken;
  try {
    decodedToken = await admin.auth().verifyIdToken(idToken);
  } catch (e) {
    res.status(401).json({ sent: false, status: 'failed', errorMessage: 'Token de autenticação inválido.' });
    return;
  }
  const actorUid = decodedToken.uid;

  const { tripId, tripCode, actorRole, alertType } = req.body || {};
  if (!tripId || !tripCode || !actorRole || !alertType) {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Dados incompletos para envio de alerta de segurança.' });
    return;
  }

  const trip = await getTripData(tripId);
  if (!trip) {
    res.status(404).json({ sent: false, status: 'failed', errorMessage: 'Viagem não encontrada.' });
    return;
  }

  if (trip.tripCode !== tripCode) {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Código da viagem inválido.' });
    return;
  }

  // Verificar participação do actor na viagem
  const isPassenger = trip.passengerUserId === actorUid;
  const isDriver = trip.driverUserId === actorUid;
  if ((actorRole === 'PASSAGEIRO' && !isPassenger) || (actorRole === 'MOTOCICLISTA' && !isDriver)) {
    res.status(403).json({ sent: false, status: 'failed', errorMessage: 'Utilizador não participa nesta viagem.' });
    return;
  }

  // Verificar consentimento e carregar contacto de confiança do actor
  let trustedContact;
  let includePassengerPhone = false;

  if (actorRole === 'PASSAGEIRO') {
    const consent = trip.passengerSharingConsent;
    if (!consent || !consent.authorized || consent.dispatchStatus !== 'sent') {
      res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Partilha não autorizada ou contacto não confirmado.' });
      return;
    }
    trustedContact = await getTrustedContact(actorUid);
  } else if (actorRole === 'MOTOCICLISTA') {
    const consent = trip.driverSharingConsent;
    if (!consent || !consent.authorized || consent.dispatchStatus !== 'sent') {
      res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Partilha não autorizada ou contacto não confirmado.' });
      return;
    }
    trustedContact = await getTrustedContact(actorUid);
    includePassengerPhone = req.body.includePassengerPhone === true;
  } else {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Papel de actor inválido.' });
    return;
  }

  if (!trustedContact || trustedContact.status !== 'confirmed' || !trustedContact.phoneE164) {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Pessoa de Confiança não configurada ou não confirmada.' });
    return;
  }

  const targetPhoneE164 = trustedContact.phoneE164;

  // Deduplication
  const dedupKey = buildDeduplicationKey(tripId, targetPhoneE164, alertType);
  const alreadySent = await checkDeduplication(dedupKey);
  if (alreadySent) {
    await writeAuditLog({
      tripId,
      tripCode,
      actorUid,
      actorRole,
      alertType,
      targetPhoneE164,
      channel: 'sms',
      result: 'deduplicated',
      message: 'Alerta duplicado ignorado (já enviado nas últimas 24h).',
    });
    res.status(200).json({ sent: true, status: 'deduplicated', provider: 'internal', deduplicated: true });
    return;
  }

  // Construir mensagem server-side
  let message;
  if (alertType === 'driver_share') {
    const driverPrivate = await getPassengerPrivate(trip.driverUserId); // driver's private identity
    message = buildDriverShareMessage(trip, driverPrivate);
  } else if (alertType === 'passenger_alert') {
    const passengerPrivate = await getPassengerPrivate(actorUid);
    message = buildPassengerAlertMessage(trip, passengerPrivate);
  } else if (alertType === 'driver_alert') {
    const passengerPrivate = await getPassengerPrivate(trip.passengerUserId);
    message = buildDriverAlertMessage(trip, passengerPrivate, includePassengerPhone);
  } else {
    res.status(400).json({ sent: false, status: 'failed', errorMessage: 'Tipo de alerta inválido.' });
    return;
  }

  // Enviar SMS
  const smsResult = await sendSmsViaGateway(targetPhoneE164, message, tripId, tripCode, alertType);

  // Marcar deduplication
  if (smsResult.status === 'sent') {
    await markDeduplication(dedupKey);
  }

  // Audit log
  await writeAuditLog({
    tripId,
    tripCode,
    actorUid,
    actorRole,
    alertType,
    targetPhoneE164,
    channel: 'sms',
    result: smsResult.status,
    provider: smsResult.provider,
    errorMessage: smsResult.errorMessage,
    includePassengerPhone: actorRole === 'MOTOCICLISTA' ? includePassengerPhone : undefined,
  });

  // Atualizar campo de dispatch na viagem (best-effort)
  try {
    const updateField = actorRole === 'PASSAGEIRO'
      ? (alertType === 'driver_share' ? 'passengerSharingConsent.lastDriverShareDispatch' : 'passengerSharingConsent.lastPassengerAlertDispatch')
      : 'driverSharingConsent.lastDriverAlertDispatch';
    await db.collection('moto_seguro_trips').doc(tripId).update({
      [updateField]: {
        status: smsResult.status,
        dispatchedAtIso: smsResult.status === 'sent' ? new Date().toISOString() : null,
        recipientPhoneE164: targetPhoneE164,
        errorMessage: smsResult.errorMessage,
      },
    });
  } catch (e) {
    console.warn('[moto-seguro-sms] Failed to update trip dispatch log:', e.message);
  }

  res.status(200).json({
    sent: smsResult.status === 'sent',
    status: smsResult.status,
    provider: smsResult.provider,
    errorMessage: smsResult.errorMessage,
  });
}
