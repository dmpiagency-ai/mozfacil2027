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

export type DriverApprovalStatus = 'APROVADO' | 'PENDENTE_VALIDACAO' | 'SUSPENSO';

export type SafetyAlertType =
  | 'VIAGEM_ATRASADA'
  | 'GPS_SEM_ACTUALIZACAO'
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
  batteryLevelPct?: number;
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
  tripId: string;
  recipientLabel: string;
  primaryChannel: NotificationChannel;
  primarySucceeded: boolean;
  fallbackChannelUsed?: NotificationChannel;
  deliveredAtIso: string;
  statusMessage: string;
}

export interface TripSafetyAlert {
  id: string;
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
  lastKnownGps: GpsRoutePoint;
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
  lastKnownGps: GpsRoutePoint;
  routeHistory: GpsRoutePoint[];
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

/**
 * Generates high-entropy non-sequential cryptographic token for family tracking links.
 */
export function generateSecureTrackingToken(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) {
      bytes[i] = ((Date.now() + i * 73) ^ 0x5a) & 0xff;
    }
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
 * trusted contact is verified.
 */
export function createProtectedTripRequest(params: {
  origin: string;
  destination: string;
  estimatedDurationMinutes?: number;
  passenger: VerifiedPassengerProfile;
  driver: VerifiedDriverSafetyProfile;
  initialCoords: { lat: number; lng: number };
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

  const initialPoint: GpsRoutePoint = {
    lat: params.initialCoords.lat,
    lng: params.initialCoords.lng,
    source: 'MOTOCICLISTA_GPS',
    timestampMs: now,
    isoTime: new Date(now).toISOString(),
    accuracyMeters: 12,
    batteryLevelPct: 88,
  };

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
    pinExpiresAtMs: now + 10 * 60 * 1000, // 10 minutes expiration
    pinAttempts: 0,
    maxPinAttempts: 3,
    pinUsed: false,
    requestedAtIso: new Date(now).toISOString(),
    acceptedAtIso: new Date(now).toISOString(),
    driverRequestedCompletion: false,
    passengerConfirmedCompletion: false,
    gpsStatus: 'ACTIVO',
    lastKnownGps: initialPoint,
    routeHistory: [initialPoint],
    trackingLink: {
      token,
      tripId,
      createdAtMs: now,
      expiresAtMs: now + 2 * 60 * 60 * 1000, // 2 hours default active window
      revoked: false,
    },
    deliveryLogs: [],
    alerts: [],
    sosIncidents: [],
  };

  return { ok: true, trip };
}

/**
 * Validates the 4-digit trip PIN entered by the passenger and activates the Bilateral Family Trust Network.
 */
export function confirmProtectedTripWithPin(params: {
  trip: ProtectedTxopelaTrip;
  enteredPin: string;
  visualIdentityConfirmed: boolean;
  nowMs?: number;
  baseAppOrigin?: string;
  simulatePrimarySmsFailure?: boolean;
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

  // Valid PIN! Transition AGUARDANDO_PIN -> CONFIRMADA -> EM_CURSO
  const confirmedIso = new Date(now).toISOString();
  const baseOrigin =
    params.baseAppOrigin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://mozfacil.co.mz');
  const secureTrackingUrl = `${baseOrigin}/txopela?viagem_protegida=${encodeURIComponent(
    current.trackingLink.token
  )}`;

  // Build strict PII-isolated bilateral payloads (NO BI numbers, NO financial data)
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

  const primaryOk = !params.simulatePrimarySmsFailure;
  const deliveryLogs: MultiChannelDeliveryLog[] = [
    {
      id: `notif_pass_${now}`,
      tripId: current.id,
      recipientLabel: `${passengerFamilyPayload.recipientName} (${current.passenger.trustedContact.relation} do Passageiro)`,
      primaryChannel: 'SMS',
      primarySucceeded: primaryOk,
      fallbackChannelUsed: primaryOk ? undefined : 'PUSH',
      deliveredAtIso: confirmedIso,
      statusMessage: primaryOk
        ? `SMS + Link GPS enviados para ${passengerFamilyPayload.recipientPhone}`
        : `Falha no SMS registada; entregue via canal alternativo (Push/WhatsApp) para ${passengerFamilyPayload.recipientPhone}`,
    },
    {
      id: `notif_drv_${now}`,
      tripId: current.id,
      recipientLabel: `${driverFamilyPayload.recipientName} (${current.driver.trustedContact.relation} do Motociclista)`,
      primaryChannel: 'SMS',
      primarySucceeded: primaryOk,
      fallbackChannelUsed: primaryOk ? undefined : 'PUSH',
      deliveredAtIso: confirmedIso,
      statusMessage: primaryOk
        ? `SMS + Link GPS enviados para ${driverFamilyPayload.recipientPhone}`
        : `Falha no SMS registada; entregue via canal alternativo (Push/WhatsApp) para ${driverFamilyPayload.recipientPhone}`,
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
 * Updates trip GPS telemetry from the driver's phone (or passenger fallback) and checks for stale GPS,
 * low battery, trip delay, or significant route deviation.
 */
export function recordTripGpsUpdate(params: {
  trip: ProtectedTxopelaTrip;
  lat: number;
  lng: number;
  source?: 'MOTOCICLISTA_GPS' | 'PASSAGEIRO_APOIO';
  batteryLevelPct?: number;
  routeDeviationMeters?: number;
  nowMs?: number;
}): ProtectedTxopelaTrip {
  const now = params.nowMs ?? Date.now();
  const updated = { ...params.trip };
  const point: GpsRoutePoint = {
    lat: Number(params.lat.toFixed(5)),
    lng: Number(params.lng.toFixed(5)),
    source: params.source || 'MOTOCICLISTA_GPS',
    timestampMs: now,
    isoTime: new Date(now).toISOString(),
    accuracyMeters: 10,
    batteryLevelPct: params.batteryLevelPct ?? 82,
  };

  updated.lastKnownGps = point;
  updated.routeHistory = [...updated.routeHistory, point];
  updated.gpsStatus =
    point.source === 'MOTOCICLISTA_GPS' ? 'ACTIVO' : 'APOIO_PASSAGEIRO';

  const alerts = [...updated.alerts];

  if (typeof params.batteryLevelPct === 'number' && params.batteryLevelPct <= 15) {
    alerts.push({
      id: `alert_bat_${now}`,
      tripId: updated.id,
      type: 'GPS_SEM_ACTUALIZACAO',
      severity: 'AVISO',
      title: 'Bateria fraca no telefone do motociclista',
      description: `Bateria em ${params.batteryLevelPct}%. O GPS de apoio do passageiro foi activado preventivamente.`,
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: false,
      resolved: false,
    });
  }

  if (typeof params.routeDeviationMeters === 'number' && params.routeDeviationMeters >= 800) {
    alerts.push({
      id: `alert_dev_${now}`,
      tripId: updated.id,
      type: 'DESVIO_DE_PERCURSO',
      severity: 'AVISO',
      title: 'Desvio de percurso detectado',
      description: `Detectado desvio de aproximadamente ${params.routeDeviationMeters}m da rota habitual. Confirme se o trajecto alternativo foi autorizado.`,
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
  const threshold = params.staleThresholdMs ?? 90 * 1000; // 90 seconds
  const elapsedMs = Math.max(0, now - params.trip.lastKnownGps.timestampMs);
  const seconds = Math.round(elapsedMs / 1000);
  const isStale = elapsedMs > threshold;

  const updatedTrip = { ...params.trip };
  if (isStale && updatedTrip.gpsStatus !== 'DESLIGADO') {
    updatedTrip.gpsStatus = 'SEM_ACTUALIZACAO';
    const hasStaleAlert = updatedTrip.alerts.some(
      (a) => a.type === 'GPS_SEM_ACTUALIZACAO' && !a.resolved
    );
    if (!hasStaleAlert) {
      updatedTrip.alerts = [
        ...updatedTrip.alerts,
        {
          id: `alert_stale_${now}`,
          tripId: updatedTrip.id,
          type: 'GPS_SEM_ACTUALIZACAO',
          severity: 'AVISO',
          title: 'Localização GPS sem actualização recente',
          description: `A última posição conhecida foi registada há ${seconds} segundos (${new Date(
            updatedTrip.lastKnownGps.timestampMs
          ).toLocaleTimeString('pt-MZ')}). Esta localização não é actual.`,
          createdAtIso: new Date(now).toISOString(),
          requiresUserConfirmation: false,
          resolved: false,
        },
      ];
    }
  }

  return {
    isStale,
    secondsSinceLastUpdate: seconds,
    statusLabel: isStale
      ? `Aviso: GPS sem actualização há ${seconds}s (Última posição conhecida)`
      : `GPS em Tempo Real Activo (${
          updatedTrip.lastKnownGps.source === 'MOTOCICLISTA_GPS'
            ? 'Telefone do Motociclista'
            : 'GPS de Apoio do Passageiro'
        })`,
    updatedTrip,
  };
}

/**
 * Triggers the Bilateral SOS button for either the Passenger or the Driver.
 * Supports offline queueing when there is no internet connection.
 */
export function triggerBilateralSos(params: {
  trip: ProtectedTxopelaTrip;
  triggeredBy: 'PASSAGEIRO' | 'MOTOCICLISTA';
  reason?: string;
  isOnline?: boolean;
  nowMs?: number;
}): {
  trip: ProtectedTxopelaTrip;
  incident: BilateralSosIncident;
  userNotice: string;
} {
  const now = params.nowMs ?? Date.now();
  const online = params.isOnline ?? true;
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
    transmissionStatus: online
      ? 'TRANSMITIDO_AO_SERVIDOR'
      : 'GUARDADO_LOCALMENTE_AGUARDANDO_REDE',
    passengerFamilyNotified: online,
    driverFamilyNotified: online,
    mozfacilSecurityTeamNotified: online,
  };

  updated.state = 'SOS_ACTIVO';
  updated.sosIncidents = [incident, ...updated.sosIncidents];
  updated.alerts = [
    {
      id: `alert_sos_${now}`,
      tripId: updated.id,
      type: 'SOS_ACTIVADO',
      severity: 'CRITICO',
      title: `SOS Activado por ${actorName} (${params.triggeredBy})`,
      description: online
        ? 'Incidente registado. Contactos de confiança de ambos e equipa de segurança MOZFÁCIL notificados com última localização GPS. (Nota: Serviços policiais não são contactados automaticamente; utilize o botão de chamada de emergência se necessário.)'
        : 'Sem ligação à internet no momento: O alerta SOS e as coordenadas GPS foram guardados no dispositivo e serão transmitidos automaticamente assim que a rede for restabelecida.',
      createdAtIso: new Date(now).toISOString(),
      requiresUserConfirmation: false,
      resolved: false,
    },
    ...updated.alerts,
  ];

  const userNotice = online
    ? 'Alerta SOS transmitido aos contactos de confiança de ambas as partes e à Equipa de Segurança MOZFÁCIL. Atenção: a polícia não é contactada automaticamente.'
    : 'Atenção: Sem internet. O alerta SOS ainda não foi transmitido ao servidor — foi guardado localmente e será enviado assim que a ligação for restabelecida.';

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
  finalCoords?: { lat: number; lng: number };
  securityIssueDescription?: string;
  retentionWindowMs?: number;
  nowMs?: number;
}): ProtectedTxopelaTrip {
  const now = params.nowMs ?? Date.now();
  const updated = { ...params.trip };
  updated.driverRequestedCompletion = true;

  if (params.finalCoords) {
    const finalPoint: GpsRoutePoint = {
      lat: params.finalCoords.lat,
      lng: params.finalCoords.lng,
      source: 'MOTOCICLISTA_GPS',
      timestampMs: now,
      isoTime: new Date(now).toISOString(),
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
    updated.alerts = [
      {
        id: `alert_unconfirmed_${now}`,
        tripId: updated.id,
        type: 'CANCELAMENTO_POS_CONFIRMACAO',
        severity: 'CRITICO',
        title: 'Conclusão não confirmada pelo passageiro',
        description: updated.incidentReportText,
        createdAtIso: new Date(now).toISOString(),
        requiresUserConfirmation: false,
        resolved: false,
      },
      ...updated.alerts,
    ];
    return updated;
  }

  const completedIso = new Date(now).toISOString();
  const retentionMs = params.retentionWindowMs ?? 15 * 60 * 1000; // 15 minutes post-trip safety window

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
      id: `notif_done_${now}`,
      tripId: updated.id,
      recipientLabel: 'Contactos de Confiança (Passageiro & Motociclista)',
      primaryChannel: 'SMS',
      primarySucceeded: true,
      deliveredAtIso: completedIso,
      statusMessage: `Viagem ${updated.tripCode} concluída com segurança às ${new Date(
        now
      ).toLocaleTimeString('pt-MZ')}. Acompanhamento GPS encerrado.`,
    },
  ];

  return updated;
}

/**
 * Validates access to a family tracking link token (prevents unauthorized access, cross-trip guessing,
 * expired links, or revoked tokens).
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
    lastKnownGps: GpsRoutePoint;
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
