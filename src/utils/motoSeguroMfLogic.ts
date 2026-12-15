import {
  DriverDocumentStatus,
  DriverPublicProjection,
  DriverSafeOperationalSummary,
  DriverVerificationBreakdown,
  MotoSeguroCompletionSubtype,
  MotoSeguroDriverAccountingSummary,
  MotoSeguroGpsEvaluation,
  MotoSeguroGpsReading,
  MotoSeguroGpsSource,
  MotoSeguroParticipantRole,
  MotoSeguroRoundEntry,
  MotoSeguroSosIncident,
  MotoSeguroStarRating,
  MotoSeguroTrip,
  MotoSeguroTripAlert,
  MotoSeguroTripPinSecretRecord,
  MotoSeguroTripState,
  ParticipantSharingConsentRecord,
  PassengerSafeOperationalSummary,
} from '../types/motoSeguroMf';
import { sha256HexSync, isValidSequentialMfCode } from './mfIdentityValidation';
import {
  appendDeduplicatedTripAlert,
  evaluateRouteDeviation,
  LOW_BATTERY_THRESHOLD_PCT,
} from './txopelaSafetySystem';

export const MOTO_SEGURO_LOOKUP_ERROR_MESSAGE =
  'Código MF não encontrado ou não autorizado. Solicite ao passageiro um código válido.';

export const MOTO_SEGURO_HELMET_CONFIRMATION_LABEL =
  'Confirmo que o passageiro dispõe de capacete adequado para realizar a viagem.';

export const MOTO_SEGURO_GPS_STALE_MESSAGE = 'LOCALIZAÇÃO NÃO ACTUALIZADA.';

export const MOTO_SEGURO_DEFAULT_PIN_TTL_MS = 10 * 60 * 1000; // 10 minutos
export const MOTO_SEGURO_PIN_MAX_ATTEMPTS = 3;
export const MOTO_SEGURO_GPS_STALE_THRESHOLD_MS = 120 * 1000; // 2 minutos
export const MOTO_SEGURO_RATING_REVEAL_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 horas

export const MOTO_SEGURO_EMERGENCY_INSTRUCTIONS = [
  'Mantenha a calma e, se possível, procure um local iluminado e movimentado.',
  'O alerta SOS foi registado no histórico da viagem com data, hora e última localização disponível.',
  'O MOZFÁCIL notifica a sua Pessoa de Confiança (conforme consentimento) e os canais internos de segurança configurados; esta funcionalidade não substitui a chamada directa às autoridades policiais (112 / PRM).',
];

export const MOTO_SEGURO_PRIVACY_DISCLOSURE = {
  sharedData:
    'Identificação da viagem (código VS), código MF do passageiro e do motociclista, nome público, identificação/matrícula da motorizada, partida, destino, horário e localização GPS apenas enquanto a viagem estiver activa.',
  recipients:
    'Exclusivamente o contacto de confiança confirmado por cada titular que conceda autorização expressa.',
  purpose:
    'Acompanhamento preventivo e resposta rápida em situações de segurança rodoviária ou emergência durante a viagem.',
  retention:
    'Os dados em tempo real cessam imediatamente no encerramento ou cancelamento da viagem; o registo de auditoria permanece protegido para efeitos de segurança e histórico operacional.',
  revocation:
    'Cada interveniente pode gerir ou revogar a sua autorização individual antes do envio efectivo da partilha.',
};

// ============================================================================
// 0B. CONVERSÃO DE ESTADOS INTERNOS PARA MENSAGENS AMIGÁVEIS (UI)
// ============================================================================

import type { ProtectedTripState } from './txopelaSafetySystem';

export function formatMotoSeguroTripStateForUser(state: MotoSeguroTripState): string {
  switch (state) {
    case 'Viagem criada':
      return 'Viagem registada';
    case 'Aguardando PIN':
      return 'Aguardando confirmação';
    case 'PIN confirmado':
      return 'Confirmado';
    case 'Aguardando confirmação de segurança':
      return 'Aguardando verificação de segurança';
    case 'Viagem iniciada':
      return 'Viagem em curso';
    case 'Viagem concluída':
      return 'Viagem concluída';
    case 'Viagem cancelada':
      return 'Viagem cancelada';
    case 'Ocorrência registada':
      return 'Ocorrência registada';
    default:
      return state;
  }
}

export function formatProtectedTripStateForUser(state: ProtectedTripState): string {
  switch (state) {
    case 'SOLICITADA':
      return 'Solicitada';
    case 'ACEITE':
      return 'Aceite';
    case 'AGUARDANDO_PIN':
      return 'Aguardando confirmação';
    case 'CONFIRMADA':
      return 'Confirmada';
    case 'EM_CURSO':
      return 'Em curso';
    case 'CONCLUIDA':
      return 'Concluída';
    case 'CANCELADA':
      return 'Cancelada';
    case 'SOS_ACTIVO':
      return 'SOS activo';
    case 'EM_ANALISE_DE_SEGURANCA':
      return 'Em análise de segurança';
    default:
      return state;
  }
}

export function formatDispatchStatusForUser(status: string): string {
  switch (status) {
    case 'not_authorized':
      return 'Não autorizada';
    case 'pending':
      return 'A processar';
    case 'sent':
      return 'Enviada';
    case 'failed':
      return 'Falhou';
    case 'unavailable':
      return 'Indisponível';
    case 'skipped_no_contact':
      return 'Sem contacto configurado';
    case 'revoked':
      return 'Revogada';
    default:
      return status;
  }
}

export function formatPinSmsStatusForUser(status: string): string {
  switch (status) {
    case 'pending':
      return 'A enviar';
    case 'sent':
      return 'Enviado';
    case 'failed':
      return 'Falhou';
    case 'unavailable':
      return 'Indisponível';
    default:
      return status;
  }
}

export function formatDriverDocumentStatusForUser(status: string): string {
  switch (status) {
    case 'approved':
      return 'Validado';
    case 'pending':
      return 'Pendente';
    case 'rejected':
      return 'Rejeitado';
    default:
      return status;
  }
}

export function formatDriverOverallTierForUser(tier: string): string {
  switch (tier) {
    case 'verified_full':
      return 'Totalmente verificado';
    case 'pending_validation':
      return 'Em validação';
    case 'incomplete':
      return 'Incompleto';
    default:
      return tier;
  }
}

// ============================================================================
// 1. CRYPTO-SAFE RANDOM PIN & DETERMINISTIC HASHING
// ============================================================================

export function generateFourDigitTripPin(): string {
  const g = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (g && typeof g.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    g.getRandomValues(arr);
    const num = 1000 + (arr[0] % 9000);
    return String(num);
  }
  const fallback = 1000 + Math.floor(Math.random() * 9000);
  return String(fallback);
}

export function generatePinSalt(seed = ''): string {
  const g = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (g && typeof g.getRandomValues === 'function') {
    const arr = new Uint32Array(2);
    g.getRandomValues(arr);
    return `${arr[0].toString(16)}${arr[1].toString(16)}`;
  }
  return sha256HexSync(`${Date.now()}_${seed}`).slice(0, 16);
}

export function hashTripPin(tripId: string, pin: string, salt: string): string {
  const cleanPin = (pin ?? '').replace(/\D+/g, '').trim();
  return sha256HexSync(`mz_pin:${tripId}:${cleanPin}:${salt}`);
}

export function buildTripCode(seqHint?: number): string {
  const n =
    typeof seqHint === 'number' && Number.isFinite(seqHint) && seqHint > 0
      ? Math.floor(seqHint)
      : Math.floor(100000 + (Date.now() % 900000));
  return `VS-${String(n).padStart(6, '0')}`;
}

export function buildTripPinSmsMessage(pin: string): string {
  const cleanPin = (pin ?? '').replace(/\D+/g, '').slice(0, 4);
  return `MOZFÁCIL: O seu PIN de segurança para confirmar a viagem é ${cleanPin}. Não partilhe este código com terceiros, excepto para confirmar o início da viagem com o motociclista.`;
}

export function buildSafetyTrustedContactSmsMessage(params: {
  passengerMfCode: string;
  driverMfCode: string;
  origin: string;
  destination: string;
  plateNumber: string;
  tripCode: string;
  startTimeLabel: string;
}): string {
  return [
    `MOZFÁCIL SEGURANÇA: Foi registada uma viagem envolvendo o passageiro ${params.passengerMfCode} e o motociclista ${params.driverMfCode}.`,
    '',
    `Partida: ${params.origin}`,
    `Destino: ${params.destination}`,
    `Veículo: Matrícula ${params.plateNumber}`,
    `Viagem: ${params.tripCode}`,
    `Início: ${params.startTimeLabel}`,
    '',
    'Esta mensagem foi enviada mediante autorização do titular.',
  ].join('\n');
}

