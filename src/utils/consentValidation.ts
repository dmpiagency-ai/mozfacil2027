import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  ConsentRecord,
  ConsentSubmissionType,
  ConsentTargetEntityType,
  ProfileType,
  VALIDATION_LIMITS,
} from '../types/mozfacil';

export type ConsentValidationReasonCode =
  | 'VALID_CONSENT'
  | 'BACKGROUND_OR_NAVIGATION_NOT_CONSENT'
  | 'INFERRED_CONSENT_FORBIDDEN'
  | 'MISSING_USER_OR_ENTITY_ID'
  | 'INVALID_SUBMISSION_TYPE'
  | 'MISSING_BOTH_LEGAL_CONSENTS'
  | 'MISSING_TERMS_ACCEPTANCE'
  | 'MISSING_PRIVACY_POLICY_ACKNOWLEDGEMENT'
  | 'MISSING_PUBLICATION_AUTHORIZATION'
  | 'OUTDATED_TERMS_VERSION'
  | 'OUTDATED_PRIVACY_POLICY_VERSION';

export interface ValidateMandatoryConsentInput {
  userId: string;
  entityId?: string;
  submissionType: ConsentSubmissionType;
  entityType: ConsentTargetEntityType;
  termsAccepted?: boolean | null;
  privacyPolicyAccepted?: boolean | null;
  authorizedPublication?: boolean | null;
  requireAuthorizedPublication?: boolean;
  marketingConsentAccepted?: boolean | null;
  termsVersion?: string | null;
  privacyPolicyVersion?: string | null;
  expectedTermsVersion?: string;
  expectedPrivacyPolicyVersion?: string;
  /** Must be false for any valid consent submission; background loads or step navigation never count as consent */
  isBackgroundLoadOrNavigation?: boolean;
  /** Must be false; consent must never be inferred from account creation, login, or a prior session */
  inferredFromPreviousSession?: boolean;
  uniqueSuffix?: string;
}

export interface ValidateMandatoryConsentResult {
  valid: boolean;
  reasonCode: ConsentValidationReasonCode;
  error?: string;
  consentRecordDraft?: Omit<ConsentRecord, 'acceptedAt'>;
  sanitizedPayload?: Omit<ConsentRecord, 'acceptedAt'>;
}

const VALID_SUBMISSION_TYPES: ReadonlySet<ConsentSubmissionType> = new Set([
  'utente_registration',
  'utente_update',
  'professional_registration',
  'professional_update',
  'professional_draft',
  'employee_registration',
  'employee_update',
  'employee_draft',
  'company_registration',
  'company_update',
  'company_draft',
  'public_place_submission',
]);

const VALID_ENTITY_TYPES: ReadonlySet<ConsentTargetEntityType> = new Set([
  'user',
  'professional',
  'employee',
  'professional_profile',
  'employee_profile',
  'company',
  'public_place',
]);

function sanitizeConsentIdSegment(raw: string, maxLen = 28): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, maxLen);
  return cleaned || 'unknown';
}

/**
 * Generates a unique, sanitized consent record identifier (`<= 128` chars)
 * suitable for `/consent_records/{consentId}`.
 */
export function buildConsentRecordId(params: {
  submissionType: ConsentSubmissionType;
  userId: string;
  entityId: string;
  uniqueSuffix?: string;
  nowMs?: number;
  nonce?: string;
}): string {
  const shortMap: Record<ConsentSubmissionType, string> = {
    utente_registration: 'ureg',
    utente_update: 'uupd',
    professional_registration: 'preg',
    professional_update: 'pupd',
    professional_draft: 'pdrf',
    employee_registration: 'ereg',
    employee_update: 'eupd',
    employee_draft: 'edrf',
    company_registration: 'creg',
    company_update: 'cupd',
    company_draft: 'cdrf',
    public_place_submission: 'pplc',
  };
  const prefix = shortMap[params.submissionType] || 'cons';
  const uidPart = sanitizeConsentIdSegment(params.userId, 24);
  const entityPart = sanitizeConsentIdSegment(params.entityId, 28);
  const computedSuffix =
    params.uniqueSuffix ||
    `${params.nowMs ?? Date.now()}_${params.nonce ?? Math.random().toString(36).slice(2, 7)}`;
  const suffix = sanitizeConsentIdSegment(computedSuffix, 28);
  const full = `consent_${prefix}_${uidPart}_${entityPart}_${suffix}`;
  return full.slice(0, VALIDATION_LIMITS.ID_MAX);
}

