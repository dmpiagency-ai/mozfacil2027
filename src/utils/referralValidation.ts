import {
  CREDIT_PACKAGES,
  CompanyReview,
  ContactAccessPolicyConfig,
  CreditLedgerDirection,
  CreditLedgerEntryType,
  CreditPackageId,
  CreditSourceCategory,
  DEFAULT_CONTACT_ACCESS_POLICY,
  EntityRatingSummary,
  EntityRecommendationMetrics,
  PaymentLifecycleState,
  PaymentMethodType,
  PaymentProviderGatewayStatus,
  PaymentRecord,
  ProfessionalRecommendationMetrics,
  ProfessionalReview,
  ProfessionalReviewStatus,
  ReferralAttribution,
  ReferralLifecycleState,
  ReferralLink,
  ReferralLinkType,
  ReferralRewardPolicy,
  ReferralRewardRecord,
  ReferralRewardState,
  ReferralTargetEntityType,
  ReferrerDashboardSummary,
  ReviewTargetEntityType,
  UserConsultation,
  VALIDATION_LIMITS,
} from '../types/mozfacil';

/**
 * Pure Mozambique phone normalizer (+258 E.164) for referral & upline validation.
 */
export function normalizeMozPhoneE164(raw: string): {
  valid: boolean;
  e164: string;
  localDigits: string;
  formattedDisplay: string;
  error?: string;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'Indique o número de telefone Moçambicano (+258 82/83/84/85/86/87 XXX XXXX).',
    };
  }

  if (/[^0-9+\-\s()]/.test(trimmed)) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'O número contém caracteres inválidos. Utilize apenas algarismos (ex: 84 123 4567).',
    };
  }

  const plusCount = (trimmed.match(/\+/g) || []).length;
  if (plusCount > 1 || (plusCount === 1 && !trimmed.startsWith('+'))) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'Formato inválido: prefixo internacional duplicado ou mal posicionado.',
    };
  }

  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00258')) {
    digits = digits.slice(5);
  } else if (digits.startsWith('258') && digits.length > 9) {
    digits = digits.slice(3);
  }

  if (digits.startsWith('258') && digits.length >= 12) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'Prefixo +258 duplicado. Indique apenas os 9 dígitos do número móvel.',
    };
  }

  if (digits.length !== 9) {
    return {
      valid: false,
      e164: '',
      localDigits: digits,
      formattedDisplay: '',
      error: `Número inválido (${digits.length} dígitos). Em Moçambique o número móvel tem exatamente 9 dígitos (ex: 84 123 4567).`,
    };
  }

  if (!/^8[2-7]\d{7}$/.test(digits)) {
    return {
      valid: false,
      e164: '',
      localDigits: digits,
      formattedDisplay: '',
      error: 'Operadora inválida. O número móvel em Moçambique deve começar por 82, 83, 84, 85, 86 ou 87.',
    };
  }

  const e164 = `+258${digits}`;
  const formattedDisplay = `+258 ${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5)}`;
  return {
    valid: true,
    e164,
    localDigits: digits,
    formattedDisplay,
  };
}

/**
 * Sanitizes a raw identifier to match Firestore ID constraints (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
 */
export function sanitizeReferralId(raw: string): string {
  const cleaned = (raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, VALIDATION_LIMITS.ID_MAX);
  return cleaned || 'unknown_id';
}

/**
 * Generates a deterministic `referralLinkId` for `/referral_links/{referralLinkId}`.
 *
 * - Platform-wide invite by a referrer: `rlink_${referrerUserId}_general`
 * - Recommendation of a specific professional/employee profile by a referrer: `rlink_${referrerUserId}_prof_${targetProfessionalId}`
 * - Recommendation of a specific company profile by a referrer: `rlink_${referrerUserId}_comp_${targetCompanyId}`
 *
 * Notice how `referrerUserId` (Maria) and `targetProfessionalId` / `targetCompanyId`
 * are encoded in separate slots so Maria's recommendation of João or an enterprise is distinct from
 * João's own link or Maria's general link.
 */
export function buildDeterministicReferralLinkId(
  referrerUserId: string,
  targetProfessionalId?: string | null,
  optionsOrCompanyId?:
    | string
    | null
    | {
        targetEntityType?: ReferralTargetEntityType | null;
        targetEntityId?: string | null;
        targetCompanyId?: string | null;
      }
): string {
  const cleanReferrer = sanitizeReferralId(referrerUserId);
  const options =
    typeof optionsOrCompanyId === 'string'
      ? { targetCompanyId: optionsOrCompanyId }
      : optionsOrCompanyId;

  const explicitCompanyId = (
    options?.targetCompanyId ||
    (options?.targetEntityType === 'company' ? options.targetEntityId : '') ||
    ''
  ).trim();

  if (explicitCompanyId) {
    const cleanTargetComp = sanitizeReferralId(explicitCompanyId);
    return sanitizeReferralId(`rlink_${cleanReferrer}_comp_${cleanTargetComp}`);
  }

  const rawTargetProf = (
    targetProfessionalId ||
    (options?.targetEntityType === 'professional' || options?.targetEntityType === 'employee'
      ? options.targetEntityId
      : '') ||
    ''
  ).trim();
  const cleanTargetProf = rawTargetProf ? sanitizeReferralId(rawTargetProf) : '';

  if (cleanTargetProf) {
    return sanitizeReferralId(`rlink_${cleanReferrer}_prof_${cleanTargetProf}`);
  }
  return sanitizeReferralId(`rlink_${cleanReferrer}_general`);
}

/**
 * Builds a compact, deterministic share code (`code` field in `ReferralLink`)
 * that maps 1-to-1 to a `ReferralLink` document.
 */
export function buildDeterministicReferralCode(
  referrerUserId: string,
  targetProfessionalId?: string | null,
  optionsOrCompanyId?:
    | string
    | null
    | {
        targetEntityType?: ReferralTargetEntityType | null;
        targetEntityId?: string | null;
        targetCompanyId?: string | null;
      }
): string {
  const refPart = referrerUserId
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 10)
    .toUpperCase();

  const options =
    typeof optionsOrCompanyId === 'string'
      ? { targetCompanyId: optionsOrCompanyId }
      : optionsOrCompanyId;

  const rawCompanyId = (
    options?.targetCompanyId ||
    (options?.targetEntityType === 'company' ? options.targetEntityId : '') ||
    ''
  ).trim();
  const compPart = rawCompanyId
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();

  if (compPart) {
    return `MF-${refPart}-C${compPart}`.slice(0, VALIDATION_LIMITS.REFERRAL_CODE_MAX);
  }

  const rawProfId = (
    targetProfessionalId ||
    (options?.targetEntityType === 'professional' || options?.targetEntityType === 'employee'
      ? options.targetEntityId
      : '') ||
    ''
  ).trim();
  const profPart = rawProfId
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 8)
    .toUpperCase();

  if (profPart) {
    return `MF-${refPart}-P${profPart}`.slice(0, VALIDATION_LIMITS.REFERRAL_CODE_MAX);
  }
  return `MF-${refPart}`.slice(0, VALIDATION_LIMITS.REFERRAL_CODE_MAX);
}

/**
 * Infers the `ReferralLinkType` from whether `targetProfessionalId` or `targetCompanyId` is provided.
 */
export function resolveReferralLinkType(
  targetProfessionalIdOrOptions?:
    | string
    | null
    | {
        targetProfessionalId?: string | null;
        targetEntityType?: ReferralTargetEntityType | null;
        targetEntityId?: string | null;
        targetCompanyId?: string | null;
      },
  optionsArg?: {
    targetEntityType?: ReferralTargetEntityType | null;
    targetEntityId?: string | null;
    targetCompanyId?: string | null;
  }
): ReferralLinkType {
  const targetProfessionalId =
    typeof targetProfessionalIdOrOptions === 'string'
      ? targetProfessionalIdOrOptions
      : targetProfessionalIdOrOptions?.targetProfessionalId ?? null;
  const options =
    typeof targetProfessionalIdOrOptions === 'object' && targetProfessionalIdOrOptions !== null
      ? targetProfessionalIdOrOptions
      : optionsArg;

  const hasCompanyTarget =
    options?.targetEntityType === 'company' ||
    Boolean((options?.targetCompanyId ?? '').trim().length > 0);
  if (hasCompanyTarget) {
    return 'company_recommendation';
  }
  const hasProfTarget =
    Boolean((targetProfessionalId ?? '').trim().length > 0) ||
    ((options?.targetEntityType === 'professional' ||
      options?.targetEntityType === 'employee') &&
      Boolean((options?.targetEntityId ?? '').trim().length > 0));
  return hasProfTarget ? 'professional_recommendation' : 'platform_invite';
}

/**
 * Builds the deterministic ID for `/referral_attributions/{referredUserId}`.
 * By using `referredUserId` as the primary key, duplicate attribution records
 * for the same user are impossible at the database level.
 */
export function buildDeterministicAttributionId(referredUserId: string): string {
  return sanitizeReferralId(referredUserId);
}

/**
 * Builds the deterministic ID for `/referral_rewards/{rewardId}`.
 * Keyed by `reward_${referredUserId}` to guarantee at most one referral qualification
 * reward per referred user.
 */
export function buildDeterministicRewardId(referredUserId: string): string {
  return sanitizeReferralId(`reward_${sanitizeReferralId(referredUserId)}`);
}

/**
 * Builds the deterministic ID for `/professional_reviews/{reviewId}`.
 * Keyed by `${reviewerUserId}_${targetProfessionalId}` to guarantee at most one
 * review per user per consulted professional profile.
 */
export function buildDeterministicReviewId(
  reviewerUserId: string,
  targetProfessionalId: string
): string {
  return sanitizeReferralId(
    `${sanitizeReferralId(reviewerUserId)}_${sanitizeReferralId(targetProfessionalId)}`
  );
}

/**
 * Builds a deterministic credit ledger entry ID (`CreditLedgerEntry.id`).
 */
export function buildDeterministicLedgerEntryId(
  prefix: 'cons' | 'emerg' | 'pay' | 'pay_refund' | 'ref' | 'ref_rev' | 'promo' | 'adm',
  referenceDocumentId: string
): string {
  return sanitizeReferralId(`ledger_${prefix}_${sanitizeReferralId(referenceDocumentId)}`);
}

/**
 * Enforces strict separation between the 6 core identities in Phase 4:
 * 1. `referrerUserId`: the user who referred someone (e.g., Maria or an employee sharing a link).
 * 2. `referredUserId`: the new user who registered through the referral (e.g., Fabito).
 * 3. `targetEntityType`: `'professional' | 'employee' | 'company' | ''`.
 * 4. `targetEntityId`: the profile or company ID being viewed/recommended (`targetProfessionalId` or `targetCompanyId`).
 * 5. `referralLinkId`: the link that originated the referral.
 * 6. `paymentId` / `qualifiedPaymentId`: the verified real-money payment ID that qualified the referral.
 *
 * Rules enforced:
 * 1. `referrerUserId` and `referredUserId` must be valid non-empty IDs and MUST NOT be equal (no self-referral).
 * 2. Even when `targetProfessionalId` or `targetCompanyId` is present (and owned by `targetProfessionalOwnerId` or `targetCompanyOwnerId`),
 *    the reward recipient is ALWAYS `referrerUserId`, NEVER `targetProfessionalId`, `targetCompanyId`, `targetProfessionalOwnerId`,
 *    or `targetCompanyOwnerId` (unless that owner happened to be `referrerUserId` themselves).
 * 3. Explicitly forbids awarding a reward to a company entity (`proposedRewardRecipientCompanyId`) just because its profile
 *    appears in a link shared by an employee or visitor.
 */
export interface IdentitySeparationValidationResult {
  valid: boolean;
  error?: string;
  referrerUserId: string;
  referredUserId: string;
  targetEntityType: ReferralTargetEntityType;
  targetEntityId: string;
  targetProfessionalId: string;
  targetCompanyId: string;
  referralLinkId: string;
  qualifiedPaymentId: string;
  rewardRecipientUserId: string;
  isThirdPartyProfileRecommendation: boolean;
  separatedIdentifiers: {
    referrerUserId: string;
    referredUserId: string;
    targetEntityType: ReferralTargetEntityType;
    targetEntityId: string;
    referralLinkId: string;
    qualifiedPaymentId: string;
  };
}

