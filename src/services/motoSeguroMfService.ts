import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  DriverPublicProjection,
  MotoSeguroFamilyPortalView,
  MotoSeguroGpsReading,
  MotoSeguroGpsSource,
  MotoSeguroGpsWatchStatus,
  MotoSeguroParticipantRole,
  MotoSeguroPassengerGpsBackupConsent,
  MotoSeguroRoundEntry,
  MotoSeguroSmsLogRecord,
  MotoSeguroSosIncident,
  MotoSeguroStarRating,
  MotoSeguroTrip,
  MotoSeguroTripAlert,
  MotoSeguroTripPinSecretRecord,
  PassengerSafeOperationalSummary,
} from '../types/motoSeguroMf';
import {
  buildPassengerOperationalSummaryForDriver,
  buildSafetyTrustedContactSmsMessage,
  buildSosOccurrence,
  cancelAccidentalSosAlert,
  cancelMotoSeguroTripState,
  completeMotoSeguroTripState,
  createMotoSeguroTripDraft,
  evaluateMotoSeguroGpsState,
  MOTO_SEGURO_LOOKUP_ERROR_MESSAGE,
  recordActiveTripGpsReading,
  regenerateTripPinSecret,
  startMotoSeguroTrip,
  updateParticipantSharingConsent,
  validateAndCreateStarRating,
  validateTripParticipantsAndEligibility,
} from '../utils/motoSeguroMfLogic';
import { appendDeduplicatedTripAlert } from '../utils/txopelaSafetySystem';
import { loadPrivateIdentityDetails, lookupPublicMfCode } from './mfIdentityService';
export { loadPrivateIdentityDetails } from './mfIdentityService';

const TRIPS_COL = 'moto_seguro_trips';
const PINS_COL = 'moto_seguro_trip_pins';
const PASSENGER_PINS_COL = 'moto_seguro_passenger_pins';
const ROUNDS_COL = 'moto_seguro_rounds';
const RATINGS_COL = 'moto_seguro_ratings';
const SOS_COL = 'moto_seguro_sos';
const SMS_LOGS_COL = 'moto_seguro_sms_logs';
const FAMILY_LINKS_COL = 'moto_seguro_family_links';

function sanitizeId(raw: string): string {
  return (raw || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || 'unknown';
}

function stripUndefined<T extends object>(obj: T): Record<string, unknown> {
  const next: Record<string, unknown> = {};
  Object.entries(obj as Record<string, unknown>).forEach(([k, v]) => {
    if (v !== undefined) {
      next[k] = v;
    }
  });
  return next;
}

/**
 * Public-safe MF lookup for the Driver Workspace ("REGISTAR NOVA VIAGEM").
 * Reads ONLY `/mf_codes/{mfCode}` (zero residential address, zero trusted contact, zero private phone leak).
 */
export async function lookupPassengerByMfCodeForDriver(rawMfCode: string): Promise<{
  found: boolean;
  eligible: boolean;
  passenger: PassengerSafeOperationalSummary | null;
  errorMessage?: string;
}> {
  const pub = await lookupPublicMfCode(rawMfCode);
  if (!pub.found || !pub.userId || pub.accountStatus !== 'active') {
    return {
      found: false,
      eligible: false,
      passenger: null,
      errorMessage: MOTO_SEGURO_LOOKUP_ERROR_MESSAGE,
    };
  }

  return {
    found: true,
    eligible: true,
    passenger: buildPassengerOperationalSummaryForDriver({
      userId: pub.userId,
      mfCode: pub.mfCode,
      displayName: pub.displayName,
      maskedPhone: pub.maskedPhone,
      safetySharingAutoEnabled: pub.safetySharingAutoEnabled,
      accountStatus: pub.accountStatus,
    }),
  };
}

/**
 * Calls server-side SMS endpoint (`/api/moto-seguro-sms`) honestly without fake success.
 * If external SMS gateway is not configured on the server, logs `unavailable` cleanly.
 */
async function dispatchRealSmsAndLog(params: {
  tripId: string;
  tripCode: string;
  recipientRole: MotoSeguroSmsLogRecord['recipientRole'];
  ownerUid: string;
  message: string;
  targetPhoneE164?: string;
}): Promise<{ status: 'sent' | 'failed' | 'unavailable'; errorMessage?: string }> {
  const nowIso = new Date().toISOString();
  const logId = `sms_${sanitizeId(params.tripId)}_${sanitizeId(params.recipientRole)}`;
  let status: 'sent' | 'failed' | 'unavailable' = 'unavailable';
  let provider = 'unconfigured';
  let errorMessage = '';

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    if (!idToken) {
      status = 'failed';
      errorMessage = 'Utilizador não autenticado para envio de SMS.';
    } else {
      const resp = await fetch('/api/moto-seguro-sms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          tripId: params.tripId,
          tripCode: params.tripCode,
          recipientRole: params.recipientRole,
          message: params.message,
          ...(params.targetPhoneE164 ? { targetPhoneE164: params.targetPhoneE164 } : {}),
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as {
          sent?: boolean;
          status?: 'sent' | 'failed' | 'unavailable';
          provider?: string;
          errorMessage?: string;
        };
        status = data.sent ? 'sent' : data.status || 'unavailable';
        provider = data.provider || 'server';
        errorMessage = data.errorMessage || '';
      } else {
        status = 'failed';
        errorMessage = `Erro HTTP ${resp.status} ao contactar o serviço de SMS.`;
      }
    }
  } catch (err) {
    status = 'failed';
    errorMessage =
      err instanceof Error ? err.message : 'Falha temporária de ligação ao serviço SMS.';
  }

  try {
    const existingSnap = await getDoc(doc(db, SMS_LOGS_COL, logId));
    const prevAttempts = existingSnap.exists()
      ? Number((existingSnap.data() as Partial<MotoSeguroSmsLogRecord>).attemptCount || 0)
      : 0;
    const logPayload: MotoSeguroSmsLogRecord = {
      id: logId,
      tripId: params.tripId,
      tripCode: params.tripCode,
      recipientRole: params.recipientRole,
      ownerUid: params.ownerUid,
      status,
      provider,
      ...(errorMessage ? { errorMessage } : {}),
      attemptCount: prevAttempts + 1,
      createdAtIso: existingSnap.exists()
        ? String((existingSnap.data() as Partial<MotoSeguroSmsLogRecord>).createdAtIso || nowIso)
        : nowIso,
      updatedAtIso: nowIso,
    };
    await setDoc(doc(db, SMS_LOGS_COL, logId), stripUndefined(logPayload));
  } catch {
    // Non-blocking SMS audit write
  }

  return {
    status,
    ...(errorMessage ? { errorMessage } : {}),
  };
}

/**
 * Step 5: Driver registers a trip -> validates MF, creates atomic trip + salted PIN hash + passenger-only PIN display,
 * and dispatches SMS without ever exposing the PIN to the driver.
 */
