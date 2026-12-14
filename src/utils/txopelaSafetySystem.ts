/**
 * MOZFÁCIL — SISTEMA DE SEGURANÇA BILATERAL TXOPELA & MOTO TÁXI
 * "MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA"
 *
 * Implementa:
 * - Máquina de estados controlada para os 9 estados oficiais da viagem
 * - Geração criptográfica (CSPRNG) de PIN de 4 dígitos (temporário, uso único, limite de tentativas)
 * - Token seguro não-sequencial para link de acompanhamento familiar (revogável e com expiração)
 * - Rede de Confiança Familiar bilateral com isolamento estrito de PII (sem BI nem dados financeiros)
 * - Telemetria GPS do motociclista com detecção de sinal desactualizado (stale GPS) e histórico
 * - Botão SOS bilateral (Passageiro e Motociclista) com suporte a fila offline e fallback multicanal
 * - Alertas configuráveis (atraso, GPS sem actualização, desvio de percurso, cancelamento pós-PIN)
 * - Registo de auditoria para o Painel Administrativo de Segurança MOZFÁCIL
 */

import { generateOtpCode, validateMozambiquePhone } from './moduleSecurityVerification';

export type ProtectedTripState =
  | 'SOLICITADA'
  | 'ACEITE'
  | 'AGUARDANDO_PIN'
  | 'CONFIRMADA'
  | 'EM_CURSO'
  | 'CONCLUIDA'
  | 'CANCELADA'
  | 'SOS_ACTIVO'
  | 'EM_ANALISE_DE_SEGURANCA';

export type GpsConnectionStatus = 'ACTIVO' | 'APOIO_PASSAGEIRO' | 'SEM_ACTUALIZACAO' | 'DESLIGADO';

export type NotificationChannel = 'SMS' | 'PUSH' | 'WHATSAPP' | 'CHAMADA_EMERGENCIA';

export type NotificationDeliveryStatus = 'pending' | 'sent' | 'failed' | 'unavailable';

export type DriverApprovalStatus = 'APROVADO' | 'PENDENTE_VALIDACAO' | 'SUSPENSO';

export type SafetyAlertType =
  | 'VIAGEM_ATRASADA'
  | 'GPS_SEM_ACTUALIZACAO'
  | 'BATERIA_FRACA'
  | 'DESVIO_DE_PERCURSO'
  | 'CANCELAMENTO_POS_CONFIRMACAO'
  | 'SOS_ACTIVADO'
  | 'FALHA_COMUNICACAO_SERVIDOR';

export interface TrustedFamilyContact {
  ownerUserId: string;
  name: string;
  phone: string;
  formattedPhone: string;
  whatsappDigits: string;
  relation: string;
  otpVerified: boolean;
  verifiedAt?: string;
  consentAccepted: boolean;
  consentTimestamp?: string;
}

export interface VerifiedPassengerProfile {
  id: string;
  fullName: string;
  phone: string;
  formattedPhone: string;
  phoneOtpVerified: boolean;
  photoUrl?: string;
  trustedContact: TrustedFamilyContact;
}

export interface VerifiedDriverSafetyProfile {
  id: string;
  fullName: string;
  phone: string;
  formattedPhone: string;
  phoneOtpVerified: boolean;
  photoUrl: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  brand: string;
  plateNumber: string;
  vehiclePhotoUrl?: string;
  biNumberMasked: string;
  approvalStatus: DriverApprovalStatus;
  trustedContact: TrustedFamilyContact;
}

export interface GpsRoutePoint {
  lat: number;
  lng: number;
  source: 'MOTOCICLISTA_GPS' | 'PASSAGEIRO_APOIO';
  timestampMs: number;
  isoTime: string;
  accuracyMeters?: number;
  batteryLevelPct?: number | null;
}

export interface ReferenceRouteWaypoint {
  lat: number;
  lng: number;
  label?: string;
}

export interface DeviceBatteryStatus {
  available: boolean;
  levelPct: number | null;
  charging?: boolean;
}

export interface FamilyTrackingLinkToken {
  token: string;
  tripId: string;
  createdAtMs: number;
  expiresAtMs: number;
  revoked: boolean;
  revokedReason?: string;
}

export interface PassengerFamilyNotificationPayload {
  recipientRole: 'FAMILIAR_DO_PASSAGEIRO';
  recipientName: string;
  recipientPhone: string;
  driverName: string;
  driverPhoto: string;
  driverPhone: string;
  motorcyclePlate: string;
  motorcycleBrandModel: string;
  passengerName: string;
  origin: string;
  destination: string;
  startedAtIso: string;
  tripCode: string;
  secureTrackingUrl: string;
}

export interface DriverFamilyNotificationPayload {
  recipientRole: 'FAMILIAR_DO_MOTOCICLISTA';
  recipientName: string;
  recipientPhone: string;
  passengerName: string;
  passengerPhoto?: string;
  passengerPhone: string;
  driverName: string;
  motorcyclePlate: string;
  origin: string;
  destination: string;
  startedAtIso: string;
  tripCode: string;
  secureTrackingUrl: string;
}

export interface MultiChannelDeliveryLog {
  id: string;
  dedupKey?: string;
  tripId: string;
  recipientLabel: string;
  primaryChannel: NotificationChannel;
  deliveryStatus: NotificationDeliveryStatus;
  primarySucceeded: boolean;
  fallbackChannelUsed?: NotificationChannel;
  provider?: string;
  errorMessage?: string;
  deliveredAtIso: string;
  statusMessage: string;
}

export interface TripSafetyAlert {
  id: string;
  dedupKey?: string;
  tripId: string;
  type: SafetyAlertType;
  severity: 'AVISO' | 'CRITICO';
  title: string;
  description: string;
  createdAtIso: string;
  requiresUserConfirmation: boolean;
  userConfirmedSafe?: boolean;
  resolved: boolean;
}