export function validateReferralIdentitySeparation(params: {
  referrerUserId: string;
  referredUserId: string;
  referralLinkId: string;
  targetEntityType?: ReferralTargetEntityType | null;
  targetEntityId?: string | null;
  targetProfessionalId?: string | null;
  targetProfessionalOwnerId?: string | null;
  targetCompanyId?: string | null;
  targetCompanyOwnerId?: string | null;
  paymentId?: string | null;
  qualifyingPaymentId?: string | null;
  qualifiedPaymentId?: string | null;
  proposedRewardRecipientUserId?: string | null;
  proposedRewardRecipientCompanyId?: string | null;
}): IdentitySeparationValidationResult {
  const referrerUserId = (params.referrerUserId ?? '').trim();
  const referredUserId = (params.referredUserId ?? '').trim();
  const referralLinkId = (params.referralLinkId ?? '').trim();
  const targetProfessionalId = (params.targetProfessionalId ?? '').trim();
  const targetProfessionalOwnerId = (params.targetProfessionalOwnerId ?? '').trim();
  const targetCompanyId = (params.targetCompanyId ?? '').trim();
  const targetCompanyOwnerId = (params.targetCompanyOwnerId ?? '').trim();
  const qualifiedPaymentId = (
    params.paymentId ??
    params.qualifyingPaymentId ??
    params.qualifiedPaymentId ??
    ''
  ).trim();

  const resolvedTargetEntityType: ReferralTargetEntityType =
    params.targetEntityType === 'company' || Boolean(targetCompanyId)
      ? 'company'
      : params.targetEntityType === 'employee'
      ? 'employee'
      : params.targetEntityType === 'professional' || Boolean(targetProfessionalId)
      ? 'professional'
      : '';

  const resolvedTargetEntityId =
    resolvedTargetEntityType === 'company'
      ? targetCompanyId || (params.targetEntityId ?? '').trim()
      : resolvedTargetEntityType === 'professional' ||
        resolvedTargetEntityType === 'employee'
      ? targetProfessionalId || (params.targetEntityId ?? '').trim()
      : (params.targetEntityId ?? '').trim();

  const resolvedTargetProfessionalId =
    resolvedTargetEntityType === 'professional' || resolvedTargetEntityType === 'employee'
      ? resolvedTargetEntityId
      : targetProfessionalId;

  const resolvedTargetCompanyId =
    resolvedTargetEntityType === 'company' ? resolvedTargetEntityId : targetCompanyId;

  const separatedIdentifiers = {
    referrerUserId,
    referredUserId,
    targetEntityType: resolvedTargetEntityType,
    targetEntityId: resolvedTargetEntityId,
    referralLinkId,
    qualifiedPaymentId,
  };

  const emptyFailure = (error: string): IdentitySeparationValidationResult => ({
    valid: false,
    error,
    referrerUserId,
    referredUserId,
    targetEntityType: resolvedTargetEntityType,
    targetEntityId: resolvedTargetEntityId,
    targetProfessionalId: resolvedTargetProfessionalId,
    targetCompanyId: resolvedTargetCompanyId,
    referralLinkId,
    qualifiedPaymentId,
    rewardRecipientUserId: '',
    isThirdPartyProfileRecommendation: false,
    separatedIdentifiers,
  });

  if (
    !referrerUserId ||
    !VALIDATION_LIMITS.ID_PATTERN.test(referrerUserId) ||
    referrerUserId.length > VALIDATION_LIMITS.ID_MAX
  ) {
    return emptyFailure('Identificador do indicador (referrerUserId) inválido.');
  }

  if (
    !referredUserId ||
    !VALIDATION_LIMITS.ID_PATTERN.test(referredUserId) ||
    referredUserId.length > VALIDATION_LIMITS.ID_MAX
  ) {
    return emptyFailure('Identificador do utilizador indicado (referredUserId) inválido.');
  }

  if (
    !referralLinkId ||
    !VALIDATION_LIMITS.ID_PATTERN.test(referralLinkId) ||
    referralLinkId.length > VALIDATION_LIMITS.ID_MAX
  ) {
    return emptyFailure('Identificador do link de indicação (referralLinkId) inválido.');
  }

  if (referrerUserId === referredUserId) {
    return emptyFailure(
      'Auto-indicação não permitida: o indicador (referrerUserId) e o indicado (referredUserId) não podem ser a mesma pessoa.'
    );
  }

  // Prevent mixing professional and company target IDs in the same referral record
  if (targetProfessionalId && targetCompanyId) {
    return emptyFailure(
      'Inconsistência de entidade alvo: um link ou atribuição não pode referenciar simultaneamente um perfil profissional individual e uma empresa.'
    );
  }

  if (
    targetProfessionalId &&
    (!VALIDATION_LIMITS.ID_PATTERN.test(targetProfessionalId) ||
      targetProfessionalId.length > VALIDATION_LIMITS.ID_MAX)
  ) {
    return emptyFailure(
      'Identificador do perfil profissional recomendado (targetProfessionalId) inválido.'
    );
  }

  if (
    targetCompanyId &&
    (!VALIDATION_LIMITS.ID_PATTERN.test(targetCompanyId) ||
      targetCompanyId.length > VALIDATION_LIMITS.ID_MAX)
  ) {
    return emptyFailure(
      'Identificador do perfil empresarial recomendado (targetCompanyId) inválido.'
    );
  }

  if (
    resolvedTargetEntityId &&
    (!VALIDATION_LIMITS.ID_PATTERN.test(resolvedTargetEntityId) ||
      resolvedTargetEntityId.length > VALIDATION_LIMITS.ID_MAX)
  ) {
    return emptyFailure('Identificador da entidade alvo (targetEntityId) inválido.');
  }

  if (
    qualifiedPaymentId &&
    (!VALIDATION_LIMITS.ID_PATTERN.test(qualifiedPaymentId) ||
      qualifiedPaymentId.length > VALIDATION_LIMITS.ID_MAX)
  ) {
    return emptyFailure(
      'Identificador do pagamento qualificado (paymentId) inválido.'
    );
  }

  const effectiveTargetOwnerId =
    resolvedTargetEntityType === 'company'
      ? targetCompanyOwnerId
      : targetProfessionalOwnerId;

  const isThirdPartyProfileRecommendation = Boolean(
    resolvedTargetEntityId &&
      (!effectiveTargetOwnerId || effectiveTargetOwnerId !== referrerUserId)
  );

  // Explicit rule: NEVER award a reward to a company entity (`proposedRewardRecipientCompanyId`)
  // just because its profile appears in a link shared by an employee or visitor.
  if (
    params.proposedRewardRecipientCompanyId &&
    params.proposedRewardRecipientCompanyId.trim().length > 0
  ) {
    return {
      valid: false,
      error:
        'Violação de separação de identidade: uma empresa nunca pode receber recompensa de indicação apenas porque o seu perfil consta num link partilhado por um funcionário ou utilizador. A recompensa pertence exclusivamente à conta individual do indicador (referrerUserId).',
      referrerUserId,
      referredUserId,
      targetEntityType: resolvedTargetEntityType,
      targetEntityId: resolvedTargetEntityId,
      targetProfessionalId: resolvedTargetProfessionalId,
      targetCompanyId: resolvedTargetCompanyId,
      referralLinkId,
      qualifiedPaymentId,
      rewardRecipientUserId: referrerUserId,
      isThirdPartyProfileRecommendation,
      separatedIdentifiers,
    };
  }

  // If a proposed reward recipient is passed, it MUST match `referrerUserId`,
  // NEVER `targetProfessionalId`, `targetCompanyId`, `targetProfessionalOwnerId`, or `targetCompanyOwnerId`
  // when different from `referrerUserId`.
  if (
    params.proposedRewardRecipientUserId &&
    params.proposedRewardRecipientUserId.trim() !== referrerUserId
  ) {
    return {
      valid: false,
      error:
        'Violação de separação de identidade: a recompensa de indicação pertence exclusivamente a quem partilhou o link (referrerUserId) e nunca ao perfil profissional, funcionário ou empresa recomendado no link.',
      referrerUserId,
      referredUserId,
      targetEntityType: resolvedTargetEntityType,
      targetEntityId: resolvedTargetEntityId,
      targetProfessionalId: resolvedTargetProfessionalId,
      targetCompanyId: resolvedTargetCompanyId,
      referralLinkId,
      qualifiedPaymentId,
      rewardRecipientUserId: referrerUserId,
      isThirdPartyProfileRecommendation,
      separatedIdentifiers,
    };
  }

  return {
    valid: true,
    referrerUserId,
    referredUserId,
    targetEntityType: resolvedTargetEntityType,
    targetEntityId: resolvedTargetEntityId,
    targetProfessionalId: resolvedTargetProfessionalId,
    targetCompanyId: resolvedTargetCompanyId,
    referralLinkId,
    qualifiedPaymentId,
    rewardRecipientUserId: referrerUserId,
    isThirdPartyProfileRecommendation,
    separatedIdentifiers,
  };
}

/**
 * Enforces referral lifecycle state transitions (`ReferralLifecycleState`).
 *
 * Allowed transitions:
 * - `pending_attribution` -> `attributed` | `rejected`
 * - `attributed` -> `qualified` | `rejected`
 * - `qualified` -> `rewarded` | `rejected`
 * - `rejected` -> (terminal unless administrative review)
 * - `rewarded` -> (terminal)
 *
 * Critical business rule:
 * Transitioning to `qualified` or `rewarded` is FORBIDDEN unless:
 * 1. `isAdminOrTrustedBackend === true`
 * 2. `paymentState === 'verified'` and a valid `paymentId` is provided.
 * Clicking a link or creating an account can ONLY reach `pending_attribution` or `attributed`.
 */
export function validateReferralLifecycleTransition(params: {
  currentState: ReferralLifecycleState | null;
  nextState: ReferralLifecycleState;
  isAdminOrTrustedBackend: boolean;
  paymentId?: string | null;
  paymentState?: PaymentLifecycleState | null;
}): { valid: boolean; error?: string } {
  const { currentState, nextState, isAdminOrTrustedBackend, paymentId, paymentState } =
    params;

  // Initial creation
  if (currentState === null) {
    if (nextState === 'pending_attribution' || nextState === 'attributed') {
      return { valid: true };
    }
    return {
      valid: false,
      error: `Um registo de indicação não pode ser criado diretamente no estado "${nextState}". O clique ou registo de conta apenas atribui a indicação ("pending_attribution" ou "attributed").`,
    };
  }

  if (currentState === nextState) {
    return { valid: true };
  }

  if (currentState === 'rewarded') {
    return {
      valid: false,
      error: 'A indicação já foi recompensada ("rewarded") e encontra-se num estado final imutável.',
    };
  }

  const allowedNextStates: Record<ReferralLifecycleState, ReferralLifecycleState[]> = {
    pending_attribution: ['attributed', 'rejected'],
    attributed: ['qualified', 'rejected'],
    qualified: ['rewarded', 'rejected'],
    rejected: isAdminOrTrustedBackend ? ['attributed'] : [],
    rewarded: [],
  };

  if (!allowedNextStates[currentState]?.includes(nextState)) {
    return {
      valid: false,
      error: `Transição de estado de indicação inválida: "${currentState}" -> "${nextState}".`,
    };
  }

  if (nextState === 'qualified' || nextState === 'rewarded' || nextState === 'rejected') {
    if (!isAdminOrTrustedBackend) {
      return {
        valid: false,
        error: `A transição para o estado "${nextState}" requer autorização administrativa ou de backend confiável.`,
      };
    }
  }

  if (nextState === 'qualified' || nextState === 'rewarded') {
    const cleanPayId = (paymentId ?? '').trim();
    if (!cleanPayId || !VALIDATION_LIMITS.ID_PATTERN.test(cleanPayId)) {
      return {
        valid: false,
        error: `Não é permitido marcar uma indicação como "${nextState}" sem um identificador de pagamento válido (paymentId).`,
      };
    }
    if (paymentState !== 'verified') {
      return {
        valid: false,
        error: `Não é permitido qualificar ou recompensar uma indicação quando o estado do pagamento é "${paymentState ?? 'inexistente'}" (exige "verified").`,
      };
    }
  }

  return { valid: true };
}

/**
 * Enforces payment lifecycle state transitions (`PaymentLifecycleState`),
 * completely separate from `ReferralLifecycleState`.
 */
export function validatePaymentLifecycleTransition(params: {
  currentState: PaymentLifecycleState | null;
  nextState: PaymentLifecycleState;
  isAdminOrTrustedBackend: boolean;
}): { valid: boolean; error?: string } {
  const { currentState, nextState, isAdminOrTrustedBackend } = params;

  if (currentState === null) {
    if (nextState === 'pending') {
      return { valid: true };
    }
    if (nextState === 'verified' && isAdminOrTrustedBackend) {
      return { valid: true };
    }
    return {
      valid: false,
      error: 'Novos registos de pagamento iniciados pelo cliente devem começar no estado "pending".',
    };
  }

  if (currentState === nextState) {
    return { valid: true };
  }

  if (!isAdminOrTrustedBackend) {
    return {
      valid: false,
      error: 'Apenas o backend confiável ou um administrador pode alterar o estado de um pagamento.',
    };
  }

  const allowedTransitions: Record<PaymentLifecycleState, PaymentLifecycleState[]> = {
    pending: ['processing', 'verified', 'failed', 'cancelled'],
    processing: ['verified', 'failed', 'cancelled'],
    verified: ['refunded'],
    failed: ['pending'],
    refunded: [],
    cancelled: [],
  };

  if (!allowedTransitions[currentState]?.includes(nextState)) {
    return {
      valid: false,
      error: `Transição de estado de pagamento inválida: "${currentState}" -> "${nextState}".`,
    };
  }

  return { valid: true };
}

/**
 * Validates that an established upline (`referrerUserId`) on `/referral_attributions/{referredUserId}`
 * cannot be modified by regular users, and can only be overridden by an authorized administrator
 * with an explicit justification.
 */
export function validateUplineImmutability(params: {
  existingAttribution: Pick<
    ReferralAttribution,
    'referredUserId' | 'referrerUserId' | 'uplineLocked' | 'lifecycleState'
  >;
  nextReferrerUserId: string;
  isAdminOverride: boolean;
  adminId?: string | null;
  overrideReason?: string | null;
}): { valid: boolean; error?: string } {
  const {
    existingAttribution,
    nextReferrerUserId,
    isAdminOverride,
    adminId,
    overrideReason,
  } = params;

  const cleanNextReferrer = (nextReferrerUserId ?? '').trim();
  if (cleanNextReferrer === existingAttribution.referrerUserId) {
    return { valid: true };
  }

  if (cleanNextReferrer === existingAttribution.referredUserId) {
    return {
      valid: false,
      error: 'Auto-indicação não permitida ao alterar a linha ascendente (upline).',
    };
  }

  if (existingAttribution.lifecycleState === 'rewarded') {
    return {
      valid: false,
      error: 'Não é permitido alterar o upline de uma indicação cuja recompensa já foi creditada ("rewarded").',
    };
  }

  if (!isAdminOverride || !adminId || adminId.trim().length === 0) {
    return {
      valid: false,
      error: 'A relação de upline estabelecida é imutável. Apenas um processo administrativo autorizado pode alterá-la.',
    };
  }

  if (!overrideReason || overrideReason.trim().length < 5) {
    return {
      valid: false,
      error: 'A alteração administrativa de upline exige uma justificação de auditoria (mínimo 5 caracteres).',
    };
  }

  return { valid: true };
}

/**
 * Resolves whether an individual profile record should be classified as `'employee'` or `'professional'`
 * for `targetEntityType` on `/professional_reviews/{reviewId}`.
 */
export function resolveProfileReviewTargetEntityType(params: {
  responsibleRole?: string;
  explicitTargetEntityType?: 'professional' | 'employee';
}): 'professional' | 'employee' {
  if (params.explicitTargetEntityType === 'employee') return 'employee';
  if (params.explicitTargetEntityType === 'professional') return 'professional';
  const roleNorm = (params.responsibleRole ?? '').trim().toLowerCase();
  if (
    roleNorm.includes('funcion') ||
    roleNorm.includes('colaborador') ||
    roleNorm.includes('empregad') ||
    roleNorm.includes('técnico contratado') ||
    roleNorm.includes('tecnico contratado')
  ) {
    return 'employee';
  }
  return 'professional';
}

