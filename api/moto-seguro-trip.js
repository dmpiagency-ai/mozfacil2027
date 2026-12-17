/**
 * MOZFÁCIL — MOTO SEGURO MF Server Trip Authority (`/api/moto-seguro-trip`)
 *
 * Enforces participant-scoped server authorization & invariants for:
 * - Passenger lookup by Código MF (minimal projection: `{ mfCode, displayName, accountStatus }`)
 * - Atomic trip creation + server-generated CSPRNG salted PIN + passenger-only PIN record
 * - PIN regeneration on `Aguardando PIN`
 * - Participant-exclusive sharing consent updates (`PASSAGEIRO` vs `MOTOCICLISTA`)
 * - Active-state GPS reading validation (`lat`, `lng`, `accuracyMeters`)
 */

import crypto from 'node:crypto';
import {
  appendServerAuditLog,
  commitFirestoreWrites,
  docResourceName,
  encodeFirestoreFields,
  extractBearerToken,
  getAdminAccessToken,
  getRawFirestoreDoc,
  verifyFirebaseIdToken,
} from './_serverFirebase.js';
import { hashTripPinServer } from './moto-seguro-pin.js';

const MOZ_SEQ_MF_REGEX = /^MF-[1-9][0-9]*$/;

export function sanitizeSafePhotoUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s) && s.length <= 2048) {
    try {
      const parsed = new URL(s);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
        return parsed.toString();
      }
    } catch {
      return '';
    }
    return '';
  }
  if (s.startsWith('/assets/') && !s.includes('..') && !/[\s<>"'`]/.test(s) && s.length <= 512) {
    return s;
  }
  if (/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(s) && s.length <= 512000) {
    return s;
  }
  return '';
}
const PIN_TTL_MS = 15 * 60 * 1000;

const ALLOWED_TRANSITIONS = {
  'Viagem criada': ['Aguardando PIN', 'Viagem cancelada'],
  'Aguardando PIN': ['PIN confirmado', 'Viagem cancelada'],
  'PIN confirmado': ['Aguardando confirmação de segurança', 'Viagem cancelada'],
  'Aguardando confirmação de segurança': [
    'Viagem iniciada',
    'Viagem cancelada',
    'Ocorrência registada',
  ],
  'Viagem iniciada': ['Viagem concluída', 'Viagem cancelada', 'Ocorrência registada'],
  'Viagem concluída': ['Ocorrência registada'],
  'Viagem cancelada': [],
  'Ocorrência registada': ['Viagem iniciada', 'Viagem concluída', 'Viagem cancelada'],
};

export function isValidMotoSeguroTransitionServer(fromState, toState) {
  return Boolean(ALLOWED_TRANSITIONS[fromState]?.includes(toState));
}

export function validateServerConsentUpdate({ trip, actorUid, actorRole }) {
  if (!trip || !actorUid) {
    return { ok: false, httpStatus: 400, message: 'Viagem ou utilizador em falta.' };
  }
  if (actorRole === 'PASSAGEIRO') {
    if (trip.passengerUserId !== actorUid) {
      return {
        ok: false,
        httpStatus: 403,
        message: 'Apenas o passageiro titular pode alterar o seu consentimento de partilha.',
      };
    }
    return { ok: true, targetKey: 'passengerSharingConsent' };
  }
  if (actorRole === 'MOTOCICLISTA') {
    if (trip.driverUserId !== actorUid) {
      return {
        ok: false,
        httpStatus: 403,
        message: 'Apenas o motociclista titular pode alterar o seu consentimento de partilha.',
      };
    }
    return { ok: true, targetKey: 'driverSharingConsent' };
  }
  return {
    ok: false,
    httpStatus: 400,
    message: 'Papel de participante inválido.',
  };
}