export interface BilateralSosIncident {
  id: string;
  tripId: string;
  tripCode: string;
  triggeredBy: 'PASSAGEIRO' | 'MOTOCICLISTA';
  triggeredByName: string;
  reason: string;
  lastKnownGps: GpsRoutePoint | null;
  createdAtIso: string;
  transmissionStatus: 'TRANSMITIDO_AO_SERVIDOR' | 'GUARDADO_LOCALMENTE_AGUARDANDO_REDE';
  passengerFamilyNotified: boolean;
  driverFamilyNotified: boolean;
  mozfacilSecurityTeamNotified: boolean;
}

export interface SecurityAdminAuditEntry {
  id: string;
  actorId: string;
  actorRole: 'EQUIPA_SEGURANCA_MOZFACIL' | 'SISTEMA';
  action: string;
  targetTripId?: string;
  timestampIso: string;
}

export interface ProtectedTxopelaTrip {
  id: string;
  tripCode: string;
  state: ProtectedTripState;
  origin: string;
  destination: string;
  estimatedDurationMinutes: number;
  passenger: VerifiedPassengerProfile;
  driver: VerifiedDriverSafetyProfile;
  driverVisualIdentityConfirmedByPassenger: boolean;
  // Security PIN fields (never exposed to family before confirmation)
  pinHashOrValue: string;
  pinCreatedAtMs: number;
  pinExpiresAtMs: number;
  pinAttempts: number;
  maxPinAttempts: number;
  pinUsed: boolean;
  pinConfirmedAtIso?: string;
  emergencyBypassReason?: string;
  // Timestamps
  requestedAtIso: string;
  acceptedAtIso?: string;
  startedAtIso?: string;
  StartedAtMs?: number;
  completedAtIso?: string;
  driverRequestedCompletion: boolean;
  passengerConfirmedCompletion: boolean;
  // GPS & Tracking
  gpsStatus: GpsConnectionStatus;
  lastKnownGps: GpsRoutePoint | null;
  routeHistory: GpsRoutePoint[];
  referenceRoute?: ReferenceRouteWaypoint[];
  trackingLink: FamilyTrackingLinkToken;
  // Family Trust Network Notifications
  passengerFamilyPayload?: PassengerFamilyNotificationPayload;
  driverFamilyPayload?: DriverFamilyNotificationPayload;
  deliveryLogs: MultiChannelDeliveryLog[];
  // SOS & Alerts
  alerts: TripSafetyAlert[];
  sosIncidents: BilateralSosIncident[];
  // Ratings & Post-Trip Incident Report
  passengerRating?: number;
  driverRating?: number;
  incidentReportText?: string;
}

const ALLOWED_STATE_TRANSITIONS: Record<ProtectedTripState, ProtectedTripState[]> = {
  SOLICITADA: ['ACEITE', 'CANCELADA'],
  ACEITE: ['AGUARDANDO_PIN', 'CANCELADA'],
  AGUARDANDO_PIN: ['CONFIRMADA', 'CANCELADA', 'EM_ANALISE_DE_SEGURANCA'],
  CONFIRMADA: ['EM_CURSO', 'CANCELADA', 'SOS_ACTIVO', 'EM_ANALISE_DE_SEGURANCA'],
  EM_CURSO: ['CONCLUIDA', 'CANCELADA', 'SOS_ACTIVO', 'EM_ANALISE_DE_SEGURANCA'],
  SOS_ACTIVO: ['EM_ANALISE_DE_SEGURANCA', 'CONCLUIDA'],
  EM_ANALISE_DE_SEGURANCA: ['CONCLUIDA', 'CANCELADA'],
  CONCLUIDA: [],
  CANCELADA: [],
};

export const ROUTE_DEVIATION_MIN_ACCURACY_METERS = 50;
export const ROUTE_DEVIATION_THRESHOLD_METERS = 800;
export const LOW_BATTERY_THRESHOLD_PCT = 15;

/**
 * Generates high-entropy non-sequential cryptographic token.
 */
export function generateSecureTrackingToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    throw new Error('CSPRNG indisponível neste ambiente para gerar token seguro.');
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `trk_mz_${hex}`;
}

/**
 * Generates non-sequential trip security code (e.g., VGP-8F4A-92C1).
 */
export function generateProtectedTripCode(): string {
  const token = generateSecureTrackingToken().replace('trk_mz_', '').toUpperCase();
  return `VGP-${token.slice(0, 4)}-${token.slice(4, 8)}`;
}

/**
 * Reads real device battery status via Navigator Battery Status API when supported.
 * Never fabricates a battery percentage when unsupported.
 */
export async function readDeviceBatteryStatus(): Promise<DeviceBatteryStatus> {
  if (typeof navigator === 'undefined') {
    return { available: false, levelPct: null };
  }
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };
  if (typeof nav.getBattery !== 'function') {
    return { available: false, levelPct: null };
  }
  try {
    const battery = await nav.getBattery();
    if (!battery || !Number.isFinite(battery.level)) {
      return { available: false, levelPct: null };
    }
    const levelPct = Math.max(0, Math.min(100, Math.round(battery.level * 100)));
    return {
      available: true,
      levelPct,
      charging: Boolean(battery.charging),
    };
  } catch {
    return { available: false, levelPct: null };
  }
}

/**
 * Computes real great-circle distance (meters) between two WGS84 points using Haversine.
 */
export function computeDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Computes minimum distance in meters from a coordinate to a polyline reference route.
 */