/**
 * Validates a professional/employee review submission, ensuring:
 * 1. The reviewer is not the owner of the professional/employee profile.
 * 2. The reviewer has a verified consultation receipt (`hasConsultationReceipt === true`).
 * 3. No duplicate review already exists for `(reviewerUserId, targetProfessionalId)`.
 * 4. A company review is never attached to an employee/professional profile.
 * 5. Rating is an integer from 1 to 5.
 * 6. Optional comment does not exceed 600 characters.
 * 7. Review is explicitly marked as `isCompetenceProof: false` (customer experience only).
 */
export function validateProfessionalReviewSubmission(params: {
  reviewerUserId: string;
  targetProfessionalId: string;
  targetProfessionalOwnerId: string;
  hasConsultationReceipt: boolean;
  rating: number;
  comment: string;
  hasExistingReviewByUser?: boolean;
  targetEntityType?: ReviewTargetEntityType;
  targetCompanyId?: string;
}): { valid: boolean; error?: string } {
  const reviewerId = (params.reviewerUserId ?? '').trim();
  const profileId = (params.targetProfessionalId ?? '').trim();
  const ownerId = (params.targetProfessionalOwnerId ?? '').trim();

  if (!reviewerId || !profileId || !ownerId) {
    return {
      valid: false,
      error: 'Identificadores de avaliador ou de perfil profissional em falta.',
    };
  }

  if (
    params.targetEntityType === 'company' ||
    Boolean(params.targetCompanyId && params.targetCompanyId.trim().length > 0)
  ) {
    return {
      valid: false,
      error:
        'As avaliações de empresas são independentes e nunca podem ser associadas ao perfil individual de um profissional ou funcionário.',
    };
  }

  if (reviewerId === ownerId) {
    return {
      valid: false,
      error: 'O titular do perfil profissional não pode avaliar o seu próprio perfil.',
    };
  }

  if (!params.hasConsultationReceipt) {
    return {
      valid: false,
      error: 'Apenas utentes que realizaram uma consulta verificada a este perfil podem submeter uma avaliação.',
    };
  }

  if (params.hasExistingReviewByUser) {
    return {
      valid: false,
      error: 'Já submeteu uma avaliação para este perfil profissional. Apenas uma avaliação por utente e perfil é permitida.',
    };
  }

  if (
    typeof params.rating !== 'number' ||
    !Number.isInteger(params.rating) ||
    params.rating < VALIDATION_LIMITS.REVIEW_RATING_MIN ||
    params.rating > VALIDATION_LIMITS.REVIEW_RATING_MAX
  ) {
    return {
      valid: false,
      error: `A classificação deve ser um número inteiro entre ${VALIDATION_LIMITS.REVIEW_RATING_MIN} e ${VALIDATION_LIMITS.REVIEW_RATING_MAX}.`,
    };
  }

  if ((params.comment ?? '').trim().length > VALIDATION_LIMITS.REVIEW_COMMENT_MAX) {
    return {
      valid: false,
      error: `O comentário não pode exceder ${VALIDATION_LIMITS.REVIEW_COMMENT_MAX} caracteres.`,
    };
  }

  return { valid: true };
}

/**
 * Validates a company review submission (`/company_reviews/{reviewId}`), ensuring:
 * 1. The reviewer is an authenticated registered Utente (`isRegisteredUtente === true`).
 * 2. The reviewer is not the owner/responsible of the company (`reviewerUserId !== targetCompanyOwnerId`).
 * 3. `targetEntityType` is `'company'` and never attaches a company review to an employee or professional (`targetProfessionalId` must not be set).
 * 4. No duplicate review already exists for `(reviewerUserId, targetCompanyId)`.
 * 5. Rating is an integer from 1 to 5.
 * 6. Optional comment (`""` allowed) does not exceed 600 characters.
 */
export function validateCompanyReviewSubmission(params: {
  reviewerUserId: string;
  targetCompanyId: string;
  targetCompanyOwnerId: string;
  isRegisteredUtente: boolean;
  rating: number;
  comment: string;
  hasExistingReviewByUser?: boolean;
  targetEntityType?: ReviewTargetEntityType;
  targetProfessionalId?: string;
}): { valid: boolean; error?: string } {
  const reviewerId = (params.reviewerUserId ?? '').trim();
  const companyId = (params.targetCompanyId ?? '').trim();
  const ownerId = (params.targetCompanyOwnerId ?? '').trim();

  if (!reviewerId || !companyId || !ownerId) {
    return {
      valid: false,
      error: 'Identificadores de avaliador ou de perfil empresarial em falta.',
    };
  }

  if (
    (params.targetEntityType && params.targetEntityType !== 'company') ||
    Boolean(params.targetProfessionalId && params.targetProfessionalId.trim().length > 0)
  ) {
    return {
      valid: false,
      error:
        'As avaliações de empresas devem referenciar exclusivamente a empresa (targetEntityType: "company") e nunca um funcionário ou profissional individual.',
    };
  }

  if (reviewerId === ownerId) {
    return {
      valid: false,
      error: 'O titular ou responsável da empresa não pode avaliar a sua própria empresa.',
    };
  }

  if (!params.isRegisteredUtente) {
    return {
      valid: false,
      error: 'Conclua o seu Cadastro do Utente e aceite os Termos e Condições antes de avaliar uma empresa.',
    };
  }

  if (params.hasExistingReviewByUser) {
    return {
      valid: false,
      error: 'Já submeteu uma avaliação para esta empresa. Apenas uma avaliação por utente e empresa é permitida.',
    };
  }

  if (
    typeof params.rating !== 'number' ||
    !Number.isInteger(params.rating) ||
    params.rating < VALIDATION_LIMITS.REVIEW_RATING_MIN ||
    params.rating > VALIDATION_LIMITS.REVIEW_RATING_MAX
  ) {
    return {
      valid: false,
      error: `A classificação deve ser um número inteiro entre ${VALIDATION_LIMITS.REVIEW_RATING_MIN} e ${VALIDATION_LIMITS.REVIEW_RATING_MAX}.`,
    };
  }

  if ((params.comment ?? '').trim().length > VALIDATION_LIMITS.REVIEW_COMMENT_MAX) {
    return {
      valid: false,
      error: `O comentário não pode exceder ${VALIDATION_LIMITS.REVIEW_COMMENT_MAX} caracteres.`,
    };
  }

  return { valid: true };
}

/**
 * Validates administrative moderation of a professional/employee or company review.
 */
export function validateAdminReviewModeration(params: {
  isAdminActor: boolean;
  adminUserId: string;
  targetStatus: ProfessionalReviewStatus;
  moderationNotes?: string;
}): { valid: boolean; error?: string } {
  if (!params.isAdminActor || !(params.adminUserId ?? '').trim()) {
    return {
      valid: false,
      error: 'Apenas administradores autorizados podem moderar avaliações.',
    };
  }

  if (!['published', 'flagged', 'removed'].includes(params.targetStatus)) {
    return {
      valid: false,
      error: `Estado de moderação inválido: "${params.targetStatus}".`,
    };
  }

  if ((params.moderationNotes ?? '').trim().length > 500) {
    return {
      valid: false,
      error: 'As notas de moderação não podem exceder 500 caracteres.',
    };
  }

  return { valid: true };
}

/**
 * Validates a referral reward state transition (`ReferralRewardState`).
 */
export function validateReferralRewardStateTransition(
  currentState: ReferralRewardState | null,
  nextState: ReferralRewardState,
  isAdminOrTrustedBackend: boolean
): { valid: boolean; error?: string } {
  if (!isAdminOrTrustedBackend) {
    return {
      valid: false,
      error: 'A alocação e transição de recompensas de indicação requerem controlo administrativo ou de backend confiável.',
    };
  }

  if (currentState === null) {
    if (nextState === 'pending_qualification' || nextState === 'credited' || nextState === 'approved') {
      return { valid: true };
    }
    return {
      valid: false,
      error: `Estado inicial inválido para recompensa de indicação: "${nextState}".`,
    };
  }

  if (currentState === nextState) {
    return { valid: true };
  }

  const allowed: Record<ReferralRewardState, ReferralRewardState[]> = {
    pending_qualification: ['approved', 'credited', 'rejected'],
    approved: ['credited', 'rejected'],
    credited: ['reversed'],
    rejected: [],
    reversed: [],
  };

  if (!allowed[currentState]?.includes(nextState)) {
    return {
      valid: false,
      error: `Transição de estado de recompensa inválida: "${currentState}" -> "${nextState}".`,
    };
  }

  return { valid: true };
}

// ============================================================================
// PHASE 2: DISTINCT LINK PURPOSES, LINK PARSING & MANDATORY UPLINE VALIDATION
// ============================================================================

export type IncomingLinkPurpose = 'review' | 'referral_invite' | 'none';

export interface ParsedIncomingLink {
  linkPurpose: IncomingLinkPurpose;
  rawReferralToken: string;
  targetProfessionalId: string;
  targetCompanyId?: string;
  targetEntityType?: ReferralTargetEntityType;
  targetEntityId?: string;
  generatesReferralAttribution: boolean;
  rejectedArbitraryBrowserUserId: boolean;
}

function getDefaultOrigin(originOverride?: string): string {
  if (originOverride && originOverride.trim().length > 0) {
    return originOverride.trim().replace(/\/+$/, '');
  }
  const host =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mozfacil2027.vercel.app';
  if (host.includes('ais-dev-') || host.includes('localhost') || host.includes('127.0.0.1')) {
    return 'https://mozfacil2027.vercel.app';
  }
  return host.replace(/\/+$/, '');
}

/**
 * A. Professional Review Link Builder
 * Opens a specific professional/employee profile (`targetProfessionalId`) so an eligible user
 * (with a verified consultation receipt) can leave a rating or review.
 * Identifies ONLY `targetProfessionalId` and NEVER generates a referral attribution or reward.
 */
export function buildProfessionalReviewUrl(
  targetProfessionalId: string,
  originOverride?: string
): string {
  const baseOrigin = getDefaultOrigin(originOverride);
  const cleanProfId = sanitizeReferralId(targetProfessionalId);
  return `${baseOrigin}/profissionais/${encodeURIComponent(cleanProfId)}?avaliar=${encodeURIComponent(cleanProfId)}`;
}

/**
 * A2. Company Review Link Builder
 * Opens a specific company profile (`targetCompanyId`) so an eligible registered user
 * can leave a rating or review. Never generates referral attribution or rewards.
 */
export function buildCompanyReviewUrl(
  targetCompanyId: string,
  originOverride?: string
): string {
  const baseOrigin = getDefaultOrigin(originOverride);
  const cleanCompId = sanitizeReferralId(targetCompanyId);
  return `${baseOrigin}/empresas/${encodeURIComponent(cleanCompId)}?avaliar_empresa=${encodeURIComponent(cleanCompId)}`;
}

/**
 * B. Referral Invitation Link Builder
 * Invites a new user to MozFácil through a server-validated referral token (`code`).
 * May optionally include `targetProfessionalId` (for professional/employee profiles) or `targetCompanyId` (for company profiles),
 * while keeping `referrerUserId` (token owner) and the target entity strictly separate.
 */
export function buildReferralInvitationUrl(params: {
  code: string;
  targetProfessionalId?: string | null;
  targetCompanyId?: string | null;
  targetEntityType?: ReferralTargetEntityType | null;
  targetEntityId?: string | null;
  originOverride?: string;
}): string {
  const baseOrigin = getDefaultOrigin(params.originOverride);
  const cleanCode = (params.code ?? '').trim().toUpperCase();

  const rawCompanyId = (
    params.targetCompanyId ||
    (params.targetEntityType === 'company' ? params.targetEntityId : '') ||
    ''
  ).trim();
  if (rawCompanyId) {
    const cleanCompId = sanitizeReferralId(rawCompanyId);
    return `${baseOrigin}/empresas/${encodeURIComponent(cleanCompId)}?convite=${encodeURIComponent(cleanCode)}&empresa=${encodeURIComponent(cleanCompId)}`;
  }

  const rawProfId = (
    params.targetProfessionalId ||
    (params.targetEntityType === 'professional' || params.targetEntityType === 'employee'
      ? params.targetEntityId
      : '') ||
    ''
  ).trim();
  const cleanProfId = rawProfId ? sanitizeReferralId(rawProfId) : '';

  if (cleanProfId) {
    return `${baseOrigin}/profissionais/${encodeURIComponent(cleanProfId)}?convite=${encodeURIComponent(cleanCode)}&perfil=${encodeURIComponent(cleanProfId)}`;
  }
  return `${baseOrigin}/?convite=${encodeURIComponent(cleanCode)}`;
}

/**
 * Parses incoming URL search parameters and pathname to distinguish between:
 * - A. `'review'`: Professional review link (`?avaliar=...`) or Company review link (`?avaliar_empresa=...`) -> opens profile review section, `generatesReferralAttribution: false`.
 * - B. `'referral_invite'`: Referral invitation link (`?convite=...`, optionally with `&perfil=...`, `&empresa=...`, `/profissionais/:id`, or `/empresas/:id`) -> requires server-side token validation, `generatesReferralAttribution: true`.
 * - Rejects raw arbitrary user IDs or phone numbers passed in query parameters (`?referrerUserId=...`, `?upline=...`, etc.) without a valid server referral token.
 */