export function validateServerGpsUpdate({ trip, actorUid, lat, lng, accuracyMeters }) {
  if (!trip || !actorUid) {
    return { ok: false, httpStatus: 400, message: 'Dados de viagem ou utilizador inválidos.' };
  }
  if (trip.driverUserId !== actorUid && trip.passengerUserId !== actorUid) {
    return {
      ok: false,
      httpStatus: 403,
      message: 'Acesso negado: apenas participantes da viagem podem enviar localização GPS.',
    };
  }
  if (trip.state !== 'Viagem iniciada' && trip.state !== 'Ocorrência registada') {
    return {
      ok: false,
      httpStatus: 409,
      message: 'A recolha de localização GPS só é permitida durante uma viagem activa.',
    };
  }
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (
    !Number.isFinite(numLat) ||
    !Number.isFinite(numLng) ||
    numLat < -90 ||
    numLat > 90 ||
    numLng < -180 ||
    numLng > 180
  ) {
    return { ok: false, httpStatus: 400, message: 'Coordenadas GPS inválidas.' };
  }
  if (accuracyMeters !== undefined && accuracyMeters !== null) {
    const acc = Number(accuracyMeters);
    if (!Number.isFinite(acc) || acc < 0 || acc > 50000) {
      return { ok: false, httpStatus: 400, message: 'Precisão GPS fora dos limites válidos.' };
    }
  }
  return {
    ok: true,
    lat: Number(numLat.toFixed(6)),
    lng: Number(numLng.toFixed(6)),
    accuracyMeters:
      accuracyMeters !== undefined && accuracyMeters !== null
        ? Math.round(Number(accuracyMeters))
        : undefined,
  };
}

function generatePinAndSalt(tripId) {
  const randomInt = crypto.randomInt(1000, 10000);
  const pin = String(randomInt);
  const salt = crypto.randomBytes(8).toString('hex');
  const pinHash = hashTripPinServer(tripId, pin, salt);
  return { pin, salt, pinHash };
}

function createInitialConsent() {
  return {
    authorized: false,
    authorizedAtIso: null,
    revokedAtIso: null,
    dispatchedAtIso: null,
    dispatchStatus: 'not_authorized',
    retryCount: 0,
  };
}

