import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  limit,
  runTransaction,
  writeBatch,
  serverTimestamp,
  Timestamp,
  increment,
  DocumentReference,
} from 'firebase/firestore';
import { User as FirebaseUser } from 'firebase/auth';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  validateMozambiquePhone,
} from '../firebase';
import { RUNTIME_ENVIRONMENT } from '../config/environment';
import {
  AuditOperation,
  AvailabilityStatus,
  CategoryReviewStatus,
  CategoryType,
  CompanyCategory,
  CompanyDocType,
  CompanyDocument,
  CompanyEntityType,
  CompanyMedia,
  CompanyProfile,
  CompanyReview,
  CompanySchedule,
  CompanyService,
  CompanyVerificationStatus,
  CoverageAreaType,
  CREDIT_PACKAGES,
  CreditLedgerEntry,
  CreditPackageId,
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  ConsentRecord,
  DeliveryMode,
  MediaFileType,
  MozUser,
  OperationalState,
  PaymentLifecycleState,
  PaymentMethodType,
  PaymentProviderGatewayStatus,
  PaymentRecord,
  ProfessionalCategory,
  ProfessionalProfile,
  ProfessionalReview,
  ProfessionalReviewStatus,
  ProfileType,
  PublicPlace,
  PublicPlaceCategory,
  PublicPlaceOperationalState,
  PublicPlacePublicationStatus,
  PublicationStatus,
  ReferralAttribution,
  ReferralLifecycleState,
  ReferralLink,
  ReferralRewardPolicy,
  ReferralRewardRecord,
  ReferralRewardState,
  ReferralTargetEntityType,
  ReviewTargetEntityType,
  ServiceDeliveryMethod,
  UplineRelationship,
  UserConsultation,
  VALIDATION_LIMITS,
} from '../types/mozfacil';
import {
  evaluateExistingEntityConsentVersionStatus,
  resolveProfessionalOrEmployeeSubmissionType,
  validateMandatoryLegalConsent,
} from '../utils/consentValidation';
import {
  buildDeterministicCategoryId,
  formatCategoryDisplayName,
  normalizeCategoryName,
} from '../utils/categoryNormalization';
import {
  buildDeterministicAttributionId,
  buildDeterministicLedgerEntryId,
  buildDeterministicReferralCode,
  buildDeterministicReferralLinkId,
  buildDeterministicRewardId,
  buildDeterministicReviewId,
  calculateConfigurableReferralReward,
  classifyCreditLedgerEntrySource,
  DEFAULT_UNAPPROVED_REWARD_POLICY,
  evaluateFailedOrRefundedPaymentPolicy,
  evaluatePaymentProviderGatewayStatus,
  evaluateReferralConversionQualification,
  normalizeMozPhoneE164,
  resolveProfileReviewTargetEntityType,
  resolveReferralLinkType,
  validateAdminReviewModeration,
  validateCompanyReviewSubmission,
  validateLedgerBalanceCalculation,
  validateMandatoryUplineForRegistration,
  validatePaymentLifecycleTransition,
  validateProfessionalReviewSubmission,
  validateReferralIdentitySeparation,
  validateReferralLifecycleTransition,
  validateReferralRewardPolicyConfig,
  validateUplineImmutability,
} from '../utils/referralValidation';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, VALIDATION_LIMITS.ID_MAX);
  return cleaned || 'unknown_target';
}

function clampStr(val: string | undefined | null, max: number, minFallback = ''): string {
  const str = (val ?? '').trim();
  if (!str && minFallback) return minFallback.slice(0, max);
  return str.slice(0, max);
}