export function parseIncomingLinkParams(
  search: string,
  pathname = '/'
): ParsedIncomingLink {
  const params = new URLSearchParams(search || '');
  const rawConvite = (params.get('convite') ?? '').trim();
  const rawAvaliar = (params.get('avaliar') ?? '').trim();
  const rawAvaliarEmpresa = (params.get('avaliar_empresa') ?? '').trim();
  const rawPerfil = (params.get('perfil') ?? '').trim();
  const rawEmpresa = (params.get('empresa') ?? '').trim();

  // Detect any attempt to supply an arbitrary user ID or phone number directly via URL query string
  const hasUntrustedDirectParam = Boolean(
    params.get('referrerUserId') ||
      params.get('referrer') ||
      params.get('uid') ||
      params.get('uplinePhone') ||
      params.get('upline')
  );

  // Extract `/profissionais/:id` or `/empresas/:id` from pathname if present
  let pathProfileId = '';
  let pathCompanyId = '';
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath.startsWith('/profissionais/')) {
    const seg = decodeURIComponent(cleanPath.slice('/profissionais/'.length)).trim();
    if (
      seg &&
      seg !== 'registar' &&
      VALIDATION_LIMITS.ID_PATTERN.test(seg)
    ) {
      pathProfileId = seg;
    }
  } else if (cleanPath.startsWith('/empresas/')) {
    const seg = decodeURIComponent(cleanPath.slice('/empresas/'.length)).trim();
    if (
      seg &&
      seg !== 'registar' &&
      VALIDATION_LIMITS.ID_PATTERN.test(seg)
    ) {
      pathCompanyId = seg;
    }
  }

  // B. Referral invitation link (?convite=TOKEN)
  if (rawConvite.length > 0) {
    const resolvedTargetComp = rawEmpresa || pathCompanyId || '';
    const validCompId =
      resolvedTargetComp && VALIDATION_LIMITS.ID_PATTERN.test(resolvedTargetComp)
        ? resolvedTargetComp
        : '';

    const resolvedTargetProf = validCompId ? '' : rawPerfil || pathProfileId || '';
    const validProfId =
      resolvedTargetProf && VALIDATION_LIMITS.ID_PATTERN.test(resolvedTargetProf)
        ? resolvedTargetProf
        : '';

    const targetEntityType: ReferralTargetEntityType = validCompId
      ? 'company'
      : validProfId
      ? 'professional'
      : '';

    return {
      linkPurpose: 'referral_invite',
      rawReferralToken: rawConvite.toUpperCase(),
      targetProfessionalId: validProfId,
      targetCompanyId: validCompId,
      targetEntityType,
      targetEntityId: validCompId || validProfId,
      generatesReferralAttribution: true,
      rejectedArbitraryBrowserUserId: hasUntrustedDirectParam,
    };
  }

  // If browser supplied an untrusted raw referrerUserId/upline query param without a token, flag it as an invalid referral attempt
  if (hasUntrustedDirectParam) {
    return {
      linkPurpose: 'referral_invite',
      rawReferralToken: '__UNTRUSTED_DIRECT_PARAM__',
      targetProfessionalId: pathProfileId,
      targetCompanyId: pathCompanyId,
      targetEntityType: pathCompanyId
        ? 'company'
        : pathProfileId
        ? 'professional'
        : '',
      targetEntityId: pathCompanyId || pathProfileId,
      generatesReferralAttribution: false,
      rejectedArbitraryBrowserUserId: true,
    };
  }

  // A2. Company review link (?avaliar_empresa=COMPANY_ID or /empresas/:id?avaliar=...)
  if (rawAvaliarEmpresa.length > 0 || (rawAvaliar.length > 0 && pathCompanyId)) {
    const candidateComp = rawAvaliarEmpresa || rawAvaliar;
    const targetCompId =
      candidateComp !== '1' &&
      candidateComp.toLowerCase() !== 'true' &&
      VALIDATION_LIMITS.ID_PATTERN.test(candidateComp)
        ? candidateComp
        : pathCompanyId;

    if (targetCompId) {
      return {
        linkPurpose: 'review',
        rawReferralToken: '',
        targetProfessionalId: '',
        targetCompanyId: targetCompId,
        targetEntityType: 'company',
        targetEntityId: targetCompId,
        generatesReferralAttribution: false,
        rejectedArbitraryBrowserUserId: false,
      };
    }
  }

  // A. Professional review link (?avaliar=PROFILE_ID)
  if (rawAvaliar.length > 0) {
    const targetId =
      rawAvaliar !== '1' &&
      rawAvaliar.toLowerCase() !== 'true' &&
      VALIDATION_LIMITS.ID_PATTERN.test(rawAvaliar)
        ? rawAvaliar
        : pathProfileId;

    if (targetId) {
      return {
        linkPurpose: 'review',
        rawReferralToken: '',
        targetProfessionalId: targetId,
        targetCompanyId: '',
        targetEntityType: 'professional',
        targetEntityId: targetId,
        generatesReferralAttribution: false,
        rejectedArbitraryBrowserUserId: false,
      };
    }
  }

  return {
    linkPurpose: 'none',
    rawReferralToken: '',
    targetProfessionalId: pathProfileId,
    targetCompanyId: pathCompanyId,
    targetEntityType: pathCompanyId
      ? 'company'
      : pathProfileId
      ? 'professional'
      : '',
    targetEntityId: pathCompanyId || pathProfileId,
    generatesReferralAttribution: false,
    rejectedArbitraryBrowserUserId: false,
  };
}

/**
 * Prevents overwriting the original referrer through subsequent URL changes or frontend state edits
 * once a visitor has arrived via a valid referral invitation link or has an established attribution.
 */
export function resolveImmutableIncomingReferralLink<
  T extends Pick<ReferralLink, 'id' | 'code' | 'referrerUserId' | 'referrerPhoneE164'>
>(params: {
  existingLockedLink?: T | null;
  initialLockedLink?: T | null;
  existingAttribution?: Pick<
    ReferralAttribution,
    'referrerUserId' | 'referralLinkId' | 'referralCode' | 'uplineLocked'
  > | null;
  candidateIncomingLink?: T | null;
  incomingCandidateLink?: T | null;
}): {
  effectiveLink: T | null;
  rejectedOverwriteAttempt: boolean;
  blockedOverwriteAttempt: boolean;
  error?: string;
} {
  const existingLockedLink = params.existingLockedLink ?? params.initialLockedLink ?? null;
  const existingAttribution = params.existingAttribution ?? null;
  const candidateIncomingLink =
    params.candidateIncomingLink ?? params.incomingCandidateLink ?? null;

  if (!candidateIncomingLink) {
    return {
      effectiveLink: existingLockedLink,
      rejectedOverwriteAttempt: false,
      blockedOverwriteAttempt: false,
    };
  }

  // 1. Check against persisted attribution in Firestore
  if (existingAttribution && existingAttribution.uplineLocked) {
    if (candidateIncomingLink.referrerUserId !== existingAttribution.referrerUserId) {
      return {
        effectiveLink: existingLockedLink,
        rejectedOverwriteAttempt: true,
        blockedOverwriteAttempt: true,
        error:
          'A sua atribuição de indicação (Upline) já se encontra bloqueada. Não é permitido substituir o indicador original através de alterações na URL.',
      };
    }
  }

  // 2. Check against the original referral link locked in the visitor session
  if (existingLockedLink) {
    if (candidateIncomingLink.referrerUserId !== existingLockedLink.referrerUserId) {
      return {
        effectiveLink: existingLockedLink,
        rejectedOverwriteAttempt: true,
        blockedOverwriteAttempt: true,
        error:
          'O indicador original do seu convite já foi registado nesta sessão e não pode ser substituído por outro link na URL.',
      };
    }
  }

  return {
    effectiveLink: existingLockedLink || candidateIncomingLink,
    rejectedOverwriteAttempt: false,
    blockedOverwriteAttempt: false,
  };
}

export interface MandatoryUplineValidationInput {
  /** Whether the user entered via a referral link or has a pending/attributed referral record */
  isReferralOrigin: boolean;
  /** Whether the visitor opened an invalid/expired/revoked referral link token */
  hasInvalidReferralToken: boolean;
  rawInvalidToken?: string;
  /** The server-validated ReferralLink resolved from the invitation token (if any) */
  resolvedReferralLink:
    | (Pick<
        ReferralLink,
        | 'id'
        | 'code'
        | 'referrerUserId'
        | 'referrerDisplayName'
        | 'referrerPhoneE164'
        | 'targetProfessionalId'
        | 'status'
      > & {
        targetEntityType?: ReferralTargetEntityType;
        targetEntityId?: string;
        targetCompanyId?: string;
      })
    | null;
  /** Optional initial referral link locked when the visitor first arrived via a referral URL (prevents URL/form overwrite before attribution doc exists) */
  initialLockedReferralLink?: Pick<
    ReferralLink,
    'id' | 'code' | 'referrerUserId' | 'referrerPhoneE164'
  > | null;
  /** Existing ReferralAttribution record in Firestore for this user (if any) */
  existingAttribution:
    | (Pick<
        ReferralAttribution,
        | 'referredUserId'
        | 'referrerUserId'
        | 'uplinePhoneE164'
        | 'referralLinkId'
        | 'referralCode'
        | 'targetProfessionalId'
        | 'lifecycleState'
        | 'uplineLocked'
      > & {
        targetEntityType?: ReferralTargetEntityType;
        targetEntityId?: string;
        targetCompanyId?: string;
      })
    | null;
  /** The upline phone number entered/confirmed by the user on the registration form */
  enteredUplinePhoneRaw: string;
  /** Referrer account resolved from the entered upline phone number in the database (if any) */
  phoneResolvedReferrer?: {
    referrerUserId: string;
    referrerPhoneE164: string;
    referralLinkId: string;
    referralCode: string;
  } | null;
  /** The UID of the user completing registration */
  registeringUserId: string;
  /** The phone/WhatsApp number of the user completing registration */
  registeringUserPhoneRaw: string;
}

export interface MandatoryUplineValidationResult {
  valid: boolean;
  requiresUpline: boolean;
  normalizedUplinePhoneE164: string;
  resolvedReferrerUserId: string;
  resolvedReferralLinkId: string;
  resolvedReferralCode: string;
  resolvedTargetProfessionalId: string;
  resolvedTargetCompanyId?: string;
  resolvedTargetEntityType?: ReferralTargetEntityType;
  resolvedTargetEntityId?: string;
  error?: string;
}

/**
 * Validates all Phase 2 & Phase 4 Mandatory Upline & Anti-Self-Referral rules during User Registration:
 *
 * 1. Organic registration (`isReferralOrigin === false` and `!existingAttribution` and `!hasInvalidReferralToken`):
 *    Does NOT impose the mandatory-upline rule (`requiresUpline: false`, `valid: true`).
 * 2. Invalid referral link token (`hasInvalidReferralToken === true`):
 *    Blocks registration with a clear error until resolved (`valid: false`).
 * 3. Referral-originating registration (`isReferralOrigin === true` or `existingAttribution !== null`):
 *    - Upline Phone Number is mandatory and must be a valid Mozambique E.164 number (+258...).
 *    - Must resolve to an existing active referrer account.
 *    - Must be consistent with the server-validated referral token (`resolvedReferralLink`), `initialLockedReferralLink`, and/or locked `existingAttribution`.
 *    - Anti-self-referral: rejects if `referrerUserId === registeringUserId` OR `uplinePhoneE164 === registeringUserPhoneE164`.
 *    - Upline immutability: rejects any attempt to overwrite the original referrer through URL changes or frontend form edits.
 */