export async function createMotoSeguroTripInDb(params: {
  driver: DriverPublicProjection;
  passenger: PassengerSafeOperationalSummary;
  origin: string;
  destination: string;
  scheduledDepartureDate?: string;
  scheduledDepartureTime: string;
  driverAutoShareEnabled?: boolean;
  existingActiveTrips: MotoSeguroTrip[];
  requiredCreditsPerTrip?: number;
  passengerCreditsBalance?: number;
}): Promise<{
  ok: boolean;
  trip?: MotoSeguroTrip;
  errorMessage?: string;
  requiresCreditTopUp?: boolean;
}> {
  const currentUid = auth.currentUser?.uid || params.driver.ownerId || '';
  const eligibility = validateTripParticipantsAndEligibility({
    driverUserId: currentUid,
    driverMfCode: params.driver.mfCode,
    driverVerification: params.driver.verification,
    passengerUserId: params.passenger.userId,
    passengerMfCode: params.passenger.mfCode,
    passengerAccountStatus: params.passenger.accountStatus,
    passengerCreditsBalance: params.passengerCreditsBalance,
    requiredCreditsPerTrip: params.requiredCreditsPerTrip,
    existingActiveTrips: params.existingActiveTrips,
  });

  if (!eligibility.eligible) {
    return {
      ok: false,
      errorMessage: eligibility.userMessage,
      requiresCreditTopUp: eligibility.requiresCreditTopUp,
    };
  }

  if (params.origin.trim().length < 2 || params.destination.trim().length < 2) {
    return {
      ok: false,
      errorMessage: 'Preencha o local de partida e o destino.',
    };
  }

  const draft = createMotoSeguroTripDraft({
    driver: { ...params.driver, ownerId: currentUid },
    passenger: params.passenger,
    origin: params.origin,
    destination: params.destination,
    scheduledDepartureDate: params.scheduledDepartureDate,
    scheduledDepartureTime: params.scheduledDepartureTime || 'Imediata',
    passengerAutoShareEnabled: params.passenger.safetySharingAutoEnabled,
    driverAutoShareEnabled: Boolean(params.driverAutoShareEnabled),
    creditsRequired: params.requiredCreditsPerTrip ?? 0,
  });

  const { passengerPinDisplay: _omitted, ...safePinHashRecord } = draft.pinSecret;

  const batch = writeBatch(db);
  batch.set(doc(db, TRIPS_COL, draft.trip.id), stripUndefined(draft.trip));
  batch.set(doc(db, PINS_COL, draft.trip.id), stripUndefined(safePinHashRecord));
  batch.set(doc(db, PASSENGER_PINS_COL, draft.trip.id), {
    id: draft.trip.id,
    tripId: draft.trip.id,
    tripCode: draft.trip.tripCode,
    passengerUserId: draft.trip.passengerUserId,
    pinCode: draft.plaintextPinForPassengerSmsOnly,
    expiresAtMs: draft.pinSecret.expiresAtMs,
  });

  await batch.commit();

  // Best-effort real SMS dispatch (does not block trip creation if external gateway is unconfigured/down)
  const smsOutcome = await dispatchRealSmsAndLog({
    tripId: draft.trip.id,
    tripCode: draft.trip.tripCode,
    recipientRole: 'PASSAGEIRO_PIN',
    ownerUid: currentUid,
    message: draft.smsMessage,
  });

  let finalTrip: MotoSeguroTrip = {
    ...draft.trip,
    pinSmsStatus: smsOutcome.status,
    ...(smsOutcome.errorMessage ? { pinSmsLastError: smsOutcome.errorMessage } : {}),
  };

  try {
    await updateDoc(doc(db, TRIPS_COL, draft.trip.id), {
      pinSmsStatus: smsOutcome.status,
      ...(smsOutcome.errorMessage ? { pinSmsLastError: smsOutcome.errorMessage } : {}),
    });
  } catch {
    // Non-blocking status update
  }

  // Selective auto-share ONLY for driver's own trusted contact if driver enabled it in profile
  if (params.driverAutoShareEnabled === true) {
    try {
      const shareRes = await toggleSharingConsentAndNotifyOwnTrustedContact({
        tripId: draft.trip.id,
        actorUid: currentUid,
        actorRole: 'MOTOCICLISTA',
        authorized: true,
      });
      if (shareRes.trip) {
        finalTrip = {
          ...finalTrip,
          driverSharingConsent: shareRes.trip.driverSharingConsent,
        };
      }
    } catch {
      // Non-blocking auto-share dispatch
    }
  }

  return {
    ok: true,
    trip: finalTrip,
  };
}

/**
 * Step 6 & 6.1: Server-side PIN Verification + Atomic Round (1 R) Issuance (`/api/moto-seguro-pin`).
 */
