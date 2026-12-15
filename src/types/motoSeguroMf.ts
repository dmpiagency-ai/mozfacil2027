export type MotoSeguroTripState =
  | 'Viagem criada'
  | 'Aguardando PIN'
  | 'PIN confirmado'
  | 'Aguardando confirmação de segurança'
  | 'Viagem iniciada'
  | 'Viagem concluída'
  | 'Viagem cancelada'
  | 'Ocorrência registada';

export type MotoSeguroCompletionSubtype =
  | 'none'
  | 'Viagem concluída e confirmada'
  | 'Viagem concluída pelo motociclista, aguardando confirmação'
  | 'Viagem encerrada por procedimento alternativo'
  | 'Viagem cancelada';

export type MotoSeguroParticipantRole = 'PASSAGEIRO' | 'MOTOCICLISTA';

export type DriverDocumentStatus = 'approved' | 'pending' | 'rejected';

export type DriverOverallVerificationTier =
  | 'verified_full'
  | 'pending_validation'
  | 'incomplete';

export interface DriverVerificationBreakdown {
  profileRegistered: boolean;
  mfIdentityValidated: boolean;
  professionalDocsVerified: boolean;
  vehicleValidated: boolean;
  biStatus: DriverDocumentStatus;
  licenseStatus: DriverDocumentStatus;
  vehicleStatus: DriverDocumentStatus;
  overallTier: DriverOverallVerificationTier;
  tierLabel: string;
}

export interface DriverPublicProjection {
  id: string;
  ownerId?: string;
  mfCode: string;
  fullName: string;
  photo: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  brand: string;
  vehicleModel: string;
  vehiclePhoto: string;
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
  ratingAverage: number;
  ratingCount: number;
  completedTripsCount: number;
  roundsTotal: number;
  verification: DriverVerificationBreakdown;
}

export interface PassengerSafeOperationalSummary {
  userId?: string;
  mfCode: string;
  displayName: string;
  photoUrl?: string;
  maskedPhone?: string;
  safetySharingAutoEnabled?: boolean;
  accountStatus: 'active' | 'pending' | 'inactive' | 'unknown';
}

export interface DriverSafeOperationalSummary {
  providerId: string;
  userId: string;
  mfCode: string;
  displayName: string;
  photoUrl: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  brand: string;
  vehicleModel: string;
  vehiclePhotoUrl: string;
  plateNumber: string;
  operationalPhone: string;
}

export type SecurityShareDispatchStatus =
  | 'not_authorized'
  | 'pending'
  | 'sent'
  | 'failed'
  | 'unavailable'
  | 'skipped_no_contact'
  | 'revoked';

export interface ParticipantSharingConsentRecord {
  authorized: boolean;
  authorizedAtIso: string | null;
  revokedAtIso: string | null;
  dispatchedAtIso: string | null;
  dispatchStatus: SecurityShareDispatchStatus;
  retryCount: number;
  lastError?: string;
}

export type MotoSeguroGpsSource = 'MOTOCICLISTA_GPS' | 'PASSAGEIRO_APOIO';

export type MotoSeguroGpsWatchStatus =
  | 'idle'
  | 'acquiring'
  | 'active'
  | 'permission_denied'
  | 'signal_lost'
  | 'unavailable'
  | 'stale';

export interface MotoSeguroGpsReading {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  source?: MotoSeguroGpsSource;
  batteryLevelPct?: number | null;
  recordedAtMs: number;
  recordedAtIso: string;
}

export interface MotoSeguroReferencePoint {
  lat: number;
  lng: number;
  label?: string;
}

export type MotoSeguroTripAlertType =
  | 'BATERIA_FRACA'
  | 'GPS_SEM_ACTUALIZACAO'
  | 'DESVIO_DE_PERCURSO'
  | 'SOS_ACTIVADO'
  | 'CANCELAMENTO_POS_CONFIRMACAO';

export interface MotoSeguroTripAlert {
  id: string;
  dedupKey: string;
  type: MotoSeguroTripAlertType;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  description: string;
  createdAtMs: number;
  createdAtIso: string;
  requiresUserConfirmation: boolean;
  userConfirmedSafe?: boolean;
  resolved: boolean;
}

export type MotoSeguroNotificationChannel = 'SMS' | 'WHATSAPP' | 'PORTAL_FAMILIAR' | 'FIRESTORE_IN_APP';

export type MotoSeguroNotificationDeliveryStatus =
  | 'pending'
  | 'sent'
  | 'failed'
  | 'unavailable'
  | 'skipped_no_contact';