export function validateMandatoryUplineForRegistration(
  input: MandatoryUplineValidationInput
): MandatoryUplineValidationResult {
  const registeringUserId = (input.registeringUserId ?? '').trim();
  const userPhoneCheck = normalizeMozPhoneE164(input.registeringUserPhoneRaw);

  const requiresUpline = Boolean(
    input.isReferralOrigin ||
      input.hasInvalidReferralToken ||
      input.resolvedReferralLink !== null ||
      input.initialLockedReferralLink != null ||
      input.existingAttribution !== null
  );

  // 4. Organic registration: no mandatory upline rule imposed
  if (!requiresUpline) {
    return {
      valid: true,
      requiresUpline: false,
      normalizedUplinePhoneE164: '',
      resolvedReferrerUserId: '',
      resolvedReferralLinkId: '',
      resolvedReferralCode: '',
      resolvedTargetProfessionalId: '',
      resolvedTargetCompanyId: '',
      resolvedTargetEntityType: '',
      resolvedTargetEntityId: '',
    };
  }

  // Reject invalid / unknown / untrusted referral token
  if (input.hasInvalidReferralToken) {
    const badToken =
      input.rawInvalidToken === '__UNTRUSTED_DIRECT_PARAM__'
        ? 'parâmetro direto não autorizado'
        : input.rawInvalidToken || 'desconhecido';
    return {
      valid: false,
      requiresUpline: true,
      normalizedUplinePhoneE164: '',
      resolvedReferrerUserId: '',
      resolvedReferralLinkId: '',
      resolvedReferralCode: '',
      resolvedTargetProfessionalId: '',
      resolvedTargetCompanyId: '',
      resolvedTargetEntityType: '',
      resolvedTargetEntityId: '',
      error: `O link de convite utilizado (${badToken}) é inválido, inexistente ou expirou. Corrija o link de indicação antes de concluir o registo.`,
    };
  }

  // Validate mandatory upline phone number input
  const uplinePhoneCheck = normalizeMozPhoneE164(input.enteredUplinePhoneRaw);
  if (!uplinePhoneCheck.valid) {
    return {
      valid: false,
      requiresUpline: true,
      normalizedUplinePhoneE164: '',
      resolvedReferrerUserId: '',
      resolvedReferralLinkId: '',
      resolvedReferralCode: '',
      resolvedTargetProfessionalId: '',
      resolvedTargetCompanyId: '',
      resolvedTargetEntityType: '',
      resolvedTargetEntityId: '',
      error:
        'Como o seu registo teve origem num link de indicação, o Número de Telefone do Indicador (Upline) é obrigatório. Introduza um número MozFácil válido (+258 82/83/84/85/86/87 XXX XXXX).',
    };
  }

  const uplineE164 = uplinePhoneCheck.e164;

  // Anti-self-referral by phone number: registering user's phone cannot equal upline phone
  if (userPhoneCheck.valid && userPhoneCheck.e164 === uplineE164) {
    return {
      valid: false,
      requiresUpline: true,
      normalizedUplinePhoneE164: uplineE164,
      resolvedReferrerUserId: '',
      resolvedReferralLinkId: '',
      resolvedReferralCode: '',
      resolvedTargetProfessionalId: '',
      resolvedTargetCompanyId: '',
      resolvedTargetEntityType: '',
      resolvedTargetEntityId: '',
      error:
        'Auto-indicação não permitida: o número de telefone do indicador (Upline) não pode ser igual ao seu próprio número de telefone.',
    };
  }

  // Guard against overwriting an initial session-locked referral link via URL or form edits
  if (input.initialLockedReferralLink) {
    const locked = input.initialLockedReferralLink;
    if (
      input.resolvedReferralLink &&
      input.resolvedReferralLink.referrerUserId !== locked.referrerUserId
    ) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: locked.referrerUserId,
        resolvedReferralLinkId: locked.id,
        resolvedReferralCode: locked.code,
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error:
          'Não é permitido substituir o indicador (Upline) original do convite através de alterações na URL ou no formulário.',
      };
    }
    const lockedPhoneNorm = normalizeMozPhoneE164(locked.referrerPhoneE164);
    if (lockedPhoneNorm.valid && lockedPhoneNorm.e164 !== uplineE164) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: locked.referrerUserId,
        resolvedReferralLinkId: locked.id,
        resolvedReferralCode: locked.code,
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error: `Não é permitido substituir o telefone do indicador originalmente atribuído (${lockedPhoneNorm.formattedDisplay}) no formulário.`,
      };
    }
  }

  // Check immutability if an existing attribution is already locked
  if (input.existingAttribution && input.existingAttribution.uplineLocked) {
    const existingAttr = input.existingAttribution;
    const attrCompId = existingAttr.targetCompanyId || '';
    const attrProfId = existingAttr.targetProfessionalId || '';
    const attrEntityType: ReferralTargetEntityType =
      existingAttr.targetEntityType ||
      (attrCompId ? 'company' : attrProfId ? 'professional' : '');
    const attrEntityId =
      existingAttr.targetEntityId || attrCompId || attrProfId || '';

    if (existingAttr.referrerUserId === registeringUserId) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: '',
        resolvedReferralLinkId: '',
        resolvedReferralCode: '',
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error:
          'Auto-indicação não permitida: a conta do indicador e a conta do novo utilizador não podem ser a mesma.',
      };
    }

    // If the existing attribution already has a confirmed uplinePhoneE164, prevent overwriting it with a different phone
    const existingUplineNorm = normalizeMozPhoneE164(existingAttr.uplinePhoneE164);
    if (existingUplineNorm.valid && existingUplineNorm.e164 !== uplineE164) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: existingAttr.referrerUserId,
        resolvedReferralLinkId: existingAttr.referralLinkId,
        resolvedReferralCode: existingAttr.referralCode,
        resolvedTargetProfessionalId: attrProfId,
        resolvedTargetCompanyId: attrCompId,
        resolvedTargetEntityType: attrEntityType,
        resolvedTargetEntityId: attrEntityId,
        error: `O seu indicador (Upline) já se encontra atribuído e bloqueado (${existingUplineNorm.formattedDisplay}). Utilizadores normais não podem substituir uma atribuição de indicação estabelecida.`,
      };
    }

    // Also verify against the token's referrerPhoneE164 if resolvedReferralLink is provided
    if (input.resolvedReferralLink) {
      if (input.resolvedReferralLink.referrerUserId !== existingAttr.referrerUserId) {
        return {
          valid: false,
          requiresUpline: true,
          normalizedUplinePhoneE164: uplineE164,
          resolvedReferrerUserId: existingAttr.referrerUserId,
          resolvedReferralLinkId: existingAttr.referralLinkId,
          resolvedReferralCode: existingAttr.referralCode,
          resolvedTargetProfessionalId: attrProfId,
          resolvedTargetCompanyId: attrCompId,
          resolvedTargetEntityType: attrEntityType,
          resolvedTargetEntityId: attrEntityId,
          error:
            'Não é permitido substituir o indicador (Upline) originalmente atribuído à sua conta por outro link de convite.',
        };
      }

      const tokenPhoneNorm = normalizeMozPhoneE164(
        input.resolvedReferralLink.referrerPhoneE164
      );
      if (tokenPhoneNorm.valid && tokenPhoneNorm.e164 !== uplineE164) {
        return {
          valid: false,
          requiresUpline: true,
          normalizedUplinePhoneE164: uplineE164,
          resolvedReferrerUserId: existingAttr.referrerUserId,
          resolvedReferralLinkId: existingAttr.referralLinkId,
          resolvedReferralCode: existingAttr.referralCode,
          resolvedTargetProfessionalId: attrProfId,
          resolvedTargetCompanyId: attrCompId,
          resolvedTargetEntityType: attrEntityType,
          resolvedTargetEntityId: attrEntityId,
          error: `O número de telefone informado (${uplinePhoneCheck.formattedDisplay}) é inconsistente com o número verificado do titular do link de convite (${tokenPhoneNorm.formattedDisplay}).`,
        };
      }
    }

    if (
      input.phoneResolvedReferrer &&
      input.phoneResolvedReferrer.referrerUserId !== existingAttr.referrerUserId
    ) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: existingAttr.referrerUserId,
        resolvedReferralLinkId: existingAttr.referralLinkId,
        resolvedReferralCode: existingAttr.referralCode,
        resolvedTargetProfessionalId: attrProfId,
        resolvedTargetCompanyId: attrCompId,
        resolvedTargetEntityType: attrEntityType,
        resolvedTargetEntityId: attrEntityId,
        error:
          'O número de telefone indicado pertence a outra conta e não coincide com o indicador (Upline) atribuído pelo link de convite.',
      };
    }

    // Ensure the upline phone belongs to an existing account (either via token's verified phone or phone lookup)
    const tokenHasPhone = Boolean(
      input.resolvedReferralLink &&
        normalizeMozPhoneE164(input.resolvedReferralLink.referrerPhoneE164).valid
    );
    if (!existingUplineNorm.valid && !tokenHasPhone && !input.phoneResolvedReferrer) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: '',
        resolvedReferralLinkId: '',
        resolvedReferralCode: '',
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error: `O número de upline (${uplinePhoneCheck.formattedDisplay}) não corresponde a nenhuma conta de indicador ativa registada no MozFácil.`,
      };
    }

    return {
      valid: true,
      requiresUpline: true,
      normalizedUplinePhoneE164: uplineE164,
      resolvedReferrerUserId: existingAttr.referrerUserId,
      resolvedReferralLinkId: existingAttr.referralLinkId,
      resolvedReferralCode: existingAttr.referralCode,
      resolvedTargetProfessionalId: attrProfId,
      resolvedTargetCompanyId: attrCompId,
      resolvedTargetEntityType: attrEntityType,
      resolvedTargetEntityId: attrEntityId,
    };
  }

  // Case: Resolved referral link from token
  if (input.resolvedReferralLink) {
    const link = input.resolvedReferralLink;
    const linkCompId = link.targetCompanyId || '';
    const linkProfId = link.targetProfessionalId || '';
    const linkEntityType: ReferralTargetEntityType =
      link.targetEntityType ||
      (linkCompId ? 'company' : linkProfId ? 'professional' : '');
    const linkEntityId = link.targetEntityId || linkCompId || linkProfId || '';

    if (link.status !== 'active') {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: '',
        resolvedReferralLinkId: '',
        resolvedReferralCode: '',
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error: 'O link de indicação utilizado já não se encontra ativo.',
      };
    }

    if (link.referrerUserId === registeringUserId) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: '',
        resolvedReferralLinkId: '',
        resolvedReferralCode: '',
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error:
          'Auto-indicação não permitida: não pode utilizar o seu próprio link de convite para se registar.',
      };
    }

    const linkPhoneNorm = normalizeMozPhoneE164(link.referrerPhoneE164);
    if (linkPhoneNorm.valid) {
      if (linkPhoneNorm.e164 !== uplineE164) {
        return {
          valid: false,
          requiresUpline: true,
          normalizedUplinePhoneE164: uplineE164,
          resolvedReferrerUserId: link.referrerUserId,
          resolvedReferralLinkId: link.id,
          resolvedReferralCode: link.code,
          resolvedTargetProfessionalId: linkProfId,
          resolvedTargetCompanyId: linkCompId,
          resolvedTargetEntityType: linkEntityType,
          resolvedTargetEntityId: linkEntityId,
          error: `O número de upline introduzido (${uplinePhoneCheck.formattedDisplay}) não coincide com o telefone registado do indicador deste convite (${linkPhoneNorm.formattedDisplay}).`,
        };
      }
    } else {
      // If the link document did not store referrerPhoneE164 yet, require phoneResolvedReferrer to match link.referrerUserId
      if (
        !input.phoneResolvedReferrer ||
        input.phoneResolvedReferrer.referrerUserId !== link.referrerUserId
      ) {
        return {
          valid: false,
          requiresUpline: true,
          normalizedUplinePhoneE164: uplineE164,
          resolvedReferrerUserId: '',
          resolvedReferralLinkId: '',
          resolvedReferralCode: '',
          resolvedTargetProfessionalId: '',
          resolvedTargetCompanyId: '',
          resolvedTargetEntityType: '',
          resolvedTargetEntityId: '',
          error: `O número de telefone de upline (${uplinePhoneCheck.formattedDisplay}) não pôde ser validado contra a conta do indicador (${link.referrerDisplayName}).`,
        };
      }
    }

    return {
      valid: true,
      requiresUpline: true,
      normalizedUplinePhoneE164: uplineE164,
      resolvedReferrerUserId: link.referrerUserId,
      resolvedReferralLinkId: link.id,
      resolvedReferralCode: link.code,
      resolvedTargetProfessionalId: linkProfId,
      resolvedTargetCompanyId: linkCompId,
      resolvedTargetEntityType: linkEntityType,
      resolvedTargetEntityId: linkEntityId,
    };
  }

  // Fallback when isReferralOrigin is true and only phoneResolvedReferrer is provided
  if (input.phoneResolvedReferrer) {
    if (input.phoneResolvedReferrer.referrerUserId === registeringUserId) {
      return {
        valid: false,
        requiresUpline: true,
        normalizedUplinePhoneE164: uplineE164,
        resolvedReferrerUserId: '',
        resolvedReferralLinkId: '',
        resolvedReferralCode: '',
        resolvedTargetProfessionalId: '',
        resolvedTargetCompanyId: '',
        resolvedTargetEntityType: '',
        resolvedTargetEntityId: '',
        error:
          'Auto-indicação não permitida: o indicador e o novo utilizador não podem ser a mesma conta.',
      };
    }

    return {
      valid: true,
      requiresUpline: true,
      normalizedUplinePhoneE164: uplineE164,
      resolvedReferrerUserId: input.phoneResolvedReferrer.referrerUserId,
      resolvedReferralLinkId: input.phoneResolvedReferrer.referralLinkId,
      resolvedReferralCode: input.phoneResolvedReferrer.referralCode,
      resolvedTargetProfessionalId: '',
      resolvedTargetCompanyId: '',
      resolvedTargetEntityType: '',
      resolvedTargetEntityId: '',
    };
  }

  return {
    valid: false,
    requiresUpline: true,
    normalizedUplinePhoneE164: uplineE164,
    resolvedReferrerUserId: '',
    resolvedReferralLinkId: '',
    resolvedReferralCode: '',
    resolvedTargetProfessionalId: '',
    resolvedTargetCompanyId: '',
    resolvedTargetEntityType: '',
    resolvedTargetEntityId: '',
    error: `Não foi encontrada nenhuma conta MozFácil ativa associada ao número de upline ${uplinePhoneCheck.formattedDisplay}. Verifique o número com quem lhe enviou o convite.`,
  };
}

// ============================================================================
// PHASE 3: VERIFIED PAYMENTS, PROMOTIONAL CREDIT DISTINCTION, QUALIFYING
// REFERRAL CONVERSIONS, CONFIGURABLE REWARD POLICY & LEDGER INTEGRITY
// ============================================================================

/**
 * 1. Distinguishes promotional credits, purchased payment credits, consultation debits,
 * and referral reward credits.
 * Promotional credits (such as legacy 100 initial credits or promotional allocations)
 * NEVER count as real money received from a payment provider and NEVER qualify referrals.
 */
export function classifyCreditLedgerEntrySource(entryType: CreditLedgerEntryType): {
  sourceCategory: CreditSourceCategory;
  countsAsRealMoneyPayment: boolean;
  canQualifyReferralConversion: boolean;
  description: string;
} {
  switch (entryType) {
    case 'promotional_credit':
      return {
        sourceCategory: 'promotional_credit',
        countsAsRealMoneyPayment: false,
        canQualifyReferralConversion: false,
        description: 'Crédito promocional gratuito (não representa pagamento financeiro real).',
      };
    case 'payment_topup_credit':
      return {
        sourceCategory: 'purchased_payment_credit',
        countsAsRealMoneyPayment: true,
        canQualifyReferralConversion: true,
        description: 'Créditos adquiridos através de pagamento confirmado em dinheiro real (MZN).',
      };
    case 'consultation_debit':
    case 'emergency_call_debit':
      return {
        sourceCategory: 'consultation_spent_debit',
        countsAsRealMoneyPayment: false,
        canQualifyReferralConversion: false,
        description: 'Créditos gastos em consulta ou contacto directo (consumo de saldo).',
      };
    case 'referral_reward_credit':
      return {
        sourceCategory: 'referral_reward_credit',
        countsAsRealMoneyPayment: false,
        canQualifyReferralConversion: false,
        description: 'Créditos atribuídos como recompensa de indicação qualificada.',
      };
    case 'payment_refund_debit':
    case 'referral_reward_reversal_debit':
    case 'admin_adjustment':
    default:
      return {
        sourceCategory: 'admin_adjustment',
        countsAsRealMoneyPayment: false,
        canQualifyReferralConversion: false,
        description: 'Ajuste administrativo ou estorno financeiro auditado.',
      };
  }
}

/**
 * 2. Real Payment Provider Integration Status
 * Inspects whether a live external payment provider (M-Pesa, e-Mola, Ponto24) webhook/API
 * is configured. Since no external payment provider credentials exist in the project,
 * automatic webhook verification is reported as not configured (`isLiveProviderConfigured: false`).
 */