export async function confirmTripPinAndAwardRoundTx(params: {
  tripId: string;
  actorDriverUserId: string;
  enteredPin: string;
}): Promise<{
  ok: boolean;
  message: string;
  trip?: MotoSeguroTrip;
  roundAwarded?: MotoSeguroRoundEntry | null;
}> {
  const tripId = sanitizeId(params.tripId);
  const currentUid = auth.currentUser?.uid || '';
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';

  if (!idToken || currentUid !== params.actorDriverUserId) {
    return {
      ok: false,
      message: 'Sessão autenticada do motociclista obrigatória para validar o PIN no servidor.',
    };
  }

  try {
    const resp = await fetch('/api/moto-seguro-pin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        tripId,
        enteredPin: params.enteredPin,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      message?: string;
      trip?: MotoSeguroTrip;
      roundAwarded?: MotoSeguroRoundEntry | null;
    };

    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        message: data.message || `Falha na validação do PIN no servidor (HTTP ${resp.status}).`,
        trip: data.trip,
      };
    }

    return {
      ok: true,
      message: data.message || 'PIN confirmado com sucesso no servidor.',
      trip: data.trip,
      roundAwarded: data.roundAwarded ?? null,
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Não foi possível contactar o servidor para validar o PIN: ${err.message}`
          : 'Erro de rede ao validar o PIN no servidor.',
    };
  }
}

export async function resendTripPinInDb(params: {
  tripId: string;
  actorDriverUserId: string;
}): Promise<{ ok: boolean; message: string; trip?: MotoSeguroTrip }> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  const pinRef = doc(db, PINS_COL, tripId);
  const passPinRef = doc(db, PASSENGER_PINS_COL, tripId);

  let nextResult: {
    ok: boolean;
    message: string;
    trip?: MotoSeguroTrip;
    smsMessage?: string;
  } = {
    ok: false,
    message: 'Não foi possível reenviar o PIN.',
  };

  await runTransaction(db, async (tx) => {
    const [tripSnap, pinSnap] = await Promise.all([tx.get(tripRef), tx.get(pinRef)]);
    if (!tripSnap.exists() || !pinSnap.exists()) {
      nextResult = { ok: false, message: 'Viagem não encontrada.' };
      return;
    }
    const trip = tripSnap.data() as MotoSeguroTrip;
    if (trip.driverUserId !== params.actorDriverUserId) {
      nextResult = { ok: false, message: 'Não autorizado para reenviar o PIN desta viagem.' };
      return;
    }
    const pinSecret = pinSnap.data() as MotoSeguroTripPinSecretRecord;
    const regen = regenerateTripPinSecret({ trip, pinSecret });
    if (!regen.ok) {
      nextResult = { ok: false, message: regen.message };
      return;
    }

    const { passengerPinDisplay: _omitted, ...safePin } = regen.pinSecret;
    tx.update(pinRef, stripUndefined(safePin));
    tx.set(passPinRef, {
      id: trip.id,
      tripId: trip.id,
      tripCode: trip.tripCode,
      passengerUserId: trip.passengerUserId,
      pinCode: regen.plaintextPinForPassengerSmsOnly || '',
      expiresAtMs: regen.pinSecret.expiresAtMs,
    });
    tx.update(tripRef, stripUndefined(regen.trip));

    nextResult = {
      ok: true,
      message: regen.message,
      trip: regen.trip,
      smsMessage: regen.smsMessage,
    };
  });

  if (nextResult.ok && nextResult.trip && nextResult.smsMessage) {
    const smsRes = await dispatchRealSmsAndLog({
      tripId: nextResult.trip.id,
      tripCode: nextResult.trip.tripCode,
      recipientRole: 'PASSAGEIRO_PIN',
      ownerUid: params.actorDriverUserId,
      message: nextResult.smsMessage,
    });
    await updateDoc(tripRef, { pinSmsStatus: smsRes.status });
    nextResult.trip = { ...nextResult.trip, pinSmsStatus: smsRes.status };
  }

  return nextResult;
}

export async function confirmPassengerVisualIdentityInDb(params: {
  tripId: string;
  passengerUid: string;
  confirmed: boolean;
}): Promise<void> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tripRef);
    if (!snap.exists()) throw new Error('Viagem não encontrada.');
    const trip = snap.data() as MotoSeguroTrip;
    if (trip.passengerUserId !== params.passengerUid) {
      throw new Error('Apenas o passageiro titular pode confirmar a identidade do motociclista.');
    }
    tx.update(tripRef, {
      passengerVisualConfirmed: params.confirmed,
      passengerVisualConfirmedAtIso: params.confirmed ? nowIso : null,
      updatedAtMs: nowMs,
      updatedAtIso: nowIso,
    });
  });
}

export async function toggleSharingConsentAndNotifyOwnTrustedContact(params: {
  tripId: string;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  authorized: boolean;
}): Promise<{ ok: boolean; message: string; trip?: MotoSeguroTrip }> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);

  let updatedTrip: MotoSeguroTrip | undefined;
  let errorMsg = '';

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tripRef);
    if (!snap.exists()) {
      errorMsg = 'Viagem não encontrada.';
      return;
    }
    const trip = snap.data() as MotoSeguroTrip;
    const res = updateParticipantSharingConsent({
      trip,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      authorized: params.authorized,
    });
    if (!res.ok) {
      errorMsg = res.message;
      return;
    }
    tx.update(tripRef, stripUndefined(res.trip));
    updatedTrip = res.trip;
  });

  if (!updatedTrip) {
    return { ok: false, message: errorMsg || 'Não foi possível actualizar a autorização.' };
  }

  // If the titular authorized sharing and the trip is already confirmed/started, read ONLY their own private trusted contact
  if (params.authorized) {
    const privateDetails = await loadPrivateIdentityDetails(params.actorUid);
    const trustedPhone = privateDetails?.trustedContact?.phoneE164 || '';
    const recipientRole =
      params.actorRole === 'PASSAGEIRO'
        ? 'CONTACTO_CONFIANCA_PASSAGEIRO'
        : 'CONTACTO_CONFIANCA_MOTOCICLISTA';
    const consentField =
      params.actorRole === 'PASSAGEIRO'
        ? 'passengerSharingConsent'
        : 'driverSharingConsent';

    if (!trustedPhone) {
      await updateDoc(tripRef, {
        [`${consentField}.dispatchStatus`]: 'skipped_no_contact',
        [`${consentField}.lastError`]:
          'Nenhum contacto de confiança configurado no Cadastro Geral.',
      });
    } else {
      const msg = buildSafetyTrustedContactSmsMessage({
        passengerMfCode: updatedTrip.passengerMfCode,
        driverMfCode: updatedTrip.driverMfCode,
        origin: updatedTrip.origin,
        destination: updatedTrip.destination,
        plateNumber: updatedTrip.driverPlateNumber,
        tripCode: updatedTrip.tripCode,
        startTimeLabel: updatedTrip.startedAtIso || updatedTrip.scheduledDepartureTime,
      });
      const smsRes = await dispatchRealSmsAndLog({
        tripId: updatedTrip.id,
        tripCode: updatedTrip.tripCode,
        recipientRole,
        ownerUid: params.actorUid,
        message: msg,
        targetPhoneE164: trustedPhone,
      });
      await updateDoc(tripRef, {
        [`${consentField}.dispatchStatus`]: smsRes.status,
        [`${consentField}.dispatchedAtIso`]:
          smsRes.status === 'sent' ? new Date().toISOString() : null,
        ...(smsRes.errorMessage
          ? { [`${consentField}.lastError`]: smsRes.errorMessage }
          : {}),
      });
    }
  }

  return {
    ok: true,
    message: params.authorized
      ? 'Autorização de partilha registada com data e hora.'
      : 'Autorização revogada.',
    trip: updatedTrip,
  };
}

export async function startMotoSeguroTripInDb(params: {
  tripId: string;
  actorDriverUserId: string;
  driverVisualConfirmed: boolean;
  helmetConfirmed: boolean;
  initialCoords?: MotoSeguroGpsReading | null;
  gpsEnabled?: boolean;
}): Promise<{ ok: boolean; message: string; trip?: MotoSeguroTrip }> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);

  let outcome: { ok: boolean; message: string; trip?: MotoSeguroTrip } = {
    ok: false,
    message: 'Não foi possível iniciar a viagem.',
  };

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tripRef);
    if (!snap.exists()) {
      outcome = { ok: false, message: 'Viagem não encontrada.' };
      return;
    }
    const trip = snap.data() as MotoSeguroTrip;
    const startRes = startMotoSeguroTrip({
      trip,
      actorDriverUserId: params.actorDriverUserId,
      driverVisualConfirmed: params.driverVisualConfirmed,
      helmetConfirmed: params.helmetConfirmed,
      initialCoords: params.initialCoords,
      gpsEnabled: params.gpsEnabled,
    });
    if (!startRes.ok) {
      outcome = { ok: false, message: startRes.message };
      return;
    }
    tx.update(tripRef, stripUndefined(startRes.trip));
    outcome = {
      ok: true,
      message: startRes.message,
      trip: startRes.trip,
    };
  });

  return outcome;
}

async function syncActiveFamilyLinkSnapshot(trip: MotoSeguroTrip): Promise<void> {
  const linkMeta = trip.familyTrackingLink;
  if (!linkMeta || !linkMeta.linkId || linkMeta.status !== 'active') return;
  if (!/^[a-f0-9]{64}$/.test(linkMeta.linkId)) return;

  try {
    const gpsEval = evaluateMotoSeguroGpsState(trip);
    const nowMs = Date.now();
    const isTerminal =
      trip.state === 'Viagem concluída' || trip.state === 'Viagem cancelada';
    const retentionCapMs = nowMs + 15 * 60 * 1000;
    const nextExpiresAtMs = isTerminal
      ? Math.min(linkMeta.expiresAtMs || retentionCapMs, retentionCapMs)
      : linkMeta.expiresAtMs;

    await updateDoc(doc(db, FAMILY_LINKS_COL, linkMeta.linkId), {
      state: trip.state,
      gpsStatus: gpsEval.statusLabel,
      lastKnownGps: trip.lastGpsCoords || null,
      startedAtIso: trip.startedAtIso || null,
      completedAtIso: trip.completedAtIso || null,
      alerts: Array.isArray(trip.alerts)
        ? trip.alerts.map((a) => ({
            id: a.id,
            type: a.type,
            severity: a.severity,
            title: a.title,
            createdAtIso: a.createdAtIso,
            resolved: a.resolved,
          }))
        : [],
      expiresAtMs: nextExpiresAtMs,
      updatedAtMs: nowMs,
    });
  } catch {
    // Non-blocking family portal snapshot sync
  }
}

export async function pushTripGpsUpdateInDb(params: {
  tripId: string;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  source?: MotoSeguroGpsSource;
  batteryLevelPct?: number | null;
}): Promise<{ ok: boolean; message: string; trip?: MotoSeguroTrip }> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  let resMsg = '';
  let ok = false;
  let updatedTrip: MotoSeguroTrip | undefined;

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tripRef);
    if (!snap.exists()) {
      resMsg = 'Viagem não encontrada.';
      return;
    }
    const trip = snap.data() as MotoSeguroTrip;
    const upd = recordActiveTripGpsReading({
      trip,
      lat: params.lat,
      lng: params.lng,
      accuracyMeters: params.accuracyMeters,
      source: params.source,
      batteryLevelPct: params.batteryLevelPct,
    });
    if (!upd.ok) {
      resMsg = upd.message;
      return;
    }
    tx.update(tripRef, stripUndefined({
      gpsEnabled: true,
      gpsWatchStatus: upd.trip.gpsWatchStatus,
      lastGpsErrorCode: null,
      lastBatteryPct: upd.trip.lastBatteryPct,
      initialGpsCoords: upd.trip.initialGpsCoords,
      lastGpsCoords: upd.trip.lastGpsCoords,
      lastGpsUpdatedAtMs: upd.trip.lastGpsUpdatedAtMs,
      alerts: upd.trip.alerts,
      updatedAtMs: upd.trip.updatedAtMs,
      updatedAtIso: upd.trip.updatedAtIso,
    }));
    ok = true;
    resMsg = upd.message;
    updatedTrip = upd.trip;
  });

  if (ok && updatedTrip) {
    await syncActiveFamilyLinkSnapshot(updatedTrip);
  }

  return { ok, message: resMsg, trip: updatedTrip };
}

export async function updateTripGpsWatchStatusInDb(params: {
  tripId: string;
  status: MotoSeguroGpsWatchStatus;
  errorCode?: string | null;
  batteryLevelPct?: number | null;
  passengerGpsBackupConsent?: MotoSeguroPassengerGpsBackupConsent;
}): Promise<{ ok: boolean; message: string }> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let updatedTrip: MotoSeguroTrip | undefined;

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tripRef);
      if (!snap.exists()) return;
      const trip = snap.data() as MotoSeguroTrip;
      let alerts: MotoSeguroTripAlert[] = Array.isArray(trip.alerts) ? [...trip.alerts] : [];

      if (
        params.status === 'permission_denied' ||
        params.status === 'signal_lost' ||
        params.status === 'unavailable' ||
        params.status === 'stale'
      ) {
        alerts = appendDeduplicatedTripAlert(alerts, {
          id: `alert_gps_${trip.id}_${params.status}`,
          dedupKey: `gps_issue_${trip.id}_${params.status}`,
          type: 'GPS_SEM_ACTUALIZACAO',
          severity: 'warning',
          title:
            params.status === 'permission_denied'
              ? 'Permissão GPS recusada no dispositivo'
              : params.status === 'signal_lost'
                ? 'Sinal GPS perdido durante a viagem'
                : 'Localização GPS sem actualização recente',
          description:
            trip.lastGpsCoords
              ? `Última localização real registada às ${new Date(
                  trip.lastGpsCoords.recordedAtMs
                ).toLocaleTimeString('pt-MZ')}.`
              : 'Nenhuma coordenada real disponível até ao momento.',
          createdAtMs: nowMs,
          createdAtIso: nowIso,
          requiresUserConfirmation: false,
          resolved: false,
        });
      }

      if (typeof params.batteryLevelPct === 'number' && params.batteryLevelPct <= 15) {
        alerts = appendDeduplicatedTripAlert(alerts, {
          id: `alert_bat_${trip.id}`,
          dedupKey: `bat_low_${trip.id}`,
          type: 'BATERIA_FRACA',
          severity: 'warning',
          title: 'Bateria fraca detectada no dispositivo',
          description: `Bateria real em ${Math.round(params.batteryLevelPct)}%.`,
          createdAtMs: nowMs,
          createdAtIso: nowIso,
          requiresUserConfirmation: false,
          resolved: false,
        });
      }

      const patch = stripUndefined({
        gpsWatchStatus: params.status,
        lastGpsErrorCode: params.errorCode ?? null,
        ...(typeof params.batteryLevelPct === 'number'
          ? { lastBatteryPct: Math.round(params.batteryLevelPct) }
          : {}),
        ...(params.passengerGpsBackupConsent
          ? { passengerGpsBackupConsent: params.passengerGpsBackupConsent }
          : {}),
        alerts,
        updatedAtMs: nowMs,
        updatedAtIso: nowIso,
      });

      tx.update(tripRef, patch);
      updatedTrip = {
        ...trip,
        gpsWatchStatus: params.status,
        alerts,
        updatedAtMs: nowMs,
        updatedAtIso: nowIso,
      };
    });

    if (updatedTrip) {
      await syncActiveFamilyLinkSnapshot(updatedTrip);
    }
    return { ok: true, message: 'Estado GPS actualizado.' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Erro ao actualizar estado GPS.',
    };
  }
}

export async function confirmTripRouteDeviationSafeInDb(params: {
  tripId: string;
  alertId: string;
  confirmedSafe: boolean;
}): Promise<{ ok: boolean }> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tripRef);
      if (!snap.exists()) return;
      const trip = snap.data() as MotoSeguroTrip;
      const alerts = (trip.alerts || []).map((a) =>
        a.id === params.alertId
          ? { ...a, userConfirmedSafe: params.confirmedSafe, resolved: params.confirmedSafe }
          : a
      );
      tx.update(tripRef, {
        alerts,
        updatedAtMs: Date.now(),
        updatedAtIso: new Date().toISOString(),
      });
    });
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

export interface QueuedOfflineSosRecord {
  tripId: string;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  reason: string;
  createdAtIso: string;
}

const OFFLINE_SOS_IDB_NAME = 'mozfacil_moto_seguro_offline_sos';
const OFFLINE_SOS_IDB_STORE = 'pending_sos';
let offlineSosMemoryQueue: QueuedOfflineSosRecord[] = [];

function openOfflineSosDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(OFFLINE_SOS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(OFFLINE_SOS_IDB_STORE)) {
          idb.createObjectStore(OFFLINE_SOS_IDB_STORE, { keyPath: 'tripId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readOfflineSosQueueFromDb(): Promise<QueuedOfflineSosRecord[]> {
  const idb = await openOfflineSosDb();
  if (!idb) return [...offlineSosMemoryQueue];
  return new Promise((resolve) => {
    try {
      const tx = idb.transaction(OFFLINE_SOS_IDB_STORE, 'readonly');
      const store = tx.objectStore(OFFLINE_SOS_IDB_STORE);
      const getReq = store.getAll();
      getReq.onsuccess = () => {
        const list = Array.isArray(getReq.result)
          ? (getReq.result as QueuedOfflineSosRecord[])
          : [];
        offlineSosMemoryQueue = list;
        idb.close();
        resolve(list);
      };
      getReq.onerror = () => {
        idb.close();
        resolve([...offlineSosMemoryQueue]);
      };
    } catch {
      resolve([...offlineSosMemoryQueue]);
    }
  });
}

async function persistOfflineSosQueueToDb(list: QueuedOfflineSosRecord[]): Promise<void> {
  offlineSosMemoryQueue = [...list];
  const idb = await openOfflineSosDb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(OFFLINE_SOS_IDB_STORE, 'readwrite');
      const store = tx.objectStore(OFFLINE_SOS_IDB_STORE);
      store.clear();
      list.forEach((item) => store.put(item));
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      resolve();
    }
  });
}

export function recordOfflineSosToQueue(record: QueuedOfflineSosRecord): void {
  offlineSosMemoryQueue = offlineSosMemoryQueue.filter(
    (item) => !(item.tripId === record.tripId && item.actorUid === record.actorUid)
  );
  offlineSosMemoryQueue.push(record);
  void persistOfflineSosQueueToDb(offlineSosMemoryQueue);
}

export function getQueuedOfflineSosCount(): number {
  return offlineSosMemoryQueue.length;
}

export async function flushQueuedSosToDb(): Promise<{ flushed: number; remaining: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: offlineSosMemoryQueue.length };
  }
  try {
    const stored = await readOfflineSosQueueFromDb();
    const list = stored.length > 0 ? stored : offlineSosMemoryQueue;
    if (!Array.isArray(list) || list.length === 0) {
      return { flushed: 0, remaining: 0 };
    }

    const remaining: QueuedOfflineSosRecord[] = [];
    let flushed = 0;
    for (const item of list) {
      try {
        const res = await triggerSosInDb({
          tripId: item.tripId,
          actorUid: item.actorUid,
          actorRole: item.actorRole,
          reason: item.reason,
        });
        if (res.ok) {
          flushed += 1;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }
    await persistOfflineSosQueueToDb(remaining);
    return { flushed, remaining: remaining.length };
  } catch {
    return { flushed: 0, remaining: offlineSosMemoryQueue.length };
  }
}

export async function triggerSosInDb(params: {
  tripId: string;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  reason: string;
}): Promise<{ ok: boolean; message: string; incident?: MotoSeguroSosIncident; queuedOffline?: boolean }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    recordOfflineSosToQueue({
      tripId: params.tripId,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      reason: params.reason,
      createdAtIso: new Date().toISOString(),
    });
    return {
      ok: false,
      queuedOffline: true,
      message:
        'Sem ligação à internet. O alerta SOS ainda não foi enviado — ficou guardado localmente e será transmitido ao servidor assim que a rede regressar.',
    };
  }

  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  let outcome: { ok: boolean; message: string; incident?: MotoSeguroSosIncident; trip?: MotoSeguroTrip } = {
    ok: false,
    message: 'Não foi possível registar o SOS.',
  };

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(tripRef);
      if (!snap.exists()) {
        outcome = { ok: false, message: 'Viagem não encontrada.' };
        return;
      }
      const trip = snap.data() as MotoSeguroTrip;
      const res = buildSosOccurrence({
        trip,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        reason: params.reason,
      });
      if (!res.ok || !res.incident) {
        outcome = { ok: false, message: res.message };
        return;
      }
      tx.update(tripRef, stripUndefined(res.trip));
      tx.set(doc(db, SOS_COL, res.incident.id), stripUndefined(res.incident));
      outcome = { ok: true, message: res.message, incident: res.incident, trip: res.trip };
    });

    if (outcome.ok && outcome.trip) {
      await syncActiveFamilyLinkSnapshot(outcome.trip);
    }

    return {
      ok: outcome.ok,
      message: outcome.message,
      incident: outcome.incident,
    };
  } catch (err) {
    recordOfflineSosToQueue({
      tripId: params.tripId,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      reason: params.reason,
      createdAtIso: new Date().toISOString(),
    });
    return {
      ok: false,
      queuedOffline: true,
      message:
        err instanceof Error
          ? `Falha ao transmitir SOS (${err.message}). Guardado localmente para reenvio automático.`
          : 'Falha de rede ao transmitir SOS. Guardado localmente para reenvio automático.',
    };
  }
}

export async function cancelSosAlertInDb(params: {
  tripId: string;
  incidentId: string;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  cancelReason: string;
}): Promise<{ ok: boolean; message: string }> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  const sosRef = doc(db, SOS_COL, sanitizeId(params.incidentId));
  let outcome: { ok: boolean; message: string; trip?: MotoSeguroTrip } = {
    ok: false,
    message: 'Não foi possível cancelar o alerta.',
  };

  await runTransaction(db, async (tx) => {
    const [tripSnap, sosSnap] = await Promise.all([tx.get(tripRef), tx.get(sosRef)]);
    if (!tripSnap.exists() || !sosSnap.exists()) {
      outcome = { ok: false, message: 'Ocorrência não encontrada.' };
      return;
    }
    const trip = tripSnap.data() as MotoSeguroTrip;
    const incident = sosSnap.data() as MotoSeguroSosIncident;
    const res = cancelAccidentalSosAlert({
      trip,
      incident,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      cancelReason: params.cancelReason,
    });
    if (!res.ok) {
      outcome = { ok: false, message: res.message };
      return;
    }
    tx.update(tripRef, stripUndefined(res.trip));
    tx.update(sosRef, stripUndefined(res.incident));
    outcome = { ok: true, message: res.message, trip: res.trip };
  });

  if (outcome.ok && outcome.trip) {
    await syncActiveFamilyLinkSnapshot(outcome.trip);
  }

  return { ok: outcome.ok, message: outcome.message };
}

export async function completeTripInDb(params: {
  tripId: string;
  mode:
    | 'driver_requests_completion'
    | 'passenger_confirms'
    | 'alternative_controlled_closure';
  actorUid: string;
  actorRole: MotoSeguroParticipantRole | 'ADMIN';
  finalCoords?: MotoSeguroGpsReading | null;
  alternativeClosureReason?: string;
}): Promise<{ ok: boolean; message: string; trip?: MotoSeguroTrip }> {
  const tripRef = doc(db, TRIPS_COL, sanitizeId(params.tripId));
  let outcome: { ok: boolean; message: string; trip?: MotoSeguroTrip } = {
    ok: false,
    message: 'Não foi possível encerrar a viagem.',
  };

  await runTransaction(db, async (tx) => {
    const snap = await tx.get(tripRef);
    if (!snap.exists()) {
      outcome = { ok: false, message: 'Viagem não encontrada.' };
      return;
    }
    const trip = snap.data() as MotoSeguroTrip;
    const res = completeMotoSeguroTripState({
      trip,
      mode: params.mode,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      finalCoords: params.finalCoords,
      alternativeClosureReason: params.alternativeClosureReason,
    });
    if (!res.ok) {
      outcome = { ok: false, message: res.message };
      return;
    }
    tx.update(tripRef, stripUndefined(res.trip));
    outcome = { ok: true, message: res.message, trip: res.trip };
  });

  if (outcome.ok && outcome.trip) {
    await syncActiveFamilyLinkSnapshot(outcome.trip);
  }

  return outcome;
}

export async function cancelTripInDb(params: {
  tripId: string;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole | 'ADMIN';
  reason: string;
}): Promise<{ ok: boolean; message: string }> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  const pinRef = doc(db, PINS_COL, tripId);
  let outcome: { ok: boolean; message: string; trip?: MotoSeguroTrip } = {
    ok: false,
    message: 'Não foi possível cancelar a viagem.',
  };

  await runTransaction(db, async (tx) => {
    const [tripSnap, pinSnap] = await Promise.all([tx.get(tripRef), tx.get(pinRef)]);
    if (!tripSnap.exists()) {
      outcome = { ok: false, message: 'Viagem não encontrada.' };
      return;
    }
    const trip = tripSnap.data() as MotoSeguroTrip;
    const pinSecret = pinSnap.exists()
      ? (pinSnap.data() as MotoSeguroTripPinSecretRecord)
      : null;

    const revRef = doc(db, ROUNDS_COL, `rev_${tripId}`);
    const revSnap = await tx.get(revRef);

    const res = cancelMotoSeguroTripState({
      trip,
      pinSecret,
      actorUid: params.actorUid,
      actorRole: params.actorRole,
      reason: params.reason,
    });
    if (!res.ok) {
      outcome = { ok: false, message: res.message };
      return;
    }

    tx.update(tripRef, stripUndefined(res.trip));
    if (res.pinSecret && pinSnap.exists()) {
      tx.update(pinRef, {
        invalidated: true,
        updatedAtMs: res.pinSecret.updatedAtMs,
      });
    }
    if (res.roundReversalEntry && !revSnap.exists()) {
      tx.set(revRef, stripUndefined(res.roundReversalEntry));
    }
    outcome = { ok: true, message: res.message, trip: res.trip };
  });

  if (outcome.ok && outcome.trip) {
    await syncActiveFamilyLinkSnapshot(outcome.trip);
  }

  return { ok: outcome.ok, message: outcome.message };
}

export async function requestServerFamilyTrackingLink(tripId: string): Promise<{
  ok: boolean;
  linkId?: string;
  trackingUrl?: string;
  expiresAtMs?: number;
  error?: string;
}> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!idToken) {
    return { ok: false, error: 'Autenticação obrigatória para gerar link familiar.' };
  }
  try {
    const resp = await fetch('/api/moto-seguro-family-tracking', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        action: 'generate',
        tripId: sanitizeId(tripId),
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      linkId?: string;
      trackingUrl?: string;
      expiresAtMs?: number;
      error?: string;
    };
    if (!resp.ok || !data.ok || !data.trackingUrl) {
      return { ok: false, error: data.error || 'Não foi possível gerar o link familiar.' };
    }
    const absoluteUrl =
      typeof window !== 'undefined' && data.trackingUrl.startsWith('/')
        ? `${window.location.origin}${data.trackingUrl}`
        : data.trackingUrl;
    return {
      ok: true,
      linkId: data.linkId,
      trackingUrl: absoluteUrl,
      expiresAtMs: data.expiresAtMs,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao contactar o servidor.',
    };
  }
}

export async function revokeServerFamilyTrackingLink(
  tripId: string,
  linkId?: string,
  reason = 'Revogado pelo titular da viagem'
): Promise<{ ok: boolean; error?: string }> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!idToken) {
    return { ok: false, error: 'Autenticação obrigatória para revogar link.' };
  }
  try {
    const resp = await fetch('/api/moto-seguro-family-tracking', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        action: 'revoke',
        tripId: sanitizeId(tripId),
        ...(linkId ? { linkId } : {}),
        reason,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    return resp.ok && data.ok
      ? { ok: true }
      : { ok: false, error: data.error || 'Não foi possível revogar o link familiar.' };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro de rede ao revogar acesso.',
    };
  }
}

export async function fetchFamilyTrackingPortalView(
  token: string,
  tripId?: string
): Promise<{
  authorized: boolean;
  readOnlyView?: MotoSeguroFamilyPortalView;
  error?: string;
  errorCode?: string;
}> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    return { authorized: false, error: 'Token em falta.' };
  }
  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';
    const qs = new URLSearchParams({ token: cleanToken });
    if (tripId) qs.set('tripId', tripId);

    const resp = await fetch(`/api/moto-seguro-family-tracking?${qs.toString()}`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
      },
    });
    const data = (await resp.json().catch(() => ({}))) as {
      authorized?: boolean;
      readOnlyView?: MotoSeguroFamilyPortalView;
      error?: string;
      errorCode?: string;
    };
    if (!resp.ok || !data.authorized || !data.readOnlyView) {
      return {
        authorized: false,
        error: data.error || 'Link de acompanhamento inválido, expirado ou revogado.',
        errorCode: data.errorCode,
      };
    }
    return {
      authorized: true,
      readOnlyView: data.readOnlyView,
    };
  } catch {
    return {
      authorized: false,
      error: 'Sem ligação ao servidor para validar o acompanhamento da viagem.',
    };
  }
}

export async function submitStarRatingInDb(params: {
  trip: MotoSeguroTrip;
  raterUid: string;
  raterRole: MotoSeguroParticipantRole;
  stars: number;
  comment?: string;
}): Promise<{ ok: boolean; message: string; rating?: MotoSeguroStarRating }> {
  const tripRatingsSnap = await getDocs(
    query(collection(db, RATINGS_COL), where('tripId', '==', params.trip.id), limit(5))
  );
  const existingRatings: MotoSeguroStarRating[] = [];
  tripRatingsSnap.forEach((d) => existingRatings.push(d.data() as MotoSeguroStarRating));

  const validation = validateAndCreateStarRating({
    trip: params.trip,
    raterUid: params.raterUid,
    raterRole: params.raterRole,
    stars: params.stars,
    comment: params.comment,
    existingRatingsForTrip: existingRatings,
  });

  if (!validation.ok || !validation.rating) {
    return { ok: false, message: validation.message };
  }

  await setDoc(doc(db, RATINGS_COL, validation.rating.id), stripUndefined(validation.rating));
  return { ok: true, message: validation.message, rating: validation.rating };
}

export async function reportAbusiveStarRatingInDb(params: {
  ratingId: string;
  reporterUid: string;
  reason: string;
}): Promise<{ ok: boolean; message: string }> {
  if (!params.reason || params.reason.trim().length < 5) {
    return { ok: false, message: 'Descreva o motivo da denúncia (mínimo 5 caracteres).' };
  }
  await updateDoc(doc(db, RATINGS_COL, sanitizeId(params.ratingId)), {
    moderationStatus: 'reported_under_review',
    reportReason: params.reason.trim().slice(0, 300),
    reportedByUid: params.reporterUid,
  });
  return {
    ok: true,
    message: 'Avaliação reportada para revisão pela equipa de moderação do MOZFÁCIL.',
  };
}

/**
 * Safely links an authenticated driver's existing Moto Táxi profile to their central Código MF
 * without altering historical trips or duplicating general identity.
 */
export async function linkLegacyProviderMfCodeInDb(params: {
  providerId: string;
  driverUserId: string;
  mfCode: string;
}): Promise<void> {
  if (!params.providerId || !params.driverUserId || !params.mfCode) return;
  const ref = doc(db, 'txopela_providers', sanitizeId(params.providerId));
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const data = snap.data() as { ownerId?: string; mfCode?: string };
  if (data.mfCode === params.mfCode) return;
  if (data.ownerId && data.ownerId !== params.driverUserId) return;
  await updateDoc(ref, {
    ownerId: params.driverUserId,
    mfCode: params.mfCode.toUpperCase(),
  });
}

// ============================================================================
// REAL-TIME LISTENERS
// ============================================================================

export function subscribeTripsForParticipant(
  uid: string,
  onData: (trips: MotoSeguroTrip[]) => void
): () => void {
  if (!uid) {
    onData([]);
    return () => {};
  }

  let driverTrips: MotoSeguroTrip[] = [];
  let passengerTrips: MotoSeguroTrip[] = [];

  const emitMerged = () => {
    const map = new Map<string, MotoSeguroTrip>();
    driverTrips.forEach((t) => map.set(t.id, t));
    passengerTrips.forEach((t) => map.set(t.id, t));
    const list = Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
    onData(list);
  };

  const unsubDriver = onSnapshot(
    query(collection(db, TRIPS_COL), where('driverUserId', '==', uid), limit(60)),
    (snap) => {
      driverTrips = snap.docs.map((d) => d.data() as MotoSeguroTrip);
      emitMerged();
    },
    () => {}
  );

  const unsubPassenger = onSnapshot(
    query(collection(db, TRIPS_COL), where('passengerUserId', '==', uid), limit(60)),
    (snap) => {
      passengerTrips = snap.docs.map((d) => d.data() as MotoSeguroTrip);
      emitMerged();
    },
    () => {}
  );

  return () => {
    unsubDriver();
    unsubPassenger();
  };
}

export function subscribeDriverRounds(
  driverUserId: string,
  onData: (entries: MotoSeguroRoundEntry[]) => void
): () => void {
  if (!driverUserId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, ROUNDS_COL), where('driverUserId', '==', driverUserId), limit(150)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MotoSeguroRoundEntry)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    () => {}
  );
}

export function subscribePassengerPinForTrip(
  tripId: string,
  passengerUid: string,
  onData: (pinCode: string | null) => void
): () => void {
  if (!tripId || !passengerUid) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, PASSENGER_PINS_COL, sanitizeId(tripId)),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as { passengerUserId?: string; pinCode?: string };
      if (data.passengerUserId === passengerUid && data.pinCode) {
        onData(data.pinCode);
      } else {
        onData(null);
      }
    },
    () => onData(null)
  );
}

export function subscribePublicDriverStarRatings(
  onData: (ratings: MotoSeguroStarRating[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, RATINGS_COL), where('targetRole', '==', 'MOTOCICLISTA'), limit(200)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MotoSeguroStarRating)
        .filter((r) => r.moderationStatus !== 'removed_by_admin')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    () => {}
  );
}

export function subscribeParticipantStarRatings(
  uid: string,
  onData: (ratings: MotoSeguroStarRating[]) => void
): () => void {
  if (!uid) {
    onData([]);
    return () => {};
  }
  let asRater: MotoSeguroStarRating[] = [];
  let asTarget: MotoSeguroStarRating[] = [];

  const emit = () => {
    const map = new Map<string, MotoSeguroStarRating>();
    asRater.forEach((r) => map.set(r.id, r));
    asTarget.forEach((r) => map.set(r.id, r));
    onData(Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs));
  };

  const u1 = onSnapshot(
    query(collection(db, RATINGS_COL), where('raterUid', '==', uid), limit(100)),
    (s) => {
      asRater = s.docs.map((d) => d.data() as MotoSeguroStarRating);
      emit();
    },
    () => {}
  );
  const u2 = onSnapshot(
    query(collection(db, RATINGS_COL), where('targetUid', '==', uid), limit(100)),
    (s) => {
      asTarget = s.docs.map((d) => d.data() as MotoSeguroStarRating);
      emit();
    },
    () => {}
  );
  return () => {
    u1();
    u2();
  };
}

export function subscribeTripSosIncidents(
  uid: string,
  onData: (incidents: MotoSeguroSosIncident[]) => void
): () => void {
  if (!uid) {
    onData([]);
    return () => {};
  }
  let dList: MotoSeguroSosIncident[] = [];
  let pList: MotoSeguroSosIncident[] = [];
  const emit = () => {
    const map = new Map<string, MotoSeguroSosIncident>();
    dList.forEach((i) => map.set(i.id, i));
    pList.forEach((i) => map.set(i.id, i));
    onData(Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs));
  };
  const u1 = onSnapshot(
    query(collection(db, SOS_COL), where('driverUserId', '==', uid), limit(50)),
    (s) => {
      dList = s.docs.map((d) => d.data() as MotoSeguroSosIncident);
      emit();
    },
    () => {}
  );
  const u2 = onSnapshot(
    query(collection(db, SOS_COL), where('passengerUserId', '==', uid), limit(50)),
    (s) => {
      pList = s.docs.map((d) => d.data() as MotoSeguroSosIncident);
      emit();
    },
    () => {}
  );
  return () => {
    u1();
    u2();
  };
}

export function subscribeAdminSecurityTrips(
  isAdminUser: boolean,
  onData: (trips: MotoSeguroTrip[]) => void
): () => void {
  if (!isAdminUser) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, TRIPS_COL), limit(100)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MotoSeguroTrip)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    () => onData([])
  );
}

export function subscribeAdminSosIncidents(
  isAdminUser: boolean,
  onData: (incidents: MotoSeguroSosIncident[]) => void
): () => void {
  if (!isAdminUser) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(collection(db, SOS_COL), limit(100)),
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as MotoSeguroSosIncident)
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    () => onData([])
  );
}

import {
  buildDriverShareAlertFromTrip,
  buildPassengerAlertFromTrip,
  buildDriverAlertFromTrip,
  buildTripLocationString,
  buildTimestampLabel,
} from '../utils/motoSeguroMfLogic';
import type { MfPrivateIdentityDetails } from '../types/mfIdentity';

export interface SafetyAlertDispatchResult {
  ok: boolean;
  channel: 'whatsapp' | 'native_share' | 'clipboard' | 'sms';
  message: string;
  error?: string;
}

/**
 * Gera link WhatsApp pré-preenchido. O utilizador deve confirmar o envio no WhatsApp.
 * Não declara envio automático.
 */
export function buildSafetyWhatsAppUrl(phoneE164: string, message: string): string {
  const cleanPhone = phoneE164.replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${cleanPhone}?text=${encoded}`;
}