// ============================================================================
// 1B. TRÊS MODELOS DE ALERTA DE SEGURANÇA (REUTILIZÁVEIS)
// ============================================================================

export interface SafetyAlertDriverShareParams {
  driverName: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  plate: string;
  brandModel: string;
  driverPhone: string;
  location: string;
  timestamp: string;
}

export function buildDriverShareAlert(params: SafetyAlertDriverShareParams): string {
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a utilizar o serviço de transporte:',
    '',
    `Motorista: ${params.driverName}`,
    `Serviço: ${params.vehicleType}`,
    `Matrícula: ${params.plate}`,
    `Marca/Modelo: ${params.brandModel}`,
    `Contacto: ${params.driverPhone}`,
    '',
    `Localização: ${params.location}`,
    `Data/Hora: ${params.timestamp}`,
    '',
    'Partilhado via MozFácil para minha segurança.',
  ].join('\n');
}

export interface SafetyAlertPassengerParams {
  driverName: string;
  plate: string;
  brandModel: string;
  driverPhone: string;
  origin: string;
  destination: string;
  location: string;
  tripCode: string;
  timestamp: string;
}

export function buildPassengerAlert(params: SafetyAlertPassengerParams): string {
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a utilizar o seguinte motorista:',
    '',
    `Motorista: ${params.driverName}`,
    `Matrícula: ${params.plate}`,
    `Veículo: ${params.brandModel}`,
    `Contacto: ${params.driverPhone}`,
    '',
    'Viagem:',
    `Partida: ${params.origin}`,
    `Destino: ${params.destination}`,
    `GPS: ${params.location}`,
    `Código: ${params.tripCode}`,
    `Data/Hora: ${params.timestamp}`,
    '',
    'Acompanhe esta viagem através da informação partilhada pelo MozFácil.',
  ].join('\n');
}

export interface SafetyAlertDriverParams {
  passengerName: string;
  passengerPhoneIfAuthorized: string;
  origin: string;
  destination: string;
  location: string;
  tripCode: string;
  timestamp: string;
}

export function buildDriverAlert(params: SafetyAlertDriverParams): string {
  return [
    '🛡️ ALERTA DE SEGURANÇA — MOZFÁCIL',
    '',
    'Estou a realizar um transporte para:',
    '',
    `Passageiro: ${params.passengerName}`,
    `Contacto: ${params.passengerPhoneIfAuthorized}`,
    '',
    'Viagem:',
    `Partida: ${params.origin}`,
    `Destino: ${params.destination}`,
    `GPS: ${params.location}`,
    `Código: ${params.tripCode}`,
    `Data/Hora: ${params.timestamp}`,
    '',
    'Informação partilhada para acompanhamento de segurança.',
  ].join('\n');
}

// ============================================================================
// 1C. HELPERS PARA CONSTRUIR ALERTAS A PARTIR DE DADOS REAIS DA VIAGEM
// ============================================================================

import type { MfPrivateIdentityDetails } from '../types/mfIdentity';

export interface TripLocationForAlert {
  gpsAuthorized: boolean;
  coords: MotoSeguroGpsReading | null;
  origin: string;
  destination: string;
}

export function buildTripLocationString(location: TripLocationForAlert): string {
  if (location.gpsAuthorized && location.coords && Number.isFinite(location.coords.lat) && Number.isFinite(location.coords.lng)) {
    return `Lat: ${location.coords.lat.toFixed(6)}, Lng: ${location.coords.lng.toFixed(6)}`;
  }
  if (location.origin || location.destination) {
    return `${location.origin || '—'} → ${location.destination || '—'} (GPS não partilhado)`;
  }
  return 'Localização não disponível (GPS não partilhado)';
}

export function buildTimestampLabel(iso?: string | null): string {
  if (!iso) return new Date().toISOString().replace('T', ' ').slice(0, 19);
  return new Date(iso).toLocaleString('pt-MZ', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'Africa/Maputo',
  });
}

export function buildDriverShareAlertFromTrip(
  trip: MotoSeguroTrip,
  driverPrivate: MfPrivateIdentityDetails | null
): string {
  const location = buildTripLocationString({
    gpsAuthorized: trip.gpsAuthorizedByDriver && trip.gpsEnabled,
    coords: trip.lastGpsCoords || trip.initialGpsCoords,
    origin: trip.origin,
    destination: trip.destination,
  });
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  const driverPhone = driverPrivate?.primaryPhoneE164 || '';
  return buildDriverShareAlert({
    driverName: trip.driverName,
    vehicleType: trip.driverVehicleType,
    plate: trip.driverPlateNumber,
    brandModel: `${trip.driverVehicleBrand} ${trip.driverVehicleModel}`,
    driverPhone,
    location,
    timestamp,
  });
}

export function buildPassengerAlertFromTrip(
  trip: MotoSeguroTrip,
  driverPrivate: MfPrivateIdentityDetails | null
): string {
  const location = buildTripLocationString({
    gpsAuthorized: trip.gpsAuthorizedByDriver && trip.gpsEnabled,
    coords: trip.lastGpsCoords || trip.initialGpsCoords,
    origin: trip.origin,
    destination: trip.destination,
  });
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  const driverPhone = driverPrivate?.primaryPhoneE164 || '';
  return buildPassengerAlert({
    driverName: trip.driverName,
    plate: trip.driverPlateNumber,
    brandModel: `${trip.driverVehicleBrand} ${trip.driverVehicleModel}`,
    driverPhone,
    origin: trip.origin,
    destination: trip.destination,
    location,
    tripCode: trip.tripCode,
    timestamp,
  });
}

export function buildDriverAlertFromTrip(
  trip: MotoSeguroTrip,
  passengerPrivate: MfPrivateIdentityDetails | null,
  includePassengerPhone: boolean
): string {
  const location = buildTripLocationString({
    gpsAuthorized: trip.gpsAuthorizedByDriver && trip.gpsEnabled,
    coords: trip.lastGpsCoords || trip.initialGpsCoords,
    origin: trip.origin,
    destination: trip.destination,
  });
  const timestamp = buildTimestampLabel(trip.startedAtIso || trip.createdAtIso);
  const passengerPhone = includePassengerPhone && passengerPrivate?.primaryPhoneE164
    ? passengerPrivate.primaryPhoneE164
    : 'Não autorizado';
  return buildDriverAlert({
    passengerName: trip.passengerName,
    passengerPhoneIfAuthorized: passengerPhone,
    origin: trip.origin,
    destination: trip.destination,
    location,
    tripCode: trip.tripCode,
    timestamp,
  });
}

// ============================================================================
// 2. DRIVER 4-TIER VERIFICATION & STRICT PII ISOLATION PROJECTIONS
// ============================================================================

export function resolveDriverVerificationBreakdown(input: {
  hasBasicProfile?: boolean;
  mfCode?: string | null;
  mfAccountStatus?: string | null;
  biStatus?: DriverDocumentStatus;
  licenseStatus?: DriverDocumentStatus;
  vehicleStatus?: DriverDocumentStatus;
  biUploaded?: boolean;
  licenseUploaded?: boolean;
  vehicleUploaded?: boolean;
  legacyVerified?: boolean;
}): DriverVerificationBreakdown {
  const profileRegistered = Boolean(input.hasBasicProfile ?? true);
  const mfIdentityValidated = Boolean(
    input.mfCode &&
      isValidSequentialMfCode(input.mfCode) &&
      (input.mfAccountStatus ?? 'active') === 'active'
  );

  const biStatus: DriverDocumentStatus =
    input.biStatus ||
    (input.biUploaded || input.legacyVerified ? 'approved' : 'pending');
  const licenseStatus: DriverDocumentStatus =
    input.licenseStatus ||
    (input.licenseUploaded || input.legacyVerified ? 'approved' : 'pending');
  const vehicleStatus: DriverDocumentStatus =
    input.vehicleStatus ||
    (input.vehicleUploaded || input.legacyVerified ? 'approved' : 'pending');

  const professionalDocsVerified =
    biStatus === 'approved' && licenseStatus === 'approved';
  const vehicleValidated = vehicleStatus === 'approved';

  const allFourComplete =
    profileRegistered &&
    mfIdentityValidated &&
    professionalDocsVerified &&
    vehicleValidated;

  const overallTier = allFourComplete
    ? 'verified_full'
    : profileRegistered && (mfIdentityValidated || professionalDocsVerified || vehicleValidated)
      ? 'pending_validation'
      : 'incomplete';

  const tierLabel =
    overallTier === 'verified_full'
      ? 'Perfil, Identidade MF, Documentos e Veículo Verificados'
      : !mfIdentityValidated
        ? 'Identidade MF pendente de validação'
        : !professionalDocsVerified
          ? 'Documentação profissional pendente de validação'
          : !vehicleValidated
            ? 'Veículo pendente de validação'
            : 'Registo em conclusão';

  return {
    profileRegistered,
    mfIdentityValidated,
    professionalDocsVerified,
    vehicleValidated,
    biStatus,
    licenseStatus,
    vehicleStatus,
    overallTier,
    tierLabel,
  };
}