export function evaluatePaymentProviderGatewayStatus(envConfig?: {
  hasLiveWebhookSecret?: boolean;
  providerName?: string;
}): PaymentProviderGatewayStatus {
  const isLive = Boolean(envConfig?.hasLiveWebhookSecret);
  return {
    isLiveProviderConfigured: isLive,
    providerName: isLive && envConfig?.providerName ? envConfig.providerName : 'unconfigured',
    supportedManualOrWebhookMethods: [
      'mpesa',
      'emola',
      'ponto24',
      'bank_transfer',
      'admin_verified',
    ],
    automaticWebhookQualificationEnabled: isLive,
    diagnosticMessage: isLive
      ? `Provedor de pagamentos externo (${envConfig?.providerName}) configurado com verificação de servidor.`
      : 'Nenhum provedor externo de pagamentos em tempo real (M-Pesa / e-Mola / Ponto24 webhook) está configurado neste ambiente. As intenções de pagamento permanecem em estado "pending" até verificação administrativa autorizada no servidor; a qualificação automática por webhook encontra-se desativada por segurança financeira.',
  };
}

/**
 * 3. Default Unapproved Reward Policy
 * Because the business has not yet approved a fixed reward table mapping payment packages
 * (1 MT, 5 MT, 30 MT, 100 MT) to exact referral reward credits, automatic reward issuance
 * is disabled by default (`isApprovedAndActive: false`, `packageRewardCredits: {}`).
 */
export const DEFAULT_UNAPPROVED_REWARD_POLICY: Omit<
  ReferralRewardPolicy,
  'createdAt' | 'updatedAt'
> = {
  id: 'default_policy',
  version: 1,
  isApprovedAndActive: false,
  packageRewardCredits: {},
  requireFirstVerifiedRealMoneyPayment: true,
  excludePromotionalCredits: true,
  currency: 'MZN',
  notes:
    'Política padrão: tabela de recompensas por pacote ainda não aprovada. Pagamentos verificados qualificam a indicação ("qualified"), mas não emitem recompensa automática sem configuração administrativa explícita.',
  updatedByAdminId: 'system_default',
};

/**
 * Validates a `ReferralRewardPolicy` configuration before saving or applying it.
 * Never invents a reward mapping; requires explicit integer mappings (`1..1000`) per package
 * when `isApprovedAndActive === true`.
 */
export function validateReferralRewardPolicyConfig(params: {
  isApprovedAndActive: boolean;
  packageRewardCredits: Partial<Record<CreditPackageId, number>>;
  isAdminActor: boolean;
}): { valid: boolean; error?: string } {
  if (!params.isAdminActor) {
    return {
      valid: false,
      error: 'Apenas um administrador autorizado pode configurar ou aprovar a política de recompensas de indicação.',
    };
  }

  const validPackageIds = new Set<string>(CREDIT_PACKAGES.map((p) => p.id));
  const entries = Object.entries(params.packageRewardCredits || {});

  for (const [pkgId, rewardVal] of entries) {
    if (!validPackageIds.has(pkgId)) {
      return {
        valid: false,
        error: `Identificador de pacote inválido na política de recompensas: "${pkgId}".`,
      };
    }
    if (
      typeof rewardVal !== 'number' ||
      !Number.isInteger(rewardVal) ||
      rewardVal < 0 ||
      rewardVal > 1000
    ) {
      return {
        valid: false,
        error: `O valor de recompensa para o pacote "${pkgId}" deve ser um número inteiro entre 0 e 1000 créditos.`,
      };
    }
  }

  if (params.isApprovedAndActive) {
    const hasAtLeastOnePositiveMapping = entries.some(
      ([, val]) => typeof val === 'number' && Number.isInteger(val) && val >= 1
    );
    if (!hasAtLeastOnePositiveMapping) {
      return {
        valid: false,
        error:
          'Para ativar a emissão automática de recompensas (isApprovedAndActive = true), defina explicitamente pelo menos um mapeamento de pacote com créditos >= 1.',
      };
    }
  }

  return { valid: true };
}

export type ReferralConversionCandidateEventType =
  | 'link_copied'
  | 'invitation_opened'
  | 'account_created'
  | 'promotional_credit_allocated'
  | 'promotional_credit_spent_on_consultation'
  | 'consultation_debit'
  | 'payment_initiated'
  | 'payment_failed_or_cancelled'
  | 'confirmed_real_money_payment';

export interface EvaluateQualifyingConversionInput {
  eventType: ReferralConversionCandidateEventType;
  isTrustedServerOrAdminVerification: boolean;
  attribution: Pick<
    ReferralAttribution,
    | 'referredUserId'
    | 'referrerUserId'
    | 'referralLinkId'
    | 'targetProfessionalId'
    | 'lifecycleState'
    | 'qualifyingPaymentId'
    | 'rewardId'
  > | null;
  payment:
    | (Pick<
        PaymentRecord,
        | 'id'
        | 'userId'
        | 'packageId'
        | 'creditsAmount'
        | 'amountMzn'
        | 'currency'
        | 'paymentMethod'
        | 'paymentState'
        | 'verifiedByActorId'
      > & {
        isPromotionalCredit?: boolean;
      })
    | null;
  hasExistingRewardForReferredUser: boolean;
}

export interface EvaluateQualifyingConversionResult {
  qualifies: boolean;
  reasonCode:
    | 'QUALIFIED_FIRST_VERIFIED_REAL_PAYMENT'
    | 'NON_QUALIFYING_EVENT_LINK_COPIED'
    | 'NON_QUALIFYING_EVENT_INVITATION_OPENED'
    | 'NON_QUALIFYING_EVENT_ACCOUNT_CREATED'
    | 'NON_QUALIFYING_PROMOTIONAL_CREDIT'
    | 'NON_QUALIFYING_CONSULTATION_SPEND'
    | 'NON_QUALIFYING_PAYMENT_NOT_VERIFIED'
    | 'UNTRUSTED_CLIENT_VERIFICATION'
    | 'MISSING_ATTRIBUTION'
    | 'ATTRIBUTION_NOT_IN_ATTRIBUTED_STATE'
    | 'ALREADY_QUALIFIED_OR_REWARDED'
    | 'PAYER_MISMATCH'
    | 'SELF_REFERRAL_FORBIDDEN'
    | 'INVALID_PAYMENT_AMOUNT';
  error?: string;
}

/**
 * 4. Defines strictly what qualifies a referral conversion.
 *
 * A referral NEVER qualifies because:
 * - The link was copied (`link_copied`).
 * - The invitation was opened (`invitation_opened`).
 * - A user created an account (`account_created`).
 * - Promotional credits (e.g. 100 initial credits) were allocated or spent (`promotional_credit_*`).
 * - A payment was initiated (`pending` / `processing`).
 * - A payment failed, was cancelled, or was refunded.
 *
 * A referral ONLY qualifies on the FIRST verified real-money payment (`paymentState === 'verified'`)
 * confirmed by a trusted backend/admin for an `'attributed'` referred user.
 */
export function evaluateReferralConversionQualification(
  input: EvaluateQualifyingConversionInput
): EvaluateQualifyingConversionResult {
  switch (input.eventType) {
    case 'link_copied':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_EVENT_LINK_COPIED',
        error: 'Copiar um link de convite não qualifica uma indicação para recompensa.',
      };
    case 'invitation_opened':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_EVENT_INVITATION_OPENED',
        error: 'Abrir um link de convite não qualifica uma indicação para recompensa.',
      };
    case 'account_created':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_EVENT_ACCOUNT_CREATED',
        error: 'O simples registo de conta não qualifica uma indicação sem pagamento real confirmado.',
      };
    case 'promotional_credit_allocated':
    case 'promotional_credit_spent_on_consultation':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_PROMOTIONAL_CREDIT',
        error:
          'Créditos promocionais gratuitos (ex.: 100 créditos iniciais) ou a sua utilização em consultas não representam dinheiro recebido e nunca qualificam recompensas de indicação.',
      };
    case 'consultation_debit':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_CONSULTATION_SPEND',
        error: 'O gasto de créditos numa consulta não é um evento de pagamento qualificável.',
      };
    case 'payment_initiated':
    case 'payment_failed_or_cancelled':
      return {
        qualifies: false,
        reasonCode: 'NON_QUALIFYING_PAYMENT_NOT_VERIFIED',
        error: 'Pagamentos iniciados, pendentes, falhados ou cancelados não qualificam uma indicação.',
      };
    case 'confirmed_real_money_payment':
      break;
  }

  if (!input.isTrustedServerOrAdminVerification) {
    return {
      qualifies: false,
      reasonCode: 'UNTRUSTED_CLIENT_VERIFICATION',
      error: 'A confirmação de pagamento e qualificação de indicação exige autorização de servidor ou administrador.',
    };
  }

  if (!input.attribution) {
    return {
      qualifies: false,
      reasonCode: 'MISSING_ATTRIBUTION',
      error: 'O utilizador pagador não possui um registo de atribuição de indicação.',
    };
  }

  const attr = input.attribution;

  // Idempotency: only the FIRST qualifying payment for this referred user can qualify
  if (
    input.hasExistingRewardForReferredUser ||
    attr.lifecycleState === 'qualified' ||
    attr.lifecycleState === 'rewarded' ||
    (attr.qualifyingPaymentId && attr.qualifyingPaymentId.trim().length > 0) ||
    (attr.rewardId && attr.rewardId.trim().length > 0)
  ) {
    return {
      qualifies: false,
      reasonCode: 'ALREADY_QUALIFIED_OR_REWARDED',
      error:
        'Idempotência: este utilizador referido já teve uma conversão qualificada/recompensada anteriormente. Apenas o primeiro pagamento elegível qualifica.',
    };
  }

  if (attr.lifecycleState !== 'attributed') {
    return {
      qualifies: false,
      reasonCode: 'ATTRIBUTION_NOT_IN_ATTRIBUTED_STATE',
      error: `A atribuição de indicação encontra-se no estado "${attr.lifecycleState}" e não em "attributed".`,
    };
  }

  if (!input.payment) {
    return {
      qualifies: false,
      reasonCode: 'NON_QUALIFYING_PAYMENT_NOT_VERIFIED',
      error: 'Registo de pagamento inexistente.',
    };
  }

  const payment = input.payment;

  if (payment.isPromotionalCredit === true) {
    return {
      qualifies: false,
      reasonCode: 'NON_QUALIFYING_PROMOTIONAL_CREDIT',
      error: 'Créditos promocionais não são pagamentos reais e não qualificam indicações.',
    };
  }

  if (payment.paymentState !== 'verified' || !payment.verifiedByActorId?.trim()) {
    return {
      qualifies: false,
      reasonCode: 'NON_QUALIFYING_PAYMENT_NOT_VERIFIED',
      error: `O pagamento "${payment.id}" encontra-se no estado "${payment.paymentState}" (não verificado).`,
    };
  }

  if (payment.userId !== attr.referredUserId) {
    return {
      qualifies: false,
      reasonCode: 'PAYER_MISMATCH',
      error: 'O titular do pagamento não corresponde ao utilizador referido na atribuição.',
    };
  }

  if (attr.referrerUserId === attr.referredUserId || attr.referrerUserId === payment.userId) {
    return {
      qualifies: false,
      reasonCode: 'SELF_REFERRAL_FORBIDDEN',
      error: 'Auto-indicação não permitida.',
    };
  }

  if (
    typeof payment.amountMzn !== 'number' ||
    payment.amountMzn <= 0 ||
    typeof payment.creditsAmount !== 'number' ||
    payment.creditsAmount <= 0 ||
    payment.currency !== 'MZN'
  ) {
    return {
      qualifies: false,
      reasonCode: 'INVALID_PAYMENT_AMOUNT',
      error: 'Montante de pagamento inválido ou moeda diferente de MZN.',
    };
  }

  return {
    qualifies: true,
    reasonCode: 'QUALIFIED_FIRST_VERIFIED_REAL_PAYMENT',
  };
}

export interface CalculateReferralRewardResult {
  shouldIssueAutomaticReward: boolean;
  rewardCredits: number;
  rewardAmountMzn: number;
  policyId: string;
  policyVersion: number;
  reason: string;
}

/**
 * 5. Configurable Reward Calculation (Never invents an unapproved reward table).
 *
 * - If an administrator passes an explicit `adminManualOverrideCredits > 0` during manual review,
 *   uses that explicit administrative decision (`policyId: 'admin_manual_override'`).
 * - Otherwise inspects the configured `ReferralRewardPolicy`.
 * - If `!policy || !policy.isApprovedAndActive` or the payment's `packageId` has no approved mapping,
 *   returns `shouldIssueAutomaticReward: false` and `rewardCredits: 0`.
 */
export function calculateConfigurableReferralReward(params: {
  qualifyingPayment: Pick<PaymentRecord, 'id' | 'packageId' | 'amountMzn' | 'creditsAmount' | 'currency'>;
  policy: Pick<
    ReferralRewardPolicy,
    'id' | 'version' | 'isApprovedAndActive' | 'packageRewardCredits'
  > | null;
  adminManualOverrideCredits?: number | null;
}): CalculateReferralRewardResult {
  const { qualifyingPayment, policy, adminManualOverrideCredits } = params;

  if (
    typeof adminManualOverrideCredits === 'number' &&
    Number.isInteger(adminManualOverrideCredits) &&
    adminManualOverrideCredits >= 1 &&
    adminManualOverrideCredits <= 1000
  ) {
    return {
      shouldIssueAutomaticReward: true,
      rewardCredits: adminManualOverrideCredits,
      rewardAmountMzn: adminManualOverrideCredits,
      policyId: 'admin_manual_override',
      policyVersion: policy?.version ?? 1,
      reason: `Recompensa de ${adminManualOverrideCredits} crédito(s) definida por autorização administrativa explícita para o pagamento ${qualifyingPayment.id}.`,
    };
  }

  if (!policy || !policy.isApprovedAndActive) {
    return {
      shouldIssueAutomaticReward: false,
      rewardCredits: 0,
      rewardAmountMzn: 0,
      policyId: policy?.id || 'default_policy',
      policyVersion: policy?.version || 1,
      reason:
        'A política de recompensas de indicação ainda não possui uma tabela aprovada ativa. A conversão foi qualificada ("qualified"), mas nenhuma recompensa automática foi emitida.',
    };
  }

  const mappedCredits = policy.packageRewardCredits?.[qualifyingPayment.packageId];
  if (
    typeof mappedCredits !== 'number' ||
    !Number.isInteger(mappedCredits) ||
    mappedCredits < 1
  ) {
    return {
      shouldIssueAutomaticReward: false,
      rewardCredits: 0,
      rewardAmountMzn: 0,
      policyId: policy.id,
      policyVersion: policy.version,
      reason: `A política "${policy.id}" (v${policy.version}) não define créditos de recompensa para o pacote "${qualifyingPayment.packageId}" (${qualifyingPayment.amountMzn} MT). Emissão automática retida.`,
    };
  }

  return {
    shouldIssueAutomaticReward: true,
    rewardCredits: mappedCredits,
    rewardAmountMzn: mappedCredits,
    policyId: policy.id,
    policyVersion: policy.version,
    reason: `Recompensa calculada segundo a política aprovada "${policy.id}" (v${policy.version}) para o pacote "${qualifyingPayment.packageId}" (${qualifyingPayment.amountMzn} MT): +${mappedCredits} crédito(s).`,
  };
}