/**
 * Tenta partilha nativa do dispositivo (Web Share API).
 * Retorna true se conseguiu partilhar, false se API não disponível ou utilizador cancelou.
 */
export async function tryNativeShare(message: string, title = 'Alerta de Segurança MOZFÁCIL'): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title, text: message });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Copia mensagem para a clipboard.
 */
export async function copyToClipboard(message: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(message);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Dispatch de alerta de segurança via SMS (usa endpoint server-side validado).
 * Valida: Firebase ID token (Admin SDK no server), participação na viagem, consentimento, destinatário.
 * NÃO confia em message/targetPhoneE164 do cliente — reconstrói mensagem no server.
 */
export async function dispatchSafetyAlertSms(params: {
  tripId: string;
  tripCode: string;
  actorUid: string;
  actorRole: 'PASSAGEIRO' | 'MOTOCICLISTA';
  alertType: 'driver_share' | 'passenger_alert' | 'driver_alert';
  recipientPhoneE164: string;
}): Promise<{ status: 'sent' | 'failed' | 'unavailable'; errorMessage?: string }> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!idToken) {
    return { status: 'failed', errorMessage: 'Utilizador não autenticado para envio de SMS.' };
  }

  try {
    const resp = await fetch('/api/moto-seguro-sms', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        tripId: params.tripId,
        tripCode: params.tripCode,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        alertType: params.alertType,
        targetPhoneE164: params.recipientPhoneE164,
      }),
    });

    if (resp.ok) {
      const data = (await resp.json()) as {
        sent?: boolean;
        status?: 'sent' | 'failed' | 'unavailable';
        provider?: string;
        errorMessage?: string;
      };
      return {
        status: data.sent ? 'sent' : data.status || 'unavailable',
        errorMessage: data.errorMessage,
      };
    } else {
      return { status: 'failed', errorMessage: `Erro HTTP ${resp.status} ao contactar o serviço de SMS.` };
    }
  } catch (err) {
    return {
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'Falha temporária de ligação ao serviço SMS.',
    };
  }
}