export default async function motoSeguroTripHandler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  const bearer = extractBearerToken(req);
  if (!bearer) {
    return res.status(401).json({
      ok: false,
      errorCode: 'UNAUTHENTICATED',
      message: 'Sessão autenticada obrigatória.',
    });
  }

  try {
    const actor = await verifyFirebaseIdToken(bearer);
    const adminRes = await getAdminAccessToken();
    if (!adminRes.ok || !adminRes.token) {
      return res.status(503).json({
        ok: false,
        errorCode: adminRes.errorCode || 'SERVER_CREDENTIALS_REQUIRED',
        message: adminRes.message,
      });
    }
    const adminToken = adminRes.token;
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = String(body.action || '').trim();

    if (action === 'lookup_passenger') {
      const passengerMfCode = String(body.passengerMfCode || '').trim().toUpperCase();
      if (!MOZ_SEQ_MF_REGEX.test(passengerMfCode)) {
        return res.status(404).json({
          ok: false,
          found: false,
          message: 'Código MF do passageiro inválido ou não encontrado.',
        });
      }
      const mfSnap = await getRawFirestoreDoc(`mf_codes/${passengerMfCode}`, adminToken);
      if (!mfSnap.exists || mfSnap.data?.accountStatus !== 'active') {
        return res.status(404).json({
          ok: false,
          found: false,
          message: 'Código MF não encontrado ou conta suspensa.',
        });
      }
      let safePhotoUrl = sanitizeSafePhotoUrl(mfSnap.data.photoUrl);
      let resolvedDisplayName = String(mfSnap.data.displayName || '').trim();
      const passengerUid = String(mfSnap.data.userId || '').trim();
      if (passengerUid && (!safePhotoUrl || !resolvedDisplayName)) {
        const userSnap = await getRawFirestoreDoc(`users/${passengerUid}`, adminToken);
        if (userSnap.exists && userSnap.data) {
          if (!safePhotoUrl) {
            safePhotoUrl = sanitizeSafePhotoUrl(
              userSnap.data.photoUrl || userSnap.data.photoURL || userSnap.data.avatarUrl
            );
          }
          if (!resolvedDisplayName && userSnap.data.displayName) {
            resolvedDisplayName = String(userSnap.data.displayName).trim();
          }
        }
      }
      return res.status(200).json({
        ok: true,
        found: true,
        passenger: {
          mfCode: String(mfSnap.data.mfCode).toUpperCase(),
          displayName: resolvedDisplayName || 'Utente MozFácil',
          ...(safePhotoUrl ? { photoUrl: safePhotoUrl } : {}),
          accountStatus: String(mfSnap.data.accountStatus || 'active'),
        },
      });
    }

    if (action === 'create_trip') {
      const driverProfileId = String(body.driverProfileId || '')
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .slice(0, 128);
      const passengerMfCode = String(body.passengerMfCode || '').trim().toUpperCase();
      const origin = String(body.origin || '').trim().slice(0, 180);
      const destination = String(body.destination || '').trim().slice(0, 180);
      const scheduledDepartureDate = String(body.scheduledDepartureDate || '').trim().slice(0, 30);
      const scheduledDepartureTime = String(body.scheduledDepartureTime || 'Imediata')
        .trim()
        .slice(0, 40);

      if (!driverProfileId || !MOZ_SEQ_MF_REGEX.test(passengerMfCode)) {
        return res.status(400).json({ ok: false, message: 'Dados do motorista ou passageiro inválidos.' });
      }
      if (origin.length < 2 || destination.length < 2) {
        return res.status(400).json({ ok: false, message: 'Preencha partida e destino.' });
      }

      const [driverSnap, passengerMfSnap, driverUserSnap] = await Promise.all([
        getRawFirestoreDoc(`txopela_providers/${driverProfileId}`, adminToken),
        getRawFirestoreDoc(`mf_codes/${passengerMfCode}`, adminToken),
        getRawFirestoreDoc(`users/${actor.uid}`, adminToken),
      ]);

      if (!driverSnap.exists || driverSnap.data?.ownerId !== actor.uid) {
        return res.status(403).json({
          ok: false,
          message: 'Apenas o motociclista titular pode criar viagens com este perfil.',
        });
      }
      if (!passengerMfSnap.exists || passengerMfSnap.data?.accountStatus !== 'active') {
        return res.status(404).json({ ok: false, message: 'Passageiro MF não encontrado ou inactivo.' });
      }

      const driverData = driverSnap.data;
      const driverUserData = driverUserSnap.exists ? driverUserSnap.data : {};
      const driverMfCode = String(driverData.mfCode || driverUserData.mfCode || '')
        .trim()
        .toUpperCase();

      const passengerUid = String(passengerMfSnap.data.userId || '');
      if (!passengerUid || passengerUid === actor.uid || driverMfCode === passengerMfCode) {
        return res.status(400).json({
          ok: false,
          message: 'O passageiro e o motociclista têm de ser contas distintas.',
        });
      }

      const passengerUserSnap = await getRawFirestoreDoc(`users/${passengerUid}`, adminToken);
      const passengerUser = passengerUserSnap.exists ? passengerUserSnap.data : {};

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const tripId = `vst_${nowMs}_${crypto.randomBytes(2).toString('hex')}`;
      const tripCode = `VS-${String(100000 + (nowMs % 900000)).padStart(6, '0')}`;
      const { pin, salt, pinHash } = generatePinAndSalt(tripId);

      const trip = {
        id: tripId,
        tripCode,
        driverId: driverProfileId,
        driverUserId: actor.uid,
        driverMfCode,
        driverName: String(driverData.fullName || driverUserData.displayName || 'Motociclista'),
        driverPhotoUrl: String(driverData.photo || ''),
        driverVehicleType: String(driverData.vehicleType || 'Moto Táxi'),
        driverVehicleBrand: String(driverData.brand || ''),
        driverVehicleModel: String(driverData.vehicleModel || ''),
        driverVehiclePhotoUrl: String(driverData.vehiclePhoto || ''),
        driverPlateNumber: String(driverData.plateNumber || ''),
        passengerUserId: passengerUid,
        passengerMfCode,
        passengerName: String(passengerMfSnap.data.displayName || passengerUser.displayName || 'Utente MF'),
        ...(sanitizeSafePhotoUrl(
          passengerUser.photoUrl || passengerUser.photoURL || passengerUser.avatarUrl
        )
          ? {
              passengerPhotoUrl: sanitizeSafePhotoUrl(
                passengerUser.photoUrl || passengerUser.photoURL || passengerUser.avatarUrl
              ),
            }
          : {}),
        origin,
        destination,
        ...(scheduledDepartureDate ? { scheduledDepartureDate } : {}),
        scheduledDepartureTime,
        passengerAutoShareEnabled: Boolean(passengerUser.safetySharingAutoEnabled),
        driverAutoShareEnabled: Boolean(driverUserData.safetySharingAutoEnabled),
        creditsRequired: 0,
        creditsVerifiedAtCreation: true,
        state: 'Aguardando PIN',
        completionSubtype: 'none',
        pinConfirmedAtIso: null,
        pinSmsStatus: 'pending',
        pinResendCount: 0,
        passengerVisualConfirmed: false,
        passengerVisualConfirmedAtIso: null,
        driverVisualConfirmed: false,
        driverVisualConfirmedAtIso: null,
        helmetConfirmed: false,
        helmetConfirmedAtIso: null,
        passengerSharingConsent: createInitialConsent(),
        driverSharingConsent: createInitialConsent(),
        gpsAuthorizedByDriver: true,
        gpsEnabled: false,
        initialGpsCoords: null,
        lastGpsCoords: null,
        lastGpsUpdatedAtMs: null,
        sosActive: false,
        sosTriggeredByRole: null,
        roundAwarded: false,
        roundAwardedAtIso: null,
        roundReversed: false,
        startedAtIso: null,
        completedAtIso: null,
        createdAtMs: nowMs,
        createdAtIso: nowIso,
        updatedAtMs: nowMs,
        updatedAtIso: nowIso,
        stateHistory: [
          {
            fromState: null,
            toState: 'Viagem criada',
            actorUid: actor.uid,
            actorRole: 'MOTOCICLISTA',
            note: `Viagem ${tripCode} registada para o passageiro ${passengerMfCode}.`,
            timestampIso: nowIso,
          },
          {
            fromState: 'Viagem criada',
            toState: 'Aguardando PIN',
            actorUid: 'sistema',
            actorRole: 'SISTEMA',
            note: 'PIN de 4 dígitos gerado com segurança no servidor.',
            timestampIso: nowIso,
          },
        ],
      };

      const pinGuard = {
        id: tripId,
        tripId,
        driverUserId: actor.uid,
        passengerUserId: passengerUid,
        pinHash,
        pinSalt: salt,
        expiresAtMs: nowMs + PIN_TTL_MS,
        attempts: 0,
        maxAttempts: 3,
        used: false,
        invalidated: false,
        resendCount: 0,
        createdAtMs: nowMs,
        updatedAtMs: nowMs,
      };

      const passengerPinDisplay = {
        id: tripId,
        tripId,
        passengerUserId: passengerUid,
        pin,
        expiresAtMs: nowMs + PIN_TTL_MS,
        updatedAtMs: nowMs,
      };

      await commitFirestoreWrites(
        [
          {
            currentDocument: { exists: false },
            update: {
              name: docResourceName(`moto_seguro_trips/${tripId}`),
              fields: encodeFirestoreFields(trip),
            },
          },
          {
            currentDocument: { exists: false },
            update: {
              name: docResourceName(`moto_seguro_trip_pins/${tripId}`),
              fields: encodeFirestoreFields(pinGuard),
            },
          },
          {
            currentDocument: { exists: false },
            update: {
              name: docResourceName(`moto_seguro_passenger_pins/${tripId}`),
              fields: encodeFirestoreFields(passengerPinDisplay),
            },
          },
        ],
        adminToken
      );

      return res.status(200).json({ ok: true, trip });
    }

    const tripId = String(body.tripId || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
    if (!tripId) {
      return res.status(400).json({ ok: false, message: 'ID da viagem obrigatório.' });
    }

    if (action === 'resend_pin') {
      const [tripSnap, pinSnap] = await Promise.all([
        getRawFirestoreDoc(`moto_seguro_trips/${tripId}`, adminToken),
        getRawFirestoreDoc(`moto_seguro_trip_pins/${tripId}`, adminToken),
      ]);
      if (!tripSnap.exists || !pinSnap.exists) {
        return res.status(404).json({ ok: false, message: 'Viagem ou registo de PIN não encontrado.' });
      }
      const trip = tripSnap.data;
      if (trip.driverUserId !== actor.uid) {
        return res.status(403).json({
          ok: false,
          message: 'Apenas o motociclista titular pode solicitar reenvio do PIN.',
        });
      }
      if (trip.state !== 'Aguardando PIN') {
        return res.status(409).json({
          ok: false,
          message: 'O PIN só pode ser reenviado enquanto a viagem aguarda confirmação do PIN.',
        });
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const { pin, salt, pinHash } = generatePinAndSalt(tripId);
      const nextResendCount = Number(pinSnap.data?.resendCount || 0) + 1;

      await commitFirestoreWrites(
        [
          {
            currentDocument: { updateTime: tripSnap.updateTime },
            update: {
              name: docResourceName(`moto_seguro_trips/${tripId}`),
              fields: encodeFirestoreFields({
                ...trip,
                pinResendCount: Number(trip.pinResendCount || 0) + 1,
                pinSmsStatus: 'pending',
                updatedAtMs: nowMs,
                updatedAtIso: nowIso,
              }),
            },
          },
          {
            currentDocument: { updateTime: pinSnap.updateTime },
            update: {
              name: docResourceName(`moto_seguro_trip_pins/${tripId}`),
              fields: encodeFirestoreFields({
                ...pinSnap.data,
                pinHash,
                pinSalt: salt,
                expiresAtMs: nowMs + PIN_TTL_MS,
                attempts: 0,
                used: false,
                invalidated: false,
                resendCount: nextResendCount,
                updatedAtMs: nowMs,
              }),
            },
          },
          {
            update: {
              name: docResourceName(`moto_seguro_passenger_pins/${tripId}`),
              fields: encodeFirestoreFields({
                id: tripId,
                tripId,
                passengerUserId: trip.passengerUserId,
                pin,
                expiresAtMs: nowMs + PIN_TTL_MS,
                updatedAtMs: nowMs,
              }),
            },
          },
        ],
        adminToken
      );

      return res.status(200).json({ ok: true, message: 'Novo PIN de 4 dígitos gerado no servidor.' });
    }

    if (action === 'toggle_consent') {
      const tripSnap = await getRawFirestoreDoc(`moto_seguro_trips/${tripId}`, adminToken);
      if (!tripSnap.exists) {
        return res.status(404).json({ ok: false, message: 'Viagem não encontrada.' });
      }
      const trip = tripSnap.data;
      const actorRole = String(body.actorRole || '').trim();
      const authorized = Boolean(body.authorized);
      const check = validateServerConsentUpdate({ trip, actorUid: actor.uid, actorRole });
      if (!check.ok) {
        return res.status(check.httpStatus).json({ ok: false, message: check.message });
      }

      const current = trip[check.targetKey] || createInitialConsent();
      if (current.dispatchStatus === 'sent' && !authorized) {
        return res.status(409).json({
          ok: false,
          message:
            'A partilha com o contacto de confiança já foi enviada e não pode ser revogada.',
        });
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const nextConsent = authorized
        ? {
            ...current,
            authorized: true,
            authorizedAtIso: nowIso,
            revokedAtIso: null,
            dispatchStatus: current.dispatchStatus === 'sent' ? 'sent' : 'pending',
          }
        : {
            ...current,
            authorized: false,
            revokedAtIso: current.authorizedAtIso ? nowIso : null,
            dispatchStatus: current.authorizedAtIso ? 'revoked' : 'not_authorized',
          };

      await commitFirestoreWrites(
        [
          {
            currentDocument: { updateTime: tripSnap.updateTime },
            update: {
              name: docResourceName(`moto_seguro_trips/${tripId}`),
              fields: encodeFirestoreFields({
                ...trip,
                [check.targetKey]: nextConsent,
                updatedAtMs: nowMs,
                updatedAtIso: nowIso,
              }),
            },
          },
        ],
        adminToken
      );

      await appendServerAuditLog(
        {
          actorId: actor.uid,
          actorName: actorRole,
          operation: authorized ? 'MOTO_SEGURO_CONSENT_GRANTED' : 'MOTO_SEGURO_CONSENT_REVOKED',
          targetCollection: 'moto_seguro_trips',
          targetRecordId: tripId,
          details: `Consentimento de partilha (${actorRole}) actualizado para ${authorized ? 'autorizado' : 'revogado'}.`,
        },
        adminToken
      );

      return res.status(200).json({
        ok: true,
        message: authorized
          ? 'Autorização de partilha registada no servidor.'
          : 'Autorização de partilha revogada.',
      });
    }

    if (action === 'push_gps') {
      const tripSnap = await getRawFirestoreDoc(`moto_seguro_trips/${tripId}`, adminToken);
      if (!tripSnap.exists) {
        return res.status(404).json({ ok: false, message: 'Viagem não encontrada.' });
      }
      const trip = tripSnap.data;
      const gpsCheck = validateServerGpsUpdate({
        trip,
        actorUid: actor.uid,
        lat: body.lat,
        lng: body.lng,
        accuracyMeters: body.accuracyMeters,
      });
      if (!gpsCheck.ok) {
        return res.status(gpsCheck.httpStatus).json({ ok: false, message: gpsCheck.message });
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const cleanBattery =
        typeof body.batteryLevelPct === 'number' && Number.isFinite(body.batteryLevelPct)
          ? Math.max(0, Math.min(100, Math.round(body.batteryLevelPct)))
          : null;

      const reading = {
        lat: gpsCheck.lat,
        lng: gpsCheck.lng,
        ...(gpsCheck.accuracyMeters !== undefined
          ? { accuracyMeters: gpsCheck.accuracyMeters }
          : {}),
        source: String(body.source || 'MOTOCICLISTA_GPS').slice(0, 40),
        ...(cleanBattery !== null ? { batteryLevelPct: cleanBattery } : {}),
        recordedAtMs: nowMs,
        recordedAtIso: nowIso,
      };

      await commitFirestoreWrites(
        [
          {
            currentDocument: { updateTime: tripSnap.updateTime },
            update: {
              name: docResourceName(`moto_seguro_trips/${tripId}`),
              fields: encodeFirestoreFields({
                ...trip,
                gpsEnabled: true,
                gpsWatchStatus: 'active',
                lastGpsErrorCode: null,
                ...(cleanBattery !== null ? { lastBatteryPct: cleanBattery } : {}),
                initialGpsCoords: trip.initialGpsCoords || reading,
                lastGpsCoords: reading,
                lastGpsUpdatedAtMs: nowMs,
                updatedAtMs: nowMs,
                updatedAtIso: nowIso,
              }),
            },
          },
        ],
        adminToken
      );

      return res.status(200).json({ ok: true, message: 'Localização GPS validada no servidor.' });
    }

    return res.status(400).json({ ok: false, message: 'Acção não suportada em moto-seguro-trip.' });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      errorCode: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Erro interno em moto-seguro-trip.',
    });
  }
}
