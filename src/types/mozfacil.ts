import { Timestamp } from 'firebase/firestore';

export type UserRole = 'visitor' | 'professional' | 'admin';

export type ProfileType = 'independent' | 'service_provider' | 'street_vendor';

export type CoverageAreaType =
  | 'neighborhood'
  | 'district'
  | 'province'
  | 'national'
  | 'selected_locations';

export type DeliveryMode =
  | 'customer_location'
  | 'professional_location'
  | 'both'
  | 'mobile_route';

export type ServiceDeliveryMethod =
  | 'customer_location'
  | 'professional_location'
  | 'both'
  | 'remote';

export type AvailabilityStatus = 'available' | 'unavailable';

export type OperationalState = 'on' | 'off' | 'stop';

export type PublicationStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'rejected'
  | 'suspended';

export type CategoryType = 'profession' | 'specialty';

export type CategoryReviewStatus = 'pending' | 'approved' | 'rejected' | 'merged';

export type MediaFileType = 'profile_photo' | 'work_photo' | 'certificate' | 'video';

export type MediaUploadStatus = 'completed' | 'pending' | 'failed';

export type CompanyEntityType =
  | 'private_company'
  | 'public_institution'
  | 'state_institution'
  | 'ngo'
  | 'agency';

export type CompanyDocType = 'nuit_doc' | 'alvara' | 'statutes' | 'other';

export type CompanyVerificationStatus = 'pending' | 'verified' | 'rejected';

export type AuditOperation =
  | 'utente_registered'
  | 'consultation_debit'
  | 'credit_package_activated'
  | 'referral_link_created'
  | 'referral_attributed'
  | 'referral_qualified'
  | 'referral_rejected'
  | 'referral_reward_credited'
  | 'referral_upline_overridden'
  | 'payment_record_created'
  | 'payment_verified'
  | 'payment_failed'
  | 'payment_cancelled'
  | 'payment_refunded'
  | 'referral_reward_reversed'
  | 'referral_reward_policy_updated'
  | 'promotional_credits_allocated'
  | 'professional_review_submitted'
  | 'company_review_submitted'
  | 'review_moderated'
  | 'profile_created'
  | 'profile_updated'
  | 'profile_status_changed'
  | 'contact_verified'
  | 'category_created'
  | 'category_approved'
  | 'category_rejected'
  | 'category_renamed'
  | 'category_merged'
  | 'category_fields_configured'
  | 'company_created'
  | 'company_updated'
  | 'company_status_changed'
  | 'company_verified'
  | 'company_category_created'
  | 'company_category_approved'
  | 'video_viewed'
  | 'public_place_created'
  | 'public_place_updated'
  | 'consent_recorded'
  | 'mf_identity_issued'
  | 'mf_primary_phone_updated'
  | 'mf_trusted_contact_updated'
  | 'mf_trusted_contact_confirmed'
  | 'pilot_test_credits_granted';

export type PublicPlaceCategory =
  | 'escola_publica'
  | 'hospital_centro_saude'
  | 'tribunal_procuradoria'
  | 'reparticao_direccao'
  | 'posto_administrativo_municipio'
  | 'outro';

export type PublicPlaceOperationalState = 'on' | 'off';

export type PublicPlacePublicationStatus =
  | 'draft'
  | 'published'
  | 'pending_review'
  | 'suspended';

export const PUBLIC_PLACE_CATEGORY_LABELS: Record<PublicPlaceCategory, string> = {
  escola_publica: 'Escola Pública',
  hospital_centro_saude: 'Hospital Público / Centro de Saúde',
  tribunal_procuradoria: 'Tribunal / Procuradoria',
  reparticao_direccao: 'Repartição Pública / Direcção',
  posto_administrativo_municipio: 'Posto Administrativo / Município',
  outro: 'Outro',
};

// ============================================================================
// PHASE 1: REFERRAL, UPLINE, PAYMENT, LEDGER & PROFESSIONAL REVIEW LIFECYCLES
// ============================================================================

/**
 * Referral attribution lifecycle states.
 * Strictly separated from payment states: clicking a link or registering an account
 * NEVER marks a referral as 'qualified' or 'rewarded'.
 */
export type ReferralLifecycleState =
  | 'pending_attribution'
  | 'attributed'
  | 'qualified'
  | 'rejected'
  | 'rewarded';

/**
 * Payment lifecycle states, tracked independently from referral states.
 */
export type PaymentLifecycleState =
  | 'pending'
  | 'processing'
  | 'verified'
  | 'failed'
  | 'refunded'
  | 'cancelled';

export type PaymentMethodType =
  | 'mpesa'
  | 'emola'
  | 'ponto24'
  | 'bank_transfer'
  | 'admin_verified';

export type ReferralTargetEntityType = 'professional' | 'employee' | 'company' | '';

export type ReferralLinkType =
  | 'platform_invite'
  | 'professional_recommendation'
  | 'company_recommendation';

export type ReferralLinkStatus = 'active' | 'paused' | 'revoked';

export type ReferralRewardState =
  | 'pending_qualification'
  | 'approved'
  | 'credited'
  | 'rejected'
  | 'reversed';

export type CreditLedgerEntryType =
  | 'promotional_credit'
  | 'consultation_debit'
  | 'emergency_call_debit'
  | 'payment_topup_credit'
  | 'payment_refund_debit'
  | 'referral_reward_credit'
  | 'referral_reward_reversal_debit'
  | 'admin_adjustment';

/**
 * Explicitly distinguishes credit origins so promotional credits are never treated
 * as real money received from a payment provider or used to qualify referral rewards.
 */
export type CreditSourceCategory =
  | 'promotional_credit'
  | 'purchased_payment_credit'
  | 'consultation_spent_debit'
  | 'referral_reward_credit'
  | 'admin_adjustment';