/**
 * Envia alerta "PARTILHAR MOTORISTA" (passageiro → contacto de confiança do passageiro).
 * Requer: consentimento do passageiro, contacto confirmado, viagem em estado adequado.
 */
export async function sendDriverShareAlert(params: {
  tripId: string;
  actorUid: string; // passageiro
  actorRole: 'PASSAGEIRO';
}): Promise<SafetyAlertDispatchResult> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  const tripSnap = await getDoc(tripRef);
  if (!tripSnap.exists()) {
    return { ok: false, channel: 'sms', message: '', error: 'Viagem não encontrada.' };
  }
  const trip = tripSnap.data() as MotoSeguroTrip;

  // Verificar consentimento do passageiro
  const consent = trip.passengerSharingConsent;
  if (!consent.authorized || consent.dispatchStatus !== 'sent') {
    return { ok: false, channel: 'sms', message: '', error: 'Partilha não autorizada ou contacto não confirmado.' };
  }

  // Carregar contacto de confiança do passageiro
  const privateDetails = await loadPrivateIdentityDetails(params.actorUid);
  const trustedContact = privateDetails?.trustedContact;
  if (!trustedContact || trustedContact.status !== 'confirmed' || !trustedContact.phoneE164) {
    return { ok: false, channel: 'sms', message: '', error: 'Pessoa de Confiança não configurada ou não confirmada.' };
  }

  // Construir mensagem
  const message = buildDriverShareAlertFromTrip(trip, privateDetails);

  // Enviar SMS
  const smsRes = await dispatchSafetyAlertSms({
    tripId: trip.id,
    tripCode: trip.tripCode,
    actorUid: params.actorUid,
    actorRole: 'PASSAGEIRO',
    alertType: 'driver_share',
    recipientPhoneE164: trustedContact.phoneE164,
  });

  // Atualizar log de dispatch
  await updateDoc(tripRef, {
    'passengerSharingConsent.lastDriverShareDispatch': {
      status: smsRes.status,
      dispatchedAtIso: smsRes.status === 'sent' ? new Date().toISOString() : null,
      recipientPhoneE164: trustedContact.phoneE164,
      errorMessage: smsRes.errorMessage,
    },
  });

  return {
    ok: smsRes.status === 'sent',
    channel: 'sms',
    message,
    error: smsRes.errorMessage,
  };
}