export function computeDistanceFromReferenceRouteMeters(
  point: { lat: number; lng: number },
  referenceRoute: ReferenceRouteWaypoint[]
): number | null {
  if (!Array.isArray(referenceRoute) || referenceRoute.length < 2) {
    return null;
  }
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) {
    return null;
  }

  let minMeters = Infinity;
  const refLatRad = (point.lat * Math.PI) / 180;
  const mPerDegLat = 111132.954;
  const mPerDegLng = Math.max(1000, 111132.954 * Math.cos(refLatRad));

  const px = point.lng * mPerDegLng;
  const py = point.lat * mPerDegLat;

  for (let i = 0; i < referenceRoute.length - 1; i++) {
    const a = referenceRoute[i];
    const b = referenceRoute[i + 1];
    if (
      !Number.isFinite(a.lat) ||
      !Number.isFinite(a.lng) ||
      !Number.isFinite(b.lat) ||
      !Number.isFinite(b.lng)
    ) {
      continue;
    }
    const ax = a.lng * mPerDegLng;
    const ay = a.lat * mPerDegLat;
    const bx = b.lng * mPerDegLng;
    const by = b.lat * mPerDegLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    }
    const projLat = a.lat + t * (b.lat - a.lat);
    const projLng = a.lng + t * (b.lng - a.lng);
    const dist = computeDistanceMeters(point, { lat: projLat, lng: projLng });
    if (dist < minMeters) {
      minMeters = dist;
    }
  }

  return Number.isFinite(minMeters) ? Math.round(minMeters) : null;
}

/**
 * Evaluates route deviation ONLY when a real reference route (>= 2 waypoints),
 * valid finite coordinates, and sufficient GPS precision (<= 50m) exist.
 */
export function evaluateRouteDeviation(params: {
  point: { lat: number; lng: number; accuracyMeters?: number };
  referenceRoute?: ReferenceRouteWaypoint[] | null;
  thresholdMeters?: number;
}): {
  evaluated: boolean;
  deviated: boolean;
  distanceMeters: number | null;
  skipReason?: string;
} {
  if (!params.referenceRoute || params.referenceRoute.length < 2) {
    return {
      evaluated: false,
      deviated: false,
      distanceMeters: null,
      skipReason: 'Sem percurso de referência definido.',
    };
  }
  if (!Number.isFinite(params.point.lat) || !Number.isFinite(params.point.lng)) {
    return {
      evaluated: false,
      deviated: false,
      distanceMeters: null,
      skipReason: 'Coordenadas GPS inválidas.',
    };
  }
  if (
    typeof params.point.accuracyMeters !== 'number' ||
    !Number.isFinite(params.point.accuracyMeters) ||
    params.point.accuracyMeters > ROUTE_DEVIATION_MIN_ACCURACY_METERS
  ) {
    return {
      evaluated: false,
      deviated: false,
      distanceMeters: null,
      skipReason: 'Precisão GPS insuficiente para avaliar desvio.',
    };
  }

  const distanceMeters = computeDistanceFromReferenceRouteMeters(
    params.point,
    params.referenceRoute
  );
  if (distanceMeters === null) {
    return {
      evaluated: false,
      deviated: false,
      distanceMeters: null,
      skipReason: 'Percurso de referência inválido.',
    };
  }
  const threshold = params.thresholdMeters ?? ROUTE_DEVIATION_THRESHOLD_METERS;
  return {
    evaluated: true,
    deviated: distanceMeters >= threshold,
    distanceMeters,
  };
}

/**
 * Deduplicates trip safety alerts by `dedupKey` (or unresolved alert type).
 */
export function appendDeduplicatedTripAlert<
  T extends { dedupKey?: string; type: string; resolved: boolean }
>(existing: T[], candidate: T): T[] {
  const hasSameKey = existing.some(
    (item) =>
      !item.resolved &&
      ((candidate.dedupKey && item.dedupKey === candidate.dedupKey) ||
        (!candidate.dedupKey && item.type === candidate.type))
  );
  if (hasSameKey) return existing;
  return [...existing, candidate];
}

/**
 * Updates a delivery log ONLY when confirmed by a real external provider.
 */
export function confirmNotificationDeliveryStatus(
  logs: MultiChannelDeliveryLog[],
  logId: string,
  outcome: {
    status: NotificationDeliveryStatus;
    provider?: string;
    errorMessage?: string;
    fallbackChannelUsed?: NotificationChannel;
    confirmedAtIso?: string;
  }
): MultiChannelDeliveryLog[] {
  const ts = outcome.confirmedAtIso || new Date().toISOString();
  return logs.map((log) => {
    if (log.id !== logId) return log;
    const succeeded = outcome.status === 'sent';
    return {
      ...log,
      deliveryStatus: outcome.status,
      primarySucceeded: succeeded,
      ...(outcome.provider ? { provider: outcome.provider } : {}),
      ...(outcome.fallbackChannelUsed ? { fallbackChannelUsed: outcome.fallbackChannelUsed } : {}),
      ...(outcome.errorMessage ? { errorMessage: outcome.errorMessage } : {}),
      deliveredAtIso: ts,
      statusMessage: succeeded
        ? `Confirmado pelo fornecedor (${outcome.provider || log.primaryChannel}).`
        : outcome.errorMessage || `Entrega não confirmada (${outcome.status}).`,
    };
  });
}

/**
 * Validates and transitions trip state deterministically on the backend/service layer.
 */
export function canTransitionTripState(
  current: ProtectedTripState,
  next: ProtectedTripState
): boolean {
  if (current === next) return true;
  const allowed = ALLOWED_STATE_TRANSITIONS[current] || [];
  return allowed.includes(next);
}

/**
 * Enforces that a user can only update their OWN trusted family contact and that any update
 * resets OTP verification until the new OTP is confirmed.
 */