/**
 * 6. Validates ledger balance arithmetic so that no credit or debit can produce a negative
 * balance or inconsistent `balanceAfter`.
 */
export function validateLedgerBalanceCalculation(params: {
  balanceBefore: number;
  creditsDelta: number;
  direction: CreditLedgerDirection;
  expectedBalanceAfter: number;
}): { valid: boolean; error?: string } {
  const { balanceBefore, creditsDelta, direction, expectedBalanceAfter } = params;

  if (
    typeof balanceBefore !== 'number' ||
    !Number.isInteger(balanceBefore) ||
    balanceBefore < 0
  ) {
    return {
      valid: false,
      error: 'Saldo anterior inválido para lançamento no livro-razão (credit_ledger).',
    };
  }

  if (
    typeof creditsDelta !== 'number' ||
    !Number.isInteger(creditsDelta) ||
    creditsDelta < 1
  ) {
    return {
      valid: false,
      error: 'O valor de movimentação (creditsDelta) deve ser um número inteiro positivo (>= 1).',
    };
  }

  const computedAfter =
    direction === 'credit'
      ? balanceBefore + creditsDelta
      : balanceBefore - creditsDelta;

  if (computedAfter < 0) {
    return {
      valid: false,
      error: `Saldo insuficiente para débito: saldo atual (${balanceBefore}) inferior ao débito (${creditsDelta}).`,
    };
  }

  if (computedAfter !== expectedBalanceAfter) {
    return {
      valid: false,
      error: `Inconsistência contábil no livro-razão: esperado saldo final ${computedAfter}, mas recebido ${expectedBalanceAfter}.`,
    };
  }

  return { valid: true };
}

/**
 * 7. Explicit Policy for Failed, Cancelled, and Refunded Payments.
 * Determines the exact financial and referral state actions required when a payment
 * transitions to `'failed'`, `'cancelled'`, or `'refunded'`.
 */
export function evaluateFailedOrRefundedPaymentPolicy(params: {
  payment: Pick<PaymentRecord, 'id' | 'userId' | 'creditsAmount' | 'amountMzn' | 'paymentState'>;
  targetState: 'failed' | 'cancelled' | 'refunded';
  attribution: Pick<
    ReferralAttribution,
    'referredUserId' | 'referrerUserId' | 'lifecycleState' | 'qualifyingPaymentId' | 'rewardId'
  > | null;
  existingReward: Pick<
    ReferralRewardRecord,
    'id' | 'referrerUserId' | 'referredUserId' | 'paymentId' | 'rewardCredits' | 'rewardState'
  > | null;
  isAdminOrTrustedBackend: boolean;
}): {
  valid: boolean;
  reversePayerCredits: number;
  reverseReferrerRewardCredits: number;
  nextAttributionState: ReferralLifecycleState | null;
  nextRewardState: ReferralRewardState | null;
  error?: string;
} {
  const transitionCheck = validatePaymentLifecycleTransition({
    currentState: params.payment.paymentState,
    nextState: params.targetState,
    isAdminOrTrustedBackend: params.isAdminOrTrustedBackend,
  });

  if (!transitionCheck.valid) {
    return {
      valid: false,
      reversePayerCredits: 0,
      reverseReferrerRewardCredits: 0,
      nextAttributionState: null,
      nextRewardState: null,
      error: transitionCheck.error,
    };
  }

  // Case A: Payment failed or cancelled from 'pending' or 'processing'
  // Since unverified payments never credited the payer or qualified a referral, no balance reversal is needed.
  if (params.targetState === 'failed' || params.targetState === 'cancelled') {
    return {
      valid: true,
      reversePayerCredits: 0,
      reverseReferrerRewardCredits: 0,
      nextAttributionState: params.attribution ? params.attribution.lifecycleState : null,
      nextRewardState: params.existingReward ? params.existingReward.rewardState : null,
    };
  }

  // Case B: Verified payment is refunded ('verified' -> 'refunded')
  // Must reverse the purchased credits from the payer, and if this payment qualified/rewarded a referral,
  // must reverse the referral reward and reject the attribution.
  const isQualifyingPaymentForAttribution = Boolean(
    params.attribution && params.attribution.qualifyingPaymentId === params.payment.id
  );
  const isQualifyingPaymentForReward = Boolean(
    params.existingReward &&
      params.existingReward.paymentId === params.payment.id &&
      params.existingReward.rewardState === 'credited'
  );

  return {
    valid: true,
    reversePayerCredits: params.payment.creditsAmount,
    reverseReferrerRewardCredits: isQualifyingPaymentForReward
      ? params.existingReward!.rewardCredits
      : 0,
    nextAttributionState: isQualifyingPaymentForAttribution ? 'rejected' : null,
    nextRewardState: isQualifyingPaymentForReward ? 'reversed' : null,
  };
}

// ============================================================================
// PHASE 4: PROFESSIONAL CONTACT UNLOCKING, REVIEW AGGREGATES, RECOMMENDATION
// METRICS & REFERRAL DASHBOARD SUMMARY
// ============================================================================

export type ContactAccessReasonCode =
  | 'UNLOCKED_OWNER_OR_ADMIN'
  | 'UNLOCKED_VERIFIED_CONSULTATION'
  | 'LOCKED_UNAUTHENTICATED'
  | 'LOCKED_REGISTRATION_INCOMPLETE'
  | 'LOCKED_NO_CONSULTATION_FOR_USER_AND_PROFESSIONAL'
  | 'LOCKED_CONSULTATION_EXPIRED';

export interface EvaluateProfessionalContactAccessInput {
  viewerUserId: string | null | undefined;
  isRegisteredUtente: boolean;
  isAdmin: boolean;
  targetProfileId: string;
  targetProfileOwnerId: string;
  /** The consultation receipt for (viewerUserId, targetProfileId) if any */
  consultationReceipt:
    | (Pick<UserConsultation, 'id' | 'userId' | 'targetProfileId' | 'creditsDebited'> & {
        createdAtMs?: number;
      })
    | null
    | undefined;
  policy?: ContactAccessPolicyConfig;
  nowMs?: number;
}

export interface EvaluateProfessionalContactAccessResult {
  unlocked: boolean;
  reasonCode: ContactAccessReasonCode;
  message: string;
}

/**
 * Evaluates whether a viewer is authorized to view a professional's private contact details
 * (`phone`, `whatsapp`, `email`).
 *
 * Enforces:
 * - Public profile info is viewable by anyone, but private contacts remain restricted until unlocked.
 * - Another user's consultation receipt (`consultationReceipt.userId !== viewerUserId`) NEVER unlocks
 *   contact access for `viewerUserId`.
 * - Consultation receipt for a different professional (`consultationReceipt.targetProfileId !== targetProfileId`)
 *   NEVER unlocks `targetProfileId`.
 * - Configurable duration policy (`policy.accessDurationHours`): defaults to `null` (permanent per
 *   `(userId, targetProfileId)` pair) while supporting time-bounded expiration if configured.
 */
export function evaluateProfessionalContactAccess(
  input: EvaluateProfessionalContactAccessInput
): EvaluateProfessionalContactAccessResult {
  const policy = input.policy || DEFAULT_CONTACT_ACCESS_POLICY;
  const viewerId = (input.viewerUserId ?? '').trim();
  const profileId = (input.targetProfileId ?? '').trim();
  const ownerId = (input.targetProfileOwnerId ?? '').trim();

  if (
    policy.allowOwnerAndAdminBypass &&
    viewerId &&
    (input.isAdmin || (ownerId && viewerId === ownerId))
  ) {
    return {
      unlocked: true,
      reasonCode: 'UNLOCKED_OWNER_OR_ADMIN',
      message: 'Acesso direto autorizado ao titular do perfil ou administrador.',
    };
  }

  if (!viewerId) {
    return {
      unlocked: false,
      reasonCode: 'LOCKED_UNAUTHENTICATED',
      message:
        'Inicie sessão e conclua o Cadastro do Utente. O contacto deste profissional é desbloqueado apenas após a confirmação da consulta por 1 crédito (1 MT). Criar conta, copiar links ou abrir perfis não desbloqueia contactos nem gera recompensas.',
    };
  }

  if (policy.requireCompleteRegistration && !input.isRegisteredUtente) {
    return {
      unlocked: false,
      reasonCode: 'LOCKED_REGISTRATION_INCOMPLETE',
      message:
        'Conclua o seu Cadastro do Utente e aceite os Termos e Condições. O contacto deste profissional é desbloqueado apenas após a confirmação da consulta por 1 crédito (1 MT).',
    };
  }

  const receipt = input.consultationReceipt;
  if (
    !receipt ||
    receipt.userId !== viewerId ||
    receipt.targetProfileId !== profileId ||
    receipt.id !== `${viewerId}_${profileId}`
  ) {
    return {
      unlocked: false,
      reasonCode: 'LOCKED_NO_CONSULTATION_FOR_USER_AND_PROFESSIONAL',
      message:
        'Contacto privado protegido. Desbloqueie o telefone e WhatsApp deste profissional por 1 crédito (1 MT) após confirmação da consulta. Acessos repetidos ao mesmo perfil não são cobrados novamente.',
    };
  }

  if (
    typeof policy.accessDurationHours === 'number' &&
    policy.accessDurationHours > 0 &&
    typeof receipt.createdAtMs === 'number'
  ) {
    const now = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
    const maxAgeMs = policy.accessDurationHours * 3600_000;
    if (now - receipt.createdAtMs > maxAgeMs) {
      return {
        unlocked: false,
        reasonCode: 'LOCKED_CONSULTATION_EXPIRED',
        message: `O período configurado de acesso (${policy.accessDurationHours}h) expirou.`,
      };
    }
  }

  return {
    unlocked: true,
    reasonCode: 'UNLOCKED_VERIFIED_CONSULTATION',
    message:
      'Contacto desbloqueado para a sua conta. Novos acessos a este perfil não geram cobrança adicional.',
  };
}

/**
 * Calculates the average star rating and valid review count strictly from stored published
 * `ProfessionalReview` records for a specific `targetProfessionalId`.
 * Never fabricates ratings when no valid reviews exist.
 */
export function computeProfessionalReviewAggregate(
  reviews: ReadonlyArray<
    Pick<
      ProfessionalReview,
      'targetProfessionalId' | 'rating' | 'status' | 'isCompetenceProof'
    >
  >,
  targetProfessionalId: string
): {
  validReviewsCount: number;
  averageRating: number | null;
  formattedAverage: string | null;
} {
  const cleanId = (targetProfessionalId ?? '').trim();
  const valid = (reviews || []).filter(
    (r) =>
      r.targetProfessionalId === cleanId &&
      r.status === 'published' &&
      r.isCompetenceProof === false &&
      typeof r.rating === 'number' &&
      Number.isInteger(r.rating) &&
      r.rating >= VALIDATION_LIMITS.REVIEW_RATING_MIN &&
      r.rating <= VALIDATION_LIMITS.REVIEW_RATING_MAX
  );

  if (valid.length === 0) {
    return {
      validReviewsCount: 0,
      averageRating: null,
      formattedAverage: null,
    };
  }

  const sum = valid.reduce((acc, r) => acc + r.rating, 0);
  const avg = sum / valid.length;
  return {
    validReviewsCount: valid.length,
    averageRating: Number(avg.toFixed(2)),
    formattedAverage: avg.toFixed(1),
  };
}

/**
 * Unified Phase 3 rating and review summary calculator for any target entity
 * (`'professional' | 'employee' | 'company'`).
 *
 * Enforces:
 * - Only `status === 'published'` and `isCompetenceProof === false` records with integer rating `1..5` are counted.
 * - Strict entity isolation: company reviews (`targetEntityType === 'company'` or `targetCompanyId`) NEVER count
 *   toward a professional/employee summary, and professional/employee reviews NEVER count toward a company summary.
 * - Returns `averageRating: null`, `formattedAverage: null`, `validReviewsCount: 0` when no valid published reviews exist
 *   (never creates default fictional ratings or hardcoded review counts).
 */
export interface EntityRatingSummaryInputItem {
  targetEntityType?: ReviewTargetEntityType;
  targetEntityId?: string;
  targetProfessionalId?: string;
  targetCompanyId?: string;
  rating?: number;
  status?: ProfessionalReviewStatus;
  isCompetenceProof?: boolean;
}