export function sanitizeDriverPublicProjection(raw: {
  id: string;
  ownerId?: string;
  mfCode?: string;
  fullName: string;
  photo: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  brand: string;
  vehicleModel?: string;
  vehiclePhoto?: string;
  plateNumber: string;
  province: string;
  district: string;
  neighborhood: string;
  servicesDescription: string;
  openingTime: string;
  closingTime: string;
  workingDays: string[];
  phone: string;
  whatsapp: string;
  rating?: number;
  ratingAverage?: number;
  ratingCount?: number;
  completedTripsCount?: number;
  tripsCount?: number;
  roundsTotal?: number;
  verification?: DriverVerificationBreakdown;
}): DriverPublicProjection {
  return {
    id: raw.id,
    ownerId: raw.ownerId,
    mfCode: raw.mfCode && isValidSequentialMfCode(raw.mfCode) ? raw.mfCode.toUpperCase() : '',
    fullName: raw.fullName,
    photo: raw.photo,
    vehicleType: raw.vehicleType,
    brand: raw.brand,
    vehicleModel: raw.vehicleModel || raw.brand,
    vehiclePhoto: raw.vehiclePhoto || raw.photo,
    plateNumber: raw.plateNumber,
    province: raw.province,
    district: raw.district,
    neighborhood: raw.neighborhood,
    servicesDescription: raw.servicesDescription,
    openingTime: raw.openingTime,
    closingTime: raw.closingTime,
    workingDays: raw.workingDays,
    phone: raw.phone,
    whatsapp: raw.whatsapp,
    ratingAverage:
      typeof raw.ratingAverage === 'number'
        ? raw.ratingAverage
        : typeof raw.rating === 'number'
          ? raw.rating
          : 5.0,
    ratingCount: typeof raw.ratingCount === 'number' ? raw.ratingCount : 0,
    completedTripsCount:
      typeof raw.completedTripsCount === 'number'
        ? raw.completedTripsCount
        : typeof raw.tripsCount === 'number'
          ? raw.tripsCount
          : 0,
    roundsTotal: typeof raw.roundsTotal === 'number' ? raw.roundsTotal : 0,
    verification:
      raw.verification ||
      resolveDriverVerificationBreakdown({
        hasBasicProfile: true,
        mfCode: raw.mfCode,
      }),
  };
}

export function buildPassengerOperationalSummaryForDriver(raw: {
  userId?: string;
  mfCode?: string;
  displayName?: string;
  photoUrl?: string;
  maskedPhone?: string;
  safetySharingAutoEnabled?: boolean;
  accountStatus?: string;
}): PassengerSafeOperationalSummary {
  const status =
    raw.accountStatus === 'active' ||
    raw.accountStatus === 'pending' ||
    raw.accountStatus === 'inactive'
      ? raw.accountStatus
      : 'unknown';

  const cleanMasked = (raw.maskedPhone || '').trim();

  return {
    userId: (raw.userId || '').trim(),
    mfCode: (raw.mfCode || '').trim().toUpperCase(),
    displayName: (raw.displayName || '').trim(),
    ...(raw.photoUrl ? { photoUrl: raw.photoUrl } : {}),
    ...(cleanMasked ? { maskedPhone: cleanMasked } : {}),
    ...(typeof raw.safetySharingAutoEnabled === 'boolean'
      ? { safetySharingAutoEnabled: raw.safetySharingAutoEnabled }
      : {}),
    accountStatus: status,
  };
}

export function buildDriverOperationalSummaryForPassenger(
  driver: DriverPublicProjection
): DriverSafeOperationalSummary {
  return {
    providerId: driver.id,
    userId: driver.ownerId || '',
    mfCode: driver.mfCode,
    displayName: driver.fullName,
    photoUrl: driver.photo,
    vehicleType: driver.vehicleType,
    brand: driver.brand,
    vehicleModel: driver.vehicleModel,
    vehiclePhotoUrl: driver.vehiclePhoto,
    plateNumber: driver.plateNumber,
    operationalPhone: driver.phone,
  };
}

// ============================================================================
// 3. MF ELIGIBILITY, CREDITS & TRIP CREATION VALIDATION
// ============================================================================

export interface EligibilityValidationResult {
  eligible: boolean;
  reasonCode:
    | 'OK'
    | 'INVALID_MF'
    | 'INACTIVE_ACCOUNT'
    | 'UNAUTHENTICATED_DRIVER'
    | 'DRIVER_MISSING_MF'
    | 'DRIVER_DOCS_PENDING'
    | 'VEHICLE_NOT_VALIDATED'
    | 'SELF_TRIP_FORBIDDEN'
    | 'INSUFFICIENT_CREDITS'
    | 'DUPLICATE_ACTIVE_TRIP';
  userMessage: string;
  requiresCreditTopUp?: boolean;
}

export function validateTripParticipantsAndEligibility(params: {
  driverUserId?: string | null;
  driverMfCode?: string | null;
  driverVerification: DriverVerificationBreakdown;
  passengerUserId?: string | null;
  passengerMfCode?: string | null;
  passengerAccountStatus?: string | null;
  passengerCreditsBalance?: number;
  requiredCreditsPerTrip?: number;
  existingActiveTrips?: MotoSeguroTrip[];
}): EligibilityValidationResult {
  if (!params.driverUserId) {
    return {
      eligible: false,
      reasonCode: 'UNAUTHENTICATED_DRIVER',
      userMessage: 'O motociclista deve estar autenticado no MOZFÁCIL.',
    };
  }
  if (!params.driverMfCode || !isValidSequentialMfCode(params.driverMfCode)) {
    return {
      eligible: false,
      reasonCode: 'DRIVER_MISSING_MF',
      userMessage:
        'O motociclista deve possuir um Código MF válido e activo antes de registar viagens.',
    };
  }
  if (!params.driverVerification.professionalDocsVerified) {
    return {
      eligible: false,
      reasonCode: 'DRIVER_DOCS_PENDING',
      userMessage:
        'Documentação profissional pendente de validação. Conclua a validação do BI e Carta de Condução para registar viagens.',
    };
  }
  if (!params.driverVerification.vehicleValidated) {
    return {
      eligible: false,
      reasonCode: 'VEHICLE_NOT_VALIDATED',
      userMessage:
        'Veículo pendente de validação. A fotografia e matrícula da motorizada precisam de validação activa.',
    };
  }

  const cleanPassMf = (params.passengerMfCode || '').trim().toUpperCase();
  if (
    !params.passengerUserId ||
    !cleanPassMf ||
    !isValidSequentialMfCode(cleanPassMf) ||
    params.passengerAccountStatus !== 'active'
  ) {
    return {
      eligible: false,
      reasonCode: 'INVALID_MF',
      userMessage: MOTO_SEGURO_LOOKUP_ERROR_MESSAGE,
    };
  }

  if (
    params.passengerUserId === params.driverUserId ||
    cleanPassMf === params.driverMfCode.trim().toUpperCase()
  ) {
    return {
      eligible: false,
      reasonCode: 'SELF_TRIP_FORBIDDEN',
      userMessage:
        'Não é permitido criar uma viagem utilizando o seu próprio Código MF como passageiro.',
    };
  }

  const requiredCredits = Math.max(0, Number(params.requiredCreditsPerTrip ?? 0));
  const passengerCredits = Math.max(0, Number(params.passengerCreditsBalance ?? 0));
  if (requiredCredits > 0 && passengerCredits < requiredCredits) {
    return {
      eligible: false,
      reasonCode: 'INSUFFICIENT_CREDITS',
      requiresCreditTopUp: true,
      userMessage: `O passageiro ${cleanPassMf} não possui créditos suficientes (${requiredCredits} crédito necessário). Deve adquirir créditos no MOZFÁCIL antes de iniciar a viagem.`,
    };
  }

  const activeStates: MotoSeguroTripState[] = [
    'Viagem criada',
    'Aguardando PIN',
    'PIN confirmado',
    'Aguardando confirmação de segurança',
    'Viagem iniciada',
  ];
  const hasActiveDuplicate = (params.existingActiveTrips || []).some(
    (t) =>
      activeStates.includes(t.state) &&
      t.driverUserId === params.driverUserId &&
      t.passengerMfCode.toUpperCase() === cleanPassMf
  );
  if (hasActiveDuplicate) {
    return {
      eligible: false,
      reasonCode: 'DUPLICATE_ACTIVE_TRIP',
      userMessage: `Já existe uma viagem activa ou pendente entre si e o passageiro ${cleanPassMf}. Conclua ou cancele a viagem actual antes de gerar outra.`,
    };
  }

  return {
    eligible: true,
    reasonCode: 'OK',
    userMessage: 'Passageiro e motociclista validados e elegíveis.',
  };
}