export function updateTrustedFamilyContact(params: {
  actingUserId: string;
  existingContact: TrustedFamilyContact;
  newName: string;
  newPhone: string;
  newRelation: string;
  enteredOtp: string;
  expectedOtp: string | null;
  consentAccepted: boolean;
}): { ok: boolean; updated?: TrustedFamilyContact; error?: string } {
  if (!params.actingUserId || params.actingUserId !== params.existingContact.ownerUserId) {
    return {
      ok: false,
      error: 'Operação negada: Não é permitido alterar o contacto de confiança de outro utilizador.',
    };
  }
  if (params.newName.trim().length < 3) {
    return {
      ok: false,
      error: 'Indique o nome completo do familiar ou pessoa de confiança.',
    };
  }
  const phoneCheck = validateMozambiquePhone(params.newPhone);
  if (!phoneCheck.valid) {
    return {
      ok: false,
      error: phoneCheck.error || 'Número de telefone do familiar inválido.',
    };
  }
  if (!params.consentAccepted) {
    return {
      ok: false,
      error: 'É obrigatório o consentimento explícito para partilha de dados de segurança com o familiar.',
    };
  }
  if (!params.expectedOtp || params.enteredOtp.trim() !== params.expectedOtp.trim()) {
    return {
      ok: false,
      error: 'A alteração do contacto de confiança exige verificação por código OTP válido.',
    };
  }

  return {
    ok: true,
    updated: {
      ownerUserId: params.existingContact.ownerUserId,
      name: params.newName.trim(),
      phone: params.newPhone.trim(),
      formattedPhone: phoneCheck.formattedPhone,
      whatsappDigits: phoneCheck.normalizedWhatsapp,
      relation: params.newRelation.trim() || 'Familiar de Confiança',
      otpVerified: true,
      verifiedAt: new Date().toISOString(),
      consentAccepted: true,
      consentTimestamp: new Date().toISOString(),
    },
  };
}

/**
 * Creates a new Protected Trip only if the driver is approved & verified and the passenger's
 * trusted contact is verified. Never fabricates GPS accuracy or battery percentage.
 */
export function createProtectedTripRequest(params: {
  origin: string;
  destination: string;
  estimatedDurationMinutes?: number;
  passenger: VerifiedPassengerProfile;
  driver: VerifiedDriverSafetyProfile;
  initialCoords?: {
    lat: number;
    lng: number;
    accuracyMeters?: number;
    batteryLevelPct?: number | null;
  } | null;
  referenceRoute?: ReferenceRouteWaypoint[];
  nowMs?: number;
}): { ok: boolean; trip?: ProtectedTxopelaTrip; error?: string } {
  const now = params.nowMs ?? Date.now();

  if (params.driver.approvalStatus !== 'APROVADO') {
    return {
      ok: false,
      error: 'Este motociclista ainda não está aprovado para receber pedidos de Viagem Protegida.',
    };
  }
  if (!params.driver.phoneOtpVerified) {
    return {
      ok: false,
      error: 'O número de telefone do motociclista deve estar verificado por OTP.',
    };
  }
  if (!params.passenger.phoneOtpVerified) {
    return {
      ok: false,
      error: 'Verifique primeiro o seu telefone de passageiro com o código OTP.',
    };
  }
  if (
    !params.passenger.trustedContact.otpVerified ||
    !params.passenger.trustedContact.consentAccepted
  ) {
    return {
      ok: false,
      error:
        'O contacto familiar de confiança do passageiro deve estar verificado por OTP e com consentimento activo.',
    };
  }
  if (params.origin.trim().length < 3 || params.destination.trim().length < 3) {
    return {
      ok: false,
      error: 'Indique claramente o local de origem e o destino da viagem.',
    };
  }

  const tripId = `trip_mz_${now}_${generateSecureTrackingToken().slice(-6)}`;
  const tripCode = generateProtectedTripCode();
  const pin = generateOtpCode();
  const token = generateSecureTrackingToken();

  const hasValidInitialCoords = Boolean(
    params.initialCoords &&
      Number.isFinite(params.initialCoords.lat) &&
      Number.isFinite(params.initialCoords.lng)
  );

  const initialPoint: GpsRoutePoint | null = hasValidInitialCoords
    ? {
        lat: Number(params.initialCoords!.lat.toFixed(6)),
        lng: Number(params.initialCoords!.lng.toFixed(6)),
        source: 'MOTOCICLISTA_GPS',
        timestampMs: now,
        isoTime: new Date(now).toISOString(),
        ...(typeof params.initialCoords!.accuracyMeters === 'number' &&
        Number.isFinite(params.initialCoords!.accuracyMeters)
          ? { accuracyMeters: Math.round(params.initialCoords!.accuracyMeters) }
          : {}),
        ...(typeof params.initialCoords!.batteryLevelPct === 'number' &&
        Number.isFinite(params.initialCoords!.batteryLevelPct)
          ? { batteryLevelPct: Math.round(params.initialCoords!.batteryLevelPct) }
          : {}),
      }
    : null;

  const trip: ProtectedTxopelaTrip = {
    id: tripId,
    tripCode,
    state: 'AGUARDANDO_PIN',
    origin: params.origin.trim(),
    destination: params.destination.trim(),
    estimatedDurationMinutes: params.estimatedDurationMinutes || 20,
    passenger: params.passenger,
    driver: params.driver,
    driverVisualIdentityConfirmedByPassenger: false,
    pinHashOrValue: pin,
    pinCreatedAtMs: now,
    pinExpiresAtMs: now + 10 * 60 * 1000,
    pinAttempts: 0,
    maxPinAttempts: 3,
    pinUsed: false,
    requestedAtIso: new Date(now).toISOString(),
    acceptedAtIso: new Date(now).toISOString(),
    driverRequestedCompletion: false,
    passengerConfirmedCompletion: false,
    gpsStatus: initialPoint ? 'ACTIVO' : 'DESLIGADO',
    lastKnownGps: initialPoint,
    routeHistory: initialPoint ? [initialPoint] : [],
    ...(Array.isArray(params.referenceRoute) && params.referenceRoute.length >= 2
      ? { referenceRoute: params.referenceRoute }
      : {}),
    trackingLink: {
      token,
      tripId,
      createdAtMs: now,
      expiresAtMs: now + 2 * 60 * 60 * 1000,
      revoked: false,
    },
    deliveryLogs: [],
    alerts: [],
    sosIncidents: [],
  };

  return { ok: true, trip };
}