/**
 * Resolves whether a professional/employee form submission corresponds to an employee/collaborator
 * profile vs. an independent professional profile.
 */
export function resolveProfessionalOrEmployeeSubmissionType(params: {
  isUpdate: boolean;
  publicationStatus?: string;
  profileType?: ProfileType;
  responsibleRole?: string | null;
  isEmployeeSubmission?: boolean;
}): {
  submissionType:
    | 'professional_registration'
    | 'professional_update'
    | 'professional_draft'
    | 'employee_registration'
    | 'employee_update'
    | 'employee_draft';
  entityType: 'professional' | 'employee';
} {
  const normRole = (params.responsibleRole ?? '').trim().toLowerCase();
  const isEmployeeRole =
    Boolean(params.isEmployeeSubmission) ||
    normRole.includes('funcion') ||
    normRole.includes('colaborador') ||
    normRole.includes('empregado') ||
    normRole.includes('responsável técnico') ||
    normRole.includes('responsavel tecnico');

  const isDraft = params.publicationStatus === 'draft';

  if (isEmployeeRole) {
    return {
      submissionType: isDraft
        ? 'employee_draft'
        : params.isUpdate
        ? 'employee_update'
        : 'employee_registration',
      entityType: 'employee',
    };
  }

  return {
    submissionType: isDraft
      ? 'professional_draft'
      : params.isUpdate
      ? 'professional_update'
      : 'professional_registration',
    entityType: 'professional',
  };
}

/**
 * Trusted backend/service-layer validation for mandatory Terms and Conditions acceptance
 * and Privacy Policy acknowledgement.
 *
 * Enforces:
 * - Background loading or step navigation is NEVER treated as a consent event.
 * - Consent is NEVER inferred from account creation, login, or a previously accepted version.
 * - `termsAccepted` (boolean `true`) and `privacyPolicyAccepted` (boolean `true`) are validated separately.
 * - Optional `marketingConsentAccepted` is kept strictly separate and never substitutes for mandatory legal consent.
 * - Both `termsVersion` and `privacyPolicyVersion` must match the current active document versions.
 */