// ============================================================================
// 4. 8-STATE TRIP MACHINE & ATOMIC TRIP + PIN CREATION
// ============================================================================

const ALLOWED_STATE_TRANSITIONS: Record<MotoSeguroTripState, MotoSeguroTripState[]> = {
  'Viagem criada': ['Aguardando PIN', 'Viagem cancelada', 'Ocorrência registada'],
  'Aguardando PIN': ['PIN confirmado', 'Viagem cancelada', 'Ocorrência registada'],
  'PIN confirmado': [
    'Aguardando confirmação de segurança',
    'Viagem iniciada',
    'Viagem cancelada',
    'Ocorrência registada',
  ],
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

export function canTransitionMotoSeguroState(
  from: MotoSeguroTripState,
  to: MotoSeguroTripState
): boolean {
  return ALLOWED_STATE_TRANSITIONS[from]?.includes(to) ?? false;
}

export function createInitialSharingConsent(): ParticipantSharingConsentRecord {
  return {
    authorized: false,
    authorizedAtIso: null,
    revokedAtIso: null,
    dispatchedAtIso: null,
    dispatchStatus: 'not_authorized',
    retryCount: 0,
  };
}

export interface SelectiveAutoSafetySharePlan {
  notifyPassengerTrustedContact: boolean;
  notifyDriverTrustedContact: boolean;
  recipientRoles: MotoSeguroParticipantRole[];
  recipientsCount: number;
}

/**
 * Evaluates selective automatic safety sharing ("Partilha automática para segurança"):
 * Notifies ONLY the trusted contact(s) of participant(s) who enabled auto-sharing in their profile.
 * If neither enabled it, sends zero notifications.
 */
export function resolveSelectiveAutoSafetySharePlan(params: {
  passengerAutoShareEnabled?: boolean;
  driverAutoShareEnabled?: boolean;
}): SelectiveAutoSafetySharePlan {
  const notifyPassengerTrustedContact = Boolean(params.passengerAutoShareEnabled);
  const notifyDriverTrustedContact = Boolean(params.driverAutoShareEnabled);
  const recipientRoles: MotoSeguroParticipantRole[] = [];
  if (notifyPassengerTrustedContact) recipientRoles.push('PASSAGEIRO');
  if (notifyDriverTrustedContact) recipientRoles.push('MOTOCICLISTA');
  return {
    notifyPassengerTrustedContact,
    notifyDriverTrustedContact,
    recipientRoles,
    recipientsCount: recipientRoles.length,
  };
}

export function createMotoSeguroTripDraft(params: {
  tripId?: string;
  tripCode?: string;
  driver: DriverPublicProjection;
  passenger: PassengerSafeOperationalSummary;
  origin: string;
  destination: string;
  scheduledDepartureDate?: string;
  scheduledDepartureTime: string;
  passengerAutoShareEnabled?: boolean;
  driverAutoShareEnabled?: boolean;
  creditsRequired?: number;
  nowMs?: number;
}): {
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord;
  plaintextPinForPassengerSmsOnly: string;
  smsMessage: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const tripId = params.tripId || `vst_${nowMs}_${Math.floor(Math.random() * 900 + 100)}`;
  const tripCode = params.tripCode || buildTripCode(Math.floor(100000 + (nowMs % 900000)));
  const pin = generateFourDigitTripPin();
  const salt = generatePinSalt(tripId);
  const pinHash = hashTripPin(tripId, pin, salt);
  const cleanDate = (params.scheduledDepartureDate ?? '').trim();
  const passengerAuto =
    typeof params.passengerAutoShareEnabled === 'boolean'
      ? params.passengerAutoShareEnabled
      : params.passenger.safetySharingAutoEnabled;

  const trip: MotoSeguroTrip = {
    id: tripId,
    tripCode,
    driverId: params.driver.id,
    driverUserId: params.driver.ownerId || '',
    driverMfCode: params.driver.mfCode.toUpperCase(),
    driverName: params.driver.fullName,
    driverPhotoUrl: params.driver.photo,
    driverVehicleType: params.driver.vehicleType,
    driverVehicleBrand: params.driver.brand,
    driverVehicleModel: params.driver.vehicleModel,
    driverVehiclePhotoUrl: params.driver.vehiclePhoto,
    driverPlateNumber: params.driver.plateNumber,
    passengerUserId: params.passenger.userId || '',
    passengerMfCode: params.passenger.mfCode.toUpperCase(),
    passengerName: params.passenger.displayName,
    ...(params.passenger.photoUrl ? { passengerPhotoUrl: params.passenger.photoUrl } : {}),
    origin: params.origin.trim(),
    destination: params.destination.trim(),
    ...(cleanDate ? { scheduledDepartureDate: cleanDate } : {}),
    scheduledDepartureTime: params.scheduledDepartureTime.trim(),
    ...(typeof passengerAuto === 'boolean' ? { passengerAutoShareEnabled: passengerAuto } : {}),
    ...(typeof params.driverAutoShareEnabled === 'boolean'
      ? { driverAutoShareEnabled: params.driverAutoShareEnabled }
      : {}),
    creditsRequired: Math.max(0, Number(params.creditsRequired ?? 0)),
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
    passengerSharingConsent: createInitialSharingConsent(),
    driverSharingConsent: createInitialSharingConsent(),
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
        actorUid: params.driver.ownerId || 'driver',
        actorRole: 'MOTOCICLISTA',
        note: `Viagem ${tripCode} registada para o passageiro ${params.passenger.mfCode}.`,
        timestampIso: nowIso,
      },
      {
        fromState: 'Viagem criada',
        toState: 'Aguardando PIN',
        actorUid: 'sistema',
        actorRole: 'SISTEMA',
        note: 'PIN de 4 dígitos gerado e preparado para confirmação do passageiro.',
        timestampIso: nowIso,
      },
    ],
  };

  const pinSecret: MotoSeguroTripPinSecretRecord = {
    id: tripId,
    tripId,
    driverUserId: params.driver.ownerId || '',
    passengerUserId: params.passenger.userId || '',
    pinHash,
    pinSalt: salt,
    expiresAtMs: nowMs + MOTO_SEGURO_DEFAULT_PIN_TTL_MS,
    attempts: 0,
    maxAttempts: MOTO_SEGURO_PIN_MAX_ATTEMPTS,
    used: false,
    invalidated: false,
    resendCount: 0,
    passengerPinDisplay: pin,
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };

  return {
    trip,
    pinSecret,
    plaintextPinForPassengerSmsOnly: pin,
    smsMessage: buildTripPinSmsMessage(pin),
  };
}

// ============================================================================
// 5. TRANSACTIONAL PIN VALIDATION + 1 ELIGIBLE TRIP = 1 ROUND (R)
// ============================================================================

export interface ConfirmPinAndAwardRoundResult {
  ok: boolean;
  errorCode?:
    | 'UNAUTHORIZED_DRIVER'
    | 'INVALID_STATE'
    | 'PIN_INVALIDATED'
    | 'PIN_ALREADY_USED'
    | 'PIN_EXPIRED'
    | 'MAX_ATTEMPTS_EXCEEDED'
    | 'PIN_INCORRECT';
  message: string;
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord;
  roundEntry: MotoSeguroRoundEntry | null;
}