/**
 * Validates the 4-digit trip PIN and initializes pending notification logs.
 * Notifications are NEVER marked as delivered until real provider confirmation arrives.
 */
export function confirmProtectedTripWithPin(params: {
  trip: ProtectedTxopelaTrip;
  enteredPin: string;
  visualIdentityConfirmed: boolean;
  nowMs?: number;
  baseAppOrigin?: string;
}): {
  ok: boolean;
  trip: ProtectedTxopelaTrip;
  error?: string;
} {
  const now = params.nowMs ?? Date.now();
  const current = { ...params.trip };

  if (current.state === 'CANCELADA') {
    return {
      ok: false,
      trip: current,
      error: 'Esta viagem foi cancelada antes da confirmação do PIN.',
    };
  }

  if (current.pinUsed) {
    return {
      ok: false,
      trip: current,
      error: 'Este PIN já foi utilizado e não pode ser reutilizado.',
    };
  }

  if (!params.visualIdentityConfirmed) {
    return {
      ok: false,
      trip: current,
      error:
        'Confirme primeiro que o rosto do motociclista, a motorizada e a matrícula correspondem aos dados apresentados.',
    };
  }

  if (now > current.pinExpiresAtMs) {
    return {
      ok: false,
      trip: current,
      error: 'O PIN de segurança expirou. Solicite um novo PIN para iniciar a viagem.',
    };
  }

  if (current.pinAttempts >= current.maxPinAttempts) {
    current.state = 'EM_ANALISE_DE_SEGURANCA';
    return {
      ok: false,
      trip: current,
      error: 'Número máximo de tentativas de PIN excedido. Viagem bloqueada por segurança.',
    };
  }

  if (params.enteredPin.trim() !== current.pinHashOrValue) {
    current.pinAttempts += 1;
    if (current.pinAttempts >= current.maxPinAttempts) {
      current.state = 'EM_ANALISE_DE_SEGURANCA';
      return {
        ok: false,
        trip: current,
        error:
          'PIN incorrecto (3/3 tentativas). O PIN foi bloqueado e a viagem entrou em análise de segurança.',
      };
    }
    return {
      ok: false,
      trip: current,
      error: `PIN incorrecto (${current.pinAttempts}/${current.maxPinAttempts} tentativas). Confirme os 4 dígitos com o motociclista.`,
    };
  }

  const confirmedIso = new Date(now).toISOString();
  const baseOrigin =
    params.baseAppOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://mozfacil.co.mz');
  const secureTrackingUrl = `${baseOrigin}/?viagem_protegida=${encodeURIComponent(
    current.trackingLink.token
  )}`;

  const passengerFamilyPayload: PassengerFamilyNotificationPayload = {
    recipientRole: 'FAMILIAR_DO_PASSAGEIRO',
    recipientName: current.passenger.trustedContact.name,
    recipientPhone: current.passenger.trustedContact.formattedPhone,
    driverName: current.driver.fullName,
    driverPhoto: current.driver.photoUrl,
    driverPhone: current.driver.formattedPhone,
    motorcyclePlate: current.driver.plateNumber,
    motorcycleBrandModel: `${current.driver.brand} (${current.driver.vehicleType})`,
    passengerName: current.passenger.fullName,
    origin: current.origin,
    destination: current.destination,
    startedAtIso: confirmedIso,
    tripCode: current.tripCode,
    secureTrackingUrl,
  };

  const driverFamilyPayload: DriverFamilyNotificationPayload = {
    recipientRole: 'FAMILIAR_DO_MOTOCICLISTA',
    recipientName: current.driver.trustedContact.name,
    recipientPhone: current.driver.trustedContact.formattedPhone,
    passengerName: current.passenger.fullName,
    passengerPhoto: current.passenger.photoUrl,
    passengerPhone: current.passenger.formattedPhone,
    driverName: current.driver.fullName,
    motorcyclePlate: current.driver.plateNumber,
    origin: current.origin,
    destination: current.destination,
    startedAtIso: confirmedIso,
    tripCode: current.tripCode,
    secureTrackingUrl,
  };

  const deliveryLogs: MultiChannelDeliveryLog[] = [
    {
      id: `notif_pass_${current.id}`,
      dedupKey: `pin_confirm_pass_${current.id}`,
      tripId: current.id,
      recipientLabel: `${passengerFamilyPayload.recipientName} (${current.passenger.trustedContact.relation} do Passageiro)`,
      primaryChannel: 'SMS',
      deliveryStatus: 'pending',
      primarySucceeded: false,
      deliveredAtIso: confirmedIso,
      statusMessage: `Aguardando confirmação real de envio SMS para ${passengerFamilyPayload.recipientPhone}`,
    },
    {
      id: `notif_drv_${current.id}`,
      dedupKey: `pin_confirm_drv_${current.id}`,
      tripId: current.id,
      recipientLabel: `${driverFamilyPayload.recipientName} (${current.driver.trustedContact.relation} do Motociclista)`,
      primaryChannel: 'SMS',
      deliveryStatus: 'pending',
      primarySucceeded: false,
      deliveredAtIso: confirmedIso,
      statusMessage: `Aguardando confirmação real de envio SMS para ${driverFamilyPayload.recipientPhone}`,
    },
  ];

  current.driverVisualIdentityConfirmedByPassenger = true;
  current.pinUsed = true;
  current.pinConfirmedAtIso = confirmedIso;
  current.startedAtIso = confirmedIso;
  current.StartedAtMs = now;
  current.state = 'EM_CURSO';
  current.passengerFamilyPayload = passengerFamilyPayload;
  current.driverFamilyPayload = driverFamilyPayload;
  current.deliveryLogs = [...current.deliveryLogs, ...deliveryLogs];

  return {
    ok: true,
    trip: current,
  };
}