export function validateMandatoryLegalConsent(
  input: ValidateMandatoryConsentInput
): ValidateMandatoryConsentResult {
  if (input.isBackgroundLoadOrNavigation === true) {
    return {
      valid: false,
      reasonCode: 'BACKGROUND_OR_NAVIGATION_NOT_CONSENT',
      error:
        'O carregamento em segundo plano ou a navegação entre passos não constitui aceitação dos Termos e Condições nem da Política de Privacidade.',
    };
  }

  if (input.inferredFromPreviousSession === true) {
    return {
      valid: false,
      reasonCode: 'INFERRED_CONSENT_FORBIDDEN',
      error:
        'O consentimento legal não pode ser inferido a partir do início de sessão ou de submissões anteriores. Confirme explicitamente as opções obrigatórias.',
    };
  }

  const cleanUserId = (input.userId ?? '').trim();
  const cleanEntityId = (input.entityId ?? cleanUserId).trim();
  if (!cleanUserId || !cleanEntityId) {
    return {
      valid: false,
      reasonCode: 'MISSING_USER_OR_ENTITY_ID',
      error:
        'Identificador do utilizador ou do registo em falta para validação de consentimento.',
    };
  }

  if (
    !VALID_SUBMISSION_TYPES.has(input.submissionType) ||
    !VALID_ENTITY_TYPES.has(input.entityType)
  ) {
    return {
      valid: false,
      reasonCode: 'INVALID_SUBMISSION_TYPE',
      error: 'Tipo de submissão ou de entidade inválido para registo de consentimento.',
    };
  }

  const termsChecked = input.termsAccepted === true;
  const privacyChecked = input.privacyPolicyAccepted === true;

  if (!termsChecked && !privacyChecked) {
    return {
      valid: false,
      reasonCode: 'MISSING_BOTH_LEGAL_CONSENTS',
      error:
        'Para concluir a submissão, deve aceitar explicitamente os Termos e Condições e confirmar que leu a Política de Privacidade.',
    };
  }

  if (!termsChecked) {
    return {
      valid: false,
      reasonCode: 'MISSING_TERMS_ACCEPTANCE',
      error:
        'É obrigatório aceitar explicitamente os Termos e Condições atuais da plataforma MozFácil antes de submeter.',
    };
  }

  if (!privacyChecked) {
    return {
      valid: false,
      reasonCode: 'MISSING_PRIVACY_POLICY_ACKNOWLEDGEMENT',
      error:
        'É obrigatório confirmar a leitura e tomada de conhecimento da Política de Privacidade atual antes de submeter.',
    };
  }

  if (input.requireAuthorizedPublication && input.authorizedPublication !== true) {
    return {
      valid: false,
      reasonCode: 'MISSING_PUBLICATION_AUTHORIZATION',
      error:
        'É obrigatório confirmar a declaração de responsabilidade e autorização de tratamento/publicação dos dados do perfil.',
    };
  }

  const expectedTermsVersion = (
    input.expectedTermsVersion || CURRENT_TERMS_VERSION
  ).trim();
  const expectedPrivacyVersion = (
    input.expectedPrivacyPolicyVersion || CURRENT_PRIVACY_POLICY_VERSION
  ).trim();

  const providedTermsVersion =
    input.termsVersion === undefined
      ? CURRENT_TERMS_VERSION
      : (input.termsVersion ?? '').trim();
  const providedPrivacyVersion =
    input.privacyPolicyVersion === undefined
      ? CURRENT_PRIVACY_POLICY_VERSION
      : (input.privacyPolicyVersion ?? '').trim();

  if (!providedTermsVersion || providedTermsVersion !== expectedTermsVersion) {
    return {
      valid: false,
      reasonCode: 'OUTDATED_TERMS_VERSION',
      error: `A versão dos Termos e Condições foi atualizada (versão atual: ${expectedTermsVersion}). Por favor, reveja e aceite a nova versão antes de submeter.`,
    };
  }

  if (
    !providedPrivacyVersion ||
    providedPrivacyVersion !== expectedPrivacyVersion
  ) {
    return {
      valid: false,
      reasonCode: 'OUTDATED_PRIVACY_POLICY_VERSION',
      error: `A versão da Política de Privacidade foi atualizada (versão atual: ${expectedPrivacyVersion}). Por favor, reveja e confirme a nova versão antes de submeter.`,
    };
  }

  const consentId = buildConsentRecordId({
    submissionType: input.submissionType,
    userId: cleanUserId,
    entityId: cleanEntityId,
    uniqueSuffix: input.uniqueSuffix,
  });

  const draft: Omit<ConsentRecord, 'acceptedAt'> = {
    id: consentId,
    userId: cleanUserId,
    submissionType: input.submissionType,
    entityType: input.entityType,
    entityId: cleanEntityId,
    termsVersion: expectedTermsVersion,
    privacyPolicyVersion: expectedPrivacyVersion,
    termsAccepted: true,
    privacyPolicyAccepted: true,
    marketingConsentAccepted: input.marketingConsentAccepted === true,
  };

  return {
    valid: true,
    reasonCode: 'VALID_CONSENT',
    consentRecordDraft: draft,
    sanitizedPayload: draft,
  };
}

/**
 * Evaluates whether an existing stored record (user, professional, employee, or company)
 * has accepted the currently active Terms and Conditions and Privacy Policy versions.
 *
 * Never fabricates historical consent records when version metadata is absent.
 */