export function evaluatePinConfirmationAndAwardRound(params: {
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord;
  actorDriverUserId: string;
  enteredPin: string;
  nowMs?: number;
}): ConfirmPinAndAwardRoundResult {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!params.actorDriverUserId || params.actorDriverUserId !== params.trip.driverUserId) {
    return {
      ok: false,
      errorCode: 'UNAUTHORIZED_DRIVER',
      message: 'Apenas o motociclista titular desta viagem pode validar o PIN.',
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  if (params.trip.state !== 'Aguardando PIN') {
    return {
      ok: false,
      errorCode: 'INVALID_STATE',
      message: `A viagem encontra-se no estado "${params.trip.state}" e não aceita confirmação de PIN neste momento.`,
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  if (params.pinSecret.invalidated) {
    return {
      ok: false,
      errorCode: 'PIN_INVALIDATED',
      message: 'O PIN desta viagem foi invalidado porque a viagem foi cancelada.',
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  if (params.pinSecret.used) {
    return {
      ok: false,
      errorCode: 'PIN_ALREADY_USED',
      message: 'Este PIN já foi utilizado. O código é de utilização única.',
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  if (nowMs > params.pinSecret.expiresAtMs) {
    return {
      ok: false,
      errorCode: 'PIN_EXPIRED',
      message: 'O PIN expirou. Reenvie um novo PIN seguro ao passageiro.',
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  if (params.pinSecret.attempts >= params.pinSecret.maxAttempts) {
    return {
      ok: false,
      errorCode: 'MAX_ATTEMPTS_EXCEEDED',
      message: 'Limite máximo de 3 tentativas atingido. Solicite o reenvio de um novo PIN.',
      trip: params.trip,
      pinSecret: params.pinSecret,
      roundEntry: null,
    };
  }

  const candidateHash = hashTripPin(params.trip.id, params.enteredPin, params.pinSecret.pinSalt);
  if (candidateHash !== params.pinSecret.pinHash) {
    const nextAttempts = params.pinSecret.attempts + 1;
    const updatedPinSecret: MotoSeguroTripPinSecretRecord = {
      ...params.pinSecret,
      attempts: nextAttempts,
      updatedAtMs: nowMs,
    };
    const remaining = Math.max(0, params.pinSecret.maxAttempts - nextAttempts);
    return {
      ok: false,
      errorCode: 'PIN_INCORRECT',
      message:
        remaining > 0
          ? `PIN incorrecto. Restam ${remaining} tentativa(s).`
          : 'PIN incorrecto. Limite de 3 tentativas atingido; reenvie um novo PIN.',
      trip: params.trip,
      pinSecret: updatedPinSecret,
      roundEntry: null,
    };
  }

  const shouldAwardRound = !params.trip.roundAwarded;

  const updatedPinSecret: MotoSeguroTripPinSecretRecord = {
    ...params.pinSecret,
    used: true,
    updatedAtMs: nowMs,
  };

  const updatedTrip: MotoSeguroTrip = {
    ...params.trip,
    state: 'Aguardando confirmação de segurança',
    pinConfirmedAtIso: nowIso,
    roundAwarded: true,
    roundAwardedAtIso: params.trip.roundAwardedAtIso || nowIso,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: 'PIN confirmado',
        actorUid: params.actorDriverUserId,
        actorRole: 'MOTOCICLISTA',
        note: 'PIN de 4 dígitos validado com sucesso.',
        timestampIso: nowIso,
      },
      {
        fromState: 'PIN confirmado',
        toState: 'Aguardando confirmação de segurança',
        actorUid: 'sistema',
        actorRole: 'SISTEMA',
        note: shouldAwardRound
          ? '1 Round (R) atribuído automaticamente. Aguardar confirmação visual, capacete e partilha.'
          : 'Aguardar confirmação visual, capacete e partilha.',
        timestampIso: nowIso,
      },
    ],
  };

  const roundEntry: MotoSeguroRoundEntry | null = shouldAwardRound
    ? {
        id: `round_${params.trip.id}`,
        tripId: params.trip.id,
        tripCode: params.trip.tripCode,
        driverProviderId: params.trip.driverId,
        driverUserId: params.trip.driverUserId,
        driverMfCode: params.trip.driverMfCode,
        passengerMfCode: params.trip.passengerMfCode,
        delta: 1,
        status: 'awarded',
        reason: 'Viagem elegível confirmada por PIN (1 R automático).',
        tripStateSnapshot: 'PIN confirmado',
        awardedAtIso: nowIso,
        createdAtMs: nowMs,
        reversedAtIso: null,
      }
    : null;

  return {
    ok: true,
    message: 'PIN confirmado com sucesso! 1 Round (R) adicionado ao painel.',
    trip: updatedTrip,
    pinSecret: updatedPinSecret,
    roundEntry,
  };
}

export function regenerateTripPinSecret(params: {
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord;
  nowMs?: number;
}): {
  ok: boolean;
  message: string;
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord;
  plaintextPinForPassengerSmsOnly?: string;
  smsMessage?: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.trip.state !== 'Aguardando PIN') {
    return {
      ok: false,
      message: 'O PIN só pode ser reenviado enquanto a viagem aguarda confirmação do PIN.',
      trip: params.trip,
      pinSecret: params.pinSecret,
    };
  }

  const newPin = generateFourDigitTripPin();
  const newSalt = generatePinSalt(`${params.trip.id}_${params.pinSecret.resendCount + 1}`);
  const newHash = hashTripPin(params.trip.id, newPin, newSalt);

  const nextSecret: MotoSeguroTripPinSecretRecord = {
    ...params.pinSecret,
    pinHash: newHash,
    pinSalt: newSalt,
    expiresAtMs: nowMs + MOTO_SEGURO_DEFAULT_PIN_TTL_MS,
    attempts: 0,
    used: false,
    invalidated: false,
    resendCount: params.pinSecret.resendCount + 1,
    passengerPinDisplay: newPin,
    updatedAtMs: nowMs,
  };

  const nextTrip: MotoSeguroTrip = {
    ...params.trip,
    pinResendCount: params.trip.pinResendCount + 1,
    pinSmsStatus: 'pending',
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
  };

  return {
    ok: true,
    message: 'Novo PIN de 4 dígitos gerado com segurança.',
    trip: nextTrip,
    pinSecret: nextSecret,
    plaintextPinForPassengerSmsOnly: newPin,
    smsMessage: buildTripPinSmsMessage(newPin),
  };
}

// ============================================================================
// 6. PRE-START VERIFICATIONS, INDEPENDENT SHARING CONSENT & START TRIP
// ============================================================================

export function updateParticipantSharingConsent(params: {
  trip: MotoSeguroTrip;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  authorized: boolean;
  nowMs?: number;
}): { ok: boolean; message: string; trip: MotoSeguroTrip } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (
    params.actorRole === 'PASSAGEIRO' &&
    params.actorUid !== params.trip.passengerUserId
  ) {
    return {
      ok: false,
      message: 'Não autorizado: apenas o passageiro titular pode gerir o próprio consentimento.',
      trip: params.trip,
    };
  }
  if (
    params.actorRole === 'MOTOCICLISTA' &&
    params.actorUid !== params.trip.driverUserId
  ) {
    return {
      ok: false,
      message: 'Não autorizado: apenas o motociclista titular pode gerir o próprio consentimento.',
      trip: params.trip,
    };
  }

  const targetKey =
    params.actorRole === 'PASSAGEIRO'
      ? 'passengerSharingConsent'
      : 'driverSharingConsent';
  const current = params.trip[targetKey];

  if (current.dispatchStatus === 'sent' && !params.authorized) {
    return {
      ok: false,
      message:
        'A partilha com o seu contacto de confiança já foi enviada e não pode ser revogada retroactivamente.',
      trip: params.trip,
    };
  }

  const updatedConsent: ParticipantSharingConsentRecord = params.authorized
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

  return {
    ok: true,
    message: params.authorized
      ? 'Autorização de partilha registada com data e hora.'
      : 'Autorização de partilha desactivada/revogada antes do envio.',
    trip: {
      ...params.trip,
      [targetKey]: updatedConsent,
      updatedAtMs: nowMs,
      updatedAtIso: nowIso,
    },
  };
}

export function startMotoSeguroTrip(params: {
  trip: MotoSeguroTrip;
  actorDriverUserId: string;
  driverVisualConfirmed: boolean;
  helmetConfirmed: boolean;
  passengerVisualConfirmed?: boolean;
  initialCoords?: MotoSeguroGpsReading | null;
  gpsEnabled?: boolean;
  nowMs?: number;
}): { ok: boolean; message: string; trip: MotoSeguroTrip } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.actorDriverUserId !== params.trip.driverUserId) {
    return {
      ok: false,
      message: 'Apenas o motociclista associado à viagem pode iniciar o percurso.',
      trip: params.trip,
    };
  }

  if (
    !params.trip.pinConfirmedAtIso ||
    (params.trip.state !== 'PIN confirmado' &&
      params.trip.state !== 'Aguardando confirmação de segurança')
  ) {
    return {
      ok: false,
      message:
        'Não é possível iniciar a viagem antes da confirmação obrigatória do PIN pelo passageiro.',
      trip: params.trip,
    };
  }

  const nextDriverVisual =
    params.driverVisualConfirmed || params.trip.driverVisualConfirmed;
  const nextHelmet = params.helmetConfirmed || params.trip.helmetConfirmed;
  const nextPassengerVisual =
    params.passengerVisualConfirmed !== undefined
      ? params.passengerVisualConfirmed
      : params.trip.passengerVisualConfirmed;

  if (!nextDriverVisual) {
    return {
      ok: false,
      message: 'Confirme visualmente a identidade do passageiro antes de iniciar.',
      trip: params.trip,
    };
  }

  if (!nextHelmet) {
    return {
      ok: false,
      message: `Obrigatório confirmar segurança rodoviária: "${MOTO_SEGURO_HELMET_CONFIRMATION_LABEL}"`,
      trip: params.trip,
    };
  }

  const initialGps = params.initialCoords || params.trip.initialGpsCoords || null;
  const gpsActive = Boolean(params.gpsEnabled && initialGps);

  const updatedTrip: MotoSeguroTrip = {
    ...params.trip,
    state: 'Viagem iniciada',
    driverVisualConfirmed: nextDriverVisual,
    driverVisualConfirmedAtIso: params.trip.driverVisualConfirmedAtIso || nowIso,
    passengerVisualConfirmed: nextPassengerVisual,
    passengerVisualConfirmedAtIso:
      nextPassengerVisual && !params.trip.passengerVisualConfirmedAtIso
        ? nowIso
        : params.trip.passengerVisualConfirmedAtIso,
    helmetConfirmed: nextHelmet,
    helmetConfirmedAtIso: params.trip.helmetConfirmedAtIso || nowIso,
    gpsEnabled: gpsActive,
    initialGpsCoords: initialGps,
    lastGpsCoords: initialGps,
    lastGpsUpdatedAtMs: initialGps ? initialGps.recordedAtMs : null,
    startedAtIso: nowIso,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: 'Viagem iniciada',
        actorUid: params.actorDriverUserId,
        actorRole: 'MOTOCICLISTA',
        note: 'Identidade verificada, capacete confirmado e viagem iniciada.',
        timestampIso: nowIso,
      },
    ],
  };

  return {
    ok: true,
    message: 'Viagem iniciada com sucesso.',
    trip: updatedTrip,
  };
}

// ============================================================================
// 7. GPS ACTIVE-ONLY TRACKING & STALENESS DETECTION
// ============================================================================

export function recordActiveTripGpsReading(params: {
  trip: MotoSeguroTrip;
  lat: number;
  lng: number;
  accuracyMeters?: number;
  source?: MotoSeguroGpsSource;
  batteryLevelPct?: number | null;
  nowMs?: number;
}): { ok: boolean; message: string; trip: MotoSeguroTrip } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (
    params.trip.state !== 'Viagem iniciada' &&
    params.trip.state !== 'Ocorrência registada'
  ) {
    return {
      ok: false,
      message: 'A recolha de GPS é permitida apenas durante uma viagem activa.',
      trip: params.trip,
    };
  }

  if (!Number.isFinite(params.lat) || !Number.isFinite(params.lng)) {
    return {
      ok: false,
      message: 'Coordenadas GPS inválidas.',
      trip: params.trip,
    };
  }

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

  const reading: MotoSeguroGpsReading = {
    lat: Number(params.lat.toFixed(6)),
    lng: Number(params.lng.toFixed(6)),
    ...(cleanAccuracy !== undefined ? { accuracyMeters: cleanAccuracy } : {}),
    source: params.source || 'MOTOCICLISTA_GPS',
    ...(cleanBattery !== null ? { batteryLevelPct: cleanBattery } : {}),
    recordedAtMs: nowMs,
    recordedAtIso: nowIso,
  };

  let alerts: MotoSeguroTripAlert[] = Array.isArray(params.trip.alerts)
    ? [...params.trip.alerts]
    : [];

  if (cleanBattery !== null && cleanBattery <= LOW_BATTERY_THRESHOLD_PCT) {
    alerts = appendDeduplicatedTripAlert(alerts, {
      id: `alert_bat_${params.trip.id}`,
      dedupKey: `bat_low_${params.trip.id}`,
      type: 'BATERIA_FRACA',
      severity: 'warning',
      title: 'Bateria fraca detectada no dispositivo',
      description: `Nível real de bateria em ${cleanBattery}%. Considere activar o GPS de apoio do passageiro com consentimento.`,
      createdAtMs: nowMs,
      createdAtIso: nowIso,
      requiresUserConfirmation: false,
      resolved: false,
    });
  }

  const deviation = evaluateRouteDeviation({
    point: { lat: reading.lat, lng: reading.lng, accuracyMeters: reading.accuracyMeters },
    referenceRoute: params.trip.referenceRoute || null,
  });

  if (deviation.evaluated && deviation.deviated && deviation.distanceMeters !== null) {
    alerts = appendDeduplicatedTripAlert(alerts, {
      id: `alert_dev_${params.trip.id}`,
      dedupKey: `route_dev_${params.trip.id}`,
      type: 'DESVIO_DE_PERCURSO',
      severity: 'warning',
      title: 'Desvio de percurso detectado',
      description: `Desvio real de ${deviation.distanceMeters}m face ao percurso de referência (precisão: ${reading.accuracyMeters}m).`,
      createdAtMs: nowMs,
      createdAtIso: nowIso,
      requiresUserConfirmation: true,
      resolved: false,
    });
  }

  return {
    ok: true,
    message: 'Localização GPS actualizada.',
    trip: {
      ...params.trip,
      gpsEnabled: true,
      gpsWatchStatus: 'active',
      lastGpsErrorCode: null,
      ...(cleanBattery !== null ? { lastBatteryPct: cleanBattery } : {}),
      initialGpsCoords: params.trip.initialGpsCoords || reading,
      lastGpsCoords: reading,
      lastGpsUpdatedAtMs: nowMs,
      alerts,
      updatedAtMs: nowMs,
      updatedAtIso: nowIso,
    },
  };
}