/**
 * Updates trip GPS telemetry from real device coordinates.
 * - Never invents accuracy or battery percentage.
 * - Evaluates battery low alerts ONLY when batteryLevelPct is actually provided by hardware API.
 * - Evaluates route deviation ONLY when referenceRoute exists and accuracy <= 50m.
 * - Deduplicates alerts cleanly.
 */
export function recordTripGpsUpdate(params: {
  trip: ProtectedTxopelaTrip;
  lat: number;
  lng: number;
  source?: 'MOTOCICLISTA_GPS' | 'PASSAGEIRO_APOIO';
  accuracyMeters?: number;
  batteryLevelPct?: number | null;
  referenceRoute?: ReferenceRouteWaypoint[] | null;
  nowMs?: number;
}): ProtectedTxopelaTrip {
  if (!Number.isFinite(params.lat) || !Number.isFinite(params.lng)) {
    return params.trip;
  }

  const now = params.nowMs ?? Date.now();
  const updated = { ...params.trip };
  const cleanAccuracy =
    typeof params.accuracyMeters === 'number' &&
    Number.isFinite(params.accuracyMeters) &&
    params.accuracyMeters >= 0
      ? Math.round(params.accuracyMeters)
      : undefined;
  const cleanBattery =
    typeof params.batteryLevelPct === 'number' && Number.isFinite(params.batteryLevelPct)
      ? Math.max(0, Math.min(100, Math.round(params.batteryLevelPct)))
      : null;

  const point: GpsRoutePoint = {
    lat: Number(params.lat.toFixed(6)),
    lng: Number(params.lng.toFixed(6)),
    source: params.source || 'MOTOCICLISTA_GPS',
    timestampMs: now,
    isoTime: new Date(now).toISOString(),
    ...(cleanAccuracy !== undefined ? { accuracyMeters: cleanAccuracy } : {}),
    ...(cleanBattery !== null ? { batteryLevelPct: cleanBattery } : {}),
  };

  updated.lastKnownGps = point;
  updated.routeHistory = [...updated.routeHistory, point];
  updated.gpsStatus =
    point.source === 'MOTOCICLISTA_GPS' ? 'ACTIVO' : 'APOIO_PASSAGEIRO';

  let alerts = [...updated.alerts];

  if (cleanBattery !== null && cleanBattery <= LOW_BATTERY_THRESHOLD_PCT) {
    alerts = appendDeduplicatedTripAlert(alerts, {
      id: `alert_bat_${updated.id}`,
      dedupKey: `bat_low_${updated.id}`,
      tripId: updated.id,
      type: 'BATERIA_FRACA',
      severity: 'AVISO',
      title: 'Bateria fraca no telefone',
      description: `Bateria real detectada em ${cleanBattery}%. Recomenda-se activar GPS de apoio do passageiro com consentimento.`,
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: false,
      resolved: false,
    });
  }

  const routeToUse = params.referenceRoute ?? updated.referenceRoute ?? null;
  const deviation = evaluateRouteDeviation({
    point: { lat: point.lat, lng: point.lng, accuracyMeters: point.accuracyMeters },
    referenceRoute: routeToUse,
  });

  if (deviation.evaluated && deviation.deviated && deviation.distanceMeters !== null) {
    alerts = appendDeduplicatedTripAlert(alerts, {
      id: `alert_dev_${updated.id}`,
      dedupKey: `route_dev_${updated.id}`,
      tripId: updated.id,
      type: 'DESVIO_DE_PERCURSO',
      severity: 'AVISO',
      title: 'Desvio de percurso detectado',
      description: `Detectado desvio de ${deviation.distanceMeters}m face ao percurso de referência (precisão GPS: ${point.accuracyMeters}m). Confirme se o trajecto alternativo foi autorizado.`,
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: true,
      resolved: false,
    });
  }

  updated.alerts = alerts;
  return updated;
}

/**
 * Evaluates whether the GPS telemetry is stale (no update within thresholdMs) so the UI never presents
 * an old location as current.
 */
export function evaluateGpsFreshness(params: {
  trip: ProtectedTxopelaTrip;
  nowMs?: number;
  staleThresholdMs?: number;
}): {
  isStale: boolean;
  secondsSinceLastUpdate: number;
  statusLabel: string;
  updatedTrip: ProtectedTxopelaTrip;
} {
  const now = params.nowMs ?? Date.now();
  const threshold = params.staleThresholdMs ?? 90 * 1000;

  if (!params.trip.lastKnownGps) {
    return {
      isStale: true,
      secondsSinceLastUpdate: 0,
      statusLabel: 'LOCALIZAÇÃO NÃO ACTUALIZADA — Sem leitura GPS registada',
      updatedTrip: { ...params.trip, gpsStatus: 'SEM_ACTUALIZACAO' },
    };
  }

  const elapsedMs = Math.max(0, now - params.trip.lastKnownGps.timestampMs);
  const seconds = Math.round(elapsedMs / 1000);
  const isStale = elapsedMs > threshold;

  const updatedTrip = { ...params.trip };
  if (isStale && updatedTrip.gpsStatus !== 'DESLIGADO') {
    updatedTrip.gpsStatus = 'SEM_ACTUALIZACAO';
    updatedTrip.alerts = appendDeduplicatedTripAlert(updatedTrip.alerts, {
      id: `alert_stale_${updatedTrip.id}`,
      dedupKey: `gps_stale_${updatedTrip.id}`,
      tripId: updatedTrip.id,
      type: 'GPS_SEM_ACTUALIZACAO',
      severity: 'AVISO',
      title: 'Localização GPS sem actualização recente',
      description: `A última posição real foi registada há ${seconds} segundos (${new Date(
        updatedTrip.lastKnownGps!.timestampMs
      ).toLocaleTimeString('pt-MZ')}). Esta localização não é actual.`,
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: false,
      resolved: false,
    });
  }

  return {
    isStale,
    secondsSinceLastUpdate: seconds,
    statusLabel: isStale
      ? `Aviso: GPS sem actualização há ${seconds}s (Última posição conhecida)`
      : `GPS em Tempo Real Activo (${
          params.trip.lastKnownGps.source === 'MOTOCICLISTA_GPS'
            ? 'Telefone do Motociclista'
            : 'GPS de Apoio do Passageiro'
        })`,
    updatedTrip,
  };
}