export interface MotoSeguroNotificationDeliveryLog {
  id: string;
  dedupKey: string;
  recipientRole: string;
  channel: MotoSeguroNotificationChannel;
  status: MotoSeguroNotificationDeliveryStatus;
  provider?: string;
  errorMessage?: string;
  recordedAtIso: string;
}

export interface MotoSeguroPassengerGpsBackupConsent {
  authorized: boolean;
  authorizedAtIso?: string | null;
  permissionState: 'prompt' | 'granted' | 'denied' | 'unavailable';
}

export interface MotoSeguroFamilyTrackingLinkMeta {
  linkId: string;
  status: 'active' | 'revoked' | 'expired';
  createdAtMs: number;
  expiresAtMs: number;
  createdByUid?: string;
  revokedAtIso?: string | null;
  revokedByUid?: string | null;
  revokedReason?: string | null;
}

export interface MotoSeguroFamilyPortalView {
  tripId: string;
  tripCode: string;
  state: MotoSeguroTripState;
  origin: string;
  destination: string;
  driverName: string;
  driverVehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  driverVehicleBrand: string;
  driverVehicleModel: string;
  driverPlateNumber: string;
  driverOperationalPhone: string;
  passengerName: string;
  gpsStatus: string;
  lastKnownGps: MotoSeguroGpsReading | null;
  startedAtIso: string | null;
  completedAtIso: string | null;
  expiresAtMs: number;
  updatedAtMs: number;
  alerts: Array<{
    id: string;
    type: MotoSeguroTripAlertType;
    severity: 'info' | 'warning' | 'critical';
    title: string;
    createdAtIso: string;
    resolved: boolean;
  }>;
}

export interface MotoSeguroGpsEvaluation {
  visibleToAuthorized: boolean;
  isLiveAndFresh: boolean;
  statusLabel: string;
  warningMessage: string | null;
  lastValidCoords: MotoSeguroGpsReading | null;
}

export interface MotoSeguroStateTransitionLog {
  fromState: MotoSeguroTripState | null;
  toState: MotoSeguroTripState;
  actorUid: string;
  actorRole: MotoSeguroParticipantRole | 'SISTEMA' | 'ADMIN';
  note?: string;
  timestampIso: string;
}

export interface MotoSeguroTrip {
  id: string;
  tripCode: string; // e.g. VS-000125
  driverId: string;
  driverUserId: string;
  driverMfCode: string;
  driverName: string;
  driverPhotoUrl: string;
  driverVehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  driverVehicleBrand: string;
  driverVehicleModel: string;
  driverVehiclePhotoUrl: string;
  driverPlateNumber: string;
  passengerUserId: string;
  passengerMfCode: string;
  passengerName: string;
  passengerPhotoUrl?: string;
  origin: string;
  destination: string;
  scheduledDepartureDate?: string;
  scheduledDepartureTime: string;
  passengerAutoShareEnabled?: boolean;
  driverAutoShareEnabled?: boolean;
  creditsRequired: number;
  creditsVerifiedAtCreation: boolean;
  state: MotoSeguroTripState;
  completionSubtype: MotoSeguroCompletionSubtype;
  pinConfirmedAtIso: string | null;
  pinSmsStatus: 'pending' | 'sent' | 'failed' | 'unavailable';
  pinSmsLastError?: string;
  pinResendCount: number;
  passengerVisualConfirmed: boolean;
  passengerVisualConfirmedAtIso: string | null;
  driverVisualConfirmed: boolean;
  driverVisualConfirmedAtIso: string | null;
  helmetConfirmed: boolean;
  helmetConfirmedAtIso: string | null;
  passengerSharingConsent: ParticipantSharingConsentRecord;
  driverSharingConsent: ParticipantSharingConsentRecord;
  gpsAuthorizedByDriver: boolean;
  gpsEnabled: boolean;
  gpsWatchStatus?: MotoSeguroGpsWatchStatus;
  lastGpsErrorCode?: string | null;
  lastBatteryPct?: number | null;
  referenceRoute?: MotoSeguroReferencePoint[];
  passengerGpsBackupConsent?: MotoSeguroPassengerGpsBackupConsent;
  initialGpsCoords: MotoSeguroGpsReading | null;
  lastGpsCoords: MotoSeguroGpsReading | null;
  lastGpsUpdatedAtMs: number | null;
  alerts?: MotoSeguroTripAlert[];
  deliveryLogs?: MotoSeguroNotificationDeliveryLog[];
  familyTrackingLink?: MotoSeguroFamilyTrackingLinkMeta | null;
  sosActive: boolean;
  sosTriggeredByRole: MotoSeguroParticipantRole | null;
  roundAwarded: boolean;
  roundAwardedAtIso: string | null;
  roundReversed: boolean;
  cancellationReason?: string;
  cancelledByRole?: MotoSeguroParticipantRole | 'ADMIN' | null;
  cancelledAtIso?: string | null;
  alternativeClosureReason?: string;
  startedAtIso: string | null;
  completedAtIso: string | null;
  createdAtMs: number;
  createdAtIso: string;
  updatedAtMs: number;
  updatedAtIso: string;
  stateHistory: MotoSeguroStateTransitionLog[];
}