export function evaluateMotoSeguroGpsState(
  trip: MotoSeguroTrip,
  nowMs: number = Date.now()
): MotoSeguroGpsEvaluation {
  const activeForTracking =
    trip.state === 'Viagem iniciada' || trip.state === 'Ocorrência registada';

  if (!activeForTracking) {
    return {
      visibleToAuthorized: false,
      isLiveAndFresh: false,
      statusLabel:
        trip.state === 'Viagem concluída' || trip.state === 'Viagem cancelada'
          ? 'Recolha GPS encerrada após término da viagem.'
          : 'Localização disponível apenas após o início efectivo da viagem.',
      warningMessage: null,
      lastValidCoords: trip.lastGpsCoords,
    };
  }

  const isWatchBlocked =
    trip.gpsWatchStatus === 'permission_denied' ||
    trip.gpsWatchStatus === 'signal_lost' ||
    trip.gpsWatchStatus === 'unavailable' ||
    trip.gpsWatchStatus === 'stale';

  if (
    isWatchBlocked ||
    !trip.gpsEnabled ||
    !trip.lastGpsCoords ||
    !trip.lastGpsUpdatedAtMs ||
    nowMs - trip.lastGpsUpdatedAtMs > MOTO_SEGURO_GPS_STALE_THRESHOLD_MS
  ) {
    const specificWarning =
      trip.gpsWatchStatus === 'permission_denied'
        ? 'Permissão de localização recusada no dispositivo. Activar GPS ou solicitar apoio com consentimento do passageiro.'
        : trip.gpsWatchStatus === 'signal_lost'
          ? 'Sinal GPS perdido no dispositivo. A exibir apenas a última localização real conhecida.'
          : trip.gpsWatchStatus === 'unavailable'
            ? 'Geolocalização indisponível neste dispositivo ou navegador.'
            : 'A última localização válida preservada pode não corresponder à posição actual por falta de GPS ou ligação à internet.';

    return {
      visibleToAuthorized: true,
      isLiveAndFresh: false,
      statusLabel: MOTO_SEGURO_GPS_STALE_MESSAGE,
      warningMessage: specificWarning,
      lastValidCoords: trip.lastGpsCoords,
    };
  }

  return {
    visibleToAuthorized: true,
    isLiveAndFresh: true,
    statusLabel:
      trip.lastGpsCoords.source === 'PASSAGEIRO_APOIO'
        ? 'GPS de apoio do passageiro activo'
        : 'GPS em tempo real activo',
    warningMessage: null,
    lastValidCoords: trip.lastGpsCoords,
  };
}

// ============================================================================
// 8. BILATERAL SOS & CANCELLATION & COMPLETION MODES
// ============================================================================