export type CreditLedgerDirection = 'debit' | 'credit';

export type ProfessionalReviewStatus = 'published' | 'flagged' | 'removed';

// Validation constants synchronized with firebase-blueprint.json & firestore.rules
export const VALIDATION_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 120,
  RESPONSIBLE_NAME_MAX: 120,
  RESPONSIBLE_ROLE_MAX: 80,
  NUIT_MAX: 30,
  PHOTO_URL_MAX: 250000,
  CATEGORY_NAME_MIN: 2,
  CATEGORY_NAME_MAX: 100,
  SPECIALTIES_MAX_COUNT: 10,
  EXPERIENCE_MAX: 80,
  DESCRIPTION_MAX: 2000,
  PHONE_MIN: 3,
  PHONE_MAX: 40,
  EMAIL_MAX: 120,
  PROVINCE_MAX: 80,
  DISTRICT_MAX: 80,
  LOCALITY_MAX: 100,
  NEIGHBORHOOD_MAX: 100,
  STREET_REF_MAX: 250,
  NEAREST_STOP_MAX: 200,
  COVERAGE_LOCATIONS_MAX: 500,
  WORKING_DAYS_SUMMARY_MAX: 200,
  TIME_STRING_MAX: 20,
  ACTIVITY_LABEL_MAX: 100,
  ACTIVITY_PLACEHOLDER_MAX: 150,
  ACTIVITY_VALUE_MAX: 500,
  REJECTION_REASON_MAX: 500,
  SERVICE_NAME_MIN: 2,
  SERVICE_NAME_MAX: 120,
  SERVICE_DESC_MAX: 1000,
  SERVICE_CONDITIONS_MAX: 500,
  SERVICE_PRICE_MAX: 100000000,
  MEDIA_CAPTION_MAX: 200,
  MEDIA_STORAGE_REF_MAX: 300000,
  SCHEDULE_NOTES_MAX: 200,
  AUDIT_DETAILS_MAX: 1000,
  INITIAL_PACKAGE_CREDITS: 0,
  CREDITS_PER_CONSULTATION: 1,
  DIRECT_CONTACT_CREDITS: 50,
  REFERRAL_CODE_MIN: 4,
  REFERRAL_CODE_MAX: 40,
  REFERRAL_REWARD_CREDITS_DEFAULT: 1,
  REVIEW_RATING_MIN: 1,
  REVIEW_RATING_MAX: 5,
  REVIEW_COMMENT_MAX: 600,
  EXTERNAL_PAYMENT_REF_MAX: 120,
  LEGAL_DOC_VERSION_MAX: 40,
  COMPANY_NAME_MAX: 160,
} as const;

export const CURRENT_TERMS_VERSION = '2026.1';
export const CURRENT_PRIVACY_POLICY_VERSION = '2026.1';

export type ConsentSubmissionType =
  | 'utente_registration'
  | 'utente_update'
  | 'professional_registration'
  | 'professional_update'
  | 'professional_draft'
  | 'employee_registration'
  | 'employee_update'
  | 'employee_draft'
  | 'company_registration'
  | 'company_update'
  | 'company_draft'
  | 'public_place_submission';

export type ConsentTargetEntityType =
  | 'user'
  | 'professional'
  | 'employee'
  | 'professional_profile'
  | 'employee_profile'
  | 'company'
  | 'public_place';

export type CreditPackageId = 'pack_1' | 'pack_5' | 'pack_30' | 'pack_100';

export interface CreditPackageOption {
  id: CreditPackageId;
  credits: 1 | 5 | 30 | 100;
  priceMzn: 1 | 5 | 30 | 100;
  creditsLabel: string;
  durationLabel: string;
  durationHours: number;
  badge?: string;
  benefitText: string;
}

export const CREDIT_PACKAGES: readonly CreditPackageOption[] = [
  {
    id: 'pack_1',
    credits: 1,
    priceMzn: 1,
    creditsLabel: '1 crédito',
    durationLabel: '2 horas',
    durationHours: 2,
    badge: 'Início',
    benefitText: '1 crédito — 2 horas',
  },
  {
    id: 'pack_5',
    credits: 5,
    priceMzn: 5,
    creditsLabel: '5 créditos',
    durationLabel: '24 horas',
    durationHours: 24,
    badge: 'Diário',
    benefitText: '5 créditos — 24 horas',
  },
  {
    id: 'pack_30',
    credits: 30,
    priceMzn: 30,
    creditsLabel: '30 créditos',
    durationLabel: '1 semana',
    durationHours: 168,
    badge: 'Mais Popular',
    benefitText: '30 créditos — 1 semana',
  },
  {
    id: 'pack_100',
    credits: 100,
    priceMzn: 100,
    creditsLabel: '100 créditos',
    durationLabel: '1 mês',
    durationHours: 720,
    badge: 'Mensal',
    benefitText: '100 créditos — 1 mês',
  },
] as const;

/**
 * Centralized pricing configuration for the MozFácil credit system.
 * Keeps business values (costs, currency, initial allocations, packages) defined in one
 * typed authority for consistent presentation and maintenance.
 * Note: Database rules and server-side atomic transactions remain the authority for execution.
 */
export const PRICING_CONFIG = {
  CREDITS_PER_CONSULTATION: 1,
  METICAIS_PER_CREDIT: 1,
  INITIAL_WELCOME_CREDITS: 0,
  DIRECT_CONTACT_CREDITS: 50,
  CURRENCY: 'MT',
  CURRENCY_CODE: 'MZN',
  REGISTRATION_FEE_PROFESSIONAL: 0,
  REGISTRATION_FEE_COMPANY: 0,
  REGISTRATION_FEE_PUBLIC_INSTITUTION: 0,
  REGISTRATION_FEE_MOZ_MODA: 0,
  MONTHLY_VISIBILITY_CREDITS_PROFESSIONAL: 100,
  MONTHLY_VISIBILITY_CREDITS_PRIVATE_COMPANY: 300,
  MONTHLY_VISIBILITY_CREDITS_PUBLIC_INSTITUTION: 0,
  MONTHLY_VISIBILITY_CREDITS_MOZ_MODA: 300,
} as const;