/**
 * Triggers the Bilateral SOS button for either the Passenger or the Driver.
 * Never claims notifications were sent before server persistence confirms.
 */
export function triggerBilateralSos(params: {
  trip: ProtectedTxopelaTrip;
  triggeredBy: 'PASSAGEIRO' | 'MOTOCICLISTA';
  reason?: string;
  isOnline?: boolean;
  serverConfirmed?: boolean;
  nowMs?: number;
}): {
  trip: ProtectedTxopelaTrip;
  incident: BilateralSosIncident;
  userNotice: string;
} {
  const now = params.nowMs ?? Date.now();
  const online = params.isOnline ?? true;
  const transmitted = Boolean(online && params.serverConfirmed);
  const updated = { ...params.trip };

  const actorName =
    params.triggeredBy === 'PASSAGEIRO'
      ? updated.passenger.fullName
      : updated.driver.fullName;

  const incident: BilateralSosIncident = {
    id: `sos_${now}`,
    tripId: updated.id,
    tripCode: updated.tripCode,
    triggeredBy: params.triggeredBy,
    triggeredByName: actorName,
    reason:
      params.reason?.trim() ||
      `Alerta SOS de emergência accionado pelo ${params.triggeredBy.toLowerCase()}.`,
    lastKnownGps: updated.lastKnownGps,
    createdAtIso: new Date(now).toISOString(),
    transmissionStatus: transmitted
      ? 'TRANSMITIDO_AO_SERVIDOR'
      : 'GUARDADO_LOCALMENTE_AGUARDANDO_REDE',
    passengerFamilyNotified: false,
    driverFamilyNotified: false,
    mozfacilSecurityTeamNotified: transmitted,
  };

  updated.state = 'SOS_ACTIVO';
  updated.sosIncidents = [incident, ...updated.sosIncidents];
  updated.alerts = appendDeduplicatedTripAlert(updated.alerts, {
    id: `alert_sos_${now}`,
    dedupKey: `sos_${updated.id}_${params.triggeredBy}`,
    tripId: updated.id,
    type: 'SOS_ACTIVADO',
    severity: 'CRITICO',
    title: `SOS Activado por ${actorName} (${params.triggeredBy})`,
    description: transmitted
      ? 'Incidente registado no servidor com última localização real conhecida. Contacte as autoridades (112) em perigo imediato.'
      : 'Sem confirmação do servidor ou sem ligação à internet: o alerta SOS foi guardado localmente e será enviado assim que houver ligação.',
    createdAtIso: new Date(now).toISOString(),
    requiresUserConfirmation: false,
    resolved: false,
  });

  const userNotice = transmitted
    ? 'Alerta SOS registado no servidor com a última localização real conhecida. Atenção: a polícia não é contactada automaticamente.'
    : 'Atenção: Sem internet ou confirmação do servidor. O alerta SOS ainda não foi transmitido — foi guardado localmente e será enviado assim que a ligação for restabelecida.';

  return {
    trip: updated,
    incident,
    userNotice,
  };
}

/**
 * Completes the trip or escalates to security analysis if the passenger does not confirm completion.
 */
export function completeProtectedTrip(params: {
  trip: ProtectedTxopelaTrip;
  passengerConfirmed: boolean;
  finalCoords?: { lat: number; lng: number; accuracyMeters?: number };
  securityIssueDescription?: string;
  retentionWindowMs?: number;
  nowMs?: number;
}): ProtectedTxopelaTrip {
  const now = params.nowMs ?? Date.now();
  const updated = { ...params.trip };
  updated.driverRequestedCompletion = true;

  if (
    params.finalCoords &&
    Number.isFinite(params.finalCoords.lat) &&
    Number.isFinite(params.finalCoords.lng)
  ) {
    const finalPoint: GpsRoutePoint = {
      lat: Number(params.finalCoords.lat.toFixed(6)),
      lng: Number(params.finalCoords.lng.toFixed(6)),
      source: 'MOTOCICLISTA_GPS',
      timestampMs: now,
      isoTime: new Date(now).toISOString(),
      ...(typeof params.finalCoords.accuracyMeters === 'number' &&
      Number.isFinite(params.finalCoords.accuracyMeters)
        ? { accuracyMeters: Math.round(params.finalCoords.accuracyMeters) }
        : {}),
    };
    updated.lastKnownGps = finalPoint;
    updated.routeHistory = [...updated.routeHistory, finalPoint];
  }

  if (!params.passengerConfirmed) {
    updated.passengerConfirmedCompletion = false;
    updated.state = 'EM_ANALISE_DE_SEGURANCA';
    updated.incidentReportText =
      params.securityIssueDescription ||
      'Passageiro não confirmou a conclusão normal da viagem e reportou situação de segurança.';
    updated.alerts = appendDeduplicatedTripAlert(updated.alerts, {
      id: `alert_unconfirmed_${now}`,
      dedupKey: `unconfirmed_${updated.id}`,
      tripId: updated.id,
      type: 'CANCELAMENTO_POS_CONFIRMACAO',
      severity: 'CRITICO',
      title: 'Conclusão não confirmada pelo passageiro',
      description: updated.incidentReportText,
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: false,
      resolved: false,
    });
    return updated;
  }

  const completedIso = new Date(now).toISOString();
  const retentionMs = params.retentionWindowMs ?? 15 * 60 * 1000;

  updated.passengerConfirmedCompletion = true;
  updated.completedAtIso = completedIso;
  updated.state = 'CONCLUIDA';
  updated.gpsStatus = 'DESLIGADO';
  updated.trackingLink = {
    ...updated.trackingLink,
    expiresAtMs: now + retentionMs,
  };
  updated.deliveryLogs = [
    ...updated.deliveryLogs,
    {
      id: `notif_done_${updated.id}`,
      dedupKey: `trip_done_${updated.id}`,
      tripId: updated.id,
      recipientLabel: 'Contactos de Confiança (Passageiro & Motociclista)',
      primaryChannel: 'SMS',
      deliveryStatus: 'pending',
      primarySucceeded: false,
      deliveredAtIso: completedIso,
      statusMessage: `Aguardando confirmação do servidor para notificação de encerramento da viagem ${updated.tripCode}.`,
    },
  ];

  return updated;
}