export function buildSosOccurrence(params: {
  trip: MotoSeguroTrip;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  reason: string;
  trustedContactNotified?: boolean;
  trustedContactNote?: string;
  nowMs?: number;
}): {
  ok: boolean;
  message: string;
  trip: MotoSeguroTrip;
  incident: MotoSeguroSosIncident | null;
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (
    params.trip.state !== 'Viagem iniciada' &&
    params.trip.state !== 'Ocorrência registada' &&
    params.trip.state !== 'PIN confirmado' &&
    params.trip.state !== 'Aguardando confirmação de segurança'
  ) {
    return {
      ok: false,
      message: 'O botão SOS está disponível apenas durante viagens activas.',
      trip: params.trip,
      incident: null,
    };
  }

  const incident: MotoSeguroSosIncident = {
    id: `sos_${params.trip.id}_${nowMs}`,
    tripId: params.trip.id,
    tripCode: params.trip.tripCode,
    driverUserId: params.trip.driverUserId,
    driverMfCode: params.trip.driverMfCode,
    passengerUserId: params.trip.passengerUserId,
    passengerMfCode: params.trip.passengerMfCode,
    triggeredByRole: params.actorRole,
    triggeredByUid: params.actorUid,
    reason: params.reason.trim() || `Alerta SOS accionado pelo ${params.actorRole}.`,
    status: 'active',
    lastKnownCoords: params.trip.lastGpsCoords,
    securityChannelsNotified: true,
    trustedContactNotified: Boolean(params.trustedContactNotified),
    trustedContactNotificationNote:
      params.trustedContactNote ||
      'Verifique as instruções de emergência e contacte as autoridades (112) em perigo imediato.',
    createdAtMs: nowMs,
    createdAtIso: nowIso,
  };

  const nextTrip: MotoSeguroTrip = {
    ...params.trip,
    state: 'Ocorrência registada',
    sosActive: true,
    sosTriggeredByRole: params.actorRole,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: 'Ocorrência registada',
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        note: `SOS accionado por ${params.actorRole}: ${incident.reason}`,
        timestampIso: nowIso,
      },
    ],
  };

  return {
    ok: true,
    message: 'Alerta SOS registado no histórico da viagem.',
    trip: nextTrip,
    incident,
  };
}

export function cancelAccidentalSosAlert(params: {
  trip: MotoSeguroTrip;
  incident: MotoSeguroSosIncident;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole;
  cancelReason: string;
  nowMs?: number;
}): {
  ok: boolean;
  message: string;
  trip: MotoSeguroTrip;
  incident: MotoSeguroSosIncident;
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanReason = (params.cancelReason || '').trim();
  if (cleanReason.length < 4) {
    return {
      ok: false,
      message: 'Indique uma justificação breve para cancelar o alerta acidental.',
      trip: params.trip,
      incident: params.incident,
    };
  }

  const nextIncident: MotoSeguroSosIncident = {
    ...params.incident,
    status: 'cancelled_accidental',
    cancelledByRole: params.actorRole,
    cancelReason: cleanReason,
    cancelledAtIso: nowIso,
  };

  const restoredState: MotoSeguroTripState = params.trip.startedAtIso
    ? 'Viagem iniciada'
    : 'Aguardando confirmação de segurança';

  const nextTrip: MotoSeguroTrip = {
    ...params.trip,
    state: restoredState,
    sosActive: false,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: restoredState,
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        note: `Alerta SOS acidental cancelado por ${params.actorRole}. Motivo: ${cleanReason}`,
        timestampIso: nowIso,
      },
    ],
  };

  return {
    ok: true,
    message: 'Alerta acidental cancelado e registado para auditoria.',
    trip: nextTrip,
    incident: nextIncident,
  };
}

export function completeMotoSeguroTripState(params: {
  trip: MotoSeguroTrip;
  mode:
    | 'driver_requests_completion'
    | 'passenger_confirms'
    | 'alternative_controlled_closure';
  actorUid: string;
  actorRole: MotoSeguroParticipantRole | 'ADMIN';
  finalCoords?: MotoSeguroGpsReading | null;
  alternativeClosureReason?: string;
  nowMs?: number;
}): { ok: boolean; message: string; trip: MotoSeguroTrip } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.trip.state === 'Viagem cancelada') {
    return {
      ok: false,
      message: 'Uma viagem cancelada não pode ser concluída.',
      trip: params.trip,
    };
  }

  if (
    params.mode === 'driver_requests_completion' &&
    params.trip.state !== 'Viagem iniciada' &&
    params.trip.state !== 'Ocorrência registada'
  ) {
    return {
      ok: false,
      message: 'A viagem precisa de estar iniciada antes de ser concluída.',
      trip: params.trip,
    };
  }

  let nextSubtype: MotoSeguroCompletionSubtype = params.trip.completionSubtype;
  if (params.mode === 'driver_requests_completion') {
    nextSubtype = 'Viagem concluída pelo motociclista, aguardando confirmação';
  } else if (params.mode === 'passenger_confirms') {
    nextSubtype = 'Viagem concluída e confirmada';
  } else if (params.mode === 'alternative_controlled_closure') {
    if (!params.alternativeClosureReason || params.alternativeClosureReason.trim().length < 5) {
      return {
        ok: false,
        message: 'Registe o motivo do encerramento por procedimento alternativo.',
        trip: params.trip,
      };
    }
    nextSubtype = 'Viagem encerrada por procedimento alternativo';
  }

  const archivedCoords = params.finalCoords || params.trip.lastGpsCoords || null;

  const updatedTrip: MotoSeguroTrip = {
    ...params.trip,
    state: 'Viagem concluída',
    completionSubtype: nextSubtype,
    gpsEnabled: false, // Stop continuous GPS capture immediately on completion
    lastGpsCoords: archivedCoords,
    sosActive: false,
    completedAtIso: params.trip.completedAtIso || nowIso,
    alternativeClosureReason: params.alternativeClosureReason?.trim(),
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: 'Viagem concluída',
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        note: nextSubtype,
        timestampIso: nowIso,
      },
    ],
  };

  return {
    ok: true,
    message: nextSubtype,
    trip: updatedTrip,
  };
}

export function cancelMotoSeguroTripState(params: {
  trip: MotoSeguroTrip;
  pinSecret?: MotoSeguroTripPinSecretRecord | null;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole | 'ADMIN';
  reason: string;
  nowMs?: number;
}): {
  ok: boolean;
  message: string;
  trip: MotoSeguroTrip;
  pinSecret: MotoSeguroTripPinSecretRecord | null;
  roundReversalEntry: MotoSeguroRoundEntry | null;
} {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (params.trip.state === 'Viagem concluída' || params.trip.state === 'Viagem cancelada') {
    return {
      ok: false,
      message: 'Não é possível cancelar uma viagem já encerrada.',
      trip: params.trip,
      pinSecret: params.pinSecret ?? null,
      roundReversalEntry: null,
    };
  }

  const cleanReason = (params.reason || '').trim();
  if (cleanReason.length < 4) {
    return {
      ok: false,
      message: 'Indique o motivo do cancelamento (ex.: divergência de identidade, desistência).',
      trip: params.trip,
      pinSecret: params.pinSecret ?? null,
      roundReversalEntry: null,
    };
  }

  // Reversal rule (Section 13.5): if cancelled BEFORE effective start and an R was awarded, log -1 reversal preserving original entry
  const cancelledBeforeStart = !params.trip.startedAtIso;
  const shouldReverseRound =
    cancelledBeforeStart && params.trip.roundAwarded && !params.trip.roundReversed;

  const roundReversalEntry: MotoSeguroRoundEntry | null = shouldReverseRound
    ? {
        id: `rev_${params.trip.id}`,
        tripId: params.trip.id,
        tripCode: params.trip.tripCode,
        driverProviderId: params.trip.driverId,
        driverUserId: params.trip.driverUserId,
        driverMfCode: params.trip.driverMfCode,
        passengerMfCode: params.trip.passengerMfCode,
        delta: -1,
        status: 'reversed',
        reason: `Reversão automática de Round por cancelamento antes do início (${cleanReason}).`,
        tripStateSnapshot: 'Viagem cancelada',
        awardedAtIso: nowIso,
        createdAtMs: nowMs,
        reversedAtIso: nowIso,
      }
    : null;

  const invalidatedPin: MotoSeguroTripPinSecretRecord | null = params.pinSecret
    ? {
        ...params.pinSecret,
        invalidated: true,
        updatedAtMs: nowMs,
      }
    : null;

  const cancelledTrip: MotoSeguroTrip = {
    ...params.trip,
    state: 'Viagem cancelada',
    completionSubtype: 'Viagem cancelada',
    gpsEnabled: false,
    sosActive: false,
    roundReversed: params.trip.roundReversed || shouldReverseRound,
    cancellationReason: cleanReason,
    cancelledByRole: params.actorRole,
    cancelledAtIso: nowIso,
    updatedAtMs: nowMs,
    updatedAtIso: nowIso,
    stateHistory: [
      ...params.trip.stateHistory,
      {
        fromState: params.trip.state,
        toState: 'Viagem cancelada',
        actorUid: params.actorUid,
        actorRole: params.actorRole,
        note: `Cancelada por ${params.actorRole}: ${cleanReason}`,
        timestampIso: nowIso,
      },
    ],
  };

  return {
    ok: true,
    message: shouldReverseRound
      ? 'Viagem cancelada, PIN invalidado e Round revertido no histórico.'
      : 'Viagem cancelada e PIN invalidado.',
    trip: cancelledTrip,
    pinSecret: invalidatedPin,
    roundReversalEntry,
  };
}