export type PricingConfig = typeof PRICING_CONFIG;

export const PUBLIC_INSTITUTION_HONOR_DECLARATION_TEXT =
  'Declaro, sob compromisso de honra, que a instituição que estou a submeter para cadastro no MOZFÁCIL é uma Instituição Pública da República de Moçambique, e não uma entidade privada ou comercial.';

export const PROFESSIONAL_UNIFIED_CONSENT_DECLARATION_TEXT =
  'Ao efectuar o meu cadastro na MOZFÁCIL, declaro que li, compreendi e aceito os Termos e Condições e a Política de Privacidade, e autorizo a MOZFÁCIL a publicar e divulgar os serviços por mim registados na plataforma.';

export const COMPANY_UNIFIED_CONSENT_DECLARATION_TEXT =
  'Ao efectuar o cadastro da minha empresa na MOZFÁCIL, declaro que li, compreendi e aceito os Termos e Condições e a Política de Privacidade, e autorizo a MOZFÁCIL a publicar e divulgar os serviços da empresa por mim registada na plataforma.';

/**
 * Checks whether an entity type represents a public/state institution or public-interest entity
 * eligible for 100% free registration AND free monthly visibility (0 credits/month).
 */
export function isPublicInstitutionEntityType(
  entityType?: CompanyEntityType | string | null
): boolean {
  return (
    entityType === 'public_institution' ||
    entityType === 'state_institution' ||
    entityType === 'agency' ||
    entityType === 'ngo'
  );
}

/**
 * Returns the monthly visibility cost in credits for a given entity kind:
 * - Todos os profissionais: 100 créditos por mês
 * - Todas as empresas privadas: 300 créditos por mês
 * - MOZ MODA (lojas, estilistas e ateliers de moda): 300 créditos por mês
 * - Instituições e empresas públicas: 0 créditos por mês (grátis)
 */
export function getMonthlyVisibilityCreditsForEntity(
  kind: 'professional' | 'moz_moda' | CompanyEntityType
): number {
  if (kind === 'professional') {
    return PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PROFESSIONAL;
  }
  if (kind === 'moz_moda') {
    return PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA;
  }
  if (kind === 'private_company') {
    return PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PRIVATE_COMPANY;
  }
  return PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PUBLIC_INSTITUTION;
}

/**
 * Returns a structured summary of the registration and monthly visibility policy
 * for professionals, private companies, MOZ MODA, or public institutions.
 */
export function getEntityVisibilityPolicySummary(
  kind: 'professional' | 'moz_moda' | CompanyEntityType
): {
  registrationCostCredits: number;
  monthlyVisibilityCredits: number;
  registrationLabel: string;
  visibilityLabel: string;
  badgeText: string;
} {
  if (kind === 'professional') {
    return {
      registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_PROFESSIONAL,
      monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PROFESSIONAL,
      registrationLabel: 'Cadastro grátis',
      visibilityLabel: `${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PROFESSIONAL} créditos por mês`,
      badgeText: `Cadastro grátis · Visibilidade ${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PROFESSIONAL} créditos/mês`,
    };
  }
  if (kind === 'moz_moda') {
    return {
      registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_MOZ_MODA,
      monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA,
      registrationLabel: 'Cadastro grátis',
      visibilityLabel: `${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA} créditos/mês`,
      badgeText: `Cadastro grátis · Visibilidade: ${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA} créditos/mês`,
    };
  }
  if (kind === 'private_company') {
    return {
      registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_COMPANY,
      monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PRIVATE_COMPANY,
      registrationLabel: 'Cadastro grátis',
      visibilityLabel: `${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PRIVATE_COMPANY} créditos por mês`,
      badgeText: `Cadastro grátis · Visibilidade ${PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PRIVATE_COMPANY} créditos/mês`,
    };
  }
  return {
    registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_PUBLIC_INSTITUTION,
    monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_PUBLIC_INSTITUTION,
    registrationLabel: 'Cadastro grátis',
    visibilityLabel: 'Visibilidade grátis (0 créditos/mês)',
    badgeText: 'Cadastro e visibilidade grátis',
  };
}

/** Returns the standard user-facing representation of consultation cost, e.g. "1 crédito (1 MT)" */
export function getConsultationCreditCostFormatted(): string {
  return `${PRICING_CONFIG.CREDITS_PER_CONSULTATION} crédito (${PRICING_CONFIG.CREDITS_PER_CONSULTATION * PRICING_CONFIG.METICAIS_PER_CREDIT} ${PRICING_CONFIG.CURRENCY})`;
}

/** Returns the standard user-facing representation of emergency direct contact cost, e.g. "50 créditos = 50 MT" */
export function getDirectContactCostFormatted(): string {
  return `${PRICING_CONFIG.DIRECT_CONTACT_CREDITS} créditos = ${PRICING_CONFIG.DIRECT_CONTACT_CREDITS * PRICING_CONFIG.METICAIS_PER_CREDIT} ${PRICING_CONFIG.CURRENCY}`;
}

/** Returns the standard user-facing representation of welcome credits, e.g. "0 créditos (0 MT)" */
export function getInitialWelcomeCreditsFormatted(): string {
  return `${PRICING_CONFIG.INITIAL_WELCOME_CREDITS} créditos (${PRICING_CONFIG.INITIAL_WELCOME_CREDITS * PRICING_CONFIG.METICAIS_PER_CREDIT} ${PRICING_CONFIG.CURRENCY})`;
}