/**
 * Envia alerta "ALERTA DO PASSAGEIRO" (passageiro → contacto de confiança do passageiro).
 * Mesmo destinatário do driver_share, mas formato diferente (inclui origem/destino/código).
 */
export async function sendPassengerAlert(params: {
  tripId: string;
  actorUid: string; // passageiro
  actorRole: 'PASSAGEIRO';
}): Promise<SafetyAlertDispatchResult> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  const tripSnap = await getDoc(tripRef);
  if (!tripSnap.exists()) {
    return { ok: false, channel: 'sms', message: '', error: 'Viagem não encontrada.' };
  }
  const trip = tripSnap.data() as MotoSeguroTrip;

  const consent = trip.passengerSharingConsent;
  if (!consent.authorized || consent.dispatchStatus !== 'sent') {
    return { ok: false, channel: 'sms', message: '', error: 'Partilha não autorizada ou contacto não confirmado.' };
  }

  const privateDetails = await loadPrivateIdentityDetails(params.actorUid);
  const trustedContact = privateDetails?.trustedContact;
  if (!trustedContact || trustedContact.status !== 'confirmed' || !trustedContact.phoneE164) {
    return { ok: false, channel: 'sms', message: '', error: 'Pessoa de Confiança não configurada ou não confirmada.' };
  }

  const message = buildPassengerAlertFromTrip(trip, privateDetails);

  const smsRes = await dispatchSafetyAlertSms({
    tripId: trip.id,
    tripCode: trip.tripCode,
    actorUid: params.actorUid,
    actorRole: 'PASSAGEIRO',
    alertType: 'passenger_alert',
    recipientPhoneE164: trustedContact.phoneE164,
  });

  await updateDoc(tripRef, {
    'passengerSharingConsent.lastPassengerAlertDispatch': {
      status: smsRes.status,
      dispatchedAtIso: smsRes.status === 'sent' ? new Date().toISOString() : null,
      recipientPhoneE164: trustedContact.phoneE164,
      errorMessage: smsRes.errorMessage,
    },
  });

  return {
    ok: smsRes.status === 'sent',
    channel: 'sms',
    message,
    error: smsRes.errorMessage,
  };
}