export function evaluateExistingEntityConsentVersionStatus(params: {
  entity: {
    termsAccepted?: boolean | null;
    privacyPolicyAccepted?: boolean | null;
    termsVersion?: string | null;
    privacyPolicyVersion?: string | null;
    latestConsentRecordId?: string | null;
  } | null | undefined;
  requiredTermsVersion?: string;
  requiredPrivacyPolicyVersion?: string;
}): {
  hasValidCurrentConsent: boolean;
  requiresNewAcceptance: boolean;
  requiresReconsent: boolean;
  isVersionChanged: boolean;
  reasonCode:
    | 'CURRENT_CONSENT_VALID'
    | 'NO_ENTITY_RECORD'
    | 'MISSING_CONSENT_RECORD'
    | 'TERMS_VERSION_CHANGED'
    | 'PRIVACY_POLICY_VERSION_CHANGED';
  message: string;
  reason: string;
} {
  const reqTerms = (params.requiredTermsVersion || CURRENT_TERMS_VERSION).trim();
  const reqPrivacy = (
    params.requiredPrivacyPolicyVersion || CURRENT_PRIVACY_POLICY_VERSION
  ).trim();

  if (!params.entity) {
    const msg =
      'Confirme os Termos e Condições e a Política de Privacidade atuais para concluir o registo.';
    return {
      hasValidCurrentConsent: false,
      requiresNewAcceptance: true,
      requiresReconsent: true,
      isVersionChanged: false,
      reasonCode: 'NO_ENTITY_RECORD',
      message: msg,
      reason: msg,
    };
  }

  const {
    termsAccepted,
    privacyPolicyAccepted,
    termsVersion,
    privacyPolicyVersion,
    latestConsentRecordId,
  } = params.entity;

  if (
    termsAccepted !== true ||
    privacyPolicyAccepted !== true ||
    !termsVersion ||
    !privacyPolicyVersion ||
    !latestConsentRecordId
  ) {
    const msg =
      'É necessário confirmar explicitamente os Termos e Condições e a Política de Privacidade atuais antes de submeter.';
    return {
      hasValidCurrentConsent: false,
      requiresNewAcceptance: true,
      requiresReconsent: true,
      isVersionChanged: false,
      reasonCode: 'MISSING_CONSENT_RECORD',
      message: msg,
      reason: msg,
    };
  }

  if (termsVersion !== reqTerms) {
    const msg = `Os Termos e Condições foram atualizados da versão ${termsVersion} para ${reqTerms}. Confirme a nova versão antes da próxima submissão.`;
    return {
      hasValidCurrentConsent: false,
      requiresNewAcceptance: true,
      requiresReconsent: true,
      isVersionChanged: true,
      reasonCode: 'TERMS_VERSION_CHANGED',
      message: msg,
      reason: msg,
    };
  }

  if (privacyPolicyVersion !== reqPrivacy) {
    const msg = `A Política de Privacidade foi atualizada da versão ${privacyPolicyVersion} para ${reqPrivacy}. Confirme a nova versão antes da próxima submissão.`;
    return {
      hasValidCurrentConsent: false,
      requiresNewAcceptance: true,
      requiresReconsent: true,
      isVersionChanged: true,
      reasonCode: 'PRIVACY_POLICY_VERSION_CHANGED',
      message: msg,
      reason: msg,
    };
  }

  const msg = `Consentimento registado na versão atual (${reqTerms}).`;
  return {
    hasValidCurrentConsent: true,
    requiresNewAcceptance: false,
    requiresReconsent: false,
    isVersionChanged: false,
    reasonCode: 'CURRENT_CONSENT_VALID',
    message: msg,
    reason: msg,
  };
}

/**
 * Enforces immutability of persisted consent records (`/consent_records/{consentId}`).
 * Historical consent records can never be modified or deleted by any actor.
 */
export function validateConsentRecordImmutability(params: {
  operation: 'create' | 'update' | 'delete';
}): { allowed: boolean; error?: string } {
  if (params.operation === 'create') {
    return { allowed: true };
  }
  return {
    allowed: false,
    error:
      'Os registos históricos de consentimento são imutáveis e não podem ser alterados nem eliminados.',
  };
}