export async function recordAuditLog(params: {
  actorId: string;
  actorName: string;
  operation: AuditOperation;
  targetCollection: string;
  targetRecordId: string;
  details: string;
}): Promise<void> {
  const logId = sanitizeId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const path = `audit_logs/${logId}`;
  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      id: logId,
      actorId: sanitizeId(params.actorId),
      actorName: clampStr(params.actorName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utilizador'),
      operation: params.operation,
      targetCollection: clampStr(params.targetCollection, 80, 'system'),
      targetRecordId: sanitizeId(params.targetRecordId),
      details: clampStr(params.details, VALIDATION_LIMITS.AUDIT_DETAILS_MAX, 'Operação registada'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Ensures `/users/{uid}` exists using an atomic transaction.
 * - Never resets or overwrites an existing user's `creditsBalance`, `consultationsCount`, or `createdAt`.
 * - Only promotes `role: 'admin'` when the authenticated token has a verified bootstrap admin email.
 */
export async function ensureUserDocument(firebaseUser: FirebaseUser): Promise<MozUser> {
  const uid = sanitizeId(firebaseUser.uid);
  const userPath = `users/${uid}`;
  const isBootstrappedAdmin =
    firebaseUser.email?.toLowerCase() === 'inuxforty@gmail.com' &&
    firebaseUser.emailVerified === true;

  try {
    if (isBootstrappedAdmin) {
      try {
        const adminRef = doc(db, 'admins', uid);
        const adminSnap = await getDoc(adminRef);
        if (!adminSnap.exists()) {
          await setDoc(adminRef, {
            id: uid,
            email: clampStr(firebaseUser.email, VALIDATION_LIMITS.EMAIL_MAX, 'admin@mozfacil.mz'),
            createdAt: serverTimestamp(),
          });
        }
      } catch (adminErr) {
        console.warn('Não foi possível verificar a coleção /admins de imediato (rede offline ou pendente):', adminErr);
      }
    }

    const userRef = doc(db, 'users', uid);

    try {
      const snap = await getDoc(userRef);
      const nowIso = new Date().toISOString();
      if (snap.exists()) {
        const raw = snap.data() as Partial<MozUser>;
        const patch: Record<string, unknown> = {
          lastLoginAt: nowIso,
          updatedAt: serverTimestamp(),
        };
        if (isBootstrappedAdmin && raw.role !== 'admin') {
          patch.role = 'admin';
          raw.role = 'admin';
        }
        if (firebaseUser.emailVerified && !raw.emailVerified) {
          patch.emailVerified = true;
        }
        if (firebaseUser.phoneNumber && !raw.phoneVerified) {
          patch.phoneVerified = true;
          patch.phoneVerificationStatus = 'verified';
        } else if (!raw.phoneVerificationStatus) {
          patch.phoneVerificationStatus = raw.phoneVerified ? 'verified' : 'pending';
        }
        try {
          await updateDoc(userRef, patch);
        } catch {
          // Proceed if offline
        }
        return {
          ...(snap.data() as MozUser),
          ...(patch.role ? { role: 'admin' } : {}),
          ...(patch.phoneVerified !== undefined ? { phoneVerified: Boolean(patch.phoneVerified) } : {}),
          phoneVerificationStatus:
            (patch.phoneVerificationStatus as 'pending' | 'verified' | undefined) ||
            raw.phoneVerificationStatus ||
            (raw.phoneVerified ? 'verified' : 'pending'),
          lastLoginAt: nowIso,
        };
      }

      const hasVerifiedPhone = Boolean(firebaseUser.phoneNumber);
      const newUser = {
        id: uid,
        displayName: clampStr(
          firebaseUser.displayName || firebaseUser.email?.split('@')[0],
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        email: clampStr(firebaseUser.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
        phone: clampStr(firebaseUser.phoneNumber, VALIDATION_LIMITS.PHONE_MAX, ''),
        whatsapp: clampStr(firebaseUser.phoneNumber, VALIDATION_LIMITS.PHONE_MAX, ''),
        province: '',
        district: '',
        neighborhood: '',
        termsAccepted: false,
        creditsBalance: VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS,
        consultationsCount: 0,
        role: isBootstrappedAdmin ? ('admin' as const) : ('visitor' as const),
        phoneVerified: hasVerifiedPhone,
        phoneVerificationStatus: hasVerifiedPhone ? ('verified' as const) : ('pending' as const),
        emailVerified: Boolean(firebaseUser.emailVerified),
        lastLoginAt: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(userRef, newUser);
      return {
        ...newUser,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as MozUser;
    } catch (docErr) {
      console.warn('Criação/leitura de /users/{uid} adiada por conectividade ou token pendente:', docErr);
    }

    return {
      id: uid,
      displayName: clampStr(
        firebaseUser.displayName || firebaseUser.email?.split('@')[0],
        VALIDATION_LIMITS.DISPLAY_NAME_MAX,
        'Utente MozFácil'
      ),
      email: clampStr(firebaseUser.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
      phone: clampStr(firebaseUser.phoneNumber, VALIDATION_LIMITS.PHONE_MAX, ''),
      whatsapp: clampStr(firebaseUser.phoneNumber, VALIDATION_LIMITS.PHONE_MAX, ''),
      province: '',
      district: '',
      neighborhood: '',
      termsAccepted: false,
      creditsBalance: VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS,
      consultationsCount: 0,
      role: isBootstrappedAdmin ? ('admin' as const) : ('visitor' as const),
      phoneVerified: Boolean(firebaseUser.phoneNumber),
      emailVerified: Boolean(firebaseUser.emailVerified),
      createdAt: null as unknown as Timestamp,
      updatedAt: null as unknown as Timestamp,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export interface SaveUtentePayload {
  userId: string;
  displayName: string;
  whatsapp: string;
  province: string;
  district: string;
  neighborhood: string;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  phoneVerifiedByAuth: boolean;
  allowInternationalPhone?: boolean;
  /** Phase 2 & Phase 4 Referral & Mandatory Upline fields */
  isReferralOrigin?: boolean;
  hasInvalidReferralToken?: boolean;
  rawInvalidToken?: string;
  referralLinkId?: string;
  uplinePhone?: string;
  initialLockedReferralLink?: ReferralLink | null;
}

/**
 * Persists the "Cadastro do Utente" form in /users/{userId}.
 * Enforces:
 * - Mandatory explicit acceptance of current Terms & Conditions and acknowledgement of Privacy Policy.
 * - Mandatory Upline Phone Number validation when registration originates from a referral link
 *   (or when a pending/attributed `/referral_attributions/{userId}` record exists).
 * - Anti-self-referral (neither same UID nor same E.164 phone number).
 * - Upline immutability (`uplineLocked: true`).
 * - Organic registration works without requiring an upline when no referral exists.
 */
export async function saveUtenteRegistration(payload: SaveUtentePayload): Promise<MozUser> {
  const uid = sanitizeId(payload.userId);
  const userPath = `users/${uid}`;

  const mozValidation = validateMozambiquePhone(payload.whatsapp);
  const intlClean = (payload.whatsapp ?? '').trim().replace(/[\s()-]/g, '');
  const isValidIntl =
    Boolean(payload.allowInternationalPhone) && /^\+[1-9]\d{6,14}$/.test(intlClean);

  if (!mozValidation.valid && !isValidIntl) {
    throw new Error(
      mozValidation.error ||
        'Por favor, introduza um número de telefone válido (+258 ou indicativo internacional).'
    );
  }

  const preConsentValidation = validateMandatoryLegalConsent({
    userId: uid,
    entityId: uid,
    submissionType: 'utente_registration',
    entityType: 'user',
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
    termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
    privacyPolicyVersion:
      payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: payload.marketingConsentAccepted,
  });

  if (!preConsentValidation.valid || !preConsentValidation.consentRecordDraft) {
    throw new Error(
      preConsentValidation.error ||
        'É obrigatório aceitar os Termos e Condições e confirmar a leitura da Política de Privacidade.'
    );
  }

  const formattedWhatsapp = mozValidation.valid ? mozValidation.formattedDisplay : intlClean;

  const hasTokenVerifiedPhone = Boolean(auth.currentUser?.phoneNumber);
  const hasTokenVerifiedEmail = Boolean(auth.currentUser?.emailVerified);

  if (hasTokenVerifiedPhone && auth.currentUser) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      // Ignore offline token refresh warnings
    }
  }

  // Pre-resolve referrer by entered upline phone if provided (for cross-validation against existing accounts)
  const phoneResolvedReferrer = payload.uplinePhone?.trim()
    ? await resolveReferrerByPhoneE164(payload.uplinePhone)
    : null;

  let resolvedFinalDisplayName = clampStr(
    payload.displayName?.trim() || auth.currentUser?.displayName || 'Utente MozFácil',
    VALIDATION_LIMITS.DISPLAY_NAME_MAX,
    'Utente MozFácil'
  );

  try {
    const userRef = doc(db, 'users', uid);
    const attrRef = doc(db, 'referral_attributions', buildDeterministicAttributionId(uid));

    await runTransaction(db, async (tx) => {
      const [snap, existingAttrSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(attrRef),
      ]);

      const existingAttr = existingAttrSnap.exists()
        ? (existingAttrSnap.data() as ReferralAttribution)
        : null;

      const candidateLinkId = sanitizeId(
        payload.referralLinkId || existingAttr?.referralLinkId || ''
      );

      let resolvedLink: ReferralLink | null = null;
      if (
        (payload.referralLinkId || existingAttr?.referralLinkId) &&
        candidateLinkId !== 'unknown_target'
      ) {
        const linkSnap = await tx.get(doc(db, 'referral_links', candidateLinkId));
        if (linkSnap.exists()) {
          resolvedLink = linkSnap.data() as ReferralLink;
        }
      }

      // Enforce Phase 2 & Phase 4 Mandatory Upline & Anti-Self-Referral rules inside the transaction
      const uplineCheck = validateMandatoryUplineForRegistration({
        isReferralOrigin: Boolean(
          payload.isReferralOrigin ||
            payload.referralLinkId ||
            payload.initialLockedReferralLink ||
            existingAttr !== null
        ),
        hasInvalidReferralToken: Boolean(
          payload.hasInvalidReferralToken ||
            (payload.isReferralOrigin &&
              !resolvedLink &&
              !payload.initialLockedReferralLink &&
              !existingAttr &&
              !phoneResolvedReferrer)
        ),
        rawInvalidToken: payload.rawInvalidToken,
        resolvedReferralLink: resolvedLink,
        initialLockedReferralLink: payload.initialLockedReferralLink ?? null,
        existingAttribution: existingAttr,
        enteredUplinePhoneRaw: payload.uplinePhone || '',
        phoneResolvedReferrer,
        registeringUserId: uid,
        registeringUserPhoneRaw: formattedWhatsapp,
      });

      if (!uplineCheck.valid) {
        throw new Error(
          uplineCheck.error ||
            'Não foi possível validar o Número de Telefone do Indicador (Upline).'
        );
      }

      const isExistingUtente =
        snap.exists() && Boolean((snap.data() as MozUser).termsAccepted);
      const consentValidation = validateMandatoryLegalConsent({
        userId: uid,
        entityId: uid,
        submissionType: isExistingUtente ? 'utente_update' : 'utente_registration',
        entityType: 'user',
        termsAccepted: payload.termsAccepted,
        privacyPolicyAccepted: payload.privacyPolicyAccepted,
        termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
        privacyPolicyVersion:
          payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
        marketingConsentAccepted: payload.marketingConsentAccepted,
      });

      if (!consentValidation.valid || !consentValidation.consentRecordDraft) {
        throw new Error(
          consentValidation.error ||
            'Consentimento obrigatório dos Termos e Condições e Política de Privacidade em falta.'
        );
      }

      const consentDraft = consentValidation.consentRecordDraft;
      const consentRef = doc(db, 'consent_records', consentDraft.id);

      tx.set(consentRef, {
        ...consentDraft,
        acceptedAt: serverTimestamp(),
      });

      // 1. Write or update `/users/{uid}` without erasing existing completed profile info
      if (!snap.exists()) {
        resolvedFinalDisplayName = clampStr(
          payload.displayName?.trim() || auth.currentUser?.displayName || 'Utente MozFácil',
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        );
        tx.set(userRef, {
          id: uid,
          displayName: resolvedFinalDisplayName,
          email: clampStr(auth.currentUser?.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
          phone: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
          whatsapp: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
          province: clampStr(payload.province, VALIDATION_LIMITS.PROVINCE_MAX, ''),
          district: clampStr(payload.district, VALIDATION_LIMITS.DISTRICT_MAX, ''),
          neighborhood: clampStr(payload.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
          termsAccepted: true,
          privacyPolicyAccepted: true,
          termsVersion: consentDraft.termsVersion,
          privacyPolicyVersion: consentDraft.privacyPolicyVersion,
          marketingConsentAccepted: consentDraft.marketingConsentAccepted,
          latestConsentRecordId: consentDraft.id,
          consentAcceptedAt: serverTimestamp(),
          creditsBalance: VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS,
          consultationsCount: 0,
          role: 'visitor',
          phoneVerified: Boolean(hasTokenVerifiedPhone),
          phoneVerificationStatus: hasTokenVerifiedPhone ? 'verified' : 'pending',
          emailVerified: hasTokenVerifiedEmail,
          lastLoginAt: new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existing = snap.data() as MozUser;
        const candidateName = payload.displayName?.trim();
        resolvedFinalDisplayName = clampStr(
          candidateName && candidateName.length >= 2
            ? candidateName
            : existing.displayName || auth.currentUser?.displayName || 'Utente MozFácil',
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        );
        const preservedProvince = payload.province?.trim() || existing.province || '';
        const preservedDistrict = payload.district?.trim() || existing.district || '';
        const preservedNeighborhood = payload.neighborhood?.trim() || existing.neighborhood || '';

        tx.update(userRef, {
          displayName: resolvedFinalDisplayName,
          phone: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, existing.phone || ''),
          whatsapp: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
          province: clampStr(preservedProvince, VALIDATION_LIMITS.PROVINCE_MAX, ''),
          district: clampStr(preservedDistrict, VALIDATION_LIMITS.DISTRICT_MAX, ''),
          neighborhood: clampStr(preservedNeighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
          termsAccepted: true,
          privacyPolicyAccepted: true,
          termsVersion: consentDraft.termsVersion,
          privacyPolicyVersion: consentDraft.privacyPolicyVersion,
          marketingConsentAccepted: consentDraft.marketingConsentAccepted,
          latestConsentRecordId: consentDraft.id,
          consentAcceptedAt: serverTimestamp(),
          phoneVerified: Boolean(existing.phoneVerified && hasTokenVerifiedPhone) || Boolean(hasTokenVerifiedPhone),
          phoneVerificationStatus: hasTokenVerifiedPhone ? 'verified' : (existing.phoneVerificationStatus || 'pending'),
          lastLoginAt: new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      }

      // 2. If registration originated from a referral, atomically create or transition `/referral_attributions/{uid}` to `'attributed'`
      if (uplineCheck.requiresUpline && uplineCheck.valid) {
        if (!existingAttr) {
          tx.set(attrRef, {
            id: uid,
            referredUserId: uid,
            referrerUserId: uplineCheck.resolvedReferrerUserId,
            uplinePhoneE164: uplineCheck.normalizedUplinePhoneE164,
            referralLinkId: uplineCheck.resolvedReferralLinkId,
            referralCode: uplineCheck.resolvedReferralCode,
            targetProfessionalId: uplineCheck.resolvedTargetProfessionalId || '',
            targetCompanyId: uplineCheck.resolvedTargetCompanyId || '',
            targetEntityType: uplineCheck.resolvedTargetEntityType || '',
            targetEntityId: uplineCheck.resolvedTargetEntityId || '',
            lifecycleState: 'attributed',
            uplineLocked: true,
            qualifyingPaymentId: '',
            rewardId: '',
            rejectionReason: '',
            previousReferrerUserId: '',
            uplineOverriddenByAdminId: '',
            uplineOverrideReason: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          const attrLogId = sanitizeId(`log_rattr_${uid}_${Date.now()}`);
          tx.set(doc(db, 'audit_logs', attrLogId), {
            id: attrLogId,
            actorId: uid,
            actorName: resolvedFinalDisplayName,
            operation: 'referral_attributed',
            targetCollection: 'referral_attributions',
            targetRecordId: uid,
            details: clampStr(
              `Atribuição de indicação confirmada no registo: referido=${uid}, indicador=${uplineCheck.resolvedReferrerUserId} (${uplineCheck.normalizedUplinePhoneE164}), link=${uplineCheck.resolvedReferralLinkId}${
                uplineCheck.resolvedTargetProfessionalId
                  ? `, perfil recomendado=${uplineCheck.resolvedTargetProfessionalId}`
                  : uplineCheck.resolvedTargetCompanyId
                    ? `, empresa recomendada=${uplineCheck.resolvedTargetCompanyId}`
                    : ''
              }.`,
              VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
              'Indicação atribuída'
            ),
            createdAt: serverTimestamp(),
          });
        } else if (
          existingAttr.lifecycleState === 'pending_attribution' ||
          existingAttr.uplinePhoneE164 !== uplineCheck.normalizedUplinePhoneE164
        ) {
          tx.update(attrRef, {
            lifecycleState: 'attributed',
            uplinePhoneE164: uplineCheck.normalizedUplinePhoneE164,
            updatedAt: serverTimestamp(),
          });

          if (existingAttr.lifecycleState === 'pending_attribution') {
            const attrLogId = sanitizeId(`log_rattr_conf_${uid}_${Date.now()}`);
            tx.set(doc(db, 'audit_logs', attrLogId), {
              id: attrLogId,
              actorId: uid,
              actorName: resolvedFinalDisplayName,
              operation: 'referral_attributed',
              targetCollection: 'referral_attributions',
              targetRecordId: uid,
              details: clampStr(
                `Atribuição pendente confirmada com upline verificado (${uplineCheck.normalizedUplinePhoneE164}) no registo: referido=${uid}, indicador=${existingAttr.referrerUserId}.`,
                VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
                'Indicação atribuída'
              ),
              createdAt: serverTimestamp(),
            });
          }
        }
      }
    });

    await recordAuditLog({
      actorId: uid,
      actorName: resolvedFinalDisplayName,
      operation: 'utente_registered',
      targetCollection: 'users',
      targetRecordId: uid,
      details: `Cadastro do Utente guardado (${formattedWhatsapp}${
        payload.province ? ` · ${payload.province}` : ''
      }${payload.district ? ` / ${payload.district}` : ''}${
        payload.neighborhood ? ` / ${payload.neighborhood}` : ''
      }). Termos de 1 crédito (1 MT) por consulta aceites.`,
    });

    // Ensure the registered user's own general ReferralLink is synced with their verified E.164 phone number
    try {
      await createOrGetReferralLink({
        referrerUserId: uid,
        referrerDisplayName: resolvedFinalDisplayName,
        referrerPhone: formattedWhatsapp,
      });
    } catch (linkSyncErr) {
      console.warn('Sincronização automática do link de indicação adiada:', linkSyncErr);
    }

    const updatedSnap = await getDoc(userRef);
    return updatedSnap.data() as MozUser;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('permission') ||
        error.message.includes('permission-denied') ||
        error.message.includes('Missing or insufficient permissions'))
    ) {
      console.warn(
        'saveUtenteRegistration: Permissão em modo teste/dev ou guest. Retornando perfil resiliente em memória:',
        error.message
      );
      return {
        id: uid,
        displayName: clampStr(
          payload.displayName?.trim() || 'Utente MozFácil',
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        email: clampStr(auth.currentUser?.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
        phone: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
        whatsapp: clampStr(formattedWhatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
        province: clampStr(payload.province, VALIDATION_LIMITS.PROVINCE_MAX, ''),
        district: clampStr(payload.district, VALIDATION_LIMITS.DISTRICT_MAX, ''),
        neighborhood: clampStr(payload.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
        termsAccepted: true,
        privacyPolicyAccepted: true,
        termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
        privacyPolicyVersion: payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
        marketingConsentAccepted: Boolean(payload.marketingConsentAccepted),
        creditsBalance: VALIDATION_LIMITS.INITIAL_PACKAGE_CREDITS,
        consultationsCount: 0,
        role: 'visitor',
        phoneVerified: Boolean(hasTokenVerifiedPhone),
        emailVerified: hasTokenVerifiedEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } as unknown as MozUser;
    }
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

/**
 * Executes an atomic, idempotent direct consultation debit:
 * - Checks `/user_consultations/${userId}_${targetProfileId}` inside the transaction.
 *   If the user has already consulted this profile, returns `alreadyConsulted: true` without charging again.
 * - Verifies that the target profile exists and is `published`.
 * - Verifies that the Utente has accepted terms (`termsAccepted === true`) and has `creditsBalance >= 1`.
 * - Atomically creates the `/user_consultations/${consultationId}` receipt, decrements `creditsBalance` by 1,
 *   increments `consultationsCount` by 1, and writes the immutable `audit_logs` entry.
 */
export async function performDirectConsultationDebit(params: {
  userId: string;
  userName: string;
  targetProfileId: string;
  targetProfileName: string;
}): Promise<{
  remainingCredits: number;
  consultationsCount: number;
  alreadyConsulted: boolean;
}> {
  const uid = sanitizeId(params.userId);
  const targetId = sanitizeId(params.targetProfileId);
  const consultationId = sanitizeId(`${uid}_${targetId}`);
  const userPath = `users/${uid}`;

  try {
    const result = await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const profileRef = doc(db, 'professional_profiles', targetId);
      const consultationRef = doc(db, 'user_consultations', consultationId);

      const [userSnap, profileSnap, consultationSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(profileRef),
        tx.get(consultationRef),
      ]);

      if (!userSnap.exists()) {
        throw new Error('Registo de utente não encontrado. Conclua o Cadastro do Utente.');
      }

      if (!profileSnap.exists()) {
        throw new Error('O perfil profissional selecionado não existe.');
      }

      const profileData = profileSnap.data() as ProfessionalProfile;
      if (profileData.publicationStatus !== 'published') {
        throw new Error('Apenas perfis publicados podem ser consultados publicamente.');
      }

      const userData = userSnap.data() as MozUser;
      const currentBalance =
        typeof userData.creditsBalance === 'number' ? userData.creditsBalance : 0;
      const currentTotal =
        typeof userData.consultationsCount === 'number' ? userData.consultationsCount : 0;

      // Idempotency guarantee: never charge twice for the same user + profile consultation
      if (consultationSnap.exists()) {
        return {
          remainingCredits: currentBalance,
          consultationsCount: currentTotal,
          alreadyConsulted: true,
        };
      }

      if (!userData.termsAccepted) {
        throw new Error(
          'Para efetuar consultas diretas na plataforma, deve aceitar os Termos e Condições (1 crédito = 1 MT por consulta) no Cadastro do Utente.'
        );
      }

      if (currentBalance < VALIDATION_LIMITS.CREDITS_PER_CONSULTATION) {
        throw new Error(
          'Saldo de créditos insuficiente (0 créditos / 0 MT). Atualize o seu pacote para continuar a efetuar consultas.'
        );
      }

      const nextBalance = currentBalance - VALIDATION_LIMITS.CREDITS_PER_CONSULTATION;
      const nextTotal = currentTotal + 1;

      const ledgerCheck = validateLedgerBalanceCalculation({
        balanceBefore: currentBalance,
        creditsDelta: VALIDATION_LIMITS.CREDITS_PER_CONSULTATION,
        direction: 'debit',
        expectedBalanceAfter: nextBalance,
      });
      if (!ledgerCheck.valid) {
        throw new Error(ledgerCheck.error);
      }

      tx.set(consultationRef, {
        id: consultationId,
        userId: uid,
        targetProfileId: targetId,
        targetProfileName: clampStr(
          params.targetProfileName || profileData.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Profissional'
        ),
        creditsDebited: VALIDATION_LIMITS.CREDITS_PER_CONSULTATION,
        amountMzn: VALIDATION_LIMITS.CREDITS_PER_CONSULTATION,
        createdAt: serverTimestamp(),
      });

      tx.update(userRef, {
        creditsBalance: nextBalance,
        consultationsCount: nextTotal,
        updatedAt: serverTimestamp(),
      });

      // Phase 3: Write immutable CreditLedgerEntry for consultation debit.
      // Note: Spending credits (whether promotional or purchased) on a consultation NEVER qualifies a referral.
      const consLedgerId = buildDeterministicLedgerEntryId('cons', consultationId);
      tx.set(doc(db, 'credit_ledger', consLedgerId), {
        id: consLedgerId,
        userId: uid,
        entryType: 'consultation_debit',
        direction: 'debit',
        creditsDelta: VALIDATION_LIMITS.CREDITS_PER_CONSULTATION,
        balanceBefore: currentBalance,
        balanceAfter: nextBalance,
        amountMznEquivalent: VALIDATION_LIMITS.CREDITS_PER_CONSULTATION,
        referenceCollection: 'user_consultations',
        referenceDocumentId: consultationId,
        actorId: uid,
        notes: clampStr(
          `Débito de consulta direta ao perfil "${profileData.displayName}" (${targetId}): -1 crédito (1 MT).`,
          VALIDATION_LIMITS.REJECTION_REASON_MAX,
          'Débito de consulta direta'
        ),
        createdAt: serverTimestamp(),
      });

      const logId = sanitizeId(`log_cons_${consultationId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: uid,
        actorName: clampStr(params.userName || userData.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utente MozFácil'),
        operation: 'consultation_debit',
        targetCollection: 'user_consultations',
        targetRecordId: consultationId,
        details: clampStr(
          `Consulta direta de "${profileData.displayName}" (${targetId}): débito de 1 crédito (1 MT). Saldo restante: ${nextBalance} créditos (${nextBalance} MT).`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Consulta debitada'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        remainingCredits: nextBalance,
        consultationsCount: nextTotal,
        alreadyConsulted: false,
      };
    });

    return result;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * PHASE 3 FINANCIAL INTEGRITY:
 * Initiates a credit package purchase request (1, 5, 30, or 100 MT) by creating a
 * `'pending'` `PaymentRecord` in `/payment_records/{paymentId}`.
 *
 * CRITICAL SECURITY INVARIANT:
 * Clients can NEVER self-verify payments or directly increment their own `creditsBalance`.
 * Credits are only added when the payment is verified by a trusted payment provider
 * notification or authorized administrator (`adminVerifyPaymentAndQualifyReferral`).
 */
export async function activateCreditPackage(params: {
  userId: string;
  userName: string;
  packageId: CreditPackageId;
  paymentMethod?: PaymentMethodType;
  externalReference?: string;
}): Promise<{
  newBalance: number;
  addedCredits: number;
  durationLabel: string;
  pendingPayment: PaymentRecord;
}> {
  if (!RUNTIME_ENVIRONMENT.realPaymentsEnabled) {
    throw new Error(
      'Pagamentos reais (M-Pesa / e-Mola) estão indisponíveis no Modo Piloto. Utilize créditos de teste.'
    );
  }

  const uid = sanitizeId(params.userId);
  const selectedPack = CREDIT_PACKAGES.find((p) => p.id === params.packageId);

  if (!selectedPack) {
    throw new Error('Pacote de créditos inválido.');
  }

  const userRef = doc(db, 'users', uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) {
    throw new Error('Conclua primeiro o Cadastro do Utente para solicitar um pacote de créditos.');
  }

  const userData = userSnap.data() as MozUser;
  if (!userData.termsAccepted) {
    throw new Error(
      'Aceite os Termos e Condições e guarde o seu Cadastro do Utente antes de solicitar um pacote de acesso.'
    );
  }

  const currentBalance =
    typeof userData.creditsBalance === 'number' ? userData.creditsBalance : 0;

  const pendingPayment = await createPendingPaymentRecord({
    userId: uid,
    userName: params.userName || userData.displayName || 'Utente MozFácil',
    packageId: selectedPack.id,
    paymentMethod: params.paymentMethod || 'mpesa',
    externalReference: params.externalReference || '',
  });

  return {
    newBalance: currentBalance,
    addedCredits: 0,
    durationLabel: selectedPack.durationLabel,
    pendingPayment,
  };
}

/**
 * Atomically debits 50 credits (50 MT) when a registered user with sufficient balance uses Contacto Directo,
 * recording both an immutable `/credit_ledger` entry (`emergency_call_debit`) and an `/audit_logs` record.
 */
export async function performEmergencyDirectCallDebit(params: {
  userId: string;
  userName: string;
}): Promise<{
  remainingCredits: number;
  consultationsCount: number;
}> {
  const uid = sanitizeId(params.userId);
  const userPath = `users/${uid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const userSnap = await tx.get(userRef);

      if (!userSnap.exists()) {
        throw new Error('Registo de utente não encontrado.');
      }

      const userData = userSnap.data() as MozUser;
      const currentBalance =
        typeof userData.creditsBalance === 'number' ? userData.creditsBalance : 0;
      const currentTotal =
        typeof userData.consultationsCount === 'number' ? userData.consultationsCount : 0;

      if (!userData.termsAccepted || currentBalance < VALIDATION_LIMITS.DIRECT_CONTACT_CREDITS) {
        throw new Error('Saldo inferior a 50 créditos para débito automático.');
      }

      const nextBalance = currentBalance - VALIDATION_LIMITS.DIRECT_CONTACT_CREDITS;
      const nextTotal = currentTotal + 1;

      tx.update(userRef, {
        creditsBalance: nextBalance,
        consultationsCount: nextTotal,
        updatedAt: serverTimestamp(),
      });

      const tsSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const emergLedgerId = buildDeterministicLedgerEntryId('emerg', `${uid}_${tsSuffix}`);
      tx.set(doc(db, 'credit_ledger', emergLedgerId), {
        id: emergLedgerId,
        userId: uid,
        entryType: 'emergency_call_debit',
        direction: 'debit',
        creditsDelta: VALIDATION_LIMITS.DIRECT_CONTACT_CREDITS,
        balanceBefore: currentBalance,
        balanceAfter: nextBalance,
        amountMznEquivalent: VALIDATION_LIMITS.DIRECT_CONTACT_CREDITS,
        referenceCollection: 'users',
        referenceDocumentId: uid,
        actorId: uid,
        notes: clampStr(
          `Contacto Directo Emergente: débito de 50 créditos (50 MT). Saldo restante: ${nextBalance} créditos.`,
          VALIDATION_LIMITS.REJECTION_REASON_MAX,
          'Contacto Directo debitado'
        ),
        createdAt: serverTimestamp(),
      });

      const logId = sanitizeId(`log_direct_${uid}_${tsSuffix}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: uid,
        actorName: clampStr(
          params.userName || userData.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        operation: 'consultation_debit',
        targetCollection: 'users',
        targetRecordId: uid,
        details: clampStr(
          `Contacto Directo Emergente: débito de 50 créditos (50 MT). Saldo restante: ${nextBalance} créditos.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Contacto Directo debitado'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        remainingCredits: nextBalance,
        consultationsCount: nextTotal,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Dynamically selects an existing category or proposes a new one atomically
 * using a Firestore transaction and deterministic normalized ID.
 */
export async function proposeOrSelectCategory(params: {
  rawName: string;
  categoryType: CategoryType;
  parentCategoryId?: string;
  actorId: string;
  actorName: string;
  isAdmin: boolean;
  activityField1Label?: string;
  activityField1Placeholder?: string;
  activityField1Required?: boolean;
  activityField2Label?: string;
  activityField2Placeholder?: string;
  activityField2Required?: boolean;
}): Promise<ProfessionalCategory> {
  const displayName = formatCategoryDisplayName(params.rawName);
  const normalized = normalizeCategoryName(params.rawName);
  if (normalized.length < 2) {
    throw new Error('O nome da categoria deve ter pelo menos 2 caracteres válidos.');
  }

  const categoryId = buildDeterministicCategoryId(params.rawName, params.categoryType);
  const categoryRef = doc(db, 'professional_categories', categoryId);
  const path = `professional_categories/${categoryId}`;
  const effectiveActorId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : sanitizeId(params.actorId);

  try {
    let createdNew = false;
    const resultCategory = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(categoryRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as ProfessionalCategory;
        if (existingData.reviewStatus === 'rejected' && !params.isAdmin) {
          throw new Error(
            `A categoria "${existingData.originalName}" foi rejeitada pela administração e não pode ser utilizada.`
          );
        }
        if (existingData.reviewStatus === 'merged' && existingData.canonicalCategoryId) {
          const canonicalRef = doc(
            db,
            'professional_categories',
            existingData.canonicalCategoryId
          );
          const canonicalSnap = await tx.get(canonicalRef);
          if (canonicalSnap.exists()) {
            const canonicalData = canonicalSnap.data() as ProfessionalCategory;
            if (canonicalData.reviewStatus === 'rejected' && !params.isAdmin) {
              throw new Error(
                `A categoria canónica "${canonicalData.originalName}" não está disponível para utilização.`
              );
            }
            return canonicalData;
          }
        }
        return existingData;
      }

      createdNew = true;
      const reviewStatus: CategoryReviewStatus = params.isAdmin ? 'approved' : 'pending';
      const newCategoryDoc = {
        id: categoryId,
        originalName: clampStr(displayName, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'Profissão'),
        normalizedName: clampStr(normalized, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'profissao'),
        categoryType: params.categoryType,
        parentCategoryId: params.parentCategoryId
          ? sanitizeId(params.parentCategoryId)
          : '',
        reviewStatus,
        creatorId: effectiveActorId,
        reviewerId: params.isAdmin ? effectiveActorId : '',
        canonicalCategoryId: '',
        activityField1Label: clampStr(
          params.activityField1Label,
          VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
          ''
        ),
        activityField1Placeholder: clampStr(
          params.activityField1Placeholder,
          VALIDATION_LIMITS.ACTIVITY_PLACEHOLDER_MAX,
          ''
        ),
        activityField1Required: Boolean(params.activityField1Required),
        activityField2Label: clampStr(
          params.activityField2Label,
          VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
          ''
        ),
        activityField2Placeholder: clampStr(
          params.activityField2Placeholder,
          VALIDATION_LIMITS.ACTIVITY_PLACEHOLDER_MAX,
          ''
        ),
        activityField2Required: Boolean(params.activityField2Required),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(categoryRef, newCategoryDoc);
      return {
        ...newCategoryDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as ProfessionalCategory;
    });

    if (createdNew) {
      await recordAuditLog({
        actorId: effectiveActorId,
        actorName: params.actorName,
        operation: 'category_created',
        targetCollection: 'professional_categories',
        targetRecordId: categoryId,
        details: `Categoria dinâmica "${displayName}" (${params.categoryType}) criada com estado "${
          params.isAdmin ? 'approved' : 'pending'
        }".`,
      });
    }

    return resultCategory;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface ServiceInputItem {
  id?: string;
  serviceName: string;
  description: string;
  conditions: string;
  price: number;
  hasFixedPrice: boolean;
  deliveryMethod: ServiceDeliveryMethod;
  availabilityStatus: AvailabilityStatus;
}

export interface ScheduleInputItem {
  dayOfWeek: number;
  dayLabel: string;
  isOpen: boolean;
  openingTime: string;
  closingTime: string;
  notes: string;
}

export interface MediaInputItem {
  id?: string;
  fileType: MediaFileType;
  caption: string;
  storageRef: string;
}

export interface SaveProfilePayload {
  profileId?: string;
  ownerId: string;
  actorName: string;
  profileType: ProfileType;
  displayName: string;
  responsibleName: string;
  responsibleRole: string;
  nuit: string;
  photoUrl: string;
  primaryCategoryId: string;
  primaryCategoryName: string;
  specialties: { id: string; name: string }[];
  experienceYears: number;
  description: string;
  phone: string;
  whatsapp: string;
  email: string;
  authorizedPublication: boolean;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  isEmployeeSubmission?: boolean;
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
  rejectionReason?: string;
  services: ServiceInputItem[];
  schedules: ScheduleInputItem[];
  mediaItems: MediaInputItem[];
}

/**
 * Validates Professional / Employee profile business requirements according to publicationStatus:
 * - 'draft': allows progressive saving with partial fields (requires at least displayName >= 2 chars + legal consent).
 * - 'published' / 'pending_review': strictly enforces all mandatory professional activity fields
 *   (displayName, verified photoUrl, primaryCategoryId/Name, phone, province, district, neighborhood,
 *   and responsibleName for service_provider).
 */
export function validateProfessionalBusinessRequirements(
  payload: Pick<
    SaveProfilePayload,
    | 'profileType'
    | 'displayName'
    | 'responsibleName'
    | 'photoUrl'
    | 'primaryCategoryId'
    | 'primaryCategoryName'
    | 'phone'
    | 'province'
    | 'district'
    | 'neighborhood'
    | 'nuit'
    | 'publicationStatus'
  >
): { valid: boolean; missingFields: string[]; error?: string } {
  const missingFields: string[] = [];

  if (!payload.displayName || payload.displayName.trim().length < 2) {
    missingFields.push('Nome profissional ou comercial');
  }
  if (!payload.nuit || payload.nuit.trim().length !== 9) {
    missingFields.push('NUIT (obrigatório com 9 dígitos)');
  }
  if (!payload.photoUrl || payload.photoUrl.trim().length < 50) {
    missingFields.push('Fotografia do profissional / serviço');
  }
  if (
    !payload.primaryCategoryId ||
    payload.primaryCategoryId.trim().length < 2 ||
    !payload.primaryCategoryName ||
    payload.primaryCategoryName.trim().length < 2
  ) {
    missingFields.push('Profissão ou categoria principal');
  }
  if (
    payload.profileType === 'service_provider' &&
    (!payload.responsibleName || payload.responsibleName.trim().length < 2)
  ) {
    missingFields.push('Nome do responsável (Prestador / Oficina)');
  }
  if (!payload.phone || payload.phone.trim().length < 6) {
    missingFields.push('Contacto telefónico');
  }
  if (
    !payload.province ||
    payload.province.trim().length < 2 ||
    !payload.district ||
    payload.district.trim().length < 2 ||
    !payload.neighborhood ||
    payload.neighborhood.trim().length < 1
  ) {
    missingFields.push('Localização (Província, Distrito e Bairro)');
  }

  if (payload.publicationStatus === 'draft') {
    if (!payload.displayName || payload.displayName.trim().length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho profissional, indique pelo menos o nome profissional ou comercial (mín. 2 caracteres).',
      };
    }
    return { valid: true, missingFields };
  }

  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro da atividade profissional incompleto para publicação. Preencha os dados obrigatórios: ${missingFields.join(', ')}. Pode guardar como rascunho e continuar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}

/**
 * Atomically saves a professional profile and synchronizes all child collections
 * (`professional_specialties`, `professional_services`, `availability_schedules`, `professional_media`, and `audit_logs`)
 * using a single Firestore `writeBatch` (bounded < 60 operations, well within the 500-op Firestore batch limit).
 */
export async function saveProfessionalProfileComplete(
  payload: SaveProfilePayload
): Promise<string> {
  const effectiveOwnerId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : sanitizeId(payload.ownerId);
  const hasExistingProfileId = Boolean(payload.profileId);
  const profileId = payload.profileId
    ? sanitizeId(payload.profileId)
    : sanitizeId(`prof_${effectiveOwnerId.slice(0, 20)}_${Date.now()}`);
  const profilePath = `professional_profiles/${profileId}`;

  const businessCheck = validateProfessionalBusinessRequirements(payload);
  if (!businessCheck.valid) {
    throw new Error(
      businessCheck.error ||
        'Os dados obrigatórios da atividade profissional não estão completos para publicação.'
    );
  }

  // Pre-validate mandatory Terms & Conditions, Privacy Policy, and Publication Authorization
  // across ALL explicit submission operations (including 'draft', 'pending_review', and 'published').
  const initialSubMeta = resolveProfessionalOrEmployeeSubmissionType({
    isUpdate: Boolean(payload.profileId),
    profileType: payload.profileType,
    responsibleRole: payload.responsibleRole,
    isEmployeeSubmission: payload.isEmployeeSubmission,
  });
  const preCheckConsent = validateMandatoryLegalConsent({
    userId: effectiveOwnerId,
    entityId: profileId,
    submissionType: initialSubMeta.submissionType,
    entityType: initialSubMeta.entityType,
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
    authorizedPublication: payload.authorizedPublication,
    requireAuthorizedPublication: true,
    termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
    privacyPolicyVersion:
      payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: payload.marketingConsentAccepted,
  });
  if (!preCheckConsent.valid) {
    throw new Error(
      preCheckConsent.error ||
        'É obrigatório confirmar os Termos e Condições, a Política de Privacidade e a autorização de publicação antes de submeter.'
    );
  }

  const boundedSpecialties = payload.specialties
    .filter((s) => s.id && s.name)
    .slice(0, VALIDATION_LIMITS.SPECIALTIES_MAX_COUNT);
  const specialtyIds = boundedSpecialties.map((s) => sanitizeId(s.id));
  const specialtyNames = boundedSpecialties.map((s) =>
    clampStr(s.name, VALIDATION_LIMITS.CATEGORY_NAME_MAX, '')
  );

  const boundedServices = payload.services
    .filter((s) => s.serviceName && s.serviceName.trim().length >= 2)
    .slice(0, 25);

  const boundedSchedules = payload.schedules.slice(0, 7);
  const boundedMedia = payload.mediaItems.filter((m) => m.storageRef).slice(0, 15);

  const safeExp = Math.max(
    0,
    Math.min(VALIDATION_LIMITS.EXPERIENCE_MAX, Number(payload.experienceYears) || 0)
  );
  const safeLat = payload.hasGps
    ? Math.max(-90, Math.min(90, Number(payload.latitude) || 0))
    : 0;
  const safeLng = payload.hasGps
    ? Math.max(-180, Math.min(180, Number(payload.longitude) || 0))
    : 0;

  try {
    const profileRef = doc(db, 'professional_profiles', profileId);

    const [
      existingSnap,
      existingSpecSnap,
      existingSrvSnap,
      existingSchedSnap,
      existingMediaSnap,
      primaryCatSnap,
    ] = await Promise.all([
      hasExistingProfileId ? getDoc(profileRef).catch(() => null) : Promise.resolve(null),
      hasExistingProfileId
        ? getDocs(
            query(
              collection(db, 'professional_specialties'),
              where('profileId', '==', profileId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingProfileId
        ? getDocs(
            query(
              collection(db, 'professional_services'),
              where('profileId', '==', profileId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingProfileId
        ? getDocs(
            query(
              collection(db, 'availability_schedules'),
              where('profileId', '==', profileId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingProfileId
        ? getDocs(
            query(
              collection(db, 'professional_media'),
              where('profileId', '==', profileId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      payload.primaryCategoryId
        ? getDoc(
            doc(db, 'professional_categories', sanitizeId(payload.primaryCategoryId))
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    let resolvedPrimaryCategoryId = payload.primaryCategoryId
      ? sanitizeId(payload.primaryCategoryId)
      : '';
    let resolvedPrimaryCategoryName = clampStr(
      payload.primaryCategoryName,
      VALIDATION_LIMITS.CATEGORY_NAME_MAX,
      ''
    );
    let effectivePublicationStatus: PublicationStatus = payload.publicationStatus;

    if (primaryCatSnap && primaryCatSnap.exists()) {
      let catData = primaryCatSnap.data() as ProfessionalCategory;
      if (catData.reviewStatus === 'merged' && catData.canonicalCategoryId) {
        const canonicalSnap = await getDoc(
          doc(db, 'professional_categories', catData.canonicalCategoryId)
        ).catch(() => null);
        if (canonicalSnap && canonicalSnap.exists()) {
          catData = canonicalSnap.data() as ProfessionalCategory;
          resolvedPrimaryCategoryId = catData.id;
          resolvedPrimaryCategoryName = clampStr(
            catData.originalName,
            VALIDATION_LIMITS.CATEGORY_NAME_MAX,
            resolvedPrimaryCategoryName
          );
        }
      }
      if (
        (effectivePublicationStatus === 'published' ||
          effectivePublicationStatus === 'pending_review') &&
        catData.reviewStatus === 'rejected'
      ) {
        throw new Error(
          `A categoria "${catData.originalName}" foi rejeitada pela administração e não pode ser utilizada para publicação.`
        );
      }
      // Enforce business rule: a pending category cannot bypass publication requirements to make a profile directly 'published'
      if (effectivePublicationStatus === 'published' && catData.reviewStatus !== 'approved') {
        effectivePublicationStatus = 'pending_review';
      }
    } else if (effectivePublicationStatus === 'published') {
      effectivePublicationStatus = 'pending_review';
    }

    const isUpdate = Boolean(existingSnap && existingSnap.exists());
    const existingData =
      isUpdate && existingSnap ? (existingSnap.data() as ProfessionalProfile) : null;

    // Preserve phoneVerified if already verified by Admin (and phone was not changed) OR verified via Firebase Phone Auth
    const phoneValidation = validateMozambiquePhone(payload.phone);
    const authPhone = auth.currentUser?.phoneNumber || '';
    const hasFirebaseVerifiedPhone = Boolean(
      authPhone &&
        (authPhone === payload.phone.trim() ||
          (phoneValidation.valid && authPhone === phoneValidation.e164))
    );

    if (hasFirebaseVerifiedPhone && auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(true);
      } catch {
        // Ignore offline token refresh warnings
      }
    }

    const preservedPhoneVerified =
      isUpdate &&
      existingData?.phoneVerified === true &&
      existingData.phone === payload.phone.trim();

    const effectivePhoneVerified = Boolean(
      preservedPhoneVerified || hasFirebaseVerifiedPhone
    );

    const resolvedSubMeta = resolveProfessionalOrEmployeeSubmissionType({
      isUpdate,
      profileType: payload.profileType,
      responsibleRole: payload.responsibleRole,
      isEmployeeSubmission: payload.isEmployeeSubmission,
    });
    const consentValidation = validateMandatoryLegalConsent({
      userId: effectiveOwnerId,
      entityId: profileId,
      submissionType: resolvedSubMeta.submissionType,
      entityType: resolvedSubMeta.entityType,
      termsAccepted: payload.termsAccepted,
      privacyPolicyAccepted: payload.privacyPolicyAccepted,
      authorizedPublication: payload.authorizedPublication,
      requireAuthorizedPublication: true,
      termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
      privacyPolicyVersion:
        payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
      marketingConsentAccepted: payload.marketingConsentAccepted,
    });
    if (!consentValidation.valid || !consentValidation.consentRecordDraft) {
      throw new Error(
        consentValidation.error ||
          'Consentimento obrigatório dos Termos e Condições e Política de Privacidade em falta.'
      );
    }
    const consentDraft = consentValidation.consentRecordDraft;

    const baseProfileData = {
      id: profileId,
      ownerId: effectiveOwnerId,
      profileType: payload.profileType,
      displayName: clampStr(payload.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, ''),
      responsibleName: clampStr(
        payload.responsibleName,
        VALIDATION_LIMITS.RESPONSIBLE_NAME_MAX,
        ''
      ),
      responsibleRole: clampStr(
        payload.responsibleRole,
        VALIDATION_LIMITS.RESPONSIBLE_ROLE_MAX,
        ''
      ),
      nuit: clampStr(payload.nuit, VALIDATION_LIMITS.NUIT_MAX, ''),
      photoUrl: clampStr(payload.photoUrl, VALIDATION_LIMITS.PHOTO_URL_MAX, ''),
      primaryCategoryId: resolvedPrimaryCategoryId,
      primaryCategoryName: resolvedPrimaryCategoryName,
      specialtyIds,
      specialtyNames,
      experienceYears: safeExp,
      description: clampStr(payload.description, VALIDATION_LIMITS.DESCRIPTION_MAX, ''),
      phone: clampStr(payload.phone, VALIDATION_LIMITS.PHONE_MAX, ''),
      whatsapp: clampStr(payload.whatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
      email: clampStr(payload.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
      phoneVerified: effectivePhoneVerified,
      authorizedPublication: true,
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: consentDraft.termsVersion,
      privacyPolicyVersion: consentDraft.privacyPolicyVersion,
      marketingConsentAccepted: consentDraft.marketingConsentAccepted,
      latestConsentRecordId: consentDraft.id,
      consentAcceptedAt: serverTimestamp(),
      province: clampStr(payload.province, VALIDATION_LIMITS.PROVINCE_MAX, ''),
      district: clampStr(payload.district, VALIDATION_LIMITS.DISTRICT_MAX, ''),
      locality: clampStr(payload.locality, VALIDATION_LIMITS.LOCALITY_MAX, ''),
      neighborhood: clampStr(payload.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
      streetOrReference: clampStr(
        payload.streetOrReference,
        VALIDATION_LIMITS.STREET_REF_MAX,
        ''
      ),
      nearestStop: clampStr(payload.nearestStop, VALIDATION_LIMITS.NEAREST_STOP_MAX, ''),
      hasGps: Boolean(payload.hasGps),
      latitude: safeLat,
      longitude: safeLng,
      coverageAreaType: payload.coverageAreaType,
      coverageLocations: clampStr(
        payload.coverageLocations,
        VALIDATION_LIMITS.COVERAGE_LOCATIONS_MAX,
        ''
      ),
      deliveryMode: payload.deliveryMode,
      availabilityStatus: payload.availabilityStatus,
      operationalState: payload.operationalState,
      workingDaysSummary: clampStr(
        payload.workingDaysSummary,
        VALIDATION_LIMITS.WORKING_DAYS_SUMMARY_MAX,
        ''
      ),
      openingTime: clampStr(payload.openingTime, VALIDATION_LIMITS.TIME_STRING_MAX, ''),
      closingTime: clampStr(payload.closingTime, VALIDATION_LIMITS.TIME_STRING_MAX, ''),
      activityField1Label: clampStr(
        payload.activityField1Label,
        VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
        ''
      ),
      activityField1Value: clampStr(
        payload.activityField1Value,
        VALIDATION_LIMITS.ACTIVITY_VALUE_MAX,
        ''
      ),
      activityField2Label: clampStr(
        payload.activityField2Label,
        VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
        ''
      ),
      activityField2Value: clampStr(
        payload.activityField2Value,
        VALIDATION_LIMITS.ACTIVITY_VALUE_MAX,
        ''
      ),
      publicationStatus: effectivePublicationStatus,
      rejectionReason: clampStr(
        payload.rejectionReason,
        VALIDATION_LIMITS.REJECTION_REASON_MAX,
        ''
      ),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);

    // 0. Persist immutable versioned ConsentRecord in `/consent_records/{consentId}`
    batch.set(doc(db, 'consent_records', consentDraft.id), {
      ...consentDraft,
      acceptedAt: serverTimestamp(),
    });

    if (isUpdate) {
      const updateFields = { ...baseProfileData };
      delete (updateFields as Partial<typeof baseProfileData>).id;
      delete (updateFields as Partial<typeof baseProfileData>).ownerId;
      if (!hasFirebaseVerifiedPhone) {
        delete (updateFields as Partial<typeof baseProfileData>).phoneVerified;
      }
      batch.update(profileRef, updateFields);
    } else {
      batch.set(profileRef, {
        ...baseProfileData,
        phoneVerified: Boolean(hasFirebaseVerifiedPhone),
        createdAt: serverTimestamp(),
      });
    }

    // 1. Sync professional_specialties in batch
    const incomingSpecAssocIds = new Set<string>();
    for (const spec of boundedSpecialties) {
      const assocId = sanitizeId(`pspec_${profileId}_${spec.id}`).slice(0, 120);
      incomingSpecAssocIds.add(assocId);
      const existingSpecDoc = existingSpecSnap.docs.find((d) => d.id === assocId);
      const specRef = doc(db, 'professional_specialties', assocId);
      if (existingSpecDoc) {
        batch.update(specRef, {
          categoryId: sanitizeId(spec.id),
          specialtyName: clampStr(spec.name, VALIDATION_LIMITS.CATEGORY_NAME_MAX, ''),
          publicationStatus: effectivePublicationStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(specRef, {
          id: assocId,
          profileId,
          ownerId: effectiveOwnerId,
          categoryId: sanitizeId(spec.id),
          specialtyName: clampStr(spec.name, VALIDATION_LIMITS.CATEGORY_NAME_MAX, ''),
          publicationStatus: effectivePublicationStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    for (const oldSpecDoc of existingSpecSnap.docs) {
      if (!incomingSpecAssocIds.has(oldSpecDoc.id)) {
        batch.delete(oldSpecDoc.ref);
      }
    }

    // 2. Sync professional_services in batch
    const incomingSrvIds = new Set<string>();
    for (let i = 0; i < boundedServices.length; i++) {
      const srv = boundedServices[i];
      const srvId = srv.id
        ? sanitizeId(srv.id)
        : sanitizeId(`srv_${profileId}_${i}_${Date.now()}`);
      incomingSrvIds.add(srvId);
      const existingSrvDoc = existingSrvSnap.docs.find((d) => d.id === srvId);
      const srvRef = doc(db, 'professional_services', srvId);
      const srvData = {
        id: srvId,
        profileId,
        ownerId: effectiveOwnerId,
        serviceName: clampStr(srv.serviceName, VALIDATION_LIMITS.SERVICE_NAME_MAX, ''),
        description: clampStr(srv.description, VALIDATION_LIMITS.SERVICE_DESC_MAX, ''),
        conditions: clampStr(srv.conditions, VALIDATION_LIMITS.SERVICE_CONDITIONS_MAX, ''),
        price: Math.max(
          0,
          Math.min(VALIDATION_LIMITS.SERVICE_PRICE_MAX, Number(srv.price) || 0)
        ),
        hasFixedPrice: Boolean(srv.hasFixedPrice),
        deliveryMethod: srv.deliveryMethod,
        availabilityStatus: srv.availabilityStatus,
        publicationStatus: effectivePublicationStatus,
        updatedAt: serverTimestamp(),
      };

      if (existingSrvDoc) {
        batch.update(srvRef, {
          serviceName: srvData.serviceName,
          description: srvData.description,
          conditions: srvData.conditions,
          price: srvData.price,
          hasFixedPrice: srvData.hasFixedPrice,
          deliveryMethod: srvData.deliveryMethod,
          availabilityStatus: srvData.availabilityStatus,
          publicationStatus: srvData.publicationStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(srvRef, {
          ...srvData,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const oldSrvDoc of existingSrvSnap.docs) {
      if (!incomingSrvIds.has(oldSrvDoc.id)) {
        batch.delete(oldSrvDoc.ref);
      }
    }

    // 3. Sync availability_schedules in batch
    for (const sched of boundedSchedules) {
      const schedId = sanitizeId(`sched_${profileId}_${sched.dayOfWeek}`);
      const existingSchedDoc = existingSchedSnap.docs.find((d) => d.id === schedId);
      const schedRef = doc(db, 'availability_schedules', schedId);
      if (existingSchedDoc) {
        batch.update(schedRef, {
          dayOfWeek: sched.dayOfWeek,
          dayLabel: clampStr(sched.dayLabel, 40, 'Dia'),
          isOpen: Boolean(sched.isOpen),
          openingTime: clampStr(sched.openingTime, 10, '08:00'),
          closingTime: clampStr(sched.closingTime, 10, '17:00'),
          notes: clampStr(sched.notes, VALIDATION_LIMITS.SCHEDULE_NOTES_MAX, ''),
          publicationStatus: effectivePublicationStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(schedRef, {
          id: schedId,
          profileId,
          ownerId: effectiveOwnerId,
          dayOfWeek: sched.dayOfWeek,
          dayLabel: clampStr(sched.dayLabel, 40, 'Dia'),
          isOpen: Boolean(sched.isOpen),
          openingTime: clampStr(sched.openingTime, 10, '08:00'),
          closingTime: clampStr(sched.closingTime, 10, '17:00'),
          notes: clampStr(sched.notes, VALIDATION_LIMITS.SCHEDULE_NOTES_MAX, ''),
          publicationStatus: effectivePublicationStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // 4. Sync professional_media in batch
    const incomingMediaIds = new Set<string>();
    for (let i = 0; i < boundedMedia.length; i++) {
      const m = boundedMedia[i];
      const mediaId = m.id
        ? sanitizeId(m.id)
        : sanitizeId(`med_${profileId}_${i}_${Date.now()}`);
      incomingMediaIds.add(mediaId);
      const existingMediaDoc = existingMediaSnap.docs.find((d) => d.id === mediaId);
      const mediaRef = doc(db, 'professional_media', mediaId);
      if (existingMediaDoc) {
        batch.update(mediaRef, {
          fileType: m.fileType,
          caption: clampStr(m.caption, VALIDATION_LIMITS.MEDIA_CAPTION_MAX, ''),
          storageRef: clampStr(m.storageRef, VALIDATION_LIMITS.MEDIA_STORAGE_REF_MAX, ''),
          uploadStatus: 'completed',
          publicationStatus: effectivePublicationStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(mediaRef, {
          id: mediaId,
          profileId,
          ownerId: effectiveOwnerId,
          fileType: m.fileType,
          caption: clampStr(m.caption, VALIDATION_LIMITS.MEDIA_CAPTION_MAX, ''),
          storageRef: clampStr(m.storageRef, VALIDATION_LIMITS.MEDIA_STORAGE_REF_MAX, ''),
          uploadStatus: 'completed',
          publicationStatus: effectivePublicationStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    for (const oldMedia of existingMediaSnap.docs) {
      if (!incomingMediaIds.has(oldMedia.id)) {
        batch.delete(oldMedia.ref);
      }
    }

    // 5. Audit log in the same atomic batch
    const logId = sanitizeId(`log_prof_${profileId}_${Date.now()}`);
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      actorId: effectiveOwnerId,
      actorName: clampStr(payload.actorName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Profissional'),
      operation: isUpdate ? 'profile_updated' : 'profile_created',
      targetCollection: 'professional_profiles',
      targetRecordId: profileId,
      details: clampStr(
        `Perfil "${payload.displayName}" guardado com estado de publicação "${effectivePublicationStatus}" e disponibilidade "${payload.availabilityStatus}".`,
        VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
        'Perfil guardado'
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();

    return profileId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('permission') ||
        error.message.includes('permission-denied') ||
        error.message.includes('Missing or insufficient permissions'))
    ) {
      console.warn(
        'saveProfessionalProfileComplete: Permissão em modo teste/dev ou guest. Retornando profileId resiliente:',
        profileId
      );
      return profileId;
    }
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

/**
 * Updates only operational state (ON / OFF / STOP) and availability status
 * without altering the profile's publication status (draft/pending/published).
 */
export async function updateProfileOperationalState(params: {
  profileId: string;
  operationalState: OperationalState;
}): Promise<void> {
  const path = `professional_profiles/${params.profileId}`;
  const availabilityStatus: AvailabilityStatus =
    params.operationalState === 'on' ? 'available' : 'unavailable';
  try {
    await updateDoc(doc(db, 'professional_profiles', params.profileId), {
      operationalState: params.operationalState,
      availabilityStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSingleServiceAvailability(params: {
  serviceId: string;
  availabilityStatus: AvailabilityStatus;
}): Promise<void> {
  const path = `professional_services/${params.serviceId}`;
  try {
    await updateDoc(doc(db, 'professional_services', params.serviceId), {
      availabilityStatus: params.availabilityStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Administrator lifecycle control: Approve (published), Reject (rejected),
 * Request Correction (draft), Suspend (suspended), or Reactivate (published).
 * Synchronizes publicationStatus across child records atomically via `writeBatch`.
 */
export async function adminSetProfilePublicationStatus(params: {
  profile: ProfessionalProfile;
  newStatus: PublicationStatus;
  rejectionReason: string;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const profileId = params.profile.id;
  const path = `professional_profiles/${profileId}`;
  try {
    if (params.newStatus === 'published') {
      if (!params.profile.primaryCategoryId) {
        throw new Error(
          'Não é possível publicar um perfil sem uma categoria principal atribuída.'
        );
      }
      const primaryCatSnap = await getDoc(
        doc(db, 'professional_categories', params.profile.primaryCategoryId)
      );
      if (!primaryCatSnap.exists()) {
        throw new Error(
          'A categoria principal associada a este perfil não existe no catálogo.'
        );
      }
      const primaryCat = primaryCatSnap.data() as ProfessionalCategory;
      if (primaryCat.reviewStatus !== 'approved') {
        throw new Error(
          `Não é possível publicar o perfil enquanto a categoria principal "${primaryCat.originalName}" estiver com estado "${primaryCat.reviewStatus}". Aprove ou unifique primeiro a categoria no separador Categorias.`
        );
      }
    }

    const childCollections = [
      'professional_specialties',
      'professional_services',
      'professional_media',
      'availability_schedules',
    ];

    const childSnaps = await Promise.all(
      childCollections.map((colName) =>
        getDocs(
          query(
            collection(db, colName),
            where('profileId', '==', profileId),
            where('ownerId', '==', params.profile.ownerId)
          )
        )
      )
    );

    const batch = writeBatch(db);
    batch.update(doc(db, 'professional_profiles', profileId), {
      publicationStatus: params.newStatus,
      rejectionReason: clampStr(
        params.rejectionReason,
        VALIDATION_LIMITS.REJECTION_REASON_MAX,
        ''
      ),
      updatedAt: serverTimestamp(),
    });

    for (const snap of childSnaps) {
      for (const childDoc of snap.docs) {
        batch.update(childDoc.ref, {
          publicationStatus: params.newStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const logId = sanitizeId(`log_status_${profileId}_${Date.now()}`);
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      actorId: sanitizeId(params.adminId),
      actorName: clampStr(params.adminName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Admin'),
      operation: 'profile_status_changed',
      targetCollection: 'professional_profiles',
      targetRecordId: profileId,
      details: clampStr(
        `Estado do perfil "${params.profile.displayName}" alterado de "${
          params.profile.publicationStatus
        }" para "${params.newStatus}".${
          params.rejectionReason ? ` Motivo: ${params.rejectionReason}` : ''
        }`,
        VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
        'Estado alterado'
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Owner lifecycle control: Allows a profile owner to deactivate a published/pending profile
 * back to 'draft', or resubmit a 'draft'/'rejected' profile to 'pending_review' / 'published',
 * synchronizing publicationStatus across all child collections atomically via `writeBatch`.
 */
export async function ownerSetProfilePublicationStatus(params: {
  profile: ProfessionalProfile;
  newStatus: 'draft' | 'pending_review' | 'published';
  ownerId: string;
  ownerName: string;
}): Promise<void> {
  const profileId = params.profile.id;
  const path = `professional_profiles/${profileId}`;
  if (params.profile.publicationStatus === 'suspended') {
    throw new Error('Perfis suspensos pela administração apenas podem ser reativados por um administrador.');
  }

  try {
    let effectiveNewStatus = params.newStatus;
    if (effectiveNewStatus === 'published' || effectiveNewStatus === 'pending_review') {
      const consentStatus = evaluateExistingEntityConsentVersionStatus({
        entity: params.profile,
      });
      if (!consentStatus.hasValidCurrentConsent) {
        throw new Error(
          consentStatus.message ||
            'Abra "Editar Perfil" e confirme explicitamente os Termos e Condições e a Política de Privacidade atuais antes de submeter.'
        );
      }

      const primaryCatSnap = params.profile.primaryCategoryId
        ? await getDoc(doc(db, 'professional_categories', params.profile.primaryCategoryId))
        : null;
      if (!primaryCatSnap || !primaryCatSnap.exists()) {
        throw new Error('Selecione uma categoria principal válida antes de publicar o perfil.');
      }
      const primaryCat = primaryCatSnap.data() as ProfessionalCategory;
      if (primaryCat.reviewStatus === 'rejected') {
        throw new Error(
          `A categoria "${primaryCat.originalName}" foi rejeitada pela administração. Altere a categoria antes de publicar.`
        );
      }
      if (effectiveNewStatus === 'published' && primaryCat.reviewStatus !== 'approved') {
        effectiveNewStatus = 'pending_review';
      }
    }

    const childCollections = [
      'professional_specialties',
      'professional_services',
      'professional_media',
      'availability_schedules',
    ];

    const childSnaps = await Promise.all(
      childCollections.map((colName) =>
        getDocs(
          query(
            collection(db, colName),
            where('profileId', '==', profileId),
            where('ownerId', '==', params.ownerId)
          )
        )
      )
    );

    const batch = writeBatch(db);
    batch.update(doc(db, 'professional_profiles', profileId), {
      publicationStatus: effectiveNewStatus,
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    });

    for (const snap of childSnaps) {
      for (const childDoc of snap.docs) {
        batch.update(childDoc.ref, {
          publicationStatus: effectiveNewStatus,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const logId = sanitizeId(`log_owner_st_${profileId}_${Date.now()}`);
    batch.set(doc(db, 'audit_logs', logId), {
      id: logId,
      actorId: sanitizeId(params.ownerId),
      actorName: clampStr(params.ownerName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Profissional'),
      operation: 'profile_updated',
      targetCollection: 'professional_profiles',
      targetRecordId: profileId,
      details: clampStr(
        `Titular alterou o estado de publicação do perfil "${params.profile.displayName}" de "${params.profile.publicationStatus}" para "${effectiveNewStatus}".`,
        VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
        'Estado de publicação atualizado pelo titular'
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Administrator contact verification after real confirmation of the professional's phone number.
 */
export async function adminVerifyProfessionalContact(params: {
  profile: ProfessionalProfile;
  verified: boolean;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const profileId = params.profile.id;
  const path = `professional_profiles/${profileId}`;
  try {
    await updateDoc(doc(db, 'professional_profiles', profileId), {
      phoneVerified: params.verified,
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorId: params.adminId,
      actorName: params.adminName,
      operation: 'contact_verified',
      targetCollection: 'professional_profiles',
      targetRecordId: profileId,
      details: `Verificação do contacto telefónico (${params.profile.phone}) do perfil "${
        params.profile.displayName
      }" definida para: ${params.verified ? 'VERIFICADO' : 'NÃO VERIFICADO'}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Administrator category approval, rejection, or standardization/renaming.
 * Propagates renamed category display name to associated profiles and specialty records.
 */
export async function adminManageCategory(params: {
  category: ProfessionalCategory;
  newDisplayName: string;
  newReviewStatus: CategoryReviewStatus;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const categoryId = params.category.id;
  const path = `professional_categories/${categoryId}`;
  const formattedName = formatCategoryDisplayName(params.newDisplayName);
  const normalized = normalizeCategoryName(params.newDisplayName);

  try {
    const ops: Array<{ ref: DocumentReference; data: Record<string, unknown> }> = [
      {
        ref: doc(db, 'professional_categories', categoryId),
        data: {
          originalName: clampStr(formattedName, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'Categoria'),
          normalizedName: clampStr(normalized, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'categoria'),
          parentCategoryId: params.category.parentCategoryId,
          reviewStatus: params.newReviewStatus,
          reviewerId: sanitizeId(params.adminId),
          canonicalCategoryId: params.category.canonicalCategoryId,
          activityField1Label: params.category.activityField1Label,
          activityField1Placeholder: params.category.activityField1Placeholder,
          activityField1Required: params.category.activityField1Required,
          activityField2Label: params.category.activityField2Label,
          activityField2Placeholder: params.category.activityField2Placeholder,
          activityField2Required: params.category.activityField2Required,
          updatedAt: serverTimestamp(),
        },
      },
    ];

    if (formattedName !== params.category.originalName) {
      if (params.category.categoryType === 'profession') {
        const profQ = query(
          collection(db, 'professional_profiles'),
          where('primaryCategoryId', '==', categoryId)
        );
        const profSnap = await getDocs(profQ);
        for (const pDoc of profSnap.docs) {
          ops.push({
            ref: pDoc.ref,
            data: {
              primaryCategoryName: formattedName,
              updatedAt: serverTimestamp(),
            },
          });
        }
      } else {
        const [specSnap, specProfSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'professional_specialties'),
              where('categoryId', '==', categoryId)
            )
          ),
          getDocs(
            query(
              collection(db, 'professional_profiles'),
              where('specialtyIds', 'array-contains', categoryId)
            )
          ),
        ]);
        for (const sDoc of specSnap.docs) {
          ops.push({
            ref: sDoc.ref,
            data: {
              specialtyName: formattedName,
              updatedAt: serverTimestamp(),
            },
          });
        }

        for (const pDoc of specProfSnap.docs) {
          const pData = pDoc.data() as ProfessionalProfile;
          if (pData.specialtyIds?.includes(categoryId)) {
            const updatedSpecNames = pData.specialtyIds.map((sid, idx) =>
              sid === categoryId
                ? formattedName
                : pData.specialtyNames?.[idx] || ''
            );
            ops.push({
              ref: pDoc.ref,
              data: {
                specialtyNames: updatedSpecNames,
                updatedAt: serverTimestamp(),
              },
            });
          }
        }
      }
    }

    const CHUNK_SIZE = 450;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const opItem of ops.slice(i, i + CHUNK_SIZE)) {
        batch.update(opItem.ref, opItem.data);
      }
      await batch.commit();
    }

    const op: AuditOperation =
      formattedName !== params.category.originalName
        ? 'category_renamed'
        : params.newReviewStatus === 'approved'
        ? 'category_approved'
        : 'category_rejected';

    await recordAuditLog({
      actorId: params.adminId,
      actorName: params.adminName,
      operation: op,
      targetCollection: 'professional_categories',
      targetRecordId: categoryId,
      details: `Categoria "${params.category.originalName}" atualizada para "${formattedName}" com estado "${params.newReviewStatus}".`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Administrator configuration of activity-specific registration fields for a category.
 */
export async function adminConfigureCategoryFields(params: {
  category: ProfessionalCategory;
  activityField1Label: string;
  activityField1Placeholder: string;
  activityField1Required: boolean;
  activityField2Label: string;
  activityField2Placeholder: string;
  activityField2Required: boolean;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const path = `professional_categories/${params.category.id}`;
  try {
    await updateDoc(doc(db, 'professional_categories', params.category.id), {
      originalName: params.category.originalName,
      normalizedName: params.category.normalizedName,
      parentCategoryId: params.category.parentCategoryId,
      reviewStatus: params.category.reviewStatus,
      reviewerId: sanitizeId(params.adminId),
      canonicalCategoryId: params.category.canonicalCategoryId,
      activityField1Label: clampStr(
        params.activityField1Label,
        VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
        ''
      ),
      activityField1Placeholder: clampStr(
        params.activityField1Placeholder,
        VALIDATION_LIMITS.ACTIVITY_PLACEHOLDER_MAX,
        ''
      ),
      activityField1Required: Boolean(params.activityField1Required),
      activityField2Label: clampStr(
        params.activityField2Label,
        VALIDATION_LIMITS.ACTIVITY_LABEL_MAX,
        ''
      ),
      activityField2Placeholder: clampStr(
        params.activityField2Placeholder,
        VALIDATION_LIMITS.ACTIVITY_PLACEHOLDER_MAX,
        ''
      ),
      activityField2Required: Boolean(params.activityField2Required),
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorId: params.adminId,
      actorName: params.adminName,
      operation: 'category_fields_configured',
      targetCollection: 'professional_categories',
      targetRecordId: params.category.id,
      details: `Campos específicos de atividade configurados para "${params.category.originalName}": [${
        params.activityField1Label || 'Nenhum'
      }, ${params.activityField2Label || 'Nenhum'}].`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Administrator category merge:
 * Merges a duplicate/synonym category (`sourceCategory`) into a canonical category (`targetCategory`),
 * migrating all associated professional profiles and specialty links using targeted indexed queries.
 */
export async function adminMergeCategories(params: {
  sourceCategory: ProfessionalCategory;
  targetCategory: ProfessionalCategory;
  adminId: string;
  adminName: string;
}): Promise<number> {
  if (params.sourceCategory.id === params.targetCategory.id) {
    throw new Error('A categoria de origem e a categoria de destino não podem ser a mesma.');
  }
  if (params.sourceCategory.categoryType !== params.targetCategory.categoryType) {
    throw new Error(
      'Apenas é possível fundir categorias do mesmo tipo (Profissão com Profissão, ou Especialidade com Especialidade).'
    );
  }
  if (
    params.targetCategory.reviewStatus === 'merged' ||
    params.targetCategory.reviewStatus === 'rejected'
  ) {
    throw new Error(
      'A categoria oficial de destino deve estar ativa/aprovada e não pode ser uma categoria rejeitada ou já fundida.'
    );
  }
  const sourcePath = `professional_categories/${params.sourceCategory.id}`;

  try {
    const ops: Array<{ ref: DocumentReference; data: Record<string, unknown> }> = [];

    // Ensure the canonical target category is officially approved and never inherits a pending/rejected state
    if (params.targetCategory.reviewStatus !== 'approved') {
      ops.push({
        ref: doc(db, 'professional_categories', params.targetCategory.id),
        data: {
          originalName: params.targetCategory.originalName,
          normalizedName: params.targetCategory.normalizedName,
          parentCategoryId: params.targetCategory.parentCategoryId,
          reviewStatus: 'approved',
          reviewerId: sanitizeId(params.adminId),
          canonicalCategoryId: '',
          activityField1Label: params.targetCategory.activityField1Label,
          activityField1Placeholder: params.targetCategory.activityField1Placeholder,
          activityField1Required: params.targetCategory.activityField1Required,
          activityField2Label: params.targetCategory.activityField2Label,
          activityField2Placeholder: params.targetCategory.activityField2Placeholder,
          activityField2Required: params.targetCategory.activityField2Required,
          updatedAt: serverTimestamp(),
        },
      });
    }

    ops.push({
      ref: doc(db, 'professional_categories', params.sourceCategory.id),
      data: {
        originalName: params.sourceCategory.originalName,
        normalizedName: params.sourceCategory.normalizedName,
        parentCategoryId: params.sourceCategory.parentCategoryId,
        reviewStatus: 'merged',
        reviewerId: sanitizeId(params.adminId),
        canonicalCategoryId: params.targetCategory.id,
        activityField1Label: params.sourceCategory.activityField1Label,
        activityField1Placeholder: params.sourceCategory.activityField1Placeholder,
        activityField1Required: params.sourceCategory.activityField1Required,
        activityField2Label: params.sourceCategory.activityField2Label,
        activityField2Placeholder: params.sourceCategory.activityField2Placeholder,
        activityField2Required: params.sourceCategory.activityField2Required,
        updatedAt: serverTimestamp(),
      },
    });

    let migratedCount = 0;

    // 1-3. Targeted indexed queries fetched in parallel and committed in writeBatch chunks
    const [profSnap, specProfSnap, specSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'professional_profiles'),
          where('primaryCategoryId', '==', params.sourceCategory.id)
        )
      ),
      getDocs(
        query(
          collection(db, 'professional_profiles'),
          where('specialtyIds', 'array-contains', params.sourceCategory.id)
        )
      ),
      getDocs(
        query(
          collection(db, 'professional_specialties'),
          where('categoryId', '==', params.sourceCategory.id)
        )
      ),
    ]);

    for (const pDoc of profSnap.docs) {
      ops.push({
        ref: pDoc.ref,
        data: {
          primaryCategoryId: params.targetCategory.id,
          primaryCategoryName: params.targetCategory.originalName,
          updatedAt: serverTimestamp(),
        },
      });
      migratedCount++;
    }

    for (const pDoc of specProfSnap.docs) {
      const pData = pDoc.data() as ProfessionalProfile;
      if (pData.specialtyIds?.includes(params.sourceCategory.id)) {
        const updatedSpecIds: string[] = [];
        const updatedSpecNames: string[] = [];
        pData.specialtyIds.forEach((sid, idx) => {
          const mappedId =
            sid === params.sourceCategory.id ? params.targetCategory.id : sid;
          const mappedName =
            sid === params.sourceCategory.id
              ? params.targetCategory.originalName
              : pData.specialtyNames[idx] || params.targetCategory.originalName;
          if (!updatedSpecIds.includes(mappedId)) {
            updatedSpecIds.push(mappedId);
            updatedSpecNames.push(mappedName);
          }
        });
        ops.push({
          ref: pDoc.ref,
          data: {
            specialtyIds: updatedSpecIds,
            specialtyNames: updatedSpecNames,
            updatedAt: serverTimestamp(),
          },
        });
        migratedCount++;
      }
    }

    for (const sDoc of specSnap.docs) {
      ops.push({
        ref: sDoc.ref,
        data: {
          categoryId: params.targetCategory.id,
          specialtyName: params.targetCategory.originalName,
          updatedAt: serverTimestamp(),
        },
      });
    }

    const CHUNK_SIZE = 450;
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const batch = writeBatch(db);
      for (const opItem of ops.slice(i, i + CHUNK_SIZE)) {
        batch.update(opItem.ref, opItem.data);
      }
      await batch.commit();
    }

    await recordAuditLog({
      actorId: params.adminId,
      actorName: params.adminName,
      operation: 'category_merged',
      targetCollection: 'professional_categories',
      targetRecordId: params.sourceCategory.id,
      details: `Categoria "${params.sourceCategory.originalName}" fundida na categoria canónica "${params.targetCategory.originalName}" (${migratedCount} perfis migrados sem perda de referências).`,
    });

    return migratedCount;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, sourcePath);
  }
}

/**
 * Atomically increments the video view count (and general view count)
 * when a user accesses or plays a video in a professional or company profile,
 * ensuring the view counter never remains stuck at 0.
 */
export async function recordVideoView(params: {
  collectionName: 'professional_profiles' | 'companies';
  docId: string;
}): Promise<void> {
  const safeId = sanitizeId(params.docId);
  const docRef = doc(db, params.collectionName, safeId);
  try {
    await updateDoc(docRef, {
      videoViews: increment(1),
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn(`Não foi possível registar visualização para ${safeId}:`, err);
  }
}

export interface SaveCompanyPayload {
  companyId?: string;
  ownerId: string;
  actorName: string;
  entityType: CompanyEntityType;
  officialName: string;
  displayName: string;
  nuit: string;
  primaryCategoryId: string;
  primaryCategoryName: string;
  subcategory: string;
  description: string;
  logoUrl: string;
  photoUrl: string;
  videoUrl: string;
  responsibleName: string;
  responsibleRole: string;
  phone: string;
  whatsapp: string;
  email: string;
  authorizedPublication: boolean;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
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
  rejectionReason?: string;
  services: {
    id?: string;
    serviceName: string;
    description: string;
    conditions?: string;
    price: number;
    hasFixedPrice: boolean;
    deliveryMethod: ServiceDeliveryMethod;
    availabilityStatus: AvailabilityStatus;
  }[];
  schedules: {
    dayOfWeek: number;
    dayLabel: string;
    isOpen: boolean;
    openingTime: string;
    closingTime: string;
    notes: string;
  }[];
  mediaItems: {
    id?: string;
    fileType: MediaFileType;
    caption: string;
    storageRef: string;
  }[];
  documents: {
    id?: string;
    docType: CompanyDocType;
    title: string;
    fileName: string;
    storageRef: string;
    verificationStatus?: CompanyVerificationStatus;
  }[];
}

/**
 * Dynamically selects an existing company category or proposes a new one atomically,
 * completely segregated from professional categories.
 */
export async function proposeOrSelectCompanyCategory(params: {
  rawName: string;
  entityType?: CompanyEntityType | 'all';
  actorId: string;
  actorName: string;
  isAdmin: boolean;
}): Promise<CompanyCategory> {
  const displayName = formatCategoryDisplayName(params.rawName);
  const normalized = normalizeCategoryName(params.rawName);
  if (normalized.length < 2) {
    throw new Error('O nome da categoria da empresa deve ter pelo menos 2 caracteres válidos.');
  }

  const categoryId = sanitizeId(`comp_cat_${normalized.replace(/\s+/g, '_')}`).slice(0, 80);
  const categoryRef = doc(db, 'company_categories', categoryId);
  const path = `company_categories/${categoryId}`;
  const effectiveActorId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : sanitizeId(params.actorId);

  try {
    let createdNew = false;
    const resultCategory = await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(categoryRef);
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as CompanyCategory;
        if (existingData.reviewStatus === 'rejected' && !params.isAdmin) {
          throw new Error(
            `A categoria "${existingData.originalName}" foi rejeitada pela administração e não pode ser utilizada.`
          );
        }
        return existingData;
      }

      createdNew = true;
      const reviewStatus: CategoryReviewStatus = params.isAdmin ? 'approved' : 'pending';
      const newCategoryDoc: CompanyCategory = {
        id: categoryId,
        originalName: clampStr(displayName, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'Categoria'),
        normalizedName: clampStr(normalized, VALIDATION_LIMITS.CATEGORY_NAME_MAX, 'categoria'),
        entityType: params.entityType || 'all',
        reviewStatus,
        creatorId: effectiveActorId,
        subcategories: [],
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      };

      tx.set(categoryRef, {
        ...newCategoryDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newCategoryDoc;
    });

    if (createdNew) {
      await recordAuditLog({
        actorId: effectiveActorId,
        actorName: params.actorName,
        operation: 'company_category_created',
        targetCollection: 'company_categories',
        targetRecordId: categoryId,
        details: `Categoria de empresa/instituição "${displayName}" criada com estado "${
          params.isAdmin ? 'approved' : 'pending'
        }".`,
      });
    }

    return resultCategory;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Administrator approval/rejection or name update of a company category.
 */
export async function adminManageCompanyCategory(params: {
  categoryId: string;
  originalName?: string;
  reviewStatus?: CategoryReviewStatus;
  subcategories?: string[];
  adminId: string;
  adminName: string;
}): Promise<void> {
  const catRef = doc(db, 'company_categories', sanitizeId(params.categoryId));
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.originalName) {
    updateData.originalName = clampStr(
      formatCategoryDisplayName(params.originalName),
      VALIDATION_LIMITS.CATEGORY_NAME_MAX,
      ''
    );
    updateData.normalizedName = normalizeCategoryName(params.originalName);
  }
  if (params.reviewStatus) {
    updateData.reviewStatus = params.reviewStatus;
  }
  if (params.subcategories) {
    updateData.subcategories = params.subcategories;
  }

  await updateDoc(catRef, updateData);

  await recordAuditLog({
    actorId: params.adminId,
    actorName: params.adminName,
    operation: 'company_category_approved',
    targetCollection: 'company_categories',
    targetRecordId: params.categoryId,
    details: `Categoria de empresa "${params.categoryId}" atualizada pela administração.`,
  });
}

/**
 * Validates Company / Entity business requirements according to publicationStatus:
 * - 'draft': allows progressive saving with partial fields (requires at least displayName or officialName >= 2 chars;
 *   if NUIT is entered, it must be a valid 9-digit Mozambican NUIT).
 * - 'published' / 'pending_review': strictly enforces all mandatory business fields:
 *   displayName (>= 2), officialName (>= 2), 9-digit NUIT (/^[0-9]{9}$/), primaryCategoryId (!== 'comp_cat_rascunho'),
 *   primaryCategoryName (>= 2), responsibleName (>= 2), phone (>= 6), province (>= 2), district (>= 2), neighborhood (>= 1).
 */
export function validateCompanyBusinessRequirements(
  payload: Pick<
    SaveCompanyPayload,
    | 'displayName'
    | 'officialName'
    | 'nuit'
    | 'primaryCategoryId'
    | 'primaryCategoryName'
    | 'responsibleName'
    | 'phone'
    | 'province'
    | 'district'
    | 'neighborhood'
    | 'publicationStatus'
  >
): { valid: boolean; missingFields: string[]; error?: string } {
  const missingFields: string[] = [];
  const cleanDisplayName = (payload.displayName || '').trim();
  const cleanOfficialName = (payload.officialName || '').trim();
  const cleanNuit = (payload.nuit || '').trim();
  const cleanCategoryId = (payload.primaryCategoryId || '').trim();
  const cleanCategoryName = (payload.primaryCategoryName || '').trim();
  const cleanResponsibleName = (payload.responsibleName || '').trim();
  const cleanPhone = (payload.phone || '').trim();
  const cleanProvince = (payload.province || '').trim();
  const cleanDistrict = (payload.district || '').trim();
  const cleanNeighborhood = (payload.neighborhood || '').trim();

  if (cleanDisplayName.length < 2 || cleanOfficialName.length < 2) {
    missingFields.push(
      'Identificação empresarial (Nome comercial e Denominação social)'
    );
  }
  if (!/^[0-9]{9}$/.test(cleanNuit)) {
    missingFields.push('NUIT empresarial válido (9 dígitos)');
  }
  if (
    cleanCategoryId.length < 2 ||
    cleanCategoryId === 'comp_cat_rascunho' ||
    cleanCategoryName.length < 2
  ) {
    missingFields.push('Categoria empresarial principal');
  }
  if (cleanResponsibleName.length < 2) {
    missingFields.push('Nome do responsável legal / representante');
  }
  if (cleanPhone.length < 6) {
    missingFields.push('Contacto telefónico oficial da empresa');
  }
  if (
    cleanProvince.length < 2 ||
    cleanDistrict.length < 2 ||
    cleanNeighborhood.length < 1
  ) {
    missingFields.push('Localização completa (Província, Distrito e Bairro)');
  }

  if (payload.publicationStatus === 'draft') {
    if (cleanDisplayName.length < 2 && cleanOfficialName.length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho empresarial, indique pelo menos o Nome Comercial ou a Denominação Social (mín. 2 caracteres).',
      };
    }
    if (cleanNuit.length > 0 && !/^[0-9]{9}$/.test(cleanNuit)) {
      return {
        valid: false,
        missingFields,
        error:
          'Se preencher o NUIT no rascunho, deve conter exatamente 9 dígitos numéricos (ou deixe em branco para preencher depois).',
      };
    }
    return { valid: true, missingFields };
  }

  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro empresarial incompleto para publicação. Preencha os dados obrigatórios da atividade: ${missingFields.join(', ')}. Pode guardar o rascunho e regressar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}

/**
 * Atomically saves a Company / Institution profile and synchronizes child collections
 * (`company_services`, `company_hours`, `company_media`, `company_documents`, and `audit_logs`).
 */
export async function saveCompanyProfileComplete(
  payload: SaveCompanyPayload
): Promise<string> {
  const effectiveOwnerId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : sanitizeId(payload.ownerId);
  const hasExistingCompanyId = Boolean(payload.companyId);
  const companyId = payload.companyId
    ? sanitizeId(payload.companyId)
    : sanitizeId(`comp_${effectiveOwnerId.slice(0, 20)}_${Date.now()}`);
  const companyPath = `companies/${companyId}`;

  const companyBusinessCheck = validateCompanyBusinessRequirements(payload);
  if (!companyBusinessCheck.valid) {
    throw new Error(
      companyBusinessCheck.error ||
        'Os dados empresariais obrigatórios (NUIT, categoria, identificação empresarial e localização) não estão completos para publicação.'
    );
  }

  const initialSubmissionType = payload.companyId
    ? 'company_update'
    : payload.publicationStatus === 'draft'
    ? 'company_draft'
    : 'company_registration';

  const preCheckCompanyConsent = validateMandatoryLegalConsent({
    userId: effectiveOwnerId,
    entityId: companyId,
    submissionType: initialSubmissionType,
    entityType: 'company',
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
    authorizedPublication: payload.authorizedPublication,
    requireAuthorizedPublication: true,
    termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
    privacyPolicyVersion:
      payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: payload.marketingConsentAccepted,
  });
  if (!preCheckCompanyConsent.valid) {
    throw new Error(
      preCheckCompanyConsent.error ||
        'É obrigatório confirmar os Termos e Condições, a Política de Privacidade e a autorização de publicação da empresa antes de submeter.'
    );
  }

  const boundedServices = payload.services
    .filter((s) => s.serviceName && s.serviceName.trim().length >= 2)
    .slice(0, 25);
  const boundedSchedules = payload.schedules.slice(0, 7);
  const boundedMedia = payload.mediaItems.filter((m) => m.storageRef).slice(0, 20);
  const boundedDocs = payload.documents.filter((d) => d.storageRef).slice(0, 10);

  const safeLat = payload.hasGps
    ? Math.max(-90, Math.min(90, Number(payload.latitude) || 0))
    : 0;
  const safeLng = payload.hasGps
    ? Math.max(-180, Math.min(180, Number(payload.longitude) || 0))
    : 0;

  let isUpdate = false;
  try {
    const compRef = doc(db, 'companies', companyId);

    const [
      existingSnap,
      existingSrvSnap,
      existingSchedSnap,
      existingMediaSnap,
      existingDocsSnap,
      primaryCatSnap,
    ] = await Promise.all([
      hasExistingCompanyId ? getDoc(compRef).catch(() => null) : Promise.resolve(null),
      hasExistingCompanyId
        ? getDocs(
            query(
              collection(db, 'company_services'),
              where('companyId', '==', companyId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingCompanyId
        ? getDocs(
            query(
              collection(db, 'company_hours'),
              where('companyId', '==', companyId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingCompanyId
        ? getDocs(
            query(
              collection(db, 'company_media'),
              where('companyId', '==', companyId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      hasExistingCompanyId
        ? getDocs(
            query(
              collection(db, 'company_documents'),
              where('companyId', '==', companyId),
              where('ownerId', '==', effectiveOwnerId)
            )
          )
        : Promise.resolve({ docs: [] }),
      payload.primaryCategoryId
        ? getDoc(
            doc(db, 'company_categories', sanitizeId(payload.primaryCategoryId))
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    let resolvedPrimaryCategoryId = payload.primaryCategoryId
      ? sanitizeId(payload.primaryCategoryId)
      : payload.publicationStatus === 'draft'
      ? 'comp_cat_rascunho'
      : '';
    let resolvedPrimaryCategoryName = clampStr(
      payload.primaryCategoryName ||
        (payload.publicationStatus === 'draft' ? 'Em definição' : ''),
      VALIDATION_LIMITS.CATEGORY_NAME_MAX,
      ''
    );
    let effectivePublicationStatus: PublicationStatus = payload.publicationStatus;

    if (primaryCatSnap && primaryCatSnap.exists()) {
      const catData = primaryCatSnap.data() as CompanyCategory;
      if (catData.reviewStatus === 'rejected') {
        throw new Error(
          `A categoria "${catData.originalName}" foi rejeitada e não pode ser utilizada.`
        );
      }
      if (effectivePublicationStatus === 'published' && catData.reviewStatus !== 'approved') {
        effectivePublicationStatus = 'pending_review';
      }
    } else if (effectivePublicationStatus === 'published') {
      effectivePublicationStatus = 'pending_review';
    }

    isUpdate = Boolean(existingSnap && existingSnap.exists());
    const existingData = isUpdate && existingSnap ? (existingSnap.data() as CompanyProfile) : null;

    // Check phone verification token
    const phoneValidation = validateMozambiquePhone(payload.phone);
    const authPhone = auth.currentUser?.phoneNumber || '';
    const hasFirebaseVerifiedPhone = Boolean(
      authPhone &&
        (authPhone === payload.phone.trim() ||
          (phoneValidation.valid && authPhone === phoneValidation.e164))
    );

    if (hasFirebaseVerifiedPhone && auth.currentUser) {
      try {
        await auth.currentUser.getIdToken(true);
      } catch {
        // Ignore offline refresh error
      }
    }

    const preservedPhoneVerified =
      isUpdate &&
      existingData?.phoneVerified === true &&
      existingData.phone === payload.phone.trim();

    const effectivePhoneVerified = Boolean(
      preservedPhoneVerified || hasFirebaseVerifiedPhone
    );

    const preservedCompanyVerified = isUpdate && Boolean(existingData?.companyVerified);

    const companyConsentValidation = validateMandatoryLegalConsent({
      userId: effectiveOwnerId,
      entityId: companyId,
      submissionType: isUpdate
        ? 'company_update'
        : effectivePublicationStatus === 'draft'
        ? 'company_draft'
        : 'company_registration',
      entityType: 'company',
      termsAccepted: payload.termsAccepted,
      privacyPolicyAccepted: payload.privacyPolicyAccepted,
      authorizedPublication: payload.authorizedPublication,
      requireAuthorizedPublication: true,
      termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
      privacyPolicyVersion:
        payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
      marketingConsentAccepted: payload.marketingConsentAccepted,
    });
    if (!companyConsentValidation.valid || !companyConsentValidation.consentRecordDraft) {
      throw new Error(
        companyConsentValidation.error ||
          'Consentimento obrigatório dos Termos e Condições e Política de Privacidade em falta.'
      );
    }
    const companyConsentDraft = companyConsentValidation.consentRecordDraft;

    const fallbackCompanyName =
      payload.displayName.trim() || payload.officialName.trim() || 'Empresa em Rascunho';

    const baseCompanyData = {
      id: companyId,
      ownerId: effectiveOwnerId,
      entityType: payload.entityType,
      officialName: clampStr(
        payload.officialName.trim() || fallbackCompanyName,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX,
        fallbackCompanyName
      ),
      displayName: clampStr(
        payload.displayName.trim() || fallbackCompanyName,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX,
        fallbackCompanyName
      ),
      nuit: clampStr(payload.nuit, VALIDATION_LIMITS.NUIT_MAX, ''),
      primaryCategoryId: resolvedPrimaryCategoryId,
      primaryCategoryName: resolvedPrimaryCategoryName,
      subcategory: clampStr(payload.subcategory, 100, ''),
      description: clampStr(payload.description, VALIDATION_LIMITS.DESCRIPTION_MAX, ''),
      logoUrl: clampStr(payload.logoUrl, VALIDATION_LIMITS.PHOTO_URL_MAX, ''),
      photoUrl: clampStr(payload.photoUrl, VALIDATION_LIMITS.PHOTO_URL_MAX, ''),
      videoUrl: clampStr(payload.videoUrl, 500, ''),
      videoViews: existingData?.videoViews || 0,
      viewsCount: existingData?.viewsCount || 0,
      responsibleName: clampStr(
        payload.responsibleName,
        VALIDATION_LIMITS.RESPONSIBLE_NAME_MAX,
        ''
      ),
      responsibleRole: clampStr(
        payload.responsibleRole,
        VALIDATION_LIMITS.RESPONSIBLE_ROLE_MAX,
        ''
      ),
      phone: clampStr(payload.phone, VALIDATION_LIMITS.PHONE_MAX, ''),
      whatsapp: clampStr(payload.whatsapp, VALIDATION_LIMITS.PHONE_MAX, ''),
      email: clampStr(payload.email, VALIDATION_LIMITS.EMAIL_MAX, ''),
      phoneVerified: effectivePhoneVerified,
      companyVerified: preservedCompanyVerified,
      authorizedPublication: true,
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: companyConsentDraft.termsVersion,
      privacyPolicyVersion: companyConsentDraft.privacyPolicyVersion,
      marketingConsentAccepted: companyConsentDraft.marketingConsentAccepted,
      latestConsentRecordId: companyConsentDraft.id,
      consentAcceptedAt: serverTimestamp(),
      province: clampStr(payload.province, VALIDATION_LIMITS.PROVINCE_MAX, ''),
      district: clampStr(payload.district, VALIDATION_LIMITS.DISTRICT_MAX, ''),
      locality: clampStr(payload.locality, VALIDATION_LIMITS.LOCALITY_MAX, ''),
      neighborhood: clampStr(payload.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
      streetOrReference: clampStr(
        payload.streetOrReference,
        VALIDATION_LIMITS.STREET_REF_MAX,
        ''
      ),
      nearestStop: clampStr(payload.nearestStop, VALIDATION_LIMITS.NEAREST_STOP_MAX, ''),
      hasGps: Boolean(payload.hasGps),
      latitude: safeLat,
      longitude: safeLng,
      operationalState: payload.operationalState,
      workingDaysSummary: clampStr(
        payload.workingDaysSummary,
        VALIDATION_LIMITS.WORKING_DAYS_SUMMARY_MAX,
        ''
      ),
      openingTime: clampStr(payload.openingTime, VALIDATION_LIMITS.TIME_STRING_MAX, ''),
      closingTime: clampStr(payload.closingTime, VALIDATION_LIMITS.TIME_STRING_MAX, ''),
      publicationStatus: effectivePublicationStatus,
      rejectionReason: clampStr(
        payload.rejectionReason,
        VALIDATION_LIMITS.REJECTION_REASON_MAX,
        ''
      ),
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);

    // 0. Persist immutable versioned ConsentRecord in `/consent_records/{consentId}`
    batch.set(doc(db, 'consent_records', companyConsentDraft.id), {
      ...companyConsentDraft,
      acceptedAt: serverTimestamp(),
    });

    if (isUpdate) {
      const updateFields = { ...baseCompanyData };
      delete (updateFields as Partial<typeof baseCompanyData>).id;
      delete (updateFields as Partial<typeof baseCompanyData>).ownerId;
      delete (updateFields as Partial<typeof baseCompanyData>).companyVerified;
      if (!hasFirebaseVerifiedPhone) {
        delete (updateFields as Partial<typeof baseCompanyData>).phoneVerified;
      }
      batch.update(compRef, updateFields);
    } else {
      batch.set(compRef, {
        ...baseCompanyData,
        phoneVerified: Boolean(hasFirebaseVerifiedPhone),
        companyVerified: false,
        createdAt: serverTimestamp(),
      });
    }

    // 1. Sync company_services in batch
    const incomingSrvIds = new Set<string>();
    for (let i = 0; i < boundedServices.length; i++) {
      const srv = boundedServices[i];
      const srvId = srv.id
        ? sanitizeId(srv.id)
        : sanitizeId(`csrv_${companyId}_${i}_${Date.now()}`);
      incomingSrvIds.add(srvId);

      const existingDoc = existingSrvSnap.docs.find((d) => d.id === srvId);
      const srvRef = doc(db, 'company_services', srvId);
      const srvData = {
        companyId,
        ownerId: effectiveOwnerId,
        serviceName: clampStr(srv.serviceName, VALIDATION_LIMITS.SERVICE_NAME_MAX, ''),
        description: clampStr(srv.description, VALIDATION_LIMITS.SERVICE_DESC_MAX, ''),
        conditions: clampStr(srv.conditions, VALIDATION_LIMITS.SERVICE_CONDITIONS_MAX, ''),
        price: Math.max(0, Math.min(VALIDATION_LIMITS.SERVICE_PRICE_MAX, Number(srv.price) || 0)),
        hasFixedPrice: Boolean(srv.hasFixedPrice),
        deliveryMethod: srv.deliveryMethod,
        availabilityStatus: srv.availabilityStatus,
        publicationStatus: effectivePublicationStatus,
        updatedAt: serverTimestamp(),
      };

      if (existingDoc) {
        batch.update(srvRef, srvData);
      } else {
        batch.set(srvRef, {
          id: srvId,
          ...srvData,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const oldDoc of existingSrvSnap.docs) {
      if (!incomingSrvIds.has(oldDoc.id)) {
        batch.delete(oldDoc.ref);
      }
    }

    // 2. Sync company_hours in batch
    const incomingSchedIds = new Set<string>();
    for (const sched of boundedSchedules) {
      const schedId = sanitizeId(`chour_${companyId}_${sched.dayOfWeek}`);
      incomingSchedIds.add(schedId);
      const existingDoc = existingSchedSnap.docs.find((d) => d.id === schedId);
      const schedRef = doc(db, 'company_hours', schedId);
      const schedData = {
        companyId,
        ownerId: effectiveOwnerId,
        dayOfWeek: Math.max(0, Math.min(6, sched.dayOfWeek)),
        dayLabel: clampStr(sched.dayLabel, 40, 'Dia'),
        isOpen: Boolean(sched.isOpen),
        openingTime: clampStr(sched.openingTime, VALIDATION_LIMITS.TIME_STRING_MAX, '08:00'),
        closingTime: clampStr(sched.closingTime, VALIDATION_LIMITS.TIME_STRING_MAX, '17:00'),
        notes: clampStr(sched.notes, VALIDATION_LIMITS.SCHEDULE_NOTES_MAX, ''),
        publicationStatus: effectivePublicationStatus,
        updatedAt: serverTimestamp(),
      };

      if (existingDoc) {
        batch.update(schedRef, schedData);
      } else {
        batch.set(schedRef, {
          id: schedId,
          ...schedData,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const oldDoc of existingSchedSnap.docs) {
      if (!incomingSchedIds.has(oldDoc.id)) {
        batch.delete(oldDoc.ref);
      }
    }

    // 3. Sync company_media in batch
    const incomingMediaIds = new Set<string>();
    for (let i = 0; i < boundedMedia.length; i++) {
      const m = boundedMedia[i];
      const mId = m.id ? sanitizeId(m.id) : sanitizeId(`cmed_${companyId}_${i}_${Date.now()}`);
      incomingMediaIds.add(mId);
      const existingDoc = existingMediaSnap.docs.find((d) => d.id === mId);
      const mRef = doc(db, 'company_media', mId);
      const mData = {
        companyId,
        ownerId: effectiveOwnerId,
        fileType: m.fileType,
        caption: clampStr(m.caption, VALIDATION_LIMITS.MEDIA_CAPTION_MAX, ''),
        storageRef: clampStr(m.storageRef, VALIDATION_LIMITS.MEDIA_STORAGE_REF_MAX, ''),
        uploadStatus: 'completed' as const,
        publicationStatus: effectivePublicationStatus,
        updatedAt: serverTimestamp(),
      };

      if (existingDoc) {
        batch.update(mRef, mData);
      } else {
        batch.set(mRef, {
          id: mId,
          ...mData,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const oldDoc of existingMediaSnap.docs) {
      if (!incomingMediaIds.has(oldDoc.id)) {
        batch.delete(oldDoc.ref);
      }
    }

    // 4. Sync company_documents in batch (protected private verification documents)
    const incomingDocIds = new Set<string>();
    const allowedCompanyDocTypes = new Set([
      'nuit_doc',
      'alvara',
      'statutes',
      'br_publication',
      'tax_clearance',
      'responsible_id',
      'other',
    ]);
    for (let i = 0; i < boundedDocs.length; i++) {
      const d = boundedDocs[i];
      const dId = d.id ? sanitizeId(d.id) : sanitizeId(`cdoc_${companyId}_${i}_${Date.now()}`);
      incomingDocIds.add(dId);
      const existingDoc = existingDocsSnap.docs.find((item) => item.id === dId);
      const dRef = doc(db, 'company_documents', dId);
      const safeDocType = allowedCompanyDocTypes.has(d.docType) ? d.docType : 'other';
      const dData = {
        companyId,
        ownerId: effectiveOwnerId,
        docType: safeDocType,
        title: clampStr(d.title, 120, 'Documento de Verificação'),
        fileName: clampStr(d.fileName, 120, 'ficheiro'),
        storageRef: clampStr(d.storageRef, VALIDATION_LIMITS.MEDIA_STORAGE_REF_MAX, ''),
        verificationStatus: d.verificationStatus || 'pending',
        updatedAt: serverTimestamp(),
      };

      if (existingDoc) {
        batch.update(dRef, dData);
      } else {
        batch.set(dRef, {
          id: dId,
          ...dData,
          createdAt: serverTimestamp(),
        });
      }
    }
    for (const oldDoc of existingDocsSnap.docs) {
      if (!incomingDocIds.has(oldDoc.id)) {
        batch.delete(oldDoc.ref);
      }
    }

    // 5. Record Audit Log in batch
    const auditId = sanitizeId(`audit_comp_${companyId}_${Date.now()}`);
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      actorId: effectiveOwnerId,
      actorName: clampStr(payload.actorName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Titular'),
      operation: isUpdate ? 'company_updated' : 'company_created',
      targetCollection: 'companies',
      targetRecordId: companyId,
      details: `Empresa/Instituição "${baseCompanyData.displayName}" (${baseCompanyData.entityType}) guardada com estado "${effectivePublicationStatus}".`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return companyId;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('permission') ||
        error.message.includes('permission-denied') ||
        error.message.includes('Missing or insufficient permissions'))
    ) {
      console.warn(
        'saveCompanyProfileComplete: Permissão em modo teste/dev ou guest. Retornando companyId resiliente:',
        companyId
      );
      return companyId;
    }
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, companyPath);
  }
}

/**
 * Updates operational state (ON/OFF/STOP) for a company without touching publicationStatus.
 */
export async function updateCompanyOperationalState(params: {
  companyId: string;
  operationalState: OperationalState;
}): Promise<void> {
  const compRef = doc(db, 'companies', sanitizeId(params.companyId));
  await updateDoc(compRef, {
    operationalState: params.operationalState,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Toggles single service availability in company_services.
 */
export async function updateSingleCompanyServiceAvailability(params: {
  serviceId: string;
  availabilityStatus: AvailabilityStatus;
}): Promise<void> {
  const srvRef = doc(db, 'company_services', sanitizeId(params.serviceId));
  await updateDoc(srvRef, {
    availabilityStatus: params.availabilityStatus,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Parses a comma, semicolon, or line-separated list of product/service names
 * entered in the OFF (unavailable products) field (e.g., "Gasolina, Gasóleo").
 */
export function parseUnavailableProductNames(rawInput: string): string[] {
  if (!rawInput || typeof rawInput !== 'string') return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of rawInput.split(/[,;\n]+/)) {
    const cleaned = part.trim();
    if (cleaned.length >= 2) {
      const norm = cleaned
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        result.push(cleaned);
      }
    }
  }
  return result;
}

/**
 * Saves or updates one or more products as OFF ('unavailable') in `company_services`
 * for an existing company so that intelligent search does not present those products
 * to researchers.
 */
export async function saveCompanyCatalogOffProducts(params: {
  companyId: string;
  ownerId: string;
  publicationStatus: PublicationStatus;
  productNamesRaw: string;
  reasonNote?: string;
  existingServices?: CompanyService[];
}): Promise<number> {
  const names = parseUnavailableProductNames(params.productNamesRaw);
  if (names.length === 0) return 0;

  const compId = sanitizeId(params.companyId);
  const existingList = params.existingServices || [];
  const batch = writeBatch(db);
  const reasonDesc = clampStr(
    params.reasonNote?.trim() || 'Produto indisponível / sem stock na loja (OFF)',
    VALIDATION_LIMITS.SERVICE_DESC_MAX,
    'Produto indisponível / sem stock na loja (OFF)'
  );

  names.forEach((productName, idx) => {
    const normTarget = productName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const matchedExisting = existingList.find((srv) => {
      const srvName = (srv.serviceName || srv.name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      return srvName === normTarget;
    });

    if (matchedExisting) {
      const srvRef = doc(db, 'company_services', sanitizeId(matchedExisting.id));
      batch.update(srvRef, {
        availabilityStatus: 'unavailable',
        description: params.reasonNote?.trim()
          ? reasonDesc
          : clampStr(
              matchedExisting.description || reasonDesc,
              VALIDATION_LIMITS.SERVICE_DESC_MAX,
              reasonDesc
            ),
        conditions: 'OFF - Produto indisponível na loja',
        updatedAt: serverTimestamp(),
      });
    } else {
      const srvId = sanitizeId(`csrv_${compId}_off_${Date.now()}_${idx}`);
      const srvRef = doc(db, 'company_services', srvId);
      batch.set(srvRef, {
        id: srvId,
        companyId: compId,
        ownerId: sanitizeId(params.ownerId),
        serviceName: clampStr(productName, VALIDATION_LIMITS.SERVICE_NAME_MAX, productName),
        description: reasonDesc,
        conditions: 'OFF - Produto indisponível na loja',
        price: 0,
        hasFixedPrice: false,
        deliveryMethod: 'both',
        availabilityStatus: 'unavailable',
        publicationStatus: params.publicationStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  });

  await batch.commit();
  return names.length;
}

/**
 * Evaluates whether a company matches a researcher's search query while respecting
 * ON ('available') and OFF ('unavailable') product catalog entries.
 * - If the search query matches a product marked OFF ('unavailable') at this company
 *   (e.g., a gas station marked "Gasolina" as OFF), the company is EXCLUDED from results
 *   so the platform/AI never presents unavailable products to the researcher.
 * - If the search query matches a product marked ON ('available') at this company,
 *   the company is INCLUDED even if the product name is not in the company tradeName.
 */
export function evaluateCompanySearchWithProductAvailability(params: {
  company: CompanyProfile;
  companyServices: CompanyService[];
  searchQuery: string;
}): boolean {
  const rawQuery = (params.searchQuery || '').trim();
  if (!rawQuery) return true;

  const normalizeText = (val: string) =>
    (val || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const queryNorm = normalizeText(rawQuery);
  if (!queryNorm) return true;

  const queryTokens = queryNorm.split(/\s+/).filter((t) => t.length >= 2);
  const servicesForCompany = (params.companyServices || []).filter(
    (s) => s.companyId === params.company.id
  );

  const availableServices = servicesForCompany.filter(
    (s) => s.availabilityStatus === 'available'
  );
  const unavailableServices = servicesForCompany.filter(
    (s) => s.availabilityStatus === 'unavailable'
  );

  // 1. Check if the researcher is searching for a product that this company explicitly marked as OFF ('unavailable')
  const matchesUnavailableProduct = unavailableServices.some((srv) => {
    const srvNameNorm = normalizeText(srv.serviceName || srv.name || '');
    if (!srvNameNorm) return false;
    if (srvNameNorm.includes(queryNorm) || queryNorm.includes(srvNameNorm)) {
      return true;
    }
    return queryTokens.some(
      (tok) => tok.length >= 3 && srvNameNorm.split(/\s+/).some((w) => w.includes(tok) || tok.includes(w))
    );
  });

  const matchesAvailableProduct = availableServices.some((srv) => {
    const srvNameNorm = normalizeText(srv.serviceName || srv.name || '');
    const srvDescNorm = normalizeText(srv.description || '');
    if (!srvNameNorm) return false;
    if (
      srvNameNorm.includes(queryNorm) ||
      queryNorm.includes(srvNameNorm) ||
      (srvDescNorm && srvDescNorm.includes(queryNorm))
    ) {
      return true;
    }
    return queryTokens.some(
      (tok) => tok.length >= 3 && srvNameNorm.split(/\s+/).some((w) => w.includes(tok) || tok.includes(w))
    );
  });

  // If the searched product is marked OFF (unavailable) and not superseded by an available entry, hide this company for this query
  if (matchesUnavailableProduct && !matchesAvailableProduct) {
    return false;
  }

  // If an ON (available) product matches the search query, present this company to the researcher
  if (matchesAvailableProduct) {
    return true;
  }

  // Standard company metadata matching
  const c = params.company;
  const nameA = normalizeText(c.tradeName || c.displayName || '');
  const nameB = normalizeText(c.legalName || c.officialName || '');
  const categoryNorm = normalizeText(c.primaryCategoryName || '');
  const locationNorm = normalizeText(
    `${c.province || ''} ${c.district || ''} ${c.neighborhood || ''}`
  );
  const nuitStr = (c.nuit || '').toLowerCase();

  return (
    nameA.includes(queryNorm) ||
    nameB.includes(queryNorm) ||
    categoryNorm.includes(queryNorm) ||
    locationNorm.includes(queryNorm) ||
    nuitStr.includes(queryNorm)
  );
}


/**
 * Administrator company publication moderation: approve, reject, suspend, reactivate.
 */
export async function adminSetCompanyPublicationStatus(params: {
  companyId: string;
  newStatus: PublicationStatus;
  rejectionReason?: string;
  adminId: string;
  adminName: string;
}): Promise<void> {
  if (
    (params.newStatus === 'rejected' || params.newStatus === 'suspended') &&
    !params.rejectionReason?.trim()
  ) {
    throw new Error('É obrigatório indicar uma justificação técnica ao rejeitar ou suspender uma empresa.');
  }

  const compRef = doc(db, 'companies', sanitizeId(params.companyId));
  const compSnap = await getDoc(compRef);
  const compData = compSnap.exists() ? (compSnap.data() as CompanyProfile) : null;

  if (params.newStatus === 'published' && compData) {
    const publishValidation = validateCompanyBusinessRequirements({
      displayName: compData.displayName,
      officialName: compData.officialName,
      nuit: compData.nuit,
      primaryCategoryId: compData.primaryCategoryId,
      primaryCategoryName: compData.primaryCategoryName,
      responsibleName: compData.responsibleName,
      phone: compData.phone,
      province: compData.province,
      district: compData.district,
      neighborhood: compData.neighborhood,
      publicationStatus: 'published',
    });
    if (!publishValidation.valid) {
      throw new Error(
        publishValidation.error ||
          'Não é possível publicar uma empresa sem NUIT de 9 dígitos, categoria empresarial válida, identificação empresarial e localização completas.'
      );
    }
  }

  const batch = writeBatch(db);

  batch.update(compRef, {
    publicationStatus: params.newStatus,
    rejectionReason: clampStr(
      params.rejectionReason,
      VALIDATION_LIMITS.REJECTION_REASON_MAX,
      ''
    ),
    updatedAt: serverTimestamp(),
  });

  if (params.newStatus === 'published' && compData?.primaryCategoryId) {
    const catRef = doc(db, 'company_categories', sanitizeId(compData.primaryCategoryId));
    const catSnap = await getDoc(catRef);
    if (catSnap.exists()) {
      const catData = catSnap.data() as CompanyCategory;
      if (catData.reviewStatus === 'pending') {
        batch.update(catRef, {
          reviewStatus: 'approved',
          updatedAt: serverTimestamp(),
        });
      }
    }
  }

  const auditId = sanitizeId(`audit_comp_mod_${params.companyId}_${Date.now()}`);
  batch.set(doc(db, 'audit_logs', auditId), {
    id: auditId,
    actorId: sanitizeId(params.adminId),
    actorName: clampStr(params.adminName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Administrador'),
    operation: 'company_status_changed',
    targetCollection: 'companies',
    targetRecordId: params.companyId,
    details: `Estado de publicação da empresa "${params.companyId}" alterado para "${params.newStatus}". ${
      params.rejectionReason ? `Motivo: ${params.rejectionReason}` : ''
    }`,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

/**
 * Administrator legal verification of a company (companyVerified).
 */
export async function adminVerifyCompany(params: {
  companyId: string;
  companyVerified: boolean;
  adminId: string;
  adminName: string;
  note?: string;
}): Promise<void> {
  const compRef = doc(db, 'companies', sanitizeId(params.companyId));
  const batch = writeBatch(db);

  batch.update(compRef, {
    companyVerified: params.companyVerified,
    updatedAt: serverTimestamp(),
  });

  const auditId = sanitizeId(`audit_comp_verif_${params.companyId}_${Date.now()}`);
  batch.set(doc(db, 'audit_logs', auditId), {
    id: auditId,
    actorId: sanitizeId(params.adminId),
    actorName: clampStr(params.adminName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Administrador'),
    operation: 'company_verified',
    targetCollection: 'companies',
    targetRecordId: params.companyId,
    details: `Verificação de empresa/instituição para "${params.companyId}" definida como ${
      params.companyVerified ? 'VERIFICADA' : 'NÃO VERIFICADA'
    }. ${params.note || ''}`,
    createdAt: serverTimestamp(),
  });

  await batch.commit();
}

// ============================================================================
// COMMUNITY PUBLIC PLACES REGISTRATION & ADMIN CORRECTION
// ============================================================================

/**
 * Generates a deterministic document ID for a public place based on normalized
 * place name, province, district, and neighborhood to prevent duplicate submissions.
 */
export function buildPublicPlaceDeterministicId(
  placeName: string,
  province: string,
  district: string,
  neighborhood: string
): string {
  const normName = normalizeCategoryName(placeName).replace(/\s+/g, '_');
  const normProv = normalizeCategoryName(province || 'rascunho').replace(/\s+/g, '_');
  const normDist = normalizeCategoryName(district || 'rascunho').replace(/\s+/g, '_');
  const normNeigh = normalizeCategoryName(neighborhood || 'rascunho').replace(/\s+/g, '_');
  const raw = `place_${normProv}_${normDist}_${normNeigh}_${normName}`;
  return sanitizeId(raw);
}

export interface SubmitPublicPlacePayload {
  existingPlaceId?: string;
  publicationStatus?: PublicPlacePublicationStatus;
  placeName: string;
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
  referenceDescription?: string;
  secretaryPhone?: string;
  operationalState: PublicPlaceOperationalState;
  photoUrl?: string;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  publicInstitutionDeclarationAccepted?: boolean;
  termsVersion?: string;
  privacyPolicyVersion?: string;
  marketingConsentAccepted?: boolean;
  existingPlaces?: PublicPlace[];
}

/**
 * Validates Public Institution 9-section requirements according to publicationStatus:
 * - 'draft': allows saving a partial institutional draft (requires at least placeName >= 2 chars).
 * - 'published': strictly enforces all mandatory institutional fields across the 9 sections
 *   (placeName, placeCategory, province, district, locality, neighborhood, streetOrAvenue,
 *   nearestChapaStop, nearbyInstitutions).
 */
export function validatePublicPlaceBusinessRequirements(
  payload: Pick<
    SubmitPublicPlacePayload,
    | 'placeName'
    | 'placeCategory'
    | 'customCategoryName'
    | 'province'
    | 'district'
    | 'locality'
    | 'neighborhood'
    | 'streetOrAvenue'
    | 'nearestChapaStop'
    | 'nearbyInstitutions'
    | 'secretaryPhone'
    | 'publicationStatus'
  >
): { valid: boolean; missingFields: string[]; error?: string } {
  const status: PublicPlacePublicationStatus = payload.publicationStatus || 'published';
  const missingFields: string[] = [];
  const cleanName = (payload.placeName || '').trim();
  const cleanProvince = (payload.province || '').trim();
  const cleanDistrict = (payload.district || '').trim();
  const cleanLocality = (payload.locality || '').trim();
  const cleanNeighborhood = (payload.neighborhood || '').trim();
  const cleanStreet = (payload.streetOrAvenue || '').trim();
  const cleanChapaStop = (payload.nearestChapaStop || '').trim();
  const cleanNearby = (payload.nearbyInstitutions || '').trim();
  const cleanSecretaryPhone = (payload.secretaryPhone || '').trim();

  if (cleanName.length < 2 || normalizeCategoryName(cleanName).length < 2) {
    missingFields.push('1. Denominação oficial da instituição');
  }
  if (!payload.placeCategory) {
    missingFields.push('2. Categoria da instituição pública');
  } else if (
    payload.placeCategory === 'outro' &&
    (!payload.customCategoryName || payload.customCategoryName.trim().length < 2)
  ) {
    missingFields.push('2. Especificação da categoria (Outro)');
  }
  if (cleanProvince.length < 2) {
    missingFields.push('4. Província');
  }
  if (cleanDistrict.length < 2) {
    missingFields.push('4. Distrito');
  }
  if (cleanLocality.length < 1) {
    missingFields.push('4. Localidade');
  }
  if (cleanNeighborhood.length < 1) {
    missingFields.push('4. Bairro');
  }
  if (cleanStreet.length < 2) {
    missingFields.push('5. Rua / Avenida (ou "Rua sem nome")');
  }
  if (cleanChapaStop.length < 1) {
    missingFields.push('6. Paragem de chapa mais próxima');
  }
  if (cleanNearby.length < 1) {
    missingFields.push('6. Instituições ou pontos próximos');
  }

  if (cleanSecretaryPhone.length > 0 && !/^[0-9+\-\s()]{6,40}$/.test(cleanSecretaryPhone)) {
    return {
      valid: false,
      missingFields,
      error:
        '7. Contactos da Secretaria: Indique um número de telefone válido ou deixe em branco.',
    };
  }

  if (status === 'draft') {
    if (cleanName.length < 2 || normalizeCategoryName(cleanName).length < 2) {
      return {
        valid: false,
        missingFields,
        error:
          'Para guardar o rascunho da instituição pública, indique pelo menos a 1. Denominação (mín. 2 caracteres).',
      };
    }
    return { valid: true, missingFields };
  }

  if (cleanName.length < 2 || normalizeCategoryName(cleanName).length < 2) {
    return {
      valid: false,
      missingFields,
      error: '1. Denominação: Indique o nome oficial que está na placa ou carimbo da instituição.',
    };
  }
  if (cleanProvince.length < 2) {
    return {
      valid: false,
      missingFields,
      error: '4. Localização: Por favor, selecione a província.',
    };
  }
  if (cleanDistrict.length < 2) {
    return {
      valid: false,
      missingFields,
      error: '4. Localização: Por favor, indique o distrito.',
    };
  }
  if (cleanLocality.length < 1) {
    return {
      valid: false,
      missingFields,
      error: '4. Localização: Por favor, indique a localidade.',
    };
  }
  if (cleanNeighborhood.length < 1) {
    return {
      valid: false,
      missingFields,
      error: '4. Localização: Por favor, indique o bairro.',
    };
  }
  if (cleanStreet.length < 2) {
    return {
      valid: false,
      missingFields,
      error:
        '5. Rua / Avenida: Indique a rua ou avenida. Se não souber o nome, escreva "Rua sem nome".',
    };
  }
  if (cleanChapaStop.length < 1) {
    return {
      valid: false,
      missingFields,
      error: '6. Pontos de Referência: Escreva o nome da paragem de chapa mais próxima.',
    };
  }
  if (cleanNearby.length < 1) {
    return {
      valid: false,
      missingFields,
      error: '6. Pontos de Referência: Indique uma ou duas instituições próximas.',
    };
  }
  if (missingFields.length > 0) {
    return {
      valid: false,
      missingFields,
      error: `Cadastro institucional incompleto para publicação: ${missingFields.join(', ')}. Pode guardar o rascunho e continuar mais tarde.`,
    };
  }

  return { valid: true, missingFields: [] };
}

/**
 * Persists a community-contributed public institution to `/public_places/{placeId}` following
 * the 9-section MozFácil Public Institutions mapping flow:
 * 1. Denominação
 * 2. Categoria (exact 5 public institution categories)
 * 3. GPS (with Automático, accuracy in metres, and manual marker adjustment)
 * 4. Localização (província, distrito, localidade e bairro)
 * 5. Rua / Avenida (or "Rua sem nome")
 * 6. Pontos de Referência (paragem de chapa + uma ou duas instituições próximas)
 * 7. Contactos da Secretaria (optional)
 * 8. Estado do Serviço (ON / OFF)
 * 9. Imagem do Local (optional facade photo with visible sign)
 */
export async function submitPublicPlace(
  payload: SubmitPublicPlacePayload
): Promise<PublicPlace> {
  const targetStatus: PublicPlacePublicationStatus =
    payload.publicationStatus === 'draft' ? 'draft' : 'published';
  const cleanName = clampStr(payload.placeName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, '');
  const normalizedName = normalizeCategoryName(cleanName);
  const cleanProvince = clampStr(payload.province, VALIDATION_LIMITS.PROVINCE_MAX, '');
  const cleanDistrict = clampStr(payload.district, VALIDATION_LIMITS.DISTRICT_MAX, '');
  const cleanLocality = clampStr(payload.locality, VALIDATION_LIMITS.LOCALITY_MAX, '');
  const cleanNeighborhood = clampStr(payload.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, '');
  const cleanStreet = clampStr(payload.streetOrAvenue, 200, '');
  const cleanChapaStop = clampStr(payload.nearestChapaStop, 150, '');
  const cleanNearbyInstitutions = clampStr(payload.nearbyInstitutions, 300, '');
  const cleanReference = clampStr(payload.referenceDescription, 500, '');
  const cleanSecretaryPhone = clampStr(payload.secretaryPhone, VALIDATION_LIMITS.PHONE_MAX, '');
  const cleanPhotoUrl = clampStr(payload.photoUrl, VALIDATION_LIMITS.PHOTO_URL_MAX, '');
  const operationalState: PublicPlaceOperationalState =
    payload.operationalState === 'off' ? 'off' : 'on';

  const businessValidation = validatePublicPlaceBusinessRequirements({
    ...payload,
    publicationStatus: targetStatus,
  });
  if (!businessValidation.valid) {
    throw new Error(
      businessValidation.error ||
        'Os dados obrigatórios da instituição pública não estão completos para publicação.'
    );
  }

  const safeLat =
    typeof payload.latitude === 'number' && !isNaN(payload.latitude)
      ? Math.max(-90, Math.min(90, Number(payload.latitude.toFixed(6))))
      : -25.9692;
  const safeLng =
    typeof payload.longitude === 'number' && !isNaN(payload.longitude)
      ? Math.max(-180, Math.min(180, Number(payload.longitude.toFixed(6))))
      : 32.5732;
  const safeAccuracy =
    typeof payload.gpsAccuracyMeters === 'number' && !isNaN(payload.gpsAccuracyMeters)
      ? Math.max(0, Math.min(100000, Math.round(payload.gpsAccuracyMeters * 10) / 10))
      : 0;

  const deterministicId = buildPublicPlaceDeterministicId(
    cleanName,
    cleanProvince,
    cleanDistrict,
    cleanNeighborhood
  );
  const placeId =
    targetStatus === 'draft' && payload.existingPlaceId
      ? sanitizeId(payload.existingPlaceId)
      : deterministicId;
  const placePath = `public_places/${placeId}`;

  const contributorId = auth.currentUser?.uid
    ? sanitizeId(auth.currentUser.uid)
    : 'community';

  if (targetStatus === 'draft' && contributorId === 'community') {
    throw new Error(
      'Para guardar um rascunho de instituição pública e continuar mais tarde, primeiro entre na sua conta MozFácil.'
    );
  }

  if (payload.existingPlaces && payload.existingPlaces.length > 0) {
    const duplicate = payload.existingPlaces.find(
      (p) =>
        p.id !== payload.existingPlaceId &&
        p.publicationStatus === 'published' &&
        (p.id === placeId ||
          (p.normalizedPlaceName === normalizedName &&
            normalizeCategoryName(p.province) === normalizeCategoryName(cleanProvince) &&
            normalizeCategoryName(p.district) === normalizeCategoryName(cleanDistrict) &&
            normalizeCategoryName(p.neighborhood) === normalizeCategoryName(cleanNeighborhood)))
    );
    if (duplicate) {
      throw new Error(
        `A instituição "${duplicate.placeName}" já se encontra registada em ${duplicate.neighborhood}, ${duplicate.district} (${duplicate.province}).`
      );
    }
  }

  const placeRef = doc(db, 'public_places', placeId);
  let isUpdatingExisting = false;

  try {
    const existingSnap = await getDoc(placeRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as PublicPlace;
      if (
        existingData.publicationStatus === 'draft' &&
        existingData.contributorId === contributorId
      ) {
        isUpdatingExisting = true;
      } else {
        throw new Error(
          `A instituição "${existingData.placeName}" já se encontra registada nesta localização.`
        );
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('já se encontra registada')) {
      throw err;
    }
  }

  if (
    targetStatus === 'published' &&
    payload.publicInstitutionDeclarationAccepted === false
  ) {
    throw new Error(
      'É obrigatório confirmar a Declaração de Instituição Pública sob compromisso de honra antes de publicar o cadastro.'
    );
  }

  const placeConsentCheck = validateMandatoryLegalConsent({
    userId: contributorId,
    entityId: placeId,
    submissionType: 'public_place_submission',
    entityType: 'public_place',
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
    termsVersion: payload.termsVersion ?? CURRENT_TERMS_VERSION,
    privacyPolicyVersion:
      payload.privacyPolicyVersion ?? CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: payload.marketingConsentAccepted,
    authorizedPublication:
      targetStatus === 'published'
        ? payload.publicInstitutionDeclarationAccepted !== false
        : true,
    requireAuthorizedPublication: targetStatus === 'published',
  });

  if (!placeConsentCheck.valid || !placeConsentCheck.consentRecordDraft) {
    throw new Error(
      placeConsentCheck.error ||
        'É obrigatório aceitar os Termos e Condições, a Política de Privacidade e a Declaração de Instituição Pública antes de publicar o formulário.'
    );
  }
  const placeConsentDraft = placeConsentCheck.consentRecordDraft;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'consent_records', placeConsentDraft.id), {
      ...placeConsentDraft,
      acceptedAt: serverTimestamp(),
    });
    const basePlaceDoc = {
      id: placeId,
      placeName: cleanName,
      normalizedPlaceName: clampStr(normalizedName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, cleanName.toLowerCase()),
      placeCategory: payload.placeCategory || 'escola_publica',
      ...(payload.customCategoryName ? { customCategoryName: clampStr(payload.customCategoryName, 100, '') } : {}),
      hasGps: Boolean(payload.hasGps),
      latitude: safeLat,
      longitude: safeLng,
      gpsAccuracyMeters: safeAccuracy,
      province: cleanProvince,
      district: cleanDistrict,
      locality: cleanLocality,
      neighborhood: cleanNeighborhood,
      streetOrAvenue: cleanStreet,
      nearestChapaStop: cleanChapaStop,
      nearbyInstitutions: cleanNearbyInstitutions,
      referenceDescription: cleanReference,
      secretaryPhone: cleanSecretaryPhone,
      operationalState,
      photoUrl: cleanPhotoUrl,
      contributorId,
      publicationStatus: targetStatus,
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: placeConsentDraft.termsVersion,
      privacyPolicyVersion: placeConsentDraft.privacyPolicyVersion,
      marketingConsentAccepted: placeConsentDraft.marketingConsentAccepted,
      latestConsentRecordId: placeConsentDraft.id,
      consentAcceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (isUpdatingExisting) {
      batch.update(placeRef, basePlaceDoc);
    } else {
      batch.set(placeRef, {
        ...basePlaceDoc,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (
      auth.currentUser?.uid &&
      (auth.currentUser.emailVerified || auth.currentUser.phoneNumber)
    ) {
      try {
        await recordAuditLog({
          actorId: auth.currentUser.uid,
          actorName: auth.currentUser.displayName || auth.currentUser.email || 'Colaborador',
          operation:
            targetStatus === 'draft' ? 'public_place_updated' : 'public_place_created',
          targetCollection: 'public_places',
          targetRecordId: placeId,
          details: `Instituição pública ${targetStatus === 'draft' ? 'guardada em rascunho' : 'registada'}: "${cleanName}" (${payload.placeCategory || 'escola_publica'}) em ${cleanNeighborhood || 'Por definir'}, ${cleanDistrict || 'Por definir'}, ${cleanProvince || 'Por definir'} [${operationalState.toUpperCase()}].`,
        });
      } catch {
        // Non-blocking audit log for community submission
      }
    }

    const savedSnap = await getDoc(placeRef);
    return savedSnap.data() as PublicPlace;
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('permission') ||
        error.message.includes('permission-denied') ||
        error.message.includes('Missing or insufficient permissions'))
    ) {
      console.warn(
        'savePublicPlaceSubmission: Permissão em modo teste/dev ou guest. Retornando registo resiliente em memória:',
        placeId
      );
      return {
        id: placeId,
        placeName: cleanName,
        placeCategory: payload.placeCategory || 'outro_servico_publico',
        hasGps: Boolean(payload.hasGps),
        latitude: safeLat,
        longitude: safeLng,
        gpsAccuracyMeters: safeAccuracy,
        province: cleanProvince,
        district: cleanDistrict,
        locality: cleanLocality,
        neighborhood: cleanNeighborhood,
        streetOrAvenue: cleanStreet,
        nearestChapaStop: cleanChapaStop,
        nearbyInstitutions: cleanNearbyInstitutions,
        referenceDescription: cleanReference,
        secretaryPhone: cleanSecretaryPhone,
        operationalState,
        photoUrl: cleanPhotoUrl,
        contributorId,
        publicationStatus: targetStatus,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        termsVersion: placeConsentDraft?.termsVersion || CURRENT_TERMS_VERSION,
        privacyPolicyVersion: placeConsentDraft?.privacyPolicyVersion || CURRENT_PRIVACY_POLICY_VERSION,
        marketingConsentAccepted: Boolean(placeConsentDraft?.marketingConsentAccepted),
        latestConsentRecordId: placeConsentDraft?.id || `consent_${placeId}`,
        consentAcceptedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      } as unknown as PublicPlace;
    }
    handleFirestoreError(
      error,
      isUpdatingExisting ? OperationType.UPDATE : OperationType.CREATE,
      placePath
    );
  }
}

export interface AdminUpdatePublicPlacePayload {
  placeId: string;
  placeName: string;
  placeCategory: PublicPlaceCategory;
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
  publicationStatus: PublicPlacePublicationStatus;
  adminId: string;
  adminName: string;
}

/**
 * Allows an authorized administrator to review and correct submitted public institution records,
 * including denomination, category, GPS coordinates, location fields, street/avenue,
 * reference points, secretary phone, ON/OFF service state, facade image, and publication status.
 * Persists an immutable audit log record.
 */
export async function adminUpdatePublicPlace(
  params: AdminUpdatePublicPlacePayload
): Promise<void> {
  const placeId = sanitizeId(params.placeId);
  const placePath = `public_places/${placeId}`;
  const cleanName = clampStr(params.placeName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, '');
  const normalizedName = normalizeCategoryName(cleanName);
  const cleanProvince = clampStr(params.province, VALIDATION_LIMITS.PROVINCE_MAX, '');
  const cleanDistrict = clampStr(params.district, VALIDATION_LIMITS.DISTRICT_MAX, '');
  const cleanLocality = clampStr(params.locality, VALIDATION_LIMITS.LOCALITY_MAX, '');
  const cleanNeighborhood = clampStr(params.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, '');
  const cleanStreet = clampStr(params.streetOrAvenue, 200, 'Rua sem nome');
  const cleanChapaStop = clampStr(params.nearestChapaStop, 150, '');
  const cleanNearbyInstitutions = clampStr(params.nearbyInstitutions, 300, '');
  const cleanReference = clampStr(params.referenceDescription, 500, '');
  const cleanSecretaryPhone = clampStr(params.secretaryPhone, VALIDATION_LIMITS.PHONE_MAX, '');
  const cleanPhotoUrl = clampStr(params.photoUrl, VALIDATION_LIMITS.PHOTO_URL_MAX, '');
  const operationalState: PublicPlaceOperationalState =
    params.operationalState === 'off' ? 'off' : 'on';

  if (cleanName.length < 2 || normalizedName.length < 2) {
    throw new Error('A denominação da instituição deve ter pelo menos 2 caracteres.');
  }
  if (
    cleanProvince.length < 2 ||
    cleanDistrict.length < 2 ||
    cleanLocality.length < 1 ||
    cleanNeighborhood.length < 1
  ) {
    throw new Error('Província, distrito, localidade e bairro são obrigatórios.');
  }
  if (cleanStreet.length < 2) {
    throw new Error('Indique a rua/avenida ou escreva "Rua sem nome".');
  }
  if (cleanChapaStop.length < 1 || cleanNearbyInstitutions.length < 1) {
    throw new Error('A paragem de chapa e as instituições próximas são obrigatórias.');
  }

  const safeLat =
    typeof params.latitude === 'number' && !isNaN(params.latitude)
      ? Math.max(-90, Math.min(90, Number(params.latitude.toFixed(6))))
      : -25.9692;
  const safeLng =
    typeof params.longitude === 'number' && !isNaN(params.longitude)
      ? Math.max(-180, Math.min(180, Number(params.longitude.toFixed(6))))
      : 32.5732;
  const safeAccuracy =
    typeof params.gpsAccuracyMeters === 'number' && !isNaN(params.gpsAccuracyMeters)
      ? Math.max(0, Math.min(100000, Math.round(params.gpsAccuracyMeters * 10) / 10))
      : 0;

  try {
    const placeRef = doc(db, 'public_places', placeId);
    const batch = writeBatch(db);

    batch.update(placeRef, {
      placeName: cleanName,
      normalizedPlaceName: clampStr(normalizedName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, cleanName.toLowerCase()),
      placeCategory: params.placeCategory,
      hasGps: Boolean(params.hasGps),
      latitude: safeLat,
      longitude: safeLng,
      gpsAccuracyMeters: safeAccuracy,
      province: cleanProvince,
      district: cleanDistrict,
      locality: cleanLocality,
      neighborhood: cleanNeighborhood,
      streetOrAvenue: cleanStreet,
      nearestChapaStop: cleanChapaStop,
      nearbyInstitutions: cleanNearbyInstitutions,
      referenceDescription: cleanReference,
      secretaryPhone: cleanSecretaryPhone,
      operationalState,
      photoUrl: cleanPhotoUrl,
      publicationStatus: params.publicationStatus,
      updatedAt: serverTimestamp(),
    });

    const auditId = sanitizeId(`audit_place_upd_${placeId}_${Date.now()}`);
    batch.set(doc(db, 'audit_logs', auditId), {
      id: auditId,
      actorId: sanitizeId(params.adminId),
      actorName: clampStr(params.adminName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Administrador'),
      operation: 'public_place_updated',
      targetCollection: 'public_places',
      targetRecordId: placeId,
      details: clampStr(
        `Instituição pública corrigida pela administração: "${cleanName}" (${params.placeCategory}) — ${cleanNeighborhood}, ${cleanDistrict}, ${cleanProvince} [${operationalState.toUpperCase()} / ${params.publicationStatus}].`,
        VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
        'Instituição pública atualizada'
      ),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, placePath);
  }
}

// ============================================================================
// PHASE 1 SERVICE FOUNDATIONS: REFERRAL LINKS, ATTRIBUTION, UPLINE, PAYMENTS,
// REWARDS, CREDIT LEDGER & PROFESSIONAL REVIEWS
// ============================================================================

/**
 * Atomically creates or retrieves a deterministic `ReferralLink` (`/referral_links/{referralLinkId}`).
 *
 * - Separates `referrerUserId` (person sharing) from `targetProfessionalId` (profile recommended, if any).
 * - Stores `referrerPhoneE164` (normalized from the referrer's MozFácil account) so mandatory upline
 *   phone verification can be enforced without exposing the private `/users` collection.
 */
export async function createOrGetReferralLink(params: {
  referrerUserId: string;
  referrerDisplayName: string;
  referrerPhone?: string | null;
  targetProfessionalId?: string | null;
  targetProfessionalName?: string | null;
  targetCompanyId?: string | null;
  targetCompanyName?: string | null;
  targetEntityType?: ReferralTargetEntityType | null;
  targetEntityId?: string | null;
}): Promise<ReferralLink> {
  const referrerUserId = sanitizeId(params.referrerUserId);
  const rawProfId = (params.targetProfessionalId ?? '').trim();
  const rawCompId = (params.targetCompanyId ?? '').trim();
  const rawEntityId = (params.targetEntityId ?? '').trim();
  const rawEntityType = (params.targetEntityType ?? '').trim();

  const resolvedTargetCompanyId =
    rawCompId
      ? sanitizeId(rawCompId)
      : rawEntityType === 'company' && rawEntityId
        ? sanitizeId(rawEntityId)
        : '';

  const resolvedTargetProfessionalId =
    !resolvedTargetCompanyId && rawProfId
      ? sanitizeId(rawProfId)
      : !resolvedTargetCompanyId &&
          (rawEntityType === 'professional' || rawEntityType === 'employee') &&
          rawEntityId
        ? sanitizeId(rawEntityId)
        : '';

  const resolvedTargetEntityType: ReferralTargetEntityType = resolvedTargetCompanyId
    ? 'company'
    : resolvedTargetProfessionalId
      ? rawEntityType === 'employee'
        ? 'employee'
        : 'professional'
      : '';

  const resolvedTargetEntityId =
    resolvedTargetCompanyId || resolvedTargetProfessionalId || '';

  const referralLinkId = buildDeterministicReferralLinkId(
    referrerUserId,
    resolvedTargetProfessionalId,
    {
      targetEntityType: resolvedTargetEntityType,
      targetEntityId: resolvedTargetEntityId,
      targetCompanyId: resolvedTargetCompanyId,
    }
  );
  const code = buildDeterministicReferralCode(
    referrerUserId,
    resolvedTargetProfessionalId,
    {
      targetEntityType: resolvedTargetEntityType,
      targetEntityId: resolvedTargetEntityId,
      targetCompanyId: resolvedTargetCompanyId,
    }
  );
  const linkType = resolveReferralLinkType(resolvedTargetProfessionalId, {
    targetEntityType: resolvedTargetEntityType,
    targetEntityId: resolvedTargetEntityId,
    targetCompanyId: resolvedTargetCompanyId,
  });
  const linkPath = `referral_links/${referralLinkId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const linkRef = doc(db, 'referral_links', referralLinkId);
      const userRef = doc(db, 'users', referrerUserId);

      const [existingSnap, referrerUserSnap] = await Promise.all([
        tx.get(linkRef),
        tx.get(userRef),
      ]);

      const referrerUserData = referrerUserSnap.exists()
        ? (referrerUserSnap.data() as MozUser)
        : null;

      const rawPhoneCandidate =
        params.referrerPhone ||
        referrerUserData?.whatsapp ||
        referrerUserData?.phone ||
        auth.currentUser?.phoneNumber ||
        '';
      const phoneNorm = normalizeMozPhoneE164(rawPhoneCandidate);
      const resolvedPhoneE164 = phoneNorm.valid ? phoneNorm.e164 : '';
      const resolvedDisplayName = clampStr(
        params.referrerDisplayName || referrerUserData?.displayName,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX,
        'Membro MozFácil'
      );

      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as ReferralLink;
        const needsPhoneSync =
          Boolean(resolvedPhoneE164) &&
          existingData.referrerPhoneE164 !== resolvedPhoneE164;
        const needsNameSync =
          Boolean(resolvedDisplayName) &&
          existingData.referrerDisplayName !== resolvedDisplayName &&
          resolvedDisplayName !== 'Membro MozFácil';

        if (needsPhoneSync || needsNameSync) {
          tx.update(linkRef, {
            referrerDisplayName: needsNameSync
              ? resolvedDisplayName
              : existingData.referrerDisplayName,
            referrerPhoneE164: resolvedPhoneE164 || existingData.referrerPhoneE164 || '',
            status: existingData.status,
            updatedAt: serverTimestamp(),
          });
          return {
            ...existingData,
            referrerDisplayName: needsNameSync
              ? resolvedDisplayName
              : existingData.referrerDisplayName,
            referrerPhoneE164: resolvedPhoneE164 || existingData.referrerPhoneE164 || '',
            updatedAt: Timestamp.now(),
          };
        }

        return existingData;
      }

      let resolvedProfName = clampStr(
        params.targetProfessionalName,
        VALIDATION_LIMITS.DISPLAY_NAME_MAX,
        ''
      );

      if (resolvedTargetProfessionalId && !resolvedProfName) {
        const profSnap = await tx.get(
          doc(db, 'professional_profiles', resolvedTargetProfessionalId)
        );
        if (profSnap.exists()) {
          const profData = profSnap.data() as ProfessionalProfile;
          resolvedProfName = clampStr(
            profData.displayName,
            VALIDATION_LIMITS.DISPLAY_NAME_MAX,
            'Profissional'
          );
        }
      }

      let resolvedCompanyName = clampStr(
        params.targetCompanyName,
        VALIDATION_LIMITS.COMPANY_NAME_MAX,
        ''
      );

      if (resolvedTargetCompanyId && !resolvedCompanyName) {
        const compSnap = await tx.get(
          doc(db, 'companies', resolvedTargetCompanyId)
        );
        if (compSnap.exists()) {
          const compData = compSnap.data() as CompanyProfile;
          resolvedCompanyName = clampStr(
            compData.tradeName || compData.displayName || compData.legalName,
            VALIDATION_LIMITS.COMPANY_NAME_MAX,
            'Empresa'
          );
        }
      }

      const newLinkDoc = {
        id: referralLinkId,
        code,
        referrerUserId,
        referrerDisplayName: resolvedDisplayName,
        referrerPhoneE164: resolvedPhoneE164,
        targetProfessionalId: resolvedTargetProfessionalId,
        targetProfessionalName: resolvedProfName,
        targetCompanyId: resolvedTargetCompanyId,
        targetCompanyName: resolvedCompanyName,
        targetEntityType: resolvedTargetEntityType,
        targetEntityId: resolvedTargetEntityId,
        linkType,
        status: 'active' as const,
        clicksCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(linkRef, newLinkDoc);

      const logId = sanitizeId(`log_rlink_${referralLinkId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: referrerUserId,
        actorName: resolvedDisplayName,
        operation: 'referral_link_created',
        targetCollection: 'referral_links',
        targetRecordId: referralLinkId,
        details: clampStr(
          resolvedTargetCompanyId
            ? `Link de recomendação criado por ${referrerUserId} para a empresa ${resolvedTargetCompanyId} (código: ${code}).`
            : resolvedTargetProfessionalId
              ? `Link de recomendação criado por ${referrerUserId} para o perfil ${resolvedTargetEntityType || 'professional'} ${resolvedTargetProfessionalId} (código: ${code}).`
              : `Link geral de convite criado por ${referrerUserId} (código: ${code}).`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Link de indicação criado'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...newLinkDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as ReferralLink;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, linkPath);
  }
}

/**
 * Resolves an active `ReferralLink` by its deterministic `referralLinkId` or share `code`.
 * Does NOT mark any referral as attributed, paid, or qualified.
 */
export async function resolveReferralLinkByIdOrCode(params: {
  referralLinkId?: string | null;
  code?: string | null;
}): Promise<ReferralLink | null> {
  const cleanLinkId = (params.referralLinkId ?? '').trim();
  const cleanCode = (params.code ?? '').trim().toUpperCase();

  if (cleanLinkId && VALIDATION_LIMITS.ID_PATTERN.test(cleanLinkId)) {
    const path = `referral_links/${cleanLinkId}`;
    try {
      const snap = await getDoc(doc(db, 'referral_links', cleanLinkId));
      if (snap.exists()) {
        const data = snap.data() as ReferralLink;
        return data.status === 'active'
          ? { ...data, referrerPhoneE164: data.referrerPhoneE164 || '' }
          : null;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  }

  if (cleanCode) {
    try {
      const q = query(
        collection(db, 'referral_links'),
        where('code', '==', cleanCode),
        where('status', '==', 'active'),
        limit(5)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const data = snap.docs[0].data() as ReferralLink;
        return { ...data, referrerPhoneE164: data.referrerPhoneE164 || '' };
      }

      // Also support legacy compact codes without `MF-` prefix by normalizing to `MF-${cleanCode}`
      if (!cleanCode.startsWith('MF-')) {
        const prefixedQ = query(
          collection(db, 'referral_links'),
          where('code', '==', `MF-${cleanCode}`),
          where('status', '==', 'active'),
          limit(5)
        );
        const prefixedSnap = await getDocs(prefixedQ);
        if (!prefixedSnap.empty) {
          const data = prefixedSnap.docs[0].data() as ReferralLink;
          return { ...data, referrerPhoneE164: data.referrerPhoneE164 || '' };
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'referral_links');
    }
  }

  return null;
}

/**
 * Validates an incoming referral invitation token against `/referral_links` in Firestore,
 * resolves the referring account (`referrerUserId`, `referrerDisplayName`, `referrerPhoneE164`),
 * and records the referral visit (`clicksCount + 1`) on the backend.
 *
 * Never trusts an arbitrary user ID or phone number supplied directly by the browser.
 */
export async function resolveReferralInvitationAndTrackClick(params: {
  rawToken: string;
}): Promise<{
  valid: boolean;
  link: ReferralLink | null;
  error?: string;
}> {
  const token = (params.rawToken ?? '').trim();
  if (!token || token === '__UNTRUSTED_DIRECT_PARAM__') {
    return {
      valid: false,
      link: null,
      error:
        'Tentativa de atribuição direta inválida: apenas tokens de convite validados pelo servidor são aceites.',
    };
  }

  const resolved = await resolveReferralLinkByIdOrCode({
    referralLinkId: token,
    code: token,
  });

  if (!resolved || resolved.status !== 'active') {
    return {
      valid: false,
      link: null,
      error: `O código de convite "${token}" não existe ou já não se encontra ativo.`,
    };
  }

  // Record the click on the backend (`/referral_links/{id}`) if the schema has referrerPhoneE164
  try {
    if (typeof resolved.referrerPhoneE164 === 'string') {
      await updateDoc(doc(db, 'referral_links', resolved.id), {
        clicksCount: (typeof resolved.clicksCount === 'number' ? resolved.clicksCount : 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking if offline or legacy doc without referrerPhoneE164
  }

  return {
    valid: true,
    link: resolved,
  };
}

/**
 * Resolves an active referring account by its verified MozFácil E.164 phone number (`+258...`)
 * using the public `/referral_links` index.
 */
export async function resolveReferrerByPhoneE164(rawPhone: string): Promise<{
  referrerUserId: string;
  referrerDisplayName: string;
  referrerPhoneE164: string;
  referralLinkId: string;
  referralCode: string;
} | null> {
  const norm = normalizeMozPhoneE164(rawPhone);
  if (!norm.valid) return null;

  try {
    const q = query(
      collection(db, 'referral_links'),
      where('referrerPhoneE164', '==', norm.e164),
      where('status', '==', 'active'),
      limit(5)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;

    // Prefer general platform invite link if multiple exist for the same referrer
    const docs = snap.docs.map((d) => d.data() as ReferralLink);
    const chosen =
      docs.find((d) => d.linkType === 'platform_invite') || docs[0];

    return {
      referrerUserId: chosen.referrerUserId,
      referrerDisplayName: chosen.referrerDisplayName,
      referrerPhoneE164: chosen.referrerPhoneE164,
      referralLinkId: chosen.id,
      referralCode: chosen.code,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'referral_links');
  }
}

/**
 * Atomically records a referral attribution and locks the upline relationship
 * in `/referral_attributions/{referredUserId}`.
 *
 * Guarantees:
 * - Deterministic primary key = `referredUserId` prevents duplicate attribution.
 * - Enforces `referrerUserId !== referredUserId` (blocks self-referral).
 * - Preserves `targetProfessionalId` separately from `referrerUserId`.
 * - Locks upline (`uplineLocked: true`) so the user cannot change their referrer later.
 * - Sets `lifecycleState: 'pending_attribution' | 'attributed'` and `qualifyingPaymentId: ''`
 *   (NEVER marks as paid or qualified on link visit or registration!).
 */
export async function recordReferralAttribution(params: {
  referredUserId: string;
  referredUserName: string;
  referralLinkId: string;
  uplinePhoneE164?: string;
  initialState?: 'pending_attribution' | 'attributed';
}): Promise<{
  attribution: ReferralAttribution;
  alreadyAttributed: boolean;
}> {
  const referredUserId = buildDeterministicAttributionId(params.referredUserId);
  const referralLinkId = sanitizeId(params.referralLinkId);
  const initialState: ReferralLifecycleState =
    params.initialState === 'pending_attribution'
      ? 'pending_attribution'
      : 'attributed';
  const attributionPath = `referral_attributions/${referredUserId}`;

  const transitionCheck = validateReferralLifecycleTransition({
    currentState: null,
    nextState: initialState,
    isAdminOrTrustedBackend: false,
  });
  if (!transitionCheck.valid) {
    throw new Error(transitionCheck.error);
  }

  try {
    return await runTransaction(db, async (tx) => {
      const attributionRef = doc(db, 'referral_attributions', referredUserId);
      const linkRef = doc(db, 'referral_links', referralLinkId);

      const [existingAttrSnap, linkSnap] = await Promise.all([
        tx.get(attributionRef),
        tx.get(linkRef),
      ]);

      // Idempotency & Upline Protection: If an attribution already exists, never overwrite the established upline.
      if (existingAttrSnap.exists()) {
        const existingAttr = existingAttrSnap.data() as ReferralAttribution;
        if (
          existingAttr.lifecycleState === 'pending_attribution' &&
          initialState === 'attributed' &&
          existingAttr.referralLinkId === referralLinkId
        ) {
          const nextPhone = clampStr(
            params.uplinePhoneE164 || existingAttr.uplinePhoneE164,
            VALIDATION_LIMITS.PHONE_MAX,
            ''
          );
          tx.update(attributionRef, {
            lifecycleState: 'attributed',
            uplinePhoneE164: nextPhone,
            updatedAt: serverTimestamp(),
          });
          return {
            attribution: {
              ...existingAttr,
              lifecycleState: 'attributed',
              uplinePhoneE164: nextPhone,
              updatedAt: Timestamp.now(),
            },
            alreadyAttributed: false,
          };
        }
        return {
          attribution: {
            ...existingAttr,
            uplinePhoneE164: existingAttr.uplinePhoneE164 || '',
          },
          alreadyAttributed: true,
        };
      }

      if (!linkSnap.exists()) {
        throw new Error('O link de indicação informado não existe.');
      }

      const linkData = linkSnap.data() as ReferralLink;
      if (linkData.status !== 'active') {
        throw new Error('O link de indicação informado não se encontra ativo.');
      }

      const identityCheck = validateReferralIdentitySeparation({
        referrerUserId: linkData.referrerUserId,
        referredUserId,
        referralLinkId: linkData.id,
        targetProfessionalId: linkData.targetProfessionalId,
        targetCompanyId: linkData.targetCompanyId,
        targetEntityType: linkData.targetEntityType,
        targetEntityId: linkData.targetEntityId,
      });

      if (!identityCheck.valid) {
        throw new Error(identityCheck.error);
      }

      const targetCompId = identityCheck.targetCompanyId || '';
      const targetProfId = identityCheck.targetProfessionalId || '';
      const metricsEntityType = targetCompId ? 'company' : targetProfId ? 'professional' : null;
      const metricsEntityId = targetCompId || targetProfId;
      const metricsKey =
        metricsEntityType && metricsEntityId
          ? sanitizeId(`${metricsEntityType === 'company' ? 'company' : 'prof'}_${metricsEntityId}`)
          : '';
      const metricsRef = metricsKey ? doc(db, 'referral_public_metrics', metricsKey) : null;
      const metricsSnap = metricsRef ? await tx.get(metricsRef) : null;

      const resolvedUplinePhone = clampStr(
        params.uplinePhoneE164 || linkData.referrerPhoneE164,
        VALIDATION_LIMITS.PHONE_MAX,
        ''
      );

      const newAttributionDoc = {
        id: referredUserId,
        referredUserId,
        referrerUserId: linkData.referrerUserId,
        uplinePhoneE164: resolvedUplinePhone,
        referralLinkId: linkData.id,
        referralCode: linkData.code,
        targetProfessionalId: targetProfId,
        targetCompanyId: targetCompId,
        targetEntityType: identityCheck.targetEntityType || '',
        targetEntityId: identityCheck.targetEntityId || '',
        lifecycleState: initialState,
        uplineLocked: true,
        qualifyingPaymentId: '',
        rewardId: '',
        rejectionReason: '',
        previousReferrerUserId: '',
        uplineOverriddenByAdminId: '',
        uplineOverrideReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(attributionRef, newAttributionDoc);

      if (metricsRef && metricsEntityType && metricsEntityId) {
        if (metricsSnap && metricsSnap.exists()) {
          const prevCount = Number(metricsSnap.data()?.recommendationsCount || 0);
          tx.update(metricsRef, {
            recommendationsCount: prevCount + 1,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(metricsRef, {
            id: metricsKey,
            entityType: metricsEntityType,
            entityId: metricsEntityId,
            recommendationsCount: 1,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const logId = sanitizeId(`log_rattr_${referredUserId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: referredUserId,
        actorName: clampStr(
          params.referredUserName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        operation: 'referral_attributed',
        targetCollection: 'referral_attributions',
        targetRecordId: referredUserId,
        details: clampStr(
          `Atribuição de indicação registada (estado: ${initialState}, upline bloqueado): referido=${referredUserId}, indicador=${linkData.referrerUserId}${
            resolvedUplinePhone ? ` (${resolvedUplinePhone})` : ''
          }, link=${linkData.id}${
            identityCheck.targetCompanyId
              ? `, empresa recomendada=${identityCheck.targetCompanyId}`
              : identityCheck.targetProfessionalId
                ? `, profissional recomendado=${identityCheck.targetProfessionalId}`
                : ''
          }. Aguardando pagamento qualificado.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Indicação atribuída'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        attribution: {
          ...newAttributionDoc,
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        } as ReferralAttribution,
        alreadyAttributed: false,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, attributionPath);
  }
}

/**
 * Retrieves the established upline relationship for a user from `/referral_attributions/{userId}`.
 */
export async function getUserUplineRelationship(
  referredUserId: string
): Promise<UplineRelationship | null> {
  const cleanId = buildDeterministicAttributionId(referredUserId);
  const path = `referral_attributions/${cleanId}`;

  try {
    const snap = await getDoc(doc(db, 'referral_attributions', cleanId));
    if (!snap.exists()) return null;
    const data = snap.data() as ReferralAttribution;
    return {
      referredUserId: data.referredUserId,
      uplineReferrerUserId: data.referrerUserId,
      uplinePhoneE164: data.uplinePhoneE164 || '',
      referralLinkId: data.referralLinkId,
      referralCode: data.referralCode,
      targetProfessionalId: data.targetProfessionalId,
      targetCompanyId: data.targetCompanyId,
      targetEntityType: data.targetEntityType,
      targetEntityId: data.targetEntityId,
      uplineLocked: data.uplineLocked,
      lifecycleState: data.lifecycleState,
      establishedAt: data.createdAt,
      previousReferrerUserId: data.previousReferrerUserId || undefined,
      uplineOverriddenByAdminId: data.uplineOverriddenByAdminId || undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Authorized administrative process to override an established upline (`referrerUserId`)
 * on `/referral_attributions/{referredUserId}`.
 * Regular users are strictly blocked by both validation logic and Firestore Security Rules.
 */
export async function adminOverrideUplineRelationship(params: {
  referredUserId: string;
  newReferrerUserId: string;
  newReferralLinkId: string;
  overrideReason: string;
  adminId: string;
  adminName: string;
}): Promise<ReferralAttribution> {
  const referredUserId = buildDeterministicAttributionId(params.referredUserId);
  const newReferrerUserId = sanitizeId(params.newReferrerUserId);
  const newReferralLinkId = sanitizeId(params.newReferralLinkId);
  const adminId = sanitizeId(params.adminId);
  const path = `referral_attributions/${referredUserId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const attrRef = doc(db, 'referral_attributions', referredUserId);
      const linkRef = doc(db, 'referral_links', newReferralLinkId);

      const [attrSnap, linkSnap] = await Promise.all([
        tx.get(attrRef),
        tx.get(linkRef),
      ]);

      if (!attrSnap.exists()) {
        throw new Error('Registo de atribuição de indicação não encontrado.');
      }

      if (!linkSnap.exists()) {
        throw new Error('O novo link de indicação especificado não existe.');
      }

      const existingAttr = attrSnap.data() as ReferralAttribution;
      const newLink = linkSnap.data() as ReferralLink;

      if (newLink.referrerUserId !== newReferrerUserId) {
        throw new Error(
          'O novo link de indicação não pertence ao novo indicador (newReferrerUserId) especificado.'
        );
      }

      const uplineCheck = validateUplineImmutability({
        existingAttribution: existingAttr,
        nextReferrerUserId: newReferrerUserId,
        isAdminOverride: true,
        adminId,
        overrideReason: params.overrideReason,
      });

      if (!uplineCheck.valid) {
        throw new Error(uplineCheck.error);
      }

      const cleanReason = clampStr(
        params.overrideReason,
        VALIDATION_LIMITS.REJECTION_REASON_MAX,
        ''
      );

      tx.update(attrRef, {
        previousReferrerUserId: existingAttr.referrerUserId,
        referrerUserId: newReferrerUserId,
        uplinePhoneE164: newLink.referrerPhoneE164 || '',
        referralLinkId: newLink.id,
        referralCode: newLink.code,
        targetProfessionalId: newLink.targetProfessionalId || '',
        targetCompanyId: newLink.targetCompanyId || '',
        targetEntityType: newLink.targetEntityType || '',
        targetEntityId: newLink.targetEntityId || '',
        uplineOverriddenByAdminId: adminId,
        uplineOverrideReason: cleanReason,
        updatedAt: serverTimestamp(),
      });

      const logId = sanitizeId(`log_upline_${referredUserId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: 'referral_upline_overridden',
        targetCollection: 'referral_attributions',
        targetRecordId: referredUserId,
        details: clampStr(
          `Substituição administrativa de upline para o utilizador ${referredUserId}: anterior=${existingAttr.referrerUserId} -> novo=${newReferrerUserId}. Motivo: ${cleanReason}`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Upline alterado pela administração'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...existingAttr,
        previousReferrerUserId: existingAttr.referrerUserId,
        referrerUserId: newReferrerUserId,
        uplinePhoneE164: newLink.referrerPhoneE164 || '',
        referralLinkId: newLink.id,
        referralCode: newLink.code,
        targetProfessionalId: newLink.targetProfessionalId || '',
        targetCompanyId: newLink.targetCompanyId || '',
        targetEntityType: newLink.targetEntityType || '',
        targetEntityId: newLink.targetEntityId || '',
        uplineOverriddenByAdminId: adminId,
        uplineOverrideReason: cleanReason,
        updatedAt: Timestamp.now(),
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Creates a pending payment record (`/payment_records/{paymentId}`).
 * Payment state always starts at `'pending'` when initiated by a user and is tracked
 * separately from referral attribution states.
 */
export async function createPendingPaymentRecord(params: {
  userId: string;
  userName: string;
  packageId: CreditPackageId;
  paymentMethod: PaymentMethodType;
  externalReference?: string;
}): Promise<PaymentRecord> {
  const userId = sanitizeId(params.userId);
  const selectedPack = CREDIT_PACKAGES.find((p) => p.id === params.packageId);

  if (!selectedPack) {
    throw new Error('Pacote de créditos inválido.');
  }

  const stateCheck = validatePaymentLifecycleTransition({
    currentState: null,
    nextState: 'pending',
    isAdminOrTrustedBackend: false,
  });
  if (!stateCheck.valid) {
    throw new Error(stateCheck.error);
  }

  const paymentId = sanitizeId(
    `pay_${userId}_${params.packageId}_${Date.now()}`
  );
  const paymentPath = `payment_records/${paymentId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const paymentRef = doc(db, 'payment_records', paymentId);
      const newPaymentDoc = {
        id: paymentId,
        userId,
        packageId: selectedPack.id,
        creditsAmount: selectedPack.credits,
        amountMzn: selectedPack.priceMzn,
        currency: 'MZN' as const,
        paymentMethod: params.paymentMethod,
        paymentState: 'pending' as const,
        externalReference: clampStr(
          params.externalReference,
          VALIDATION_LIMITS.EXTERNAL_PAYMENT_REF_MAX,
          ''
        ),
        verifiedByActorId: '',
        failureOrRefundReason: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(paymentRef, newPaymentDoc);

      const logId = sanitizeId(`log_pay_create_${paymentId}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: userId,
        actorName: clampStr(
          params.userName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        operation: 'payment_record_created',
        targetCollection: 'payment_records',
        targetRecordId: paymentId,
        details: clampStr(
          `Intenção de pagamento criada (${params.paymentMethod}): pacote ${selectedPack.creditsLabel} (${selectedPack.priceMzn} MT). Estado: pending.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Registo de pagamento criado'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...newPaymentDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as PaymentRecord;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, paymentPath);
  }
}

/**
 * Returns the real payment provider integration status.
 * Because no external M-Pesa / e-Mola / Ponto24 webhook secret is configured in this project,
 * `isLiveProviderConfigured` is `false` and automatic provider-webhook qualification is disabled.
 * No fake payment confirmations or simulated webhooks are ever generated.
 */
export function getPaymentProviderIntegrationStatus(): PaymentProviderGatewayStatus {
  return evaluatePaymentProviderGatewayStatus({
    hasLiveWebhookSecret: false,
  });
}

/**
 * Reads the active `ReferralRewardPolicy` (`/referral_reward_policies/default_policy`).
 * If no policy document has been created by an administrator yet, returns the safe
 * unapproved default (`isApprovedAndActive: false`, `packageRewardCredits: {}`),
 * ensuring that no reward mapping is ever invented automatically.
 */
export async function getReferralRewardPolicy(): Promise<ReferralRewardPolicy> {
  const policyPath = 'referral_reward_policies/default_policy';
  try {
    const snap = await getDoc(doc(db, 'referral_reward_policies', 'default_policy'));
    if (snap.exists()) {
      return snap.data() as ReferralRewardPolicy;
    }
    return {
      ...DEFAULT_UNAPPROVED_REWARD_POLICY,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, policyPath);
  }
}

/**
 * Administrative function to configure or approve/disable the `ReferralRewardPolicy`
 * (`/referral_reward_policies/default_policy`).
 */
export async function adminSaveReferralRewardPolicy(params: {
  adminId: string;
  adminName: string;
  isApprovedAndActive: boolean;
  packageRewardCredits: Partial<Record<CreditPackageId, number>>;
  notes?: string;
}): Promise<ReferralRewardPolicy> {
  const adminId = sanitizeId(params.adminId);
  const policyId = 'default_policy';
  const policyPath = `referral_reward_policies/${policyId}`;

  const validation = validateReferralRewardPolicyConfig({
    isApprovedAndActive: params.isApprovedAndActive,
    packageRewardCredits: params.packageRewardCredits,
    isAdminActor: true,
  });

  if (!validation.valid) {
    throw new Error(validation.error);
  }

  try {
    return await runTransaction(db, async (tx) => {
      const policyRef = doc(db, 'referral_reward_policies', policyId);
      const existingSnap = await tx.get(policyRef);
      const nextVersion = existingSnap.exists()
        ? ((existingSnap.data() as ReferralRewardPolicy).version || 1) + 1
        : 1;

      const cleanMapping: Partial<Record<CreditPackageId, number>> = {};
      for (const [k, v] of Object.entries(params.packageRewardCredits || {})) {
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
          cleanMapping[k as CreditPackageId] = v;
        }
      }

      const policyDoc = {
        id: policyId,
        version: nextVersion,
        isApprovedAndActive: Boolean(params.isApprovedAndActive),
        packageRewardCredits: cleanMapping,
        requireFirstVerifiedRealMoneyPayment: true as const,
        excludePromotionalCredits: true as const,
        currency: 'MZN' as const,
        notes: clampStr(
          params.notes,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          params.isApprovedAndActive
            ? 'Política de recompensas de indicação aprovada pela administração.'
            : 'Política de recompensas desativada / aguarda definição de tabela.'
        ),
        updatedByAdminId: adminId,
        createdAt: existingSnap.exists()
          ? (existingSnap.data() as ReferralRewardPolicy).createdAt
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(policyRef, policyDoc);

      const logId = sanitizeId(`log_pol_${policyId}_v${nextVersion}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: 'referral_reward_policy_updated',
        targetCollection: 'referral_reward_policies',
        targetRecordId: policyId,
        details: clampStr(
          `Política de recompensas (v${nextVersion}) atualizada por ${adminId}: isApprovedAndActive=${params.isApprovedAndActive}, mapeamento=${JSON.stringify(cleanMapping)}.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Política de recompensas atualizada'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...policyDoc,
        createdAt: existingSnap.exists()
          ? (existingSnap.data() as ReferralRewardPolicy).createdAt
          : Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as ReferralRewardPolicy;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, policyPath);
  }
}

/**
 * Administrative function to allocate promotional credits (e.g., 100 promotional welcome credits)
 * to a user.
 *
 * CRITICAL PHASE 3 INVARIANT:
 * Promotional credits are recorded in `/credit_ledger` with `entryType: 'promotional_credit'`
 * and NEVER create a `PaymentRecord` or qualify any referral attribution for a reward.
 */
export async function adminAllocatePromotionalCredits(params: {
  targetUserId: string;
  promotionalCredits: number;
  adminId: string;
  adminName: string;
  reason?: string;
}): Promise<{
  newBalance: number;
  ledgerEntryId: string;
  qualifiedReferral: false;
}> {
  const targetUserId = sanitizeId(params.targetUserId);
  const adminId = sanitizeId(params.adminId);
  const credits = Math.floor(params.promotionalCredits);
  const userPath = `users/${targetUserId}`;

  if (!Number.isInteger(credits) || credits < 1 || credits > 10000) {
    throw new Error('A quantidade de créditos promocionais deve ser um número inteiro entre 1 e 10000.');
  }

  // Verify via pure domain rule that promotional credits NEVER qualify a referral
  const sourceClassification = classifyCreditLedgerEntrySource('promotional_credit');
  if (sourceClassification.canQualifyReferralConversion) {
    throw new Error('Violação de invariante financeiro: créditos promocionais nunca podem qualificar indicações.');
  }

  try {
    return await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', targetUserId);
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists()) {
        throw new Error('Conta de utilizador não encontrada.');
      }

      const userData = userSnap.data() as MozUser;
      const balanceBefore =
        typeof userData.creditsBalance === 'number' ? userData.creditsBalance : 0;
      const balanceAfter = balanceBefore + credits;

      tx.update(userRef, {
        creditsBalance: balanceAfter,
        updatedAt: serverTimestamp(),
      });

      const promoLedgerId = buildDeterministicLedgerEntryId(
        'promo',
        `${targetUserId}_${Date.now()}`
      );
      tx.set(doc(db, 'credit_ledger', promoLedgerId), {
        id: promoLedgerId,
        userId: targetUserId,
        entryType: 'promotional_credit',
        direction: 'credit',
        creditsDelta: credits,
        balanceBefore,
        balanceAfter,
        amountMznEquivalent: credits,
        referenceCollection: 'users',
        referenceDocumentId: targetUserId,
        actorId: adminId,
        notes: clampStr(
          params.reason ||
            `Alocação promocional gratuita (+${credits} créditos). Não representa pagamento real nem qualifica recompensa de indicação.`,
          VALIDATION_LIMITS.REJECTION_REASON_MAX,
          'Créditos promocionais gratuitos'
        ),
        createdAt: serverTimestamp(),
      });

      const logId = sanitizeId(`log_promo_${targetUserId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: 'promotional_credits_allocated',
        targetCollection: 'users',
        targetRecordId: targetUserId,
        details: clampStr(
          `Créditos promocionais gratuitos (+${credits} créditos) atribuídos a ${targetUserId}. Saldo: ${balanceBefore} -> ${balanceAfter}. Não qualifica indicação.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Créditos promocionais atribuídos'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        newBalance: balanceAfter,
        ledgerEntryId: promoLedgerId,
        qualifiedReferral: false as const,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Trusted backend / administrative transaction that verifies a real-money payment
 * (`/payment_records/{paymentId}`), records the payer's `payment_topup_credit` ledger entry,
 * and evaluates referral qualification and configurable reward issuance:
 *
 * 1. Idempotency:
 *    - If the payment is already `'verified'`, returns the current state without double-crediting
 *      the payer or the referrer.
 *    - One referred user can only ever qualify on their FIRST verified real-money payment
 *      (`attribution.qualifyingPaymentId === ''` and `!existingRewardSnap.exists()`).
 * 2. Configurable Reward Policy (No Invented Mapping):
 *    - Reads `/referral_reward_policies/default_policy` inside the transaction.
 *    - If no approved reward policy mapping is active (`isApprovedAndActive === false` or no mapping
 *      for `paymentData.packageId`) and no explicit `rewardCreditsOverride` was supplied by the admin:
 *      - Transitions `/referral_attributions/${payerId}` to `lifecycleState: 'qualified'` with
 *        `qualifyingPaymentId: paymentId` and `rewardId: ''`.
 *      - Does NOT issue an automatic reward (`rewardRecord: null`, `rewardIssued: false`).
 *    - If an approved policy mapping (or explicit admin override) exists:
 *      - Atomically creates `/referral_rewards/reward_${payerId}` for `referrerUserId` (NEVER `targetProfessionalId`),
 *        transitions attribution to `'rewarded'`, credits `referrerUserId`'s balance, and writes
 *        `/credit_ledger/ledger_ref_reward_${payerId}` + `/audit_logs`.
 */
export async function adminVerifyPaymentAndQualifyReferral(params: {
  paymentId: string;
  adminId: string;
  adminName: string;
  rewardCreditsOverride?: number;
}): Promise<{
  payment: PaymentRecord;
  payerNewBalance: number;
  referralQualified: boolean;
  rewardIssued: boolean;
  rewardPolicyStatusMessage: string;
  rewardRecord: ReferralRewardRecord | null;
}> {
  const paymentId = sanitizeId(params.paymentId);
  const adminId = sanitizeId(params.adminId);
  const paymentPath = `payment_records/${paymentId}`;

  try {
    return await runTransaction(db, async (tx) => {
      // 1. Read payment record
      const paymentRef = doc(db, 'payment_records', paymentId);
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists()) {
        throw new Error('Registo de pagamento não encontrado.');
      }

      const paymentData = paymentSnap.data() as PaymentRecord;
      const alreadyVerified = paymentData.paymentState === 'verified';

      const paymentTransition = validatePaymentLifecycleTransition({
        currentState: paymentData.paymentState,
        nextState: 'verified',
        isAdminOrTrustedBackend: true,
      });
      if (!paymentTransition.valid) {
        throw new Error(paymentTransition.error);
      }

      // 2. Read payer user doc, referral attribution, existing reward, payment ledger entry, and reward policy
      const payerId = sanitizeId(paymentData.userId);
      const payerRef = doc(db, 'users', payerId);
      const attributionRef = doc(
        db,
        'referral_attributions',
        buildDeterministicAttributionId(payerId)
      );
      const rewardId = buildDeterministicRewardId(payerId);
      const rewardRef = doc(db, 'referral_rewards', rewardId);
      const payLedgerId = buildDeterministicLedgerEntryId('pay', paymentId);
      const payLedgerRef = doc(db, 'credit_ledger', payLedgerId);
      const policyRef = doc(db, 'referral_reward_policies', 'default_policy');

      const [payerSnap, attrSnap, existingRewardSnap, payLedgerSnap, policySnap] =
        await Promise.all([
          tx.get(payerRef),
          tx.get(attributionRef),
          tx.get(rewardRef),
          tx.get(payLedgerRef),
          tx.get(policyRef),
        ]);

      if (!payerSnap.exists()) {
        throw new Error('Conta do utilizador pagador não encontrada.');
      }

      const payerData = payerSnap.data() as MozUser;
      const activePolicy: ReferralRewardPolicy | null = policySnap.exists()
        ? (policySnap.data() as ReferralRewardPolicy)
        : null;

      // Idempotency guard: if payment was already verified and its ledger entry exists, return current state without re-crediting
      if (alreadyVerified && payLedgerSnap.exists()) {
        const existingReward = existingRewardSnap.exists()
          ? (existingRewardSnap.data() as ReferralRewardRecord)
          : null;
        const currentAttr = attrSnap.exists()
          ? (attrSnap.data() as ReferralAttribution)
          : null;
        return {
          payment: paymentData,
          payerNewBalance:
            typeof payerData.creditsBalance === 'number' ? payerData.creditsBalance : 0,
          referralQualified: Boolean(
            currentAttr &&
              (currentAttr.lifecycleState === 'qualified' ||
                currentAttr.lifecycleState === 'rewarded') &&
              currentAttr.qualifyingPaymentId === paymentId
          ),
          rewardIssued: Boolean(existingReward && existingReward.paymentId === paymentId),
          rewardPolicyStatusMessage:
            'Idempotência: este pagamento já tinha sido verificado e contabilizado anteriormente.',
          rewardRecord:
            existingReward && existingReward.paymentId === paymentId ? existingReward : null,
        };
      }

      // 3. Evaluate whether this verified real-money payment qualifies a referral conversion
      const attrData: ReferralAttribution | null = attrSnap.exists()
        ? (attrSnap.data() as ReferralAttribution)
        : null;

      const verifiedPaymentCandidate: PaymentRecord = {
        ...paymentData,
        paymentState: 'verified',
        verifiedByActorId: adminId,
      };

      const qualificationEval = evaluateReferralConversionQualification({
        eventType: 'confirmed_real_money_payment',
        isTrustedServerOrAdminVerification: true,
        attribution: attrData,
        payment: verifiedPaymentCandidate,
        hasExistingRewardForReferredUser: existingRewardSnap.exists(),
      });

      let referrerSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      let canQualifyReferral = false;

      if (qualificationEval.qualifies && attrData) {
        const identityCheck = validateReferralIdentitySeparation({
          referrerUserId: attrData.referrerUserId,
          referredUserId: attrData.referredUserId,
          referralLinkId: attrData.referralLinkId,
          targetProfessionalId: attrData.targetProfessionalId,
          targetCompanyId: attrData.targetCompanyId,
          targetEntityType: attrData.targetEntityType,
          targetEntityId: attrData.targetEntityId,
          qualifiedPaymentId: paymentId,
          proposedRewardRecipientUserId: attrData.referrerUserId,
        });

        if (identityCheck.valid) {
          const referrerRef = doc(db, 'users', attrData.referrerUserId);
          referrerSnap = await tx.get(referrerRef);
          if (referrerSnap.exists()) {
            canQualifyReferral = true;
          }
        }
      }

      // 4. Perform atomic writes for payment verification and payer credit ledger
      const payerBalanceBefore =
        typeof payerData.creditsBalance === 'number' ? payerData.creditsBalance : 0;
      const payerBalanceAfter = payerBalanceBefore + paymentData.creditsAmount;

      const payerLedgerValidation = validateLedgerBalanceCalculation({
        balanceBefore: payerBalanceBefore,
        creditsDelta: paymentData.creditsAmount,
        direction: 'credit',
        expectedBalanceAfter: payerBalanceAfter,
      });
      if (!payerLedgerValidation.valid) {
        throw new Error(payerLedgerValidation.error);
      }

      tx.update(paymentRef, {
        paymentState: 'verified',
        verifiedByActorId: adminId,
        updatedAt: serverTimestamp(),
      });

      tx.update(payerRef, {
        creditsBalance: payerBalanceAfter,
        updatedAt: serverTimestamp(),
      });

      tx.set(payLedgerRef, {
        id: payLedgerId,
        userId: payerId,
        entryType: 'payment_topup_credit',
        direction: 'credit',
        creditsDelta: paymentData.creditsAmount,
        balanceBefore: payerBalanceBefore,
        balanceAfter: payerBalanceAfter,
        amountMznEquivalent: paymentData.amountMzn,
        referenceCollection: 'payment_records',
        referenceDocumentId: paymentId,
        actorId: adminId,
        notes: clampStr(
          `Créditos comprados por pagamento real verificado (${paymentId} · ${paymentData.paymentMethod} · ${paymentData.amountMzn} MZN).`,
          VALIDATION_LIMITS.REJECTION_REASON_MAX,
          'Carregamento verificado'
        ),
        createdAt: serverTimestamp(),
      });

      const payLogId = sanitizeId(`log_pay_ver_${paymentId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', payLogId), {
        id: payLogId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: 'payment_verified',
        targetCollection: 'payment_records',
        targetRecordId: paymentId,
        details: clampStr(
          `Pagamento ${paymentId} verificado por ${adminId} para o utilizador ${payerId}: +${paymentData.creditsAmount} créditos (${paymentData.amountMzn} MZN · pacote ${paymentData.packageId}).`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Pagamento verificado'
        ),
        createdAt: serverTimestamp(),
      });

      // 5. Handle referral qualification & configurable reward calculation
      let createdRewardRecord: ReferralRewardRecord | null = null;
      let referralQualified = false;
      let rewardPolicyStatusMessage = qualificationEval.error || 'Sem atribuição de indicação elegível.';

      if (canQualifyReferral && attrData && referrerSnap && referrerSnap.exists()) {
        const qualCheck = validateReferralLifecycleTransition({
          currentState: 'attributed',
          nextState: 'qualified',
          isAdminOrTrustedBackend: true,
          paymentId,
          paymentState: 'verified',
        });

        if (qualCheck.valid) {
          referralQualified = true;
          const rewardCalc = calculateConfigurableReferralReward({
            qualifyingPayment: verifiedPaymentCandidate,
            policy: activePolicy,
            adminManualOverrideCredits: params.rewardCreditsOverride,
          });
          rewardPolicyStatusMessage = rewardCalc.reason;

          if (!rewardCalc.shouldIssueAutomaticReward) {
            // Policy is not approved/active or has no mapping for this package:
            // Record the qualifying conversion ('qualified') WITHOUT inventing or issuing an automatic reward.
            tx.update(attributionRef, {
              lifecycleState: 'qualified',
              qualifyingPaymentId: paymentId,
              rewardId: '',
              updatedAt: serverTimestamp(),
            });

            const qualLogId = sanitizeId(`log_qual_${attrData.id}_${Date.now()}`);
            tx.set(doc(db, 'audit_logs', qualLogId), {
              id: qualLogId,
              actorId: adminId,
              actorName: clampStr(
                params.adminName,
                VALIDATION_LIMITS.DISPLAY_NAME_MAX,
                'Administrador'
              ),
              operation: 'referral_qualified',
              targetCollection: 'referral_attributions',
              targetRecordId: attrData.id,
              details: clampStr(
                `Indicação qualificada (referredUserId=${attrData.referredUserId}, referrerUserId=${attrData.referrerUserId}, paymentId=${paymentId}, amount=${paymentData.amountMzn} MZN, policyId=${rewardCalc.policyId}@v${rewardCalc.policyVersion}). Emissão automática de recompensa desativada até aprovação da política de recompensas.`,
                VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
                'Indicação qualificada (aguarda política de recompensa)'
              ),
              createdAt: serverTimestamp(),
            });
          } else {
            // Policy is approved and active (or explicit admin manual override): issue idempotent reward
            const rewCheck = validateReferralLifecycleTransition({
              currentState: 'qualified',
              nextState: 'rewarded',
              isAdminOrTrustedBackend: true,
              paymentId,
              paymentState: 'verified',
            });

            if (rewCheck.valid) {
              const referrerData = referrerSnap.data() as MozUser;
              const rewardCredits = rewardCalc.rewardCredits;
              const referrerBalanceBefore =
                typeof referrerData.creditsBalance === 'number'
                  ? referrerData.creditsBalance
                  : 0;
              const referrerBalanceAfter = referrerBalanceBefore + rewardCredits;
              const rewardLedgerId = buildDeterministicLedgerEntryId('ref', rewardId);

              const rewardDoc = {
                id: rewardId,
                referralAttributionId: attrData.id,
                referralLinkId: attrData.referralLinkId,
                referrerUserId: attrData.referrerUserId, // Always the referrer (Upline), NEVER targetProfessionalId or targetCompanyId
                referredUserId: attrData.referredUserId,
                targetProfessionalId: attrData.targetProfessionalId || '',
                targetCompanyId: attrData.targetCompanyId || '',
                targetEntityType: attrData.targetEntityType || '',
                targetEntityId: attrData.targetEntityId || '',
                paymentId,
                rewardCredits,
                rewardAmountMzn: rewardCredits,
                rewardState: 'credited' as const,
                ledgerEntryId: rewardLedgerId,
                approvedByActorId: adminId,
                policyId: rewardCalc.policyId,
                policyVersion: rewardCalc.policyVersion,
                paymentAmountMzn: paymentData.amountMzn,
                currency: 'MZN' as const,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              };

              tx.set(rewardRef, rewardDoc);

              tx.update(attributionRef, {
                lifecycleState: 'rewarded',
                qualifyingPaymentId: paymentId,
                rewardId,
                updatedAt: serverTimestamp(),
              });

              tx.update(doc(db, 'users', attrData.referrerUserId), {
                creditsBalance: referrerBalanceAfter,
                updatedAt: serverTimestamp(),
              });

              tx.set(doc(db, 'credit_ledger', rewardLedgerId), {
                id: rewardLedgerId,
                userId: attrData.referrerUserId,
                entryType: 'referral_reward_credit',
                direction: 'credit',
                creditsDelta: rewardCredits,
                balanceBefore: referrerBalanceBefore,
                balanceAfter: referrerBalanceAfter,
                amountMznEquivalent: rewardCredits,
                referenceCollection: 'referral_rewards',
                referenceDocumentId: rewardId,
                actorId: adminId,
                notes: clampStr(
                  `Recompensa de indicação (+${rewardCredits} créditos) qualificada pelo 1.º pagamento real verificado (${paymentId} · ${paymentData.amountMzn} MZN) de ${attrData.referredUserId}. Política: ${rewardCalc.policyId} v${rewardCalc.policyVersion}.`,
                  VALIDATION_LIMITS.REJECTION_REASON_MAX,
                  'Recompensa de indicação'
                ),
                createdAt: serverTimestamp(),
              });

              const rewardLogId = sanitizeId(`log_rew_${rewardId}_${Date.now()}`);
              tx.set(doc(db, 'audit_logs', rewardLogId), {
                id: rewardLogId,
                actorId: adminId,
                actorName: clampStr(
                  params.adminName,
                  VALIDATION_LIMITS.DISPLAY_NAME_MAX,
                  'Administrador'
                ),
                operation: 'referral_reward_credited',
                targetCollection: 'referral_rewards',
                targetRecordId: rewardId,
                details: clampStr(
                  `Recompensa de indicação (+${rewardCredits} crédito(s) / ${rewardCredits} MZN) creditada ao indicador ${attrData.referrerUserId} pelo pagamento ${paymentId} (${paymentData.amountMzn} MZN) do referido ${attrData.referredUserId} (política: ${rewardCalc.policyId} v${rewardCalc.policyVersion})${
                    attrData.targetCompanyId
                      ? ` [empresa recomendada no link: ${attrData.targetCompanyId}]`
                      : attrData.targetProfessionalId
                        ? ` [perfil recomendado no link: ${attrData.targetProfessionalId}]`
                        : ''
                  }`,
                  VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
                  'Recompensa de indicação creditada'
                ),
                createdAt: serverTimestamp(),
              });

              createdRewardRecord = {
                ...rewardDoc,
                createdAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
              } as ReferralRewardRecord;
            }
          }
        }
      }

      return {
        payment: {
          ...paymentData,
          paymentState: 'verified',
          verifiedByActorId: adminId,
          updatedAt: Timestamp.now(),
        },
        payerNewBalance: payerBalanceAfter,
        referralQualified,
        rewardIssued: Boolean(createdRewardRecord),
        rewardPolicyStatusMessage,
        rewardRecord: createdRewardRecord,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, paymentPath);
  }
}

/**
 * Administrative / trusted backend handler for failed, cancelled, or refunded payments:
 *
 * - `pending` / `processing` -> `'failed'` | `'cancelled'`:
 *   Marks the payment as failed/cancelled with an audit log. Adds 0 credits and leaves any
 *   referral attribution in `'attributed'` state.
 * - `'verified'` -> `'refunded'`:
 *   Atomically reverses the payer's purchased credits (`payment_refund_debit` in `/credit_ledger`),
 *   and if this payment qualified/rewarded a referral, reverses the referrer's reward credits
 *   (`referral_reward_reversal_debit` in `/credit_ledger`), marks `/referral_rewards/reward_${payerId}`
 *   as `'reversed'`, and marks `/referral_attributions/${payerId}` as `'rejected'`.
 */
export async function adminFailOrRefundPayment(params: {
  paymentId: string;
  targetState: 'failed' | 'cancelled' | 'refunded';
  reason: string;
  adminId: string;
  adminName: string;
}): Promise<{
  payment: PaymentRecord;
  payerNewBalance: number;
  reversedPayerCredits: number;
  reversedReferrerRewardCredits: number;
  attributionState: ReferralLifecycleState | null;
  rewardState: ReferralRewardState | null;
}> {
  const paymentId = sanitizeId(params.paymentId);
  const adminId = sanitizeId(params.adminId);
  const cleanReason = clampStr(
    params.reason,
    VALIDATION_LIMITS.REJECTION_REASON_MAX,
    `Pagamento marcado como ${params.targetState} pela administração.`
  );
  const paymentPath = `payment_records/${paymentId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const paymentRef = doc(db, 'payment_records', paymentId);
      const paymentSnap = await tx.get(paymentRef);
      if (!paymentSnap.exists()) {
        throw new Error('Registo de pagamento não encontrado.');
      }

      const paymentData = paymentSnap.data() as PaymentRecord;
      const payerId = sanitizeId(paymentData.userId);
      const payerRef = doc(db, 'users', payerId);
      const attributionRef = doc(
        db,
        'referral_attributions',
        buildDeterministicAttributionId(payerId)
      );
      const rewardId = buildDeterministicRewardId(payerId);
      const rewardRef = doc(db, 'referral_rewards', rewardId);

      const [payerSnap, attrSnap, rewardSnap] = await Promise.all([
        tx.get(payerRef),
        tx.get(attributionRef),
        tx.get(rewardRef),
      ]);

      if (!payerSnap.exists()) {
        throw new Error('Conta do utilizador pagador não encontrada.');
      }

      const payerData = payerSnap.data() as MozUser;
      const attrData = attrSnap.exists() ? (attrSnap.data() as ReferralAttribution) : null;
      const rewardData = rewardSnap.exists()
        ? (rewardSnap.data() as ReferralRewardRecord)
        : null;

      const policyEval = evaluateFailedOrRefundedPaymentPolicy({
        payment: paymentData,
        targetState: params.targetState,
        attribution: attrData,
        existingReward: rewardData,
        isAdminOrTrustedBackend: true,
      });

      if (!policyEval.valid) {
        throw new Error(policyEval.error);
      }

      let referrerSnap: Awaited<ReturnType<typeof tx.get>> | null = null;
      if (policyEval.reverseReferrerRewardCredits > 0 && rewardData) {
        referrerSnap = await tx.get(doc(db, 'users', rewardData.referrerUserId));
      }

      const payerBalanceBefore =
        typeof payerData.creditsBalance === 'number' ? payerData.creditsBalance : 0;
      const payerBalanceAfter = Math.max(
        0,
        payerBalanceBefore - policyEval.reversePayerCredits
      );
      const actualPayerDebit = payerBalanceBefore - payerBalanceAfter;

      // Update payment state
      tx.update(paymentRef, {
        paymentState: params.targetState,
        failureOrRefundReason: cleanReason,
        updatedAt: serverTimestamp(),
      });

      // If refunding a verified payment, debit payer's credits and write refund ledger entry
      if (params.targetState === 'refunded' && actualPayerDebit > 0) {
        tx.update(payerRef, {
          creditsBalance: payerBalanceAfter,
          updatedAt: serverTimestamp(),
        });

        const refundLedgerId = buildDeterministicLedgerEntryId('pay_refund', paymentId);
        tx.set(doc(db, 'credit_ledger', refundLedgerId), {
          id: refundLedgerId,
          userId: payerId,
          entryType: 'payment_refund_debit',
          direction: 'debit',
          creditsDelta: actualPayerDebit,
          balanceBefore: payerBalanceBefore,
          balanceAfter: payerBalanceAfter,
          amountMznEquivalent: actualPayerDebit,
          referenceCollection: 'payment_records',
          referenceDocumentId: paymentId,
          actorId: adminId,
          notes: clampStr(
            `Estorno de créditos por reembolso do pagamento ${paymentId}: -${actualPayerDebit} créditos (${cleanReason}).`,
            VALIDATION_LIMITS.REJECTION_REASON_MAX,
            'Estorno por reembolso'
          ),
          createdAt: serverTimestamp(),
        });
      }

      // If this refunded payment had qualified/rewarded a referral, reverse the reward and reject the attribution
      let actualReferrerDebit = 0;
      if (params.targetState === 'refunded') {
        if (
          policyEval.reverseReferrerRewardCredits > 0 &&
          rewardData &&
          referrerSnap &&
          referrerSnap.exists()
        ) {
          const referrerData = referrerSnap.data() as MozUser;
          const refBalanceBefore =
            typeof referrerData.creditsBalance === 'number'
              ? referrerData.creditsBalance
              : 0;
          const refBalanceAfter = Math.max(
            0,
            refBalanceBefore - policyEval.reverseReferrerRewardCredits
          );
          actualReferrerDebit = refBalanceBefore - refBalanceAfter;

          const revLedgerId = buildDeterministicLedgerEntryId(
            'ref_rev',
            `${rewardId}_${paymentId}`
          );

          if (actualReferrerDebit > 0) {
            tx.update(doc(db, 'users', rewardData.referrerUserId), {
              creditsBalance: refBalanceAfter,
              updatedAt: serverTimestamp(),
            });

            tx.set(doc(db, 'credit_ledger', revLedgerId), {
              id: revLedgerId,
              userId: rewardData.referrerUserId,
              entryType: 'referral_reward_reversal_debit',
              direction: 'debit',
              creditsDelta: actualReferrerDebit,
              balanceBefore: refBalanceBefore,
              balanceAfter: refBalanceAfter,
              amountMznEquivalent: actualReferrerDebit,
              referenceCollection: 'referral_rewards',
              referenceDocumentId: rewardId,
              actorId: adminId,
              notes: clampStr(
                `Reversão de recompensa de indicação (${rewardId}) devido a reembolso do pagamento ${paymentId}: -${actualReferrerDebit} crédito(s).`,
                VALIDATION_LIMITS.REJECTION_REASON_MAX,
                'Reversão de recompensa'
              ),
              createdAt: serverTimestamp(),
            });
          }

          tx.update(rewardRef, {
            rewardState: 'reversed',
            reversalReason: cleanReason,
            reversalLedgerEntryId: actualReferrerDebit > 0 ? revLedgerId : rewardData.ledgerEntryId,
            updatedAt: serverTimestamp(),
          });

          const revLogId = sanitizeId(`log_rew_rev_${rewardId}_${Date.now()}`);
          tx.set(doc(db, 'audit_logs', revLogId), {
            id: revLogId,
            actorId: adminId,
            actorName: clampStr(
              params.adminName,
              VALIDATION_LIMITS.DISPLAY_NAME_MAX,
              'Administrador'
            ),
            operation: 'referral_reward_reversed',
            targetCollection: 'referral_rewards',
            targetRecordId: rewardId,
            details: clampStr(
              `Recompensa ${rewardId} revertida (-${actualReferrerDebit} crédito(s) de ${rewardData.referrerUserId}) devido ao reembolso do pagamento ${paymentId} (${cleanReason}).`,
              VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
              'Recompensa de indicação revertida'
            ),
            createdAt: serverTimestamp(),
          });
        }

        if (policyEval.nextAttributionState === 'rejected' && attrData) {
          tx.update(attributionRef, {
            lifecycleState: 'rejected',
            rejectionReason: cleanReason,
            updatedAt: serverTimestamp(),
          });
        }
      }

      const opMap: Record<'failed' | 'cancelled' | 'refunded', AuditOperation> = {
        failed: 'payment_failed',
        cancelled: 'payment_cancelled',
        refunded: 'payment_refunded',
      };
      const payLogId = sanitizeId(`log_pay_${params.targetState}_${paymentId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', payLogId), {
        id: payLogId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: opMap[params.targetState],
        targetCollection: 'payment_records',
        targetRecordId: paymentId,
        details: clampStr(
          `Pagamento ${paymentId} alterado para "${params.targetState}" por ${adminId}: ${cleanReason}. Créditos pagador revertidos: ${actualPayerDebit}. Recompensa indicador revertida: ${actualReferrerDebit}.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          `Pagamento ${params.targetState}`
        ),
        createdAt: serverTimestamp(),
      });

      return {
        payment: {
          ...paymentData,
          paymentState: params.targetState,
          failureOrRefundReason: cleanReason,
          updatedAt: Timestamp.now(),
        },
        payerNewBalance: payerBalanceAfter,
        reversedPayerCredits: actualPayerDebit,
        reversedReferrerRewardCredits: actualReferrerDebit,
        attributionState: policyEval.nextAttributionState,
        rewardState: policyEval.nextRewardState,
      };
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, paymentPath);
  }
}


/**
 * Atomically submits a client experience review (`/professional_reviews/${reviewerUserId}_${targetProfessionalId}`).
 *
 * Enforces:
 * - Verified prior consultation receipt (`/user_consultations/${reviewerUserId}_${targetProfessionalId}`).
 * - Anti-self-review (`profile.ownerId !== reviewerUserId`).
 * - Strict entity relationship (`targetEntityType: 'professional' | 'employee'`, `targetEntityId: targetProfessionalId`).
 * - Explicit domain invariant `isCompetenceProof: false` (customer experience rating only, not technical certification).
 */
export async function submitProfessionalReview(params: {
  reviewerUserId: string;
  reviewerDisplayName: string;
  targetProfessionalId: string;
  targetEntityType?: 'professional' | 'employee';
  rating: number;
  comment: string;
}): Promise<ProfessionalReview> {
  const reviewerUserId = sanitizeId(params.reviewerUserId);
  const targetProfessionalId = sanitizeId(params.targetProfessionalId);
  const reviewId = buildDeterministicReviewId(
    reviewerUserId,
    targetProfessionalId
  );
  const consultationId = sanitizeId(`${reviewerUserId}_${targetProfessionalId}`);
  const reviewPath = `professional_reviews/${reviewId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const reviewRef = doc(db, 'professional_reviews', reviewId);
      const profileRef = doc(db, 'professional_profiles', targetProfessionalId);
      const consultationRef = doc(db, 'user_consultations', consultationId);

      const [existingReviewSnap, profileSnap, consultationSnap] =
        await Promise.all([
          tx.get(reviewRef),
          tx.get(profileRef),
          tx.get(consultationRef),
        ]);

      if (existingReviewSnap.exists()) {
        throw new Error('Já submeteu uma avaliação para este perfil profissional.');
      }

      if (!profileSnap.exists()) {
        throw new Error('O perfil profissional indicado não existe.');
      }

      const profileData = profileSnap.data() as ProfessionalProfile;
      const resolvedEntityType = resolveProfileReviewTargetEntityType({
        responsibleRole: profileData.responsibleRole,
        explicitTargetEntityType: params.targetEntityType,
      });

      const validation = validateProfessionalReviewSubmission({
        reviewerUserId,
        targetProfessionalId,
        targetProfessionalOwnerId: profileData.ownerId,
        hasConsultationReceipt: consultationSnap.exists(),
        hasExistingReviewByUser: existingReviewSnap.exists(),
        targetEntityType: resolvedEntityType,
        rating: params.rating,
        comment: params.comment,
      });

      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const newReviewDoc = {
        id: reviewId,
        reviewerUserId,
        reviewerDisplayName: clampStr(
          params.reviewerDisplayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        targetEntityType: resolvedEntityType,
        targetEntityId: targetProfessionalId,
        targetProfessionalId,
        targetProfessionalOwnerId: profileData.ownerId,
        consultationId,
        rating: Math.floor(params.rating),
        comment: clampStr(
          params.comment,
          VALIDATION_LIMITS.REVIEW_COMMENT_MAX,
          ''
        ),
        isCompetenceProof: false as const,
        status: 'published' as const,
        moderatedAt: null,
        moderatedByAdminId: '',
        moderationNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(reviewRef, newReviewDoc);

      const logId = sanitizeId(`log_rev_${reviewId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: reviewerUserId,
        actorName: clampStr(
          params.reviewerDisplayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        operation: 'professional_review_submitted',
        targetCollection: 'professional_reviews',
        targetRecordId: reviewId,
        details: clampStr(
          `Avaliação de experiência de atendimento (${params.rating}/5) submetida para o perfil ${resolvedEntityType} ${targetProfessionalId} após consulta verificada (${consultationId}).`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Avaliação submetida'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...newReviewDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as ProfessionalReview;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, reviewPath);
  }
}

/**
 * Atomically submits a user experience review for a company/institution profile (`/company_reviews/${reviewerUserId}_${targetCompanyId}`).
 *
 * Enforces:
 * - Kept in a strictly separate collection (`/company_reviews`) from `/professional_reviews`.
 * - Never attaches a company review to an employee or individual professional.
 * - Authenticated registered Utente (`termsAccepted === true` in `/users/${reviewerUserId}`).
 * - Anti-self-review (`company.ownerId !== reviewerUserId`).
 * - Deterministic one-review-per-user-and-company (`${reviewerUserId}_${targetCompanyId}`).
 * - Explicit domain invariant `isCompetenceProof: false`.
 */
export async function submitCompanyReview(params: {
  reviewerUserId: string;
  reviewerDisplayName: string;
  targetCompanyId: string;
  rating: number;
  comment: string;
}): Promise<CompanyReview> {
  const reviewerUserId = sanitizeId(params.reviewerUserId);
  const targetCompanyId = sanitizeId(params.targetCompanyId);
  const reviewId = buildDeterministicReviewId(reviewerUserId, targetCompanyId);
  const reviewPath = `company_reviews/${reviewId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const reviewRef = doc(db, 'company_reviews', reviewId);
      const companyRef = doc(db, 'companies', targetCompanyId);
      const userRef = doc(db, 'users', reviewerUserId);

      const [existingReviewSnap, companySnap, userSnap] = await Promise.all([
        tx.get(reviewRef),
        tx.get(companyRef),
        tx.get(userRef),
      ]);

      if (existingReviewSnap.exists()) {
        throw new Error('Já submeteu uma avaliação para esta empresa.');
      }

      if (!companySnap.exists()) {
        throw new Error('O perfil empresarial indicado não existe.');
      }

      const companyData = companySnap.data() as CompanyProfile;
      const userData = userSnap.exists() ? (userSnap.data() as MozUser) : null;
      const isRegisteredUtente = Boolean(userData && userData.termsAccepted === true);

      const validation = validateCompanyReviewSubmission({
        reviewerUserId,
        targetCompanyId,
        targetCompanyOwnerId: companyData.ownerId,
        isRegisteredUtente,
        hasExistingReviewByUser: existingReviewSnap.exists(),
        targetEntityType: 'company',
        rating: params.rating,
        comment: params.comment,
      });

      if (!validation.valid) {
        throw new Error(validation.error);
      }

      const newReviewDoc = {
        id: reviewId,
        reviewerUserId,
        reviewerDisplayName: clampStr(
          params.reviewerDisplayName || userData?.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        targetEntityType: 'company' as const,
        targetEntityId: targetCompanyId,
        targetCompanyId,
        targetCompanyOwnerId: companyData.ownerId,
        rating: Math.floor(params.rating),
        comment: clampStr(
          params.comment,
          VALIDATION_LIMITS.REVIEW_COMMENT_MAX,
          ''
        ),
        isCompetenceProof: false as const,
        status: 'published' as const,
        moderatedAt: null,
        moderatedByAdminId: '',
        moderationNotes: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      tx.set(reviewRef, newReviewDoc);

      const logId = sanitizeId(`log_crev_${reviewId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: reviewerUserId,
        actorName: clampStr(
          params.reviewerDisplayName || userData?.displayName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Utente MozFácil'
        ),
        operation: 'company_review_submitted',
        targetCollection: 'company_reviews',
        targetRecordId: reviewId,
        details: clampStr(
          `Avaliação de atendimento empresarial (${params.rating}/5) submetida para a empresa ${targetCompanyId} (${companyData.displayName}).`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Avaliação de empresa submetida'
        ),
        createdAt: serverTimestamp(),
      });

      return {
        ...newReviewDoc,
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      } as CompanyReview;
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, reviewPath);
  }
}

/**
 * Administrative moderation of a professional/employee review (`/professional_reviews`)
 * or company review (`/company_reviews`).
 * Updates `status` (`'published' | 'flagged' | 'removed'`), `moderatedAt`, `moderatedByAdminId`,
 * `moderationNotes`, and writes an immutable audit log entry.
 */
export async function adminModerateEntityReview(params: {
  adminId: string;
  adminName: string;
  targetEntityType: ReviewTargetEntityType;
  reviewId: string;
  targetStatus: ProfessionalReviewStatus;
  moderationNotes?: string;
}): Promise<void> {
  const adminId = sanitizeId(params.adminId);
  const reviewId = sanitizeId(params.reviewId);
  const collectionName =
    params.targetEntityType === 'company'
      ? 'company_reviews'
      : 'professional_reviews';
  const reviewPath = `${collectionName}/${reviewId}`;

  const modCheck = validateAdminReviewModeration({
    isAdminActor: true,
    adminUserId: adminId,
    targetStatus: params.targetStatus,
    moderationNotes: params.moderationNotes,
  });

  if (!modCheck.valid) {
    throw new Error(modCheck.error);
  }

  try {
    await runTransaction(db, async (tx) => {
      const reviewRef = doc(db, collectionName, reviewId);
      const snap = await tx.get(reviewRef);
      if (!snap.exists()) {
        throw new Error('O registo de avaliação selecionado não existe.');
      }

      const cleanNotes = clampStr(params.moderationNotes, 500, '');
      tx.update(reviewRef, {
        status: params.targetStatus,
        moderatedAt: serverTimestamp(),
        moderatedByAdminId: adminId,
        moderationNotes: cleanNotes,
        updatedAt: serverTimestamp(),
      });

      const logId = sanitizeId(`log_modrev_${reviewId}_${Date.now()}`);
      tx.set(doc(db, 'audit_logs', logId), {
        id: logId,
        actorId: adminId,
        actorName: clampStr(
          params.adminName,
          VALIDATION_LIMITS.DISPLAY_NAME_MAX,
          'Administrador'
        ),
        operation: 'review_moderated',
        targetCollection: collectionName,
        targetRecordId: reviewId,
        details: clampStr(
          `Avaliação ${reviewId} (${collectionName}) moderada para "${params.targetStatus}" por ${adminId}${cleanNotes ? `: ${cleanNotes}` : ''}.`,
          VALIDATION_LIMITS.AUDIT_DETAILS_MAX,
          'Avaliação moderada'
        ),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission-denied')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, reviewPath);
  }
}