export function computeEntityRatingSummary(
  reviews: ReadonlyArray<EntityRatingSummaryInputItem>,
  targetEntityType: ReviewTargetEntityType,
  targetEntityId: string
): EntityRatingSummary {
  const cleanId = (targetEntityId ?? '').trim();
  const starCounts: { 1: number; 2: number; 3: number; 4: number; 5: number } = {
    1: 0,
    2: 0,
    3: 0,
    4: 0,
    5: 0,
  };

  if (!cleanId) {
    return {
      targetEntityType,
      targetEntityId: '',
      validReviewsCount: 0,
      averageRating: null,
      formattedAverage: null,
      starCounts,
    };
  }

  const valid = (reviews || []).filter((r) => {
    if (!r) return false;
    if (r.status !== 'published' || r.isCompetenceProof !== false) return false;
    if (
      typeof r.rating !== 'number' ||
      !Number.isInteger(r.rating) ||
      r.rating < VALIDATION_LIMITS.REVIEW_RATING_MIN ||
      r.rating > VALIDATION_LIMITS.REVIEW_RATING_MAX
    ) {
      return false;
    }

    if (targetEntityType === 'company') {
      // Must be a company review for this exact company, never a professional/employee review
      if (r.targetProfessionalId && r.targetProfessionalId.trim().length > 0) {
        return false;
      }
      if (r.targetEntityType && r.targetEntityType !== 'company') {
        return false;
      }
      const recordCompanyId = (r.targetCompanyId ?? r.targetEntityId ?? '').trim();
      return recordCompanyId === cleanId;
    }

    // Otherwise targetEntityType is 'professional' or 'employee'
    if (r.targetCompanyId && r.targetCompanyId.trim().length > 0) {
      return false;
    }
    if (r.targetEntityType === 'company') {
      return false;
    }
    const recordProfId = (r.targetProfessionalId ?? r.targetEntityId ?? '').trim();
    return recordProfId === cleanId;
  });

  if (valid.length === 0) {
    return {
      targetEntityType,
      targetEntityId: cleanId,
      validReviewsCount: 0,
      averageRating: null,
      formattedAverage: null,
      starCounts,
    };
  }

  let sum = 0;
  for (const r of valid) {
    const ratingVal = r.rating as 1 | 2 | 3 | 4 | 5;
    sum += ratingVal;
    starCounts[ratingVal] = (starCounts[ratingVal] || 0) + 1;
  }

  const avg = sum / valid.length;
  return {
    targetEntityType,
    targetEntityId: cleanId,
    validReviewsCount: valid.length,
    averageRating: Number(avg.toFixed(2)),
    formattedAverage: avg.toFixed(1),
    starCounts,
  };
}

/**
 * Unified Phase 4 recommendation metrics calculator for any target entity
 * (`'professional' | 'employee' | 'company'`).
 *
 * Explicitly distinguishes between:
 * 1. Invitations or link activity (`invitationLinksCount` & `invitationLinkClicksCount`).
 * 2. Referred registrations (`referredRegistrationsCount` & `pendingAttributionsCount`).
 * 3. Qualified paid referrals (`qualifiedPaidReferralsCount` — primary metric: strictly conversions in
 *    `['qualified', 'rewarded']` with a non-empty verified `qualifyingPaymentId`).
 * 4. Rewards actually credited (`creditedRewardsCount` & `creditedRewardsTotalCredits` — strictly
 *    `ReferralRewardRecord` items with `rewardState === 'credited'`, `paymentId !== ''`, and `rewardCredits > 0`).
 *
 * Enforces:
 * - A click, copied link, completed registration (`attributed`), pending payment, failed payment,
 *   or free promotional credit NEVER increments `qualifiedPaidReferralsCount` or `creditedRewardsCount`.
 * - Strict entity isolation: company attributions/links (`targetEntityType === 'company'` or `targetCompanyId`)
 *   never mix with professional/employee attributions/links.
 */
export interface EntityRecommendationMetricsInput {
  targetEntityType: 'professional' | 'employee' | 'company';
  targetEntityId: string;
  attributions: ReadonlyArray<
    Pick<
      ReferralAttribution,
      'targetProfessionalId' | 'lifecycleState' | 'qualifyingPaymentId'
    > & {
      targetEntityType?: ReferralTargetEntityType;
      targetEntityId?: string;
      targetCompanyId?: string;
    }
  >;
  links?: ReadonlyArray<
    Pick<ReferralLink, 'targetProfessionalId' | 'clicksCount' | 'status'> & {
      targetEntityType?: ReferralTargetEntityType;
      targetEntityId?: string;
      targetCompanyId?: string;
    }
  >;
  rewards?: ReadonlyArray<
    Pick<
      ReferralRewardRecord,
      'targetProfessionalId' | 'rewardState' | 'rewardCredits'
    > & {
      paymentId?: string;
      targetEntityType?: ReferralTargetEntityType;
      targetEntityId?: string;
      targetCompanyId?: string;
    }
  >;
}

export function computeEntityRecommendationMetrics(
  input: EntityRecommendationMetricsInput
): EntityRecommendationMetrics {
  const cleanId = (input.targetEntityId ?? '').trim();
  const targetEntityType = input.targetEntityType;

  if (!cleanId) {
    return {
      targetEntityType,
      targetEntityId: '',
      invitationLinksCount: 0,
      invitationLinkClicksCount: 0,
      pendingAttributionsCount: 0,
      referredRegistrationsCount: 0,
      qualifiedPaidReferralsCount: 0,
      creditedRewardsCount: 0,
      creditedRewardsTotalCredits: 0,
    };
  }

  const matchesTargetEntity = (item: {
    targetEntityType?: ReferralTargetEntityType;
    targetEntityId?: string;
    targetProfessionalId?: string;
    targetCompanyId?: string;
  }): boolean => {
    const itemCompId = (item.targetCompanyId ?? '').trim();
    const itemProfId = (item.targetProfessionalId ?? '').trim();
    const itemEntityId = (item.targetEntityId ?? '').trim();
    const itemEntityType = item.targetEntityType || '';

    if (targetEntityType === 'company') {
      if (itemProfId.length > 0) return false;
      if (itemEntityType && itemEntityType !== 'company') return false;
      const effCompId = itemCompId || (itemEntityType === 'company' ? itemEntityId : '');
      return effCompId === cleanId;
    }

    // Otherwise 'professional' or 'employee'
    if (itemCompId.length > 0 || itemEntityType === 'company') return false;
    const effProfId =
      itemProfId ||
      (itemEntityType === 'professional' || itemEntityType === 'employee'
        ? itemEntityId
        : '');
    return effProfId === cleanId;
  };

  let invitationLinksCount = 0;
  let invitationLinkClicksCount = 0;
  for (const link of input.links || []) {
    if (!link || !matchesTargetEntity(link)) continue;
    if (link.status === 'active') {
      invitationLinksCount += 1;
    }
    if (typeof link.clicksCount === 'number' && link.clicksCount > 0) {
      invitationLinkClicksCount += link.clicksCount;
    }
  }

  let pendingAttributionsCount = 0;
  let referredRegistrationsCount = 0;
  let qualifiedPaidReferralsCount = 0;

  for (const attr of input.attributions || []) {
    if (!attr || !matchesTargetEntity(attr)) continue;

    if (attr.lifecycleState === 'pending_attribution') {
      pendingAttributionsCount += 1;
    } else if (attr.lifecycleState === 'attributed') {
      referredRegistrationsCount += 1;
    } else if (
      (attr.lifecycleState === 'qualified' || attr.lifecycleState === 'rewarded') &&
      Boolean(attr.qualifyingPaymentId && attr.qualifyingPaymentId.trim().length > 0)
    ) {
      referredRegistrationsCount += 1;
      qualifiedPaidReferralsCount += 1;
    }
  }

  let creditedRewardsCount = 0;
  let creditedRewardsTotalCredits = 0;

  for (const rew of input.rewards || []) {
    if (!rew || !matchesTargetEntity(rew)) continue;
    const hasValidPayId =
      rew.paymentId === undefined || Boolean(rew.paymentId && rew.paymentId.trim().length > 0);
    if (
      rew.rewardState === 'credited' &&
      hasValidPayId &&
      typeof rew.rewardCredits === 'number' &&
      rew.rewardCredits > 0
    ) {
      creditedRewardsCount += 1;
      creditedRewardsTotalCredits += rew.rewardCredits;
    }
  }

  return {
    targetEntityType,
    targetEntityId: cleanId,
    invitationLinksCount,
    invitationLinkClicksCount,
    pendingAttributionsCount,
    referredRegistrationsCount,
    qualifiedPaidReferralsCount,
    creditedRewardsCount,
    creditedRewardsTotalCredits,
  };
}

/**
 * Computes the dedicated recommendation metrics for a professional profile (`targetProfessionalId`)
 * strictly from persisted `ReferralAttribution` records (and optional links/rewards).
 *
 * - Never counts link clicks, copied links, `pending_attribution` (incomplete registrations),
 *   or `rejected` attributions as qualified recommendations.
 * - Clearly separates `registeredReferralsCount` (`attributed | qualified | rewarded`) from
 *   `qualifiedRecommendationsCount` (`qualified | rewarded` with a verified `qualifyingPaymentId`).
 */
export function computeProfessionalRecommendationMetrics(
  attributions: ReadonlyArray<
    Pick<
      ReferralAttribution,
      'targetProfessionalId' | 'lifecycleState' | 'qualifyingPaymentId'
    > & {
      targetEntityType?: ReferralTargetEntityType;
      targetEntityId?: string;
      targetCompanyId?: string;
    }
  >,
  targetProfessionalId: string,
  options?: {
    links?: EntityRecommendationMetricsInput['links'];
    rewards?: EntityRecommendationMetricsInput['rewards'];
  }
): ProfessionalRecommendationMetrics {
  const unified = computeEntityRecommendationMetrics({
    targetEntityType: 'professional',
    targetEntityId: targetProfessionalId,
    attributions,
    links: options?.links,
    rewards: options?.rewards,
  });

  return {
    targetProfessionalId: unified.targetEntityId,
    qualifiedRecommendationsCount: unified.qualifiedPaidReferralsCount,
    registeredReferralsCount: unified.referredRegistrationsCount,
    pendingAttributionsCount: unified.pendingAttributionsCount,
    invitationLinksCount: unified.invitationLinksCount,
    invitationLinkClicksCount: unified.invitationLinkClicksCount,
    creditedRewardsCount: unified.creditedRewardsCount,
    creditedRewardsTotalCredits: unified.creditedRewardsTotalCredits,
  };
}

/**
 * Real clipboard copy utility with safe fallback (`navigator.clipboard.writeText` -> offscreen textarea `execCommand('copy')`).
 * Returns `copied: true` ONLY when a copy operation actually succeeded, so the UI never displays
 * a premature or fake copy confirmation.
 */
export async function copyTextToClipboardWithFallback(
  text: string,
  customClipboard?: { writeText?: (val: string) => Promise<void> } | null
): Promise<{
  copied: boolean;
  method: 'clipboard_api' | 'exec_command' | 'manual_fallback';
  text: string;
  error?: string;
  fallbackMessage?: string;
}> {
  const cleanText = (text ?? '').trim();
  if (!cleanText) {
    const msg = 'Nenhum link válido disponível para copiar.';
    return {
      copied: false,
      method: 'manual_fallback',
      text: '',
      error: msg,
      fallbackMessage: msg,
    };
  }

  const clip =
    customClipboard !== undefined
      ? customClipboard
      : typeof navigator !== 'undefined'
      ? navigator.clipboard
      : null;

  if (clip && typeof clip.writeText === 'function') {
    try {
      await clip.writeText(cleanText);
      return {
        copied: true,
        method: 'clipboard_api',
        text: cleanText,
      };
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (typeof document !== 'undefined' && document.body && typeof document.execCommand === 'function') {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = cleanText;
      textArea.setAttribute('readonly', 'true');
      textArea.style.position = 'fixed';
      textArea.style.top = '-9999px';
      textArea.style.left = '-9999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (ok) {
        return {
          copied: true,
          method: 'exec_command',
          text: cleanText,
        };
      }
    } catch {
      // Fall through to manual fallback
    }
  }

  const fallbackMsg =
    'A cópia automática não está disponível neste navegador. Selecione e copie manualmente o link no campo abaixo.';
  return {
    copied: false,
    method: 'manual_fallback',
    text: cleanText,
    error: fallbackMsg,
    fallbackMessage: fallbackMsg,
  };
}

/**
 * Computes the real persisted referral dashboard counters for a referring user (`referrerUserId`).
 * Never uses hardcoded totals.
 */
export function computeReferrerDashboardSummary(params: {
  referrerUserId: string;
  links: ReadonlyArray<Pick<ReferralLink, 'referrerUserId' | 'clicksCount' | 'status'>>;
  attributions: ReadonlyArray<
    Pick<
      ReferralAttribution,
      'referrerUserId' | 'lifecycleState' | 'qualifyingPaymentId'
    >
  >;
  rewards: ReadonlyArray<
    Pick<ReferralRewardRecord, 'referrerUserId' | 'rewardState' | 'rewardCredits'>
  >;
}): ReferrerDashboardSummary {
  const uid = (params.referrerUserId ?? '').trim();
  if (!uid) {
    return {
      totalInvitationLinks: 0,
      totalLinkClicks: 0,
      registeredReferredUsers: 0,
      pendingConversions: 0,
      qualifiedReferrals: 0,
      rewardsEarnedCount: 0,
      rewardsEarnedCredits: 0,
    };
  }

  const userLinks = (params.links || []).filter((l) => l.referrerUserId === uid);
  const totalInvitationLinks = userLinks.length;
  const totalLinkClicks = userLinks.reduce(
    (acc, l) => acc + (typeof l.clicksCount === 'number' ? l.clicksCount : 0),
    0
  );

  let registeredReferredUsers = 0;
  let pendingConversions = 0;
  let qualifiedReferrals = 0;

  for (const attr of params.attributions || []) {
    if (attr.referrerUserId !== uid) continue;

    if (attr.lifecycleState === 'pending_attribution') {
      pendingConversions += 1;
    } else if (attr.lifecycleState === 'attributed') {
      registeredReferredUsers += 1;
      pendingConversions += 1;
    } else if (
      (attr.lifecycleState === 'qualified' || attr.lifecycleState === 'rewarded') &&
      Boolean(attr.qualifyingPaymentId && attr.qualifyingPaymentId.trim().length > 0)
    ) {
      registeredReferredUsers += 1;
      qualifiedReferrals += 1;
    }
  }

  let rewardsEarnedCount = 0;
  let rewardsEarnedCredits = 0;

  for (const rew of params.rewards || []) {
    if (rew.referrerUserId !== uid) continue;
    if (rew.rewardState === 'credited' && typeof rew.rewardCredits === 'number' && rew.rewardCredits > 0) {
      rewardsEarnedCount += 1;
      rewardsEarnedCredits += rew.rewardCredits;
    }
  }

  return {
    totalInvitationLinks,
    totalLinkClicks,
    registeredReferredUsers,
    pendingConversions,
    qualifiedReferrals,
    rewardsEarnedCount,
    rewardsEarnedCredits,
  };
}