/**
 * Envia alerta "ALERTA DO MOTORISTA" (motorista → contacto de confiança do motorista).
 * Inclui nome do passageiro e telefone se autorizado.
 */
export async function sendDriverAlert(params: {
  tripId: string;
  actorUid: string; // motorista
  actorRole: 'MOTOCICLISTA';
  includePassengerPhone: boolean; // consentimento explícito do passageiro
}): Promise<SafetyAlertDispatchResult> {
  const tripId = sanitizeId(params.tripId);
  const tripRef = doc(db, TRIPS_COL, tripId);
  const tripSnap = await getDoc(tripRef);
  if (!tripSnap.exists()) {
    return { ok: false, channel: 'sms', message: '', error: 'Viagem não encontrada.' };
  }
  const trip = tripSnap.data() as MotoSeguroTrip;

  const consent = trip.driverSharingConsent;
  if (!consent.authorized || consent.dispatchStatus !== 'sent') {
    return { ok: false, channel: 'sms', message: '', error: 'Partilha não autorizada ou contacto não confirmado.' };
  }

  const privateDetails = await loadPrivateIdentityDetails(params.actorUid);
  const trustedContact = privateDetails?.trustedContact;
  if (!trustedContact || trustedContact.status !== 'confirmed' || !trustedContact.phoneE164) {
    return { ok: false, channel: 'sms', message: '', error: 'Pessoa de Confiança não configurada ou não confirmada.' };
  }

  // Carregar detalhes privados do passageiro para telefone (se autorizado)
  const passengerPrivate = await loadPrivateIdentityDetails(trip.passengerUserId);

  const message = buildDriverAlertFromTrip(trip, passengerPrivate, params.includePassengerPhone);

  const smsRes = await dispatchSafetyAlertSms({
    tripId: trip.id,
    tripCode: trip.tripCode,
    actorUid: params.actorUid,
    actorRole: 'MOTOCICLISTA',
    alertType: 'driver_alert',
    recipientPhoneE164: trustedContact.phoneE164,
  });

  await updateDoc(tripRef, {
    'driverSharingConsent.lastDriverAlertDispatch': {
      status: smsRes.status,
      dispatchedAtIso: smsRes.status === 'sent' ? new Date().toISOString() : null,
      recipientPhoneE164: trustedContact.phoneE164,
      errorMessage: smsRes.errorMessage,
    },
  });

  return {
    ok: smsRes.status === 'sent',
    channel: 'sms',
    message,
    error: smsRes.errorMessage,
  };
}