/** Formats any arbitrary credit amount with its Meticais equivalence, e.g. "10 créditos (10 MT)" */
export function formatUserCreditBalance(credits: number): string {
  const safeCredits = typeof credits === 'number' && !isNaN(credits) ? credits : 0;
  return `${safeCredits} ${safeCredits === 1 ? 'crédito' : 'créditos'}`;
}

/** Generates the personal referral link for Indique e Ganhe */
export function buildUserReferralLink(userIdOrCode?: string | null): string {
  const host =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mozfacil2027.vercel.app';
  const baseOrigin =
    host.includes('ais-dev-') || host.includes('localhost') || host.includes('127.0.0.1')
      ? 'https://mozfacil2027.vercel.app'
      : host;
  const raw = (userIdOrCode ?? '').trim();
  if (!raw) return baseOrigin;
  if (raw.toUpperCase().startsWith('MF-')) {
    return `${baseOrigin}/?convite=${encodeURIComponent(raw.toUpperCase())}`;
  }
  const code = `MF-${raw.replace(/[^a-zA-Z0-9]/g, '').slice(0, 10).toUpperCase()}`;
  return `${baseOrigin}/?convite=${encodeURIComponent(code)}`;
}

export interface MozUser {
  id: string;
  displayName: string;
  email: string;
  phone: string;
  whatsapp: string;
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter?: string;
  streetOrAvenue?: string;
  mfCode?: string;
  mfSequenceNumber?: number;
  accountStatus?: 'active' | 'inactive' | 'pending';
  primaryPhoneStatus?: 'pending' | 'confirmed';
  primaryPhoneCountryCode?: string;
  referredByMfCode?: string;
  mfIssuedAt?: Timestamp;
  termsAccepted: boolean;
  privacyPolicyAccepted?: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  latestConsentRecordId?: string;
  consentAcceptedAt?: Timestamp;
  creditsBalance: number;
  consultationsCount: number;
  role: UserRole;
  phoneVerified: boolean;
  phoneVerificationStatus?: 'pending' | 'verified';
  emailVerified: boolean;
  safetySharingAutoEnabled?: boolean;
  lastLoginAt?: string;
  pilotInviteCode?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface PilotTestWallet {
  id: string;
  userId: string;
  environment: 'pilot' | 'preview' | 'development';
  balance: number;
  totalGranted: number;
  totalDebited: number;
  isTestCreditsOnly: true;
  monetaryValueMzn: 0;
  notice: string;
  updatedAt?: string;
}

export interface PilotCreditLedgerEntry {
  id: string;
  userId: string;
  type: 'grant' | 'debit';
  amount: number;
  delta?: number;
  balanceBefore: number;
  balanceAfter: number;
  reason: string;
  moduleKey?: string;
  grantedByAdminUid?: string;
  environment: 'pilot' | 'preview' | 'development';
  isTestCreditsOnly: true;
  createdAtIso: string;
}

export interface PilotInviteRecord {
  id: string;
  inviteCode: string;
  code?: string;
  status: 'active' | 'used' | 'revoked';
  targetEmail?: string;
  claimedByUid?: string;
  claimedAtIso?: string;
  createdAtIso: string;
}

export interface PilotMonitoringSummary {
  environment: string;
  pilotModeEnabled: boolean;
  inviteRequired: boolean;
  realPaymentsEnabled: boolean;
  smsOtpEnabled: boolean;
  totalUsers: number;
  newRegistrations24h: number;
  newRegistrations7d: number;
  dailyActiveUsers: number;
  lastAccessAtIso?: string;
  lastAccessFeed: Array<{
    uidPrefix: string;
    mfCode: string;
    lastAccessIso: string;
  }>;
  moduleUsage: Array<{ moduleKey: string; events?: number; count?: number }>;
  topErrors: Array<{ errorCode: string; count: number; lastSeenIso?: string }>;
}

export interface UserConsultation {
  id: string;
  userId: string;
  targetProfileId: string;
  targetProfileName: string;
  creditsDebited: number;
  amountMzn: number;
  createdAt: Timestamp;
}

export interface ProfessionalProfile {
  id: string;
  ownerId: string;
  profileType: ProfileType;
  displayName: string;
  responsibleName: string;
  responsibleRole: string;
  nuit: string;
  photoUrl: string;
  primaryCategoryId: string;
  primaryCategoryName: string;
  specialtyIds: string[];
  specialtyNames: string[];
  experienceYears: number;
  description: string;
  phone: string;
  whatsapp: string;
  email: string;
  phoneVerified: boolean;
  authorizedPublication: boolean;
  termsAccepted?: boolean;
  privacyPolicyAccepted?: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  latestConsentRecordId?: string;
  consentAcceptedAt?: Timestamp;
  province: string;
  district: string;
  locality: string;
  neighborhood: string;
  streetOrReference: string;
  nearestStop: string;
  hasGps: boolean;
  latitude: number;
  longitude: number;
  coverageAreaType: CoverageAreaType;
  coverageLocations: string;
  deliveryMode: DeliveryMode;
  availabilityStatus: AvailabilityStatus;
  operationalState: OperationalState;
  workingDaysSummary: string;
  openingTime: string;
  closingTime: string;
  activityField1Label: string;
  activityField1Value: string;
  activityField2Label: string;
  activityField2Value: string;
  publicationStatus: PublicationStatus;
  rejectionReason: string;
  videoUrl?: string;
  videoViews?: number;
  viewsCount?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProfessionalCategory {
  id: string;
  originalName: string;
  normalizedName: string;
  categoryType: CategoryType;
  parentCategoryId: string;
  reviewStatus: CategoryReviewStatus;
  creatorId: string;
  reviewerId: string;
  canonicalCategoryId: string;
  activityField1Label: string;
  activityField1Placeholder: string;
  activityField1Required: boolean;
  activityField2Label: string;
  activityField2Placeholder: string;
  activityField2Required: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProfessionalSpecialty {
  id: string;
  profileId: string;
  ownerId: string;
  categoryId: string;
  specialtyName: string;
  publicationStatus: PublicationStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProfessionalService {
  id: string;
  profileId: string;
  ownerId: string;
  serviceName: string;
  description: string;
  conditions: string;
  price: number;
  hasFixedPrice: boolean;
  deliveryMethod: ServiceDeliveryMethod;
  availabilityStatus: AvailabilityStatus;
  publicationStatus: PublicationStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ProfessionalMedia {
  id: string;
  profileId: string;
  ownerId: string;
  fileType: MediaFileType;
  caption: string;
  storageRef: string;
  uploadStatus: MediaUploadStatus;
  publicationStatus: PublicationStatus;
  viewsCount?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AvailabilitySchedule {
  id: string;
  profileId: string;
  ownerId: string;
  dayOfWeek: number;
  dayLabel: string;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  notes: string;
  publicationStatus: PublicationStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyCategory {
  id: string;
  originalName: string;
  name?: string;
  normalizedName: string;
  entityType?: CompanyEntityType | 'all';
  reviewStatus: CategoryReviewStatus;
  creatorId: string;
  subcategories?: string[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyProfile {
  id: string;
  ownerId: string;
  entityType: CompanyEntityType;
  officialName: string;
  displayName: string;
  tradeName?: string;
  legalName?: string;
  nuit: string;
  primaryCategoryId: string;
  primaryCategoryName: string;
  subcategory: string;
  description: string;
  logoUrl: string;
  photoUrl: string;
  videoUrl: string;
  videoViews: number;
  viewsCount: number;
  responsibleName: string;
  responsibleRole: string;
  phone: string;
  whatsapp: string;
  email: string;
  website?: string;
  foundationYear?: number;
  phoneVerified: boolean;
  companyVerified: boolean;
  verificationStatus?: CompanyVerificationStatus;
  authorizedPublication: boolean;
  termsAccepted?: boolean;
  privacyPolicyAccepted?: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  latestConsentRecordId?: string;
  consentAcceptedAt?: Timestamp;
  province: string;
  district: string;
  locality: string;
  neighborhood: string;
  streetOrReference: string;
  nearestStop: string;
  hasGps: boolean;
  latitude: number;
  longitude: number;
  operationalState: OperationalState;
  workingDaysSummary: string;
  openingTime: string;
  closingTime: string;
  publicationStatus: PublicationStatus;
  rejectionReason: string;
  adminNotes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyService {
  id: string;
  companyId: string;
  ownerId: string;
  serviceName: string;
  name?: string;
  description: string;
  conditions: string;
  price: number;
  basePrice?: number;
  hasFixedPrice: boolean;
  deliveryMethod: ServiceDeliveryMethod;
  availabilityStatus: AvailabilityStatus;
  publicationStatus: PublicationStatus;
  displayOrder?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanySchedule {
  id: string;
  companyId: string;
  ownerId: string;
  dayOfWeek: number;
  dayLabel: string;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  notes: string;
  publicationStatus: PublicationStatus;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyMedia {
  id: string;
  companyId: string;
  ownerId: string;
  fileType: MediaFileType;
  mediaType?: 'image' | 'video';
  caption: string;
  storageRef: string;
  uploadStatus: MediaUploadStatus;
  publicationStatus: PublicationStatus;
  displayOrder?: number;
  viewsCount?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanyDocument {
  id: string;
  companyId: string;
  ownerId: string;
  docType: CompanyDocType;
  title: string;
  fileName: string;
  storageRef: string;
  fileHash?: string;
  verificationStatus: CompanyVerificationStatus;
  reviewedByAdminId?: string;
  adminNotes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CompanySearchFilters {
  query: string;
  entityType: CompanyEntityType | 'all';
  categoryId: string;
  province: string;
  district: string;
  neighborhood: string;
  operationalState: OperationalState | 'all';
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  operation: AuditOperation;
  targetCollection: string;
  targetRecordId: string;
  details: string;
  createdAt: Timestamp;
}

export interface SearchFilters {
  query: string;
  mfCode?: string;
  nearMeOnly?: boolean;
  profileType: ProfileType | 'all';
  categoryId: string;
  specialtyId: string;
  province: string;
  district: string;
  neighborhood: string;
  streetOrAvenue?: string;
  coverageAreaType: CoverageAreaType | 'all';
  deliveryMode: DeliveryMode | 'all';
  availabilityStatus: AvailabilityStatus | 'all';
}

export interface PublicPlace {
  id: string;
  placeName: string;
  normalizedPlaceName: string;
  placeCategory: PublicPlaceCategory;
  customCategoryName?: string;
  hasGps: boolean;
  latitude: number;
  longitude: number;
  gpsAccuracyMeters: number;
  province: string;
  district: string;
  locality: string;
  neighborhood: string;
  streetOrAvenue: string;
  nearestChapaStop: string;
  nearbyInstitutions: string;
  referenceDescription: string;
  secretaryPhone: string;
  operationalState: PublicPlaceOperationalState;
  photoUrl: string;
  contributorId: string;
  publicationStatus: PublicPlacePublicationStatus;
  termsAccepted?: boolean;
  privacyPolicyAccepted?: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  latestConsentRecordId?: string;
  consentAcceptedAt?: Timestamp;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ============================================================================
// PHASE 1 ENTITIES: REFERRAL LINKS, ATTRIBUTION/UPLINE, PAYMENTS, REWARDS,
// CREDIT LEDGER, AND PROFESSIONAL REVIEWS
// ============================================================================

/**
 * Collection: `/referral_links/{referralLinkId}`
 * Deterministic ID: `rlink_${referrerUserId}_general` or `rlink_${referrerUserId}_prof_${targetProfessionalId}`
 *
 * Strictly separates `referrerUserId` (the person sharing the link) from
 * `targetProfessionalId` (the professional profile being recommended, if any).
 * Does NOT expose private user PII (no email, phone, whatsapp, or credit balance).
 */
export interface ReferralLink {
  id: string; // referralLinkId
  code: string; // Compact shareable token
  referrerUserId: string; // The user who created/shared the referral link
  referrerDisplayName: string; // Public display name of the referrer
  referrerPhoneE164: string; // Referrer's verified MozFácil phone number in E.164 (+258...) for mandatory upline confirmation
  targetEntityType?: ReferralTargetEntityType; // '' for general invite, or 'professional' | 'employee' | 'company'
  targetEntityId?: string; // '' or target profile/company ID
  targetProfessionalId: string; // '' for general/company invite, or ProfessionalProfile.id when recommending a professional/employee profile
  targetProfessionalName: string; // '' or display name of the recommended professional/employee
  targetCompanyId?: string; // '' or CompanyProfile.id when recommending a company profile
  targetCompanyName?: string; // '' or display name of the recommended company
  linkType: ReferralLinkType;
  status: ReferralLinkStatus;
  clicksCount: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Collection: `/referral_attributions/{referredUserId}`
 * Deterministic ID: `${referredUserId}` (enforces at primary-key level that a user can
 * only be attributed once and has a single immutable upline relationship).
 *
 * - `referrerUserId` is the upline user who referred `referredUserId`.
 * - `uplinePhoneE164` is the confirmed E.164 phone number of the upline referrer.
 * - `targetEntityType` & `targetEntityId` / `targetProfessionalId` / `targetCompanyId` identify the recommended profile (if any), strictly separated from `referrerUserId`.
 * - `referralLinkId` is the originating `/referral_links/{referralLinkId}` record.
 * - `qualifyingPaymentId` is empty until a verified payment qualifies the conversion.
 * - `uplineLocked` is `true` upon attribution; changing `referrerUserId` requires an explicit admin override.
 */
export interface ReferralAttribution {
  id: string; // Equal to referredUserId
  referredUserId: string;
  referrerUserId: string;
  uplinePhoneE164: string; // Confirmed MozFácil E.164 phone of the upline referrer
  referralLinkId: string;
  referralCode: string;
  targetEntityType?: ReferralTargetEntityType; // '' if general invite; never confused with referrerUserId
  targetEntityId?: string; // '' if general invite; never confused with referrerUserId
  targetProfessionalId: string; // '' if general/company invite; never confused with referrerUserId
  targetCompanyId?: string; // '' if general/professional invite; never confused with referrerUserId
  lifecycleState: ReferralLifecycleState;
  uplineLocked: boolean;
  qualifyingPaymentId: string; // '' until a verified payment qualifies the referral
  rewardId: string; // '' until reward is allocated (`reward_${referredUserId}`)
  rejectionReason: string;
  previousReferrerUserId: string; // Populated only if an admin overrides the upline
  uplineOverriddenByAdminId: string; // Populated only if an admin overrides the upline
  uplineOverrideReason: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Read-model projection representing the established upline relationship for a user,
 * backed by `/referral_attributions/{referredUserId}` (avoids redundant collections).
 */
export interface UplineRelationship {
  referredUserId: string;
  uplineReferrerUserId: string;
  uplinePhoneE164: string;
  referralLinkId: string;
  referralCode: string;
  targetEntityType?: ReferralTargetEntityType;
  targetEntityId?: string;
  targetProfessionalId: string;
  targetCompanyId?: string;
  uplineLocked: boolean;
  lifecycleState: ReferralLifecycleState;
  establishedAt: Timestamp;
  previousReferrerUserId?: string;
  uplineOverriddenByAdminId?: string;
}

/**
 * Collection: `/payment_records/{paymentId}`
 * Tracks payment transactions with a lifecycle (`PaymentLifecycleState`) strictly
 * independent from `ReferralLifecycleState`.
 */
export interface PaymentRecord {
  id: string; // paymentId
  userId: string; // Payer user ID (when a referred user pays, this is referredUserId)
  packageId: CreditPackageId;
  creditsAmount: number;
  amountMzn: number;
  currency: 'MZN';
  paymentMethod: PaymentMethodType;
  paymentState: PaymentLifecycleState;
  externalReference: string;
  verifiedByActorId: string; // '' until verified by trusted backend / admin
  failureOrRefundReason: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Collection: `/referral_rewards/{rewardId}`
 * Deterministic ID: `reward_${referredUserId}` (prevents duplicate rewards for the same referred user).
 *
 * CRITICAL IDENTITY SEPARATION:
 * The reward is ALWAYS assigned to `referrerUserId` (e.g., Maria who shared the link),
 * NEVER to `targetProfessionalId`, `targetCompanyId`, or a company owner merely because a profile appeared in the link.
 */
export interface ReferralRewardRecord {
  id: string; // `reward_${referredUserId}`
  referralAttributionId: string; // Equal to referredUserId
  referralLinkId: string;
  referrerUserId: string; // Recipient of the referral reward (Upline)
  referredUserId: string; // The new user whose verified payment qualified the referral
  targetEntityType?: ReferralTargetEntityType; // Preserved for context only; NEVER receives the referral reward
  targetEntityId?: string; // Preserved for context only; NEVER receives the referral reward
  targetProfessionalId: string; // Preserved for context only; NEVER receives the referral reward
  targetCompanyId?: string; // Preserved for context only; NEVER receives the referral reward
  paymentId: string; // Must reference a verified `/payment_records/{paymentId}`
  rewardCredits: number;
  rewardAmountMzn: number;
  rewardState: ReferralRewardState;
  ledgerEntryId: string; // References `/credit_ledger/{entryId}`
  approvedByActorId: string;
  policyId?: string; // References `/referral_reward_policies/{policyId}` or 'admin_manual_override'
  policyVersion?: number;
  paymentAmountMzn?: number;
  currency?: 'MZN';
  reversalReason?: string;
  reversalLedgerEntryId?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Collection: `/referral_reward_policies/{policyId}`
 * Singleton ID: `'default_policy'`
 *
 * PHASE 3 FINANCIAL INTEGRITY INVARIANT:
 * Because the business has not yet approved a fixed reward table mapping payment packages
 * (1 MT, 5 MT, 30 MT, 100 MT) to exact referral reward credits, `isApprovedAndActive` defaults
 * to `false` and `packageRewardCredits` defaults to empty (`{}`).
 * When `isApprovedAndActive === false` or no mapping exists for a package, a verified real-money
 * payment transitions the referral to `'qualified'` without issuing an automatic reward.
 */
export interface ReferralRewardPolicy {
  id: string; // 'default_policy'
  version: number;
  isApprovedAndActive: boolean;
  /** Mapping from CreditPackageId ('pack_1' | 'pack_5' | 'pack_30' | 'pack_100') to integer reward credits */
  packageRewardCredits: Partial<Record<CreditPackageId, number>>;
  requireFirstVerifiedRealMoneyPayment: true;
  excludePromotionalCredits: true;
  currency: 'MZN';
  notes: string;
  updatedByAdminId: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Represents the server-side / provider payment verification gateway status.
 * Clearly reports whether a real external payment provider (M-Pesa, e-Mola, Ponto24)
 * webhook/verification integration is configured.
 */
export interface PaymentProviderGatewayStatus {
  isLiveProviderConfigured: boolean;
  providerName: string;
  supportedManualOrWebhookMethods: PaymentMethodType[];
  automaticWebhookQualificationEnabled: boolean;
  diagnosticMessage: string;
}

/**
 * Collection: `/credit_ledger/{entryId}`
 * Immutable double-auditable ledger entry for all credit balance movements
 * (promotional credits, consultation debits, emergency call debits, verified payment top-ups,
 * payment refund debits, referral rewards, referral reward reversals, admin adjustments).
 */
export interface CreditLedgerEntry {
  id: string;
  userId: string;
  entryType: CreditLedgerEntryType;
  direction: CreditLedgerDirection;
  creditsDelta: number; // Positive integer magnitude
  balanceBefore: number;
  balanceAfter: number;
  amountMznEquivalent: number;
  referenceCollection: string; // e.g. 'user_consultations' | 'payment_records' | 'referral_rewards' | 'users'
  referenceDocumentId: string;
  actorId: string;
  notes: string;
  createdAt: Timestamp;
}

export type ReviewTargetEntityType = 'professional' | 'employee' | 'company';

/**
 * Collection: `/professional_reviews/{reviewId}`
 * Deterministic ID: `${reviewerUserId}_${targetProfessionalId}`
 *
 * Represents a client's subjective service experience rating (1-5) after a verified consultation
 * with an individual professional or employee profile.
 * Explicitly separated from professional technical competence certification (`isCompetenceProof: false`),
 * from company reviews (`/company_reviews`), and from referral qualification.
 */
export interface ProfessionalReview {
  id: string; // `${reviewerUserId}_${targetProfessionalId}`
  reviewerUserId: string;
  reviewerDisplayName: string;
  targetEntityType?: 'professional' | 'employee';
  targetEntityId?: string;
  targetProfessionalId: string;
  targetProfessionalOwnerId: string;
  consultationId: string; // Must match `/user_consultations/${reviewerUserId}_${targetProfessionalId}`
  rating: number; // Integer 1..5
  comment: string;
  isCompetenceProof: false; // Explicit invariant: a review is user feedback, NOT proof of technical competence
  status: ProfessionalReviewStatus;
  moderatedAt?: Timestamp | null;
  moderatedByAdminId?: string;
  moderationNotes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Collection: `/company_reviews/{reviewId}`
 * Deterministic ID: `${reviewerUserId}_${targetCompanyId}`
 *
 * Represents a registered user's subjective feedback rating (1-5) and optional review for a company/institution.
 * Kept strictly separate from professional/employee reviews (`/professional_reviews`) — a company review
 * is NEVER attached to an employee or individual professional.
 * Explicitly marked `isCompetenceProof: false` — ratings are user feedback and do not verify legal registration,
 * qualifications, or business legitimacy.
 */
export interface CompanyReview {
  id: string; // `${reviewerUserId}_${targetCompanyId}`
  reviewerUserId: string;
  reviewerDisplayName: string;
  targetEntityType: 'company';
  targetEntityId: string;
  targetCompanyId: string;
  targetCompanyOwnerId: string;
  rating: number; // Integer 1..5
  comment: string;
  isCompetenceProof: false;
  status: ProfessionalReviewStatus;
  moderatedAt?: Timestamp | null;
  moderatedByAdminId?: string;
  moderationNotes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export type EntityReviewRecord = ProfessionalReview | CompanyReview;

export interface EntityRatingSummary {
  targetEntityType: ReviewTargetEntityType;
  targetEntityId: string;
  validReviewsCount: number;
  averageRating: number | null;
  formattedAverage: string | null;
  starCounts: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}

// ============================================================================
// PHASE 4: CONFIGURABLE CONTACT ACCESS POLICY, RECOMMENDATION METRICS &
// REFERRAL DASHBOARD SUMMARY
// ============================================================================

/**
 * Configurable policy governing the scope and duration of unlocked professional contact access.
 *
 * - `scope`: Always `'per_user_and_professional'` — unlocking a profile for User A NEVER exposes
 *   the professional's private contact details to User B or the general public.
 * - `accessDurationHours`: `null` means permanent per `(userId, targetProfileId)` consultation receipt
 *   (so repeated requests by the same user for the same professional never produce additional charges).
 *   Kept configurable (`number | null`) because the business has not yet approved a time-bounded
 *   expiration window vs. permanent per-pair access.
 */
export interface ContactAccessPolicyConfig {
  scope: 'per_user_and_professional';
  accessDurationHours: number | null;
  requireCompleteRegistration: true;
  requireConfirmedConsultationReceipt: true;
  allowOwnerAndAdminBypass: true;
  policyNotes: string;
}

export const DEFAULT_CONTACT_ACCESS_POLICY: ContactAccessPolicyConfig = {
  scope: 'per_user_and_professional',
  accessDurationHours: null,
  requireCompleteRegistration: true,
  requireConfirmedConsultationReceipt: true,
  allowOwnerAndAdminBypass: true,
  policyNotes:
    'Acesso individual por par (utilizador, profissional) mediante recibo confirmado em /user_consultations/{userId}_{profileId}. Sem cobrança duplicada em acessos repetidos.',
};

/**
 * Dedicated recommendation metrics for a professional profile (`targetProfessionalId`),
 * derived strictly from persisted `/referral_attributions` records.
 *
 * Clearly separates:
 * - `qualifiedRecommendationsCount`: referred users who registered AND completed a verified real-money payment (`lifecycleState in ['qualified', 'rewarded']`).
 * - `registeredReferralsCount`: referred users who completed registration (`lifecycleState in ['attributed', 'qualified', 'rewarded']`).
 * - `pendingAttributionsCount`: incomplete registrations (`lifecycleState === 'pending_attribution'`).
 * Link clicks and copied links are NEVER counted as qualified recommendations.
 */
export interface ProfessionalRecommendationMetrics {
  targetProfessionalId: string;
  qualifiedRecommendationsCount: number;
  registeredReferralsCount: number;
  pendingAttributionsCount: number;
  invitationLinksCount?: number;
  invitationLinkClicksCount?: number;
  creditedRewardsCount?: number;
  creditedRewardsTotalCredits?: number;
}

/**
 * Unified Phase 4 recommendation metrics for any target profile entity
 * (`'professional' | 'employee' | 'company'`).
 *
 * Strictly distinguishes:
 * 1. `invitationLinksCount` & `invitationLinkClicksCount`: tracked referral links and clicks for this profile.
 * 2. `pendingAttributionsCount` & `referredRegistrationsCount`: incomplete vs. completed referred registrations.
 * 3. `qualifiedPaidReferralsCount`: PRIMARY COUNTER — strictly conversions with a verified real-money payment
 *    (`lifecycleState in ['qualified', 'rewarded']` and `qualifyingPaymentId !== ''`).
 * 4. `creditedRewardsCount` & `creditedRewardsTotalCredits`: rewards actually credited in `/referral_rewards`
 *    (`rewardState === 'credited'`). Note: rewards are always credited to `referrerUserId`, never to a company
 *    or target profile merely for appearing in a shared link.
 */
export interface EntityRecommendationMetrics {
  targetEntityType: 'professional' | 'employee' | 'company';
  targetEntityId: string;
  invitationLinksCount: number;
  invitationLinkClicksCount: number;
  pendingAttributionsCount: number;
  referredRegistrationsCount: number;
  qualifiedPaidReferralsCount: number;
  creditedRewardsCount: number;
  creditedRewardsTotalCredits: number;
}

/**
 * Real persisted referral dashboard metrics for a referring user (`referrerUserId`).
 */
export interface ReferrerDashboardSummary {
  totalInvitationLinks: number;
  totalLinkClicks: number;
  registeredReferredUsers: number;
  pendingConversions: number;
  qualifiedReferrals: number;
  rewardsEarnedCount: number;
  rewardsEarnedCredits: number;
}

// ============================================================================
// PHASE 2 (INCREMENTAL INTEGRATION): VERSIONED LEGAL CONSENT RECORDS
// ============================================================================

/**
 * Collection: `/consent_records/{consentId}`
 * Immutable versioned legal consent record persisted on every user registration,
 * professional/employee registration or update, company registration or update,
 * and public place submission.
 *
 * - Keeps Terms and Conditions acceptance (`termsAccepted`) strictly separate from
 *   Privacy Policy acknowledgement (`privacyPolicyAccepted`).
 * - Keeps optional marketing consent (`marketingConsentAccepted`) strictly separate
 *   from mandatory legal consents.
 * - Never fabricated retroactively for existing users or profiles.
 * - Immutable once created (`allow update, delete: if false` in Firestore rules).
 */
export interface ConsentRecord {
  id: string; // Unique consent record identifier (`consent_${submissionType}_${userId}_${entityId}_${ts}`)
  userId: string; // Authenticated user UID (or 'community' for unauthenticated public place contribution)
  submissionType: ConsentSubmissionType;
  entityType: ConsentTargetEntityType;
  entityId: string; // Associated userId, profileId, companyId, or placeId
  termsVersion: string; // e.g., CURRENT_TERMS_VERSION ('2026.1')
  privacyPolicyVersion: string; // e.g., CURRENT_PRIVACY_POLICY_VERSION ('2026.1')
  termsAccepted: true;
  privacyPolicyAccepted: true;
  marketingConsentAccepted: boolean;
  acceptedAt: Timestamp; // Server-generated acceptance timestamp (`serverTimestamp()`)
}