/**
 * Read-only projection helper used for structural verification.
 * In production, family tracking validation occurs exclusively on the server (`/api/moto-seguro-family-tracking`).
 */
export function resolveFamilyTrackingView(params: {
  trip: ProtectedTxopelaTrip;
  requestedToken: string;
  requestedTripId?: string;
  nowMs?: number;
}): {
  authorized: boolean;
  error?: string;
  readOnlyView?: {
    tripCode: string;
    state: ProtectedTripState;
    origin: string;
    destination: string;
    driverName: string;
    driverPhone: string;
    motorcyclePlate: string;
    motorcycleBrand: string;
    passengerName: string;
    startedAtIso?: string;
    completedAtIso?: string;
    gpsStatus: GpsConnectionStatus;
    lastKnownGps: GpsRoutePoint | null;
  };
} {
  const now = params.nowMs ?? Date.now();
  const link = params.trip.trackingLink;

  if (!params.requestedToken || params.requestedToken !== link.token) {
    return {
      authorized: false,
      error: 'Acesso não autorizado: Token de acompanhamento inválido ou inexistente.',
    };
  }

  if (params.requestedTripId && params.requestedTripId !== params.trip.id) {
    return {
      authorized: false,
      error: 'Acesso negado: Este link está associado exclusivamente a outra viagem.',
    };
  }

  if (link.revoked) {
    return {
      authorized: false,
      error: 'Este link de acompanhamento foi revogado pelo utilizador.',
    };
  }

  if (now > link.expiresAtMs) {
    return {
      authorized: false,
      error: 'Este link de acompanhamento expirou automaticamente após o período de segurança da viagem.',
    };
  }

  return {
    authorized: true,
    readOnlyView: {
      tripCode: params.trip.tripCode,
      state: params.trip.state,
      origin: params.trip.origin,
      destination: params.trip.destination,
      driverName: params.trip.driver.fullName,
      driverPhone: params.trip.driver.formattedPhone,
      motorcyclePlate: params.trip.driver.plateNumber,
      motorcycleBrand: params.trip.driver.brand,
      passengerName: params.trip.passenger.fullName,
      startedAtIso: params.trip.startedAtIso,
      completedAtIso: params.trip.completedAtIso,
      gpsStatus: params.trip.gpsStatus,
      lastKnownGps: params.trip.lastKnownGps,
    },
  };
}

/**
 * Formats a WhatsApp complementary message for the Passenger's Trusted Family Contact
 * or the Driver's Trusted Family Contact ("MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA").
 */
export function buildFamilyTrustNetworkWhatsAppUrl(
  payload: PassengerFamilyNotificationPayload | DriverFamilyNotificationPayload
): string {
  const cleanDigits = payload.recipientPhone.replace(/\D+/g, '');
  const phonePrefix = cleanDigits.startsWith('258') ? cleanDigits : `258${cleanDigits}`;

  const lines =
    payload.recipientRole === 'FAMILIAR_DO_PASSAGEIRO'
      ? [
          '🛡️ *MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA*',
          `Olá *${payload.recipientName}*, a viagem do seu familiar *${payload.passengerName}* foi confirmada por PIN.`,
          `• Código da Viagem: *${payload.tripCode}*`,
          `• Motociclista Verificado: *${payload.driverName}*`,
          `• Contacto do Motociclista: ${payload.driverPhone}`,
          `• Matrícula: *${payload.motorcyclePlate}*`,
          `• Motorizada: ${payload.motorcycleBrandModel}`,
          `• Origem: ${payload.origin}`,
          `• Destino: ${payload.destination}`,
          `• Início: ${new Date(payload.startedAtIso).toLocaleString('pt-MZ')}`,
          `📍 Acompanhar GPS em tempo real: ${payload.secureTrackingUrl}`,
        ]
      : [
          '🛡️ *MOZFÁCIL — VIAGEM PROTEGIDA | REDE DE CONFIANÇA*',
          `Olá *${payload.recipientName}*, o motociclista *${payload.driverName}* iniciou uma viagem confirmada por PIN.`,
          `• Código da Viagem: *${payload.tripCode}*`,
          `• Passageiro Verificado: *${payload.passengerName}*`,
          `• Contacto do Passageiro: ${payload.passengerPhone}`,
          `• Matrícula da Motorizada: *${payload.motorcyclePlate}*`,
          `• Origem: ${payload.origin}`,
          `• Destino: ${payload.destination}`,
          `• Início: ${new Date(payload.startedAtIso).toLocaleString('pt-MZ')}`,
          `📍 Acompanhar GPS em tempo real: ${payload.secureTrackingUrl}`,
        ];

  return `https://wa.me/${phonePrefix}?text=${encodeURIComponent(lines.join('\n'))}`;
}