export interface MotoSeguroTripPinSecretRecord {
  id: string; // Same as tripId
  tripId: string;
  driverUserId: string;
  passengerUserId: string;
  pinHash: string;
  pinSalt: string;
  expiresAtMs: number;
  attempts: number;
  maxAttempts: number;
  used: boolean;
  invalidated: boolean;
  resendCount: number;
  /**
   * Optional passenger-only encrypted/reference value readable ONLY by passengerUserId
   * so an authenticated passenger on-app can confirm if SMS delivery is offline.
   * Driver MUST NEVER have permission to read this document.
   */
  passengerPinDisplay?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type MotoSeguroRoundEntryStatus = 'awarded' | 'reversed' | 'admin_adjusted';

export interface MotoSeguroRoundEntry {
  id: string; // deterministic 'round_<tripId>' or 'adj_<timestamp>'
  tripId: string;
  tripCode: string;
  driverProviderId: string;
  driverUserId: string;
  driverMfCode: string;
  passengerMfCode: string;
  delta: number; // +1 for eligible PIN-confirmed trip, -1 for pre-start reversal
  status: MotoSeguroRoundEntryStatus;
  reason: string;
  authorizedByAdminUid?: string;
  authorizedByAdminName?: string;
  tripStateSnapshot: MotoSeguroTripState;
  awardedAtIso: string;
  createdAtMs: number;
  reversedAtIso?: string | null;
}

export interface MotoSeguroDriverAccountingSummary {
  totalSolicitacoes: number;
  totalConfirmadasPin: number;
  totalIniciadas: number;
  totalConcluidas: number;
  totalCanceladas: number;
  roundsConquistados: number;
  mediaEstrelas: number;
  numeroAvaliacoes: number;
  percentagemConclusao: number;
}

export interface MotoSeguroSosIncident {
  id: string;
  tripId: string;
  tripCode: string;
  driverUserId: string;
  driverMfCode: string;
  passengerUserId: string;
  passengerMfCode: string;
  triggeredByRole: MotoSeguroParticipantRole;
  triggeredByUid: string;
  reason: string;
  status: 'active' | 'cancelled_accidental' | 'resolved';
  lastKnownCoords: MotoSeguroGpsReading | null;
  securityChannelsNotified: boolean;
  trustedContactNotified: boolean;
  trustedContactNotificationNote: string;
  cancelledByRole?: MotoSeguroParticipantRole | 'ADMIN' | null;
  cancelReason?: string;
  cancelledAtIso?: string | null;
  createdAtMs: number;
  createdAtIso: string;
}

export interface MotoSeguroStarRating {
  id: string; // `${tripId}_${raterRole}`
  tripId: string;
  tripCode: string;
  raterRole: MotoSeguroParticipantRole;
  raterUid: string;
  raterMfCode: string;
  targetRole: MotoSeguroParticipantRole;
  targetUid: string;
  targetProviderId?: string;
  targetMfCode: string;
  stars: 1 | 2 | 3 | 4 | 5;
  comment: string;
  moderationStatus: 'clean' | 'reported_under_review' | 'removed_by_admin';
  reportReason?: string;
  reportedByUid?: string;
  createdAtMs: number;
  createdAtIso: string;
}

export interface MotoSeguroSmsLogRecord {
  id: string;
  tripId: string;
  tripCode: string;
  recipientRole: 'PASSAGEIRO_PIN' | 'CONTACTO_CONFIANCA_PASSAGEIRO' | 'CONTACTO_CONFIANCA_MOTOCICLISTA';
  ownerUid: string;
  status: 'sent' | 'failed' | 'unavailable';
  provider: string;
  errorMessage?: string;
  attemptCount: number;
  createdAtIso: string;
  updatedAtIso: string;
}