/**
 * Função unificada para o passageiro partilhar o perfil do motorista (WhatsApp/Native/Clipboard).
 * Usada no TxopelaMotoTaxiModule e PassengerTripWorkspace.
 */
export function getDriverShareAlertMessage(trip: MotoSeguroTrip, driverPrivate: MfPrivateIdentityDetails | null): string {
  return buildDriverShareAlertFromTrip(trip, driverPrivate);
}

/**
 * Função unificada para o passageiro enviar alerta completo (WhatsApp/Native/Clipboard).
 * Requer detalhes privados do MOTORISTA (para o telefone).
 */
export function getPassengerAlertMessage(trip: MotoSeguroTrip, driverPrivate: MfPrivateIdentityDetails | null): string {
  return buildPassengerAlertFromTrip(trip, driverPrivate);
}

/**
 * Função unificada para o motorista enviar alerta (WhatsApp/Native/Clipboard).
 */
export function getDriverAlertMessage(trip: MotoSeguroTrip, passengerPrivate: MfPrivateIdentityDetails | null, includePassengerPhone: boolean): string {
  return buildDriverAlertFromTrip(trip, passengerPrivate, includePassengerPhone);
}

export async function fetchSmsLogsForTrip(
  tripId: string
): Promise<MotoSeguroSmsLogRecord[]> {
  try {
    const s = await getDocs(
      query(collection(db, SMS_LOGS_COL), where('tripId', '==', sanitizeId(tripId)), limit(10))
    );
    return s.docs.map((d) => d.data() as MotoSeguroSmsLogRecord);
  } catch {
    return [];
  }
}