// ============================================================================
// 9. OPERATIONAL ACCOUNTING & BILATERAL STAR RATINGS (STARS ONLY)
// ============================================================================

export function computeDriverAccountingSummary(params: {
  driverProviderId: string;
  driverUserId: string;
  trips: MotoSeguroTrip[];
  roundEntries: MotoSeguroRoundEntry[];
  ratings: MotoSeguroStarRating[];
}): MotoSeguroDriverAccountingSummary {
  const driverTrips = params.trips.filter(
    (t) =>
      t.driverId === params.driverProviderId ||
      (params.driverUserId && t.driverUserId === params.driverUserId)
  );
  const totalSolicitacoes = driverTrips.length;
  const totalConfirmadasPin = driverTrips.filter((t) => Boolean(t.pinConfirmedAtIso)).length;
  const totalIniciadas = driverTrips.filter((t) => Boolean(t.startedAtIso)).length;
  const totalConcluidas = driverTrips.filter((t) => t.state === 'Viagem concluída').length;
  const totalCanceladas = driverTrips.filter((t) => t.state === 'Viagem cancelada').length;

  const driverRounds = params.roundEntries.filter(
    (r) =>
      r.driverProviderId === params.driverProviderId ||
      (params.driverUserId && r.driverUserId === params.driverUserId)
  );
  const roundsConquistados = Math.max(
    0,
    driverRounds.reduce((acc, item) => acc + (Number(item.delta) || 0), 0)
  );

  const driverRatings = params.ratings.filter(
    (r) =>
      r.targetRole === 'MOTOCICLISTA' &&
      r.moderationStatus !== 'removed_by_admin' &&
      (r.targetProviderId === params.driverProviderId ||
        (params.driverUserId && r.targetUid === params.driverUserId))
  );
  const numeroAvaliacoes = driverRatings.length;
  const mediaEstrelas =
    numeroAvaliacoes > 0
      ? Number(
          (
            driverRatings.reduce((sum, r) => sum + Number(r.stars), 0) /
            numeroAvaliacoes
          ).toFixed(2)
        )
      : 0;

  const percentagemConclusao =
    totalConfirmadasPin > 0
      ? Math.round((totalConcluidas / totalConfirmadasPin) * 100)
      : 0;

  return {
    totalSolicitacoes,
    totalConfirmadasPin,
    totalIniciadas,
    totalConcluidas,
    totalCanceladas,
    roundsConquistados,
    mediaEstrelas,
    numeroAvaliacoes,
    percentagemConclusao,
  };
}

export function validateAndCreateStarRating(params: {
  trip: MotoSeguroTrip | null;
  raterUid: string;
  raterRole: MotoSeguroParticipantRole;
  stars: number;
  comment?: string;
  existingRatingsForTrip: MotoSeguroStarRating[];
  nowMs?: number;
}): { ok: boolean; message: string; rating: MotoSeguroStarRating | null } {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (!params.trip) {
    return {
      ok: false,
      message: 'Não é possível avaliar uma viagem inexistente.',
      rating: null,
    };
  }

  if (params.trip.state !== 'Viagem concluída') {
    return {
      ok: false,
      message: 'A classificação por estrelas fica disponível apenas após a conclusão da viagem.',
      rating: null,
    };
  }

  const expectedUid =
    params.raterRole === 'PASSAGEIRO'
      ? params.trip.passengerUserId
      : params.trip.driverUserId;
  if (!params.raterUid || params.raterUid !== expectedUid) {
    return {
      ok: false,
      message: 'Apenas os dois intervenientes desta viagem podem registar avaliação.',
      rating: null,
    };
  }

  if (!Number.isInteger(params.stars) || params.stars < 1 || params.stars > 5) {
    return {
      ok: false,
      message: 'Seleccione uma classificação válida de 1 a 5 estrelas.',
      rating: null,
    };
  }

  const deterministicId = `${params.trip.id}_${params.raterRole}`;
  const duplicate = params.existingRatingsForTrip.some(
    (r) => r.id === deterministicId || r.raterRole === params.raterRole
  );
  if (duplicate) {
    return {
      ok: false,
      message:
        'Já submeteu a sua avaliação por estrelas para esta viagem. Não são permitidas duplicações nem alterações.',
      rating: null,
    };
  }

  const targetRole: MotoSeguroParticipantRole =
    params.raterRole === 'PASSAGEIRO' ? 'MOTOCICLISTA' : 'PASSAGEIRO';

  const rating: MotoSeguroStarRating = {
    id: deterministicId,
    tripId: params.trip.id,
    tripCode: params.trip.tripCode,
    raterRole: params.raterRole,
    raterUid: params.raterUid,
    raterMfCode:
      params.raterRole === 'PASSAGEIRO'
        ? params.trip.passengerMfCode
        : params.trip.driverMfCode,
    targetRole,
    targetUid:
      targetRole === 'MOTOCICLISTA'
        ? params.trip.driverUserId
        : params.trip.passengerUserId,
    targetProviderId: targetRole === 'MOTOCICLISTA' ? params.trip.driverId : undefined,
    targetMfCode:
      targetRole === 'MOTOCICLISTA'
        ? params.trip.driverMfCode
        : params.trip.passengerMfCode,
    stars: params.stars as 1 | 2 | 3 | 4 | 5,
    comment: (params.comment || '').trim().slice(0, 400),
    moderationStatus: 'clean',
    createdAtMs: nowMs,
    createdAtIso: nowIso,
  };

  return {
    ok: true,
    message: 'Avaliação por estrelas registada com sucesso!',
    rating,
  };
}

export function shouldRevealCounterpartRating(params: {
  trip: MotoSeguroTrip;
  ratingsForTrip: MotoSeguroStarRating[];
  viewerRole: MotoSeguroParticipantRole;
  nowMs?: number;
}): {
  revealed: boolean;
  counterpartRating: MotoSeguroStarRating | null;
  reason: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const viewerRating = params.ratingsForTrip.find((r) => r.raterRole === params.viewerRole);
  const counterpartRole: MotoSeguroParticipantRole =
    params.viewerRole === 'PASSAGEIRO' ? 'MOTOCICLISTA' : 'PASSAGEIRO';
  const counterpartRating =
    params.ratingsForTrip.find((r) => r.raterRole === counterpartRole) || null;

  if (!counterpartRating) {
    return {
      revealed: false,
      counterpartRating: null,
      reason: 'O outro interveniente ainda não avaliou esta viagem.',
    };
  }

  const completedMs = params.trip.completedAtIso
    ? Date.parse(params.trip.completedAtIso)
    : params.trip.updatedAtMs;
  const windowElapsed =
    Number.isFinite(completedMs) &&
    nowMs - completedMs >= MOTO_SEGURO_RATING_REVEAL_WINDOW_MS;

  if (viewerRating || windowElapsed) {
    return {
      revealed: true,
      counterpartRating,
      reason: viewerRating
        ? 'Ambos concluíram a avaliação.'
        : 'Prazo de avaliação encerrado.',
    };
  }

  return {
    revealed: false,
    counterpartRating: null,
    reason:
      'A avaliação recebida fica oculta até submeter a sua avaliação ou terminar o prazo de 24h.',
  };
}

export function calculateStarRatingAggregate(
  ratings: MotoSeguroStarRating[],
  targetUidOrProviderId: string,
  targetRole: MotoSeguroParticipantRole
): { average: number; count: number; shouldAutoSuspend: boolean } {
  const valid = ratings.filter(
    (r) =>
      r.targetRole === targetRole &&
      r.moderationStatus !== 'removed_by_admin' &&
      (r.targetUid === targetUidOrProviderId ||
        r.targetProviderId === targetUidOrProviderId)
  );
  if (valid.length === 0) {
    return { average: 0, count: 0, shouldAutoSuspend: false };
  }
  const sum = valid.reduce((acc, r) => acc + Number(r.stars), 0);
  // Section 12.4: An isolated rating must NEVER cause automatic suspension
  return {
    average: Number((sum / valid.length).toFixed(2)),
    count: valid.length,
    shouldAutoSuspend: false,
  };
}
