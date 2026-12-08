import { deleteApp, getApps, initializeApp } from 'firebase/app';
import {
  ConfirmationResult,
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  activeFirebaseConfig,
  auth,
  db,
  formatFirebasePhoneAuthError,
} from '../firebase';
import {
  ContactConfirmationStatus,
  MfAccountStatus,
  MfAssociatedActivityItem,
  MfCodeRegistryRecord,
  MfIdentityMetaCounter,
  MfPhoneIndexRecord,
  MfPrivateIdentityDetails,
  PublicMfLookupProjection,
} from '../types/mfIdentity';
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  MozUser,
  ReferralLink,
  VALIDATION_LIMITS,
} from '../types/mozfacil';
import {
  buildPhoneIndexDocId,
  canTriggerTrustedContactOtp,
  formatSequentialMfCode,
  isValidSequentialMfCode,
  maskPhoneForPrivacy,
  normalizePhoneFlexible,
  sanitizePublicMfLookupResult,
  validateCadastroGeralBlocks,
  validateMfImmutabilityTransition,
} from '../utils/mfIdentityValidation';
import {
  createOrGetReferralLink,
  recordAuditLog,
  resolveReferralLinkByIdOrCode,
  saveUtenteRegistration,
} from './mozfacilService';

const TRUSTED_CONTACT_SECONDARY_APP_NAME = 'mf-trusted-contact-otp-verifier';

function clampStr(val: string | undefined | null, max: number, fallback = ''): string {
  const s = (val ?? '').trim();
  if (!s && fallback) return fallback.slice(0, max);
  return s.slice(0, max);
}

function sanitizeDocId(raw: string): string {
  return (raw ?? '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128) || 'unknown';
}

export interface PhoneRegistrationCheckResult {
  checked: boolean;
  validFormat: boolean;
  phoneE164: string;
  formattedDisplay: string;
  exists: boolean;
  belongsToDifferentUser: boolean;
  hasMfCode: boolean;
  accountStatus?: MfAccountStatus;
  error?: string;
}

/**
 * Checks whether a normalized phone number is already registered in `/mf_phone_index/{phoneHashId}`.
 * Returns only existence status and whether it has an MF code — NEVER leaks raw PII.
 */
export async function checkPhoneAlreadyRegistered(
  rawPhone: string,
  countryCode = '+258',
  currentUid?: string | null
): Promise<PhoneRegistrationCheckResult> {
  const check = normalizePhoneFlexible(rawPhone, countryCode);
  if (!check.valid) {
    return {
      checked: false,
      validFormat: false,
      phoneE164: '',
      formattedDisplay: '',
      exists: false,
      belongsToDifferentUser: false,
      hasMfCode: false,
      error: check.error,
    };
  }

  const phoneHashId = buildPhoneIndexDocId(check.e164);
  try {
    const snap = await getDoc(doc(db, 'mf_phone_index', phoneHashId));
    if (!snap.exists()) {
      return {
        checked: true,
        validFormat: true,
        phoneE164: check.e164,
        formattedDisplay: check.formattedDisplay,
        exists: false,
        belongsToDifferentUser: false,
        hasMfCode: false,
      };
    }
    const data = snap.data() as Partial<MfPhoneIndexRecord>;
    const belongsToDifferentUser = Boolean(
      data.userId && (!currentUid || data.userId !== currentUid)
    );
    return {
      checked: true,
      validFormat: true,
      phoneE164: check.e164,
      formattedDisplay: check.formattedDisplay,
      exists: true,
      belongsToDifferentUser,
      hasMfCode: Boolean(data.hasMfCode || data.mfCode),
      accountStatus: (data.accountStatus as MfAccountStatus) || 'active',
    };
  } catch {
    return {
      checked: false,
      validFormat: true,
      phoneE164: check.e164,
      formattedDisplay: check.formattedDisplay,
      exists: false,
      belongsToDifferentUser: false,
      hasMfCode: false,
    };
  }
}

/**
 * Public-safe MF lookup by sequential Código MF (e.g. "MF-12").
 * Never returns phone numbers, trusted contact, or residential address.
 */
export async function lookupPublicMfCode(
  rawMfCode: string
): Promise<PublicMfLookupProjection> {
  const cleanCode = (rawMfCode ?? '').trim().toUpperCase();
  if (!isValidSequentialMfCode(cleanCode)) {
    return {
      found: false,
      mfCode: '',
      displayName: '',
      accountStatus: 'unknown',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'mf_codes', cleanCode));
    if (!snap.exists()) {
      return {
        found: false,
        mfCode: cleanCode,
        displayName: '',
        accountStatus: 'unknown',
      };
    }
    const record = snap.data() as Partial<MfCodeRegistryRecord>;
    return sanitizePublicMfLookupResult({
      mfCode: record.mfCode || cleanCode,
      displayName: record.displayName,
      maskedPhone: record.maskedPhone,
      safetySharingAutoEnabled: Boolean(record.safetySharingAutoEnabled),
      accountStatus: record.accountStatus || 'active',
      userId: record.userId,
    });
  } catch {
    return {
      found: false,
      mfCode: cleanCode,
      displayName: '',
      accountStatus: 'unknown',
    };
  }
}

/**
 * Resolves an optional "Código de indicação MF" (supports sequential `MF-123` or `MF-XXXX`).
 */
export async function resolveOptionalMfReferralCode(params: {
  rawCode: string;
  currentUid?: string | null;
  ownMfCode?: string | null;
}): Promise<{
  valid: boolean;
  referrerUserId?: string;
  referrerDisplayName?: string;
  mfCode?: string;
  link?: ReferralLink | null;
  error?: string;
}> {
  const clean = (params.rawCode ?? '').trim().toUpperCase();
  if (!clean) return { valid: true };

  if (params.ownMfCode && clean === params.ownMfCode.trim().toUpperCase()) {
    return {
      valid: false,
      error: 'Auto-indicação não permitida: não pode inserir o seu próprio Código MF.',
    };
  }

  // 1. Try sequential MF registry first (e.g., MF-12)
  if (isValidSequentialMfCode(clean)) {
    const mfSnap = await getDoc(doc(db, 'mf_codes', clean));
    if (mfSnap.exists()) {
      const reg = mfSnap.data() as MfCodeRegistryRecord;
      if (params.currentUid && reg.userId === params.currentUid) {
        return {
          valid: false,
          error: 'Auto-indicação não permitida: o código MF pertence à sua própria conta.',
        };
      }
      if (reg.accountStatus === 'inactive') {
        return {
          valid: false,
          error: `O código de indicação ${clean} pertence a uma conta inativa.`,
        };
      }
      let link = await resolveReferralLinkByIdOrCode({
        referralLinkId: `rlink_${reg.userId}_general`,
        code: reg.referralCode || clean,
      });
      if (!link) {
        // Fallback: query referrerUserId general referral link
        try {
          const q = query(
            collection(db, 'referral_links'),
            where('referrerUserId', '==', reg.userId),
            where('status', '==', 'active'),
            limit(1)
          );
          const lSnap = await getDocs(q);
          if (!lSnap.empty) {
            link = lSnap.docs[0].data() as ReferralLink;
          }
        } catch {
          // Ignore optional link lookup error
        }
      }
      return {
        valid: true,
        referrerUserId: reg.userId,
        referrerDisplayName: reg.displayName,
        mfCode: reg.mfCode,
        link,
      };
    }
  }

  // 2. Fallback: try existing ReferralLink code (e.g., MF-ABC123)
  const link = await resolveReferralLinkByIdOrCode({ code: clean });
  if (link) {
    if (params.currentUid && link.referrerUserId === params.currentUid) {
      return {
        valid: false,
        error: 'Auto-indicação não permitida: não pode utilizar o seu próprio código de convite.',
      };
    }
    return {
      valid: true,
      referrerUserId: link.referrerUserId,
      referrerDisplayName: link.referrerDisplayName,
      mfCode: clean,
      link,
    };
  }

  return {
    valid: false,
    error: `O código de indicação "${clean}" não foi encontrado ou não está ativo.`,
  };
}

export interface SaveCadastroGeralPayload {
  userId: string;
  fullName: string;
  primaryPhoneRaw: string;
  primaryPhoneCountryCode: string;
  primaryPhoneConfirmed: boolean;
  trustedContactName: string;
  trustedContactPhoneRaw: string;
  trustedContactCountryCode: string;
  trustedContactRelationship: string;
  trustedContactStatus?: ContactConfirmationStatus;
  trustedContactConfirmedAtIso?: string;
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter?: string;
  streetOrAvenue?: string;
  referralMfCodeRaw?: string;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
  marketingConsentAccepted?: boolean;
  safetySharingAutoEnabled?: boolean;
  // Optional referral attribution parameters preserved for existing referral engine
  isReferralOrigin?: boolean;
  hasInvalidReferralToken?: boolean;
  rawInvalidToken?: string;
  referralLinkId?: string;
  uplinePhone?: string;
  initialLockedReferralLink?: ReferralLink | null;
}

export interface SaveCadastroGeralResult {
  user: MozUser;
  privateDetails: MfPrivateIdentityDetails;
  mfCode: string;
  mfSequenceNumber: number | null;
  newlyIssuedMfCode: boolean;
}

/**
 * Atomically allocates a unique sequential permanent Código MF (`MF-1`, `MF-2`, ...)
 * if the user does not yet have one and their primary contact is confirmed,
 * OR preserves their existing permanent Código MF without ever mutating it.
 */
export async function allocateOrSyncUserMfIdentity(params: {
  uid: string;
  displayName: string;
  primaryPhoneE164: string;
  primaryPhoneCountryCode: string;
  primaryPhoneConfirmed: boolean;
  trustedContactName: string;
  trustedContactPhoneE164: string;
  trustedContactCountryCode: string;
  trustedContactRelationship: string;
  trustedContactStatus: ContactConfirmationStatus;
  trustedContactConfirmedAtIso?: string;
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter?: string;
  streetOrAvenue?: string;
  referredByMfCode?: string;
  safetySharingAutoEnabled?: boolean;
}): Promise<{
  mfCode: string;
  mfSequenceNumber: number | null;
  newlyIssuedMfCode: boolean;
  updatedUser: MozUser;
  privateDetails: MfPrivateIdentityDetails;
}> {
  const uid = sanitizeDocId(params.uid);
  const userRef = doc(db, 'users', uid);
  const counterRef = doc(db, 'mf_identity_meta', 'counter');
  const phoneIndexId = buildPhoneIndexDocId(params.primaryPhoneE164);
  const phoneIndexRef = doc(db, 'mf_phone_index', phoneIndexId);
  const privateRef = doc(db, 'users', uid, 'private_identity', 'details');

  let issuedCode = '';
  let issuedSeq: number | null = null;
  let wasNewlyIssued = false;

  await runTransaction(db, async (tx) => {
    const [userSnap, counterSnap, phoneIdxSnap, privateSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(counterRef),
      tx.get(phoneIndexRef),
      tx.get(privateRef),
    ]);

    if (!userSnap.exists()) {
      throw new Error('Registo base do utilizador não encontrado.');
    }

    const existingUser = userSnap.data() as MozUser;

    // Anti-duplicate account check by normalized primary phone hash
    if (phoneIdxSnap.exists()) {
      const idxData = phoneIdxSnap.data() as MfPhoneIndexRecord;
      if (idxData.userId && idxData.userId !== uid) {
        throw new Error(
          'Este número de telefone já está associado a outra conta MOZFÁCIL. Inicie sessão com a sua conta existente.'
        );
      }
    }

    // Check existing permanent MF code
    const existingMfCode = (existingUser.mfCode || '').trim().toUpperCase();
    if (isValidSequentialMfCode(existingMfCode)) {
      issuedCode = existingMfCode;
      issuedSeq =
        typeof existingUser.mfSequenceNumber === 'number'
          ? existingUser.mfSequenceNumber
          : Number(existingMfCode.slice(3));
      const immutability = validateMfImmutabilityTransition({
        existingUser,
        nextMfCode: issuedCode,
        nextSequenceNumber: issuedSeq,
      });
      if (!immutability.valid) {
        throw new Error(immutability.error);
      }
      const existingMfRef = doc(db, 'mf_codes', issuedCode);
      const existingMfSnap = await tx.get(existingMfRef);
      if (existingMfSnap.exists()) {
        tx.update(existingMfRef, {
          displayName: clampStr(params.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utente MozFácil'),
          maskedPhone: maskPhoneForPrivacy(params.primaryPhoneE164),
          ...(typeof params.safetySharingAutoEnabled === 'boolean'
            ? { safetySharingAutoEnabled: params.safetySharingAutoEnabled }
            : {}),
          updatedAt: serverTimestamp(),
        });
      }
    } else if (params.primaryPhoneConfirmed) {
      // Allocate next atomic sequential number
      const currentLastSeq = counterSnap.exists()
        ? Number((counterSnap.data() as MfIdentityMetaCounter).lastSequenceNumber || 0)
        : 0;
      const nextSeq = currentLastSeq + 1;
      const candidateCode = formatSequentialMfCode(nextSeq);
      const mfCodeRef = doc(db, 'mf_codes', candidateCode);
      const mfCodeSnap = await tx.get(mfCodeRef);
      if (mfCodeSnap.exists()) {
        throw new Error(
          'Conflito concorrente na emissão do Código MF. Por favor tente novamente.'
        );
      }

      if (!counterSnap.exists()) {
        tx.set(counterRef, {
          id: 'counter',
          lastSequenceNumber: nextSeq,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(counterRef, {
          lastSequenceNumber: nextSeq,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(mfCodeRef, {
        id: candidateCode,
        mfCode: candidateCode,
        sequenceNumber: nextSeq,
        userId: uid,
        accountStatus: 'active',
        referralCode: candidateCode,
        displayName: clampStr(params.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utente MozFácil'),
        maskedPhone: maskPhoneForPrivacy(params.primaryPhoneE164),
        safetySharingAutoEnabled: Boolean(params.safetySharingAutoEnabled),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      issuedCode = candidateCode;
      issuedSeq = nextSeq;
      wasNewlyIssued = true;
    } else {
      issuedCode = '';
      issuedSeq = null;
    }

    const accountStatus: MfAccountStatus = params.primaryPhoneConfirmed ? 'active' : 'pending';
    const primaryPhoneStatus: ContactConfirmationStatus = params.primaryPhoneConfirmed
      ? 'confirmed'
      : 'pending';

    // Update phone deduplication index (stores zero raw phone digits)
    if (!phoneIdxSnap.exists()) {
      tx.set(phoneIndexRef, {
        id: phoneIndexId,
        userId: uid,
        mfCode: issuedCode,
        accountStatus,
        hasMfCode: Boolean(issuedCode),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(phoneIndexRef, {
        userId: uid,
        mfCode: issuedCode,
        accountStatus,
        hasMfCode: Boolean(issuedCode),
        updatedAt: serverTimestamp(),
      });
    }

    // Update `/users/{uid}` with centralized non-trusted-contact MF fields (keeping consent/balance untouched)
    const userUpdates: Record<string, unknown> = {
      displayName: clampStr(params.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utente MozFácil'),
      phone: clampStr(params.primaryPhoneE164, VALIDATION_LIMITS.PHONE_MAX, ''),
      whatsapp: clampStr(params.primaryPhoneE164, VALIDATION_LIMITS.PHONE_MAX, ''),
      province: clampStr(params.province, VALIDATION_LIMITS.PROVINCE_MAX, ''),
      district: clampStr(params.district, VALIDATION_LIMITS.DISTRICT_MAX, ''),
      neighborhood: clampStr(params.neighborhood, VALIDATION_LIMITS.NEIGHBORHOOD_MAX, ''),
      blockOrQuarter: clampStr(params.blockOrQuarter, 80, ''),
      streetOrAvenue: clampStr(params.streetOrAvenue, 200, ''),
      accountStatus,
      primaryPhoneStatus,
      primaryPhoneCountryCode: clampStr(params.primaryPhoneCountryCode, 10, '+258'),
      ...(typeof params.safetySharingAutoEnabled === 'boolean'
        ? { safetySharingAutoEnabled: params.safetySharingAutoEnabled }
        : {}),
      updatedAt: serverTimestamp(),
    };

    if (issuedCode && issuedSeq !== null) {
      userUpdates.mfCode = issuedCode;
      userUpdates.mfSequenceNumber = issuedSeq;
      if (wasNewlyIssued || !existingUser.mfIssuedAt) {
        userUpdates.mfIssuedAt = serverTimestamp();
      }
    }

    if (params.referredByMfCode && !existingUser.referredByMfCode) {
      userUpdates.referredByMfCode = clampStr(params.referredByMfCode.toUpperCase(), 40, '');
    }

    tx.update(userRef, userUpdates);

    // Preserve trusted contact confirmation timestamp if phone did not change
    const existingPrivate = privateSnap.exists()
      ? (privateSnap.data() as Partial<MfPrivateIdentityDetails>)
      : null;
    const sameTrustedPhone =
      existingPrivate?.trustedContact?.phoneE164 === params.trustedContactPhoneE164;
    const resolvedTrustedStatus: ContactConfirmationStatus =
      params.trustedContactStatus === 'confirmed' ||
      (sameTrustedPhone && existingPrivate?.trustedContact?.status === 'confirmed')
        ? 'confirmed'
        : 'pending';
    const resolvedConfirmedAt =
      resolvedTrustedStatus === 'confirmed'
        ? params.trustedContactConfirmedAtIso ||
          existingPrivate?.trustedContact?.confirmedAtIso ||
          new Date().toISOString()
        : '';

    const privatePayload = {
      id: 'details' as const,
      userId: uid,
      mfCode: issuedCode,
      primaryPhoneE164: clampStr(params.primaryPhoneE164, 40, ''),
      primaryPhoneCountryCode: clampStr(params.primaryPhoneCountryCode, 10, '+258'),
      primaryPhoneStatus,
      trustedContact: {
        name: clampStr(params.trustedContactName, 120, ''),
        phoneE164: clampStr(params.trustedContactPhoneE164, 40, ''),
        phoneCountryCode: clampStr(params.trustedContactCountryCode, 10, '+258'),
        relationship: clampStr(params.trustedContactRelationship, 60, ''),
        status: resolvedTrustedStatus,
        confirmedAtIso: resolvedConfirmedAt,
        lastOtpSentAtIso: existingPrivate?.trustedContact?.lastOtpSentAtIso || '',
      },
      residentialAddress: {
        province: clampStr(params.province, 80, ''),
        district: clampStr(params.district, 80, ''),
        neighborhood: clampStr(params.neighborhood, 100, ''),
        blockOrQuarter: clampStr(params.blockOrQuarter, 80, ''),
        streetOrAvenue: clampStr(params.streetOrAvenue, 200, ''),
      },
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      ...(privateSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };

    if (!privateSnap.exists()) {
      tx.set(privateRef, privatePayload);
    } else {
      tx.update(privateRef, privatePayload);
    }
  });

  const [freshUserSnap, freshPrivateSnap] = await Promise.all([
    getDoc(userRef),
    getDoc(privateRef),
  ]);

  const updatedUser = freshUserSnap.data() as MozUser;
  const privateDetails = freshPrivateSnap.data() as MfPrivateIdentityDetails;

  if (wasNewlyIssued && issuedCode) {
    try {
      await recordAuditLog({
        actorId: uid,
        actorName: updatedUser.displayName,
        operation: 'mf_identity_issued',
        targetCollection: 'mf_codes',
        targetRecordId: issuedCode,
        details: `Identidade Digital MOZFÁCIL emitida com sucesso: ${issuedCode} (sequência #${issuedSeq}).`,
      });
    } catch {
      // Non-blocking audit log
    }
  }

  return {
    mfCode: issuedCode,
    mfSequenceNumber: issuedSeq,
    newlyIssuedMfCode: wasNewlyIssued,
    updatedUser,
    privateDetails,
  };
}

/**
 * Orchestrates the complete 4-block Cadastro Geral + MF Digital Identity allocation.
 */
export async function saveCadastroGeralWithMfIdentity(
  payload: SaveCadastroGeralPayload
): Promise<SaveCadastroGeralResult> {
  const authoritativeUid = auth.currentUser?.uid || payload.userId;
  if (!authoritativeUid) {
    throw new Error('Inicie sessão para concluir o seu Cadastro Geral.');
  }

  const blockValidation = validateCadastroGeralBlocks({
    fullName: payload.fullName,
    primaryPhoneRaw: payload.primaryPhoneRaw,
    primaryPhoneCountryCode: payload.primaryPhoneCountryCode,
    primaryPhoneConfirmed: payload.primaryPhoneConfirmed,
    trustedContactName: payload.trustedContactName,
    trustedContactPhoneRaw: payload.trustedContactPhoneRaw,
    trustedContactCountryCode: payload.trustedContactCountryCode,
    trustedContactRelationship: payload.trustedContactRelationship,
    trustedContactStatus: payload.trustedContactStatus,
    province: payload.province,
    district: payload.district,
    neighborhood: payload.neighborhood,
    blockOrQuarter: payload.blockOrQuarter,
    streetOrAvenue: payload.streetOrAvenue,
    referralMfCodeRaw: payload.referralMfCodeRaw,
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
  });

  if (!blockValidation.valid) {
    throw new Error(blockValidation.error || 'Dados do Cadastro Geral inválidos.');
  }

  // Verify phone deduplication BEFORE writing anything
  const phoneDupCheck = await checkPhoneAlreadyRegistered(
    blockValidation.primaryPhoneE164,
    blockValidation.primaryPhoneCountryCode,
    authoritativeUid
  );
  if (phoneDupCheck.belongsToDifferentUser) {
    throw new Error(
      'Este número principal já possui cadastro no MOZFÁCIL. Utilize a opção Entrar para aceder à sua conta existente.'
    );
  }

  // Resolve optional Indicação MF code if supplied
  let resolvedRefLink = payload.initialLockedReferralLink || null;
  let resolvedRefLinkId = payload.referralLinkId;
  let resolvedUplinePhone = payload.uplinePhone;
  let effectiveIsReferralOrigin = Boolean(payload.isReferralOrigin);
  const cleanRefCode = (payload.referralMfCodeRaw || '').trim().toUpperCase();

  if (cleanRefCode && !resolvedRefLink) {
    const refResolution = await resolveOptionalMfReferralCode({
      rawCode: cleanRefCode,
      currentUid: authoritativeUid,
    });
    if (!refResolution.valid) {
      throw new Error(refResolution.error || 'Código de indicação MF inválido.');
    }
    if (refResolution.link) {
      resolvedRefLink = refResolution.link;
      resolvedRefLinkId = refResolution.link.id;
      resolvedUplinePhone = refResolution.link.referrerPhoneE164 || '';
      effectiveIsReferralOrigin = Boolean(resolvedUplinePhone);
    }
  }

  // Save/update base Utente registration & legal consent records
  const authPhone = auth.currentUser?.phoneNumber || '';
  const isPhoneVerifiedByFirebase = Boolean(
    payload.primaryPhoneConfirmed ||
      (authPhone && authPhone === blockValidation.primaryPhoneE164)
  );

  await saveUtenteRegistration({
    userId: authoritativeUid,
    displayName: payload.fullName.trim(),
    whatsapp: blockValidation.primaryPhoneE164,
    province: payload.province.trim(),
    district: payload.district.trim(),
    neighborhood: payload.neighborhood.trim(),
    termsAccepted: payload.termsAccepted,
    privacyPolicyAccepted: payload.privacyPolicyAccepted,
    termsVersion: CURRENT_TERMS_VERSION,
    privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
    marketingConsentAccepted: payload.marketingConsentAccepted,
    phoneVerifiedByAuth: isPhoneVerifiedByFirebase,
    allowInternationalPhone: true,
    isReferralOrigin: effectiveIsReferralOrigin,
    hasInvalidReferralToken: payload.hasInvalidReferralToken,
    rawInvalidToken: payload.rawInvalidToken,
    referralLinkId: resolvedRefLinkId,
    uplinePhone: resolvedUplinePhone,
    initialLockedReferralLink: resolvedRefLink,
  });

  // Allocate or preserve sequential MF Identity & store private blocks C + D
  const mfResult = await allocateOrSyncUserMfIdentity({
    uid: authoritativeUid,
    displayName: payload.fullName.trim(),
    primaryPhoneE164: blockValidation.primaryPhoneE164,
    primaryPhoneCountryCode: blockValidation.primaryPhoneCountryCode,
    primaryPhoneConfirmed: isPhoneVerifiedByFirebase,
    trustedContactName: payload.trustedContactName.trim(),
    trustedContactPhoneE164: blockValidation.trustedContactPhoneE164,
    trustedContactCountryCode: blockValidation.trustedContactCountryCode,
    trustedContactRelationship: payload.trustedContactRelationship.trim(),
    trustedContactStatus: payload.trustedContactStatus || 'pending',
    trustedContactConfirmedAtIso: payload.trustedContactConfirmedAtIso,
    province: payload.province.trim(),
    district: payload.district.trim(),
    neighborhood: payload.neighborhood.trim(),
    blockOrQuarter: payload.blockOrQuarter?.trim() || '',
    streetOrAvenue: payload.streetOrAvenue?.trim() || '',
    referredByMfCode: cleanRefCode,
    safetySharingAutoEnabled: Boolean(payload.safetySharingAutoEnabled),
  });

  // Sync utente_profiles cleanly (matching firestore.rules requirements)
  if (auth.currentUser && auth.currentUser.uid === authoritativeUid) {
    try {
      const utenteRef = doc(db, 'utente_profiles', authoritativeUid);
      const existingUtenteSnap = await getDoc(utenteRef);
      const baseUtenteDoc = {
        id: authoritativeUid,
        ownerId: authoritativeUid,
        uid: authoritativeUid,
        registrationType: 'utente',
        displayName: clampStr(payload.fullName, 120, 'Utente MozFácil'),
        fullName: clampStr(payload.fullName, 120, 'Utente MozFácil'),
        phone: blockValidation.primaryPhoneE164,
        whatsapp: blockValidation.primaryPhoneE164,
        province: clampStr(payload.province, 80, ''),
        district: clampStr(payload.district, 80, ''),
        neighborhood: clampStr(payload.neighborhood, 100, ''),
        mfCode: mfResult.mfCode,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        termsVersion: CURRENT_TERMS_VERSION,
        privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
        termsAcceptedAt: serverTimestamp(),
        registrationStatus: mfResult.mfCode ? 'approved' : 'submitted',
        phoneVerificationStatus: isPhoneVerifiedByFirebase ? 'verified' : 'pending',
        phoneVerified: isPhoneVerifiedByFirebase,
        documentsStatus: 'not_required',
        publicationStatus: 'draft',
        updatedAt: serverTimestamp(),
      };
      if (!existingUtenteSnap.exists()) {
        await setDoc(utenteRef, { ...baseUtenteDoc, createdAt: serverTimestamp() });
      } else {
        await updateDoc(utenteRef, baseUtenteDoc);
      }
    } catch {
      // Non-blocking secondary sync
    }
  }

  // Ensure referral link exists for this user
  try {
    await createOrGetReferralLink({
      referrerUserId: authoritativeUid,
      referrerDisplayName: mfResult.updatedUser.displayName,
      referrerPhone: blockValidation.primaryPhoneE164,
    });
  } catch {
    // Non-blocking referral link sync
  }

  return {
    user: mfResult.updatedUser,
    privateDetails: mfResult.privateDetails,
    mfCode: mfResult.mfCode,
    mfSequenceNumber: mfResult.mfSequenceNumber,
    newlyIssuedMfCode: mfResult.newlyIssuedMfCode,
  };
}

/**
 * Loads private identity details (`/users/{uid}/private_identity/details`) for the authenticated owner.
 */
export async function loadPrivateIdentityDetails(
  uid: string
): Promise<MfPrivateIdentityDetails | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'users', sanitizeDocId(uid), 'private_identity', 'details'));
    if (!snap.exists()) return null;
    return snap.data() as MfPrivateIdentityDetails;
  } catch {
    return null;
  }
}

/**
 * Sends OTP for Pessoa de Confiança ONLY when explicitly triggered by clicking
 * "[ENVIAR CÓDIGO DE CONFIRMAÇÃO]". Uses an isolated secondary Firebase Auth app
 * so the primary user's Firebase session and phone credential are NEVER altered.
 */
export async function requestTrustedContactOtpExplicit(params: {
  explicitButtonClicked: boolean;
  trustedPhoneRaw: string;
  trustedCountryCode: string;
  primaryPhoneE164: string;
  recaptchaContainer: HTMLElement | null;
}): Promise<{
  success: boolean;
  phoneE164: string;
  confirmationResult: ConfirmationResult | null;
  recaptchaVerifier: RecaptchaVerifier | null;
  message: string;
}> {
  const guard = canTriggerTrustedContactOtp({
    explicitButtonClicked: params.explicitButtonClicked,
    trustedPhoneRaw: params.trustedPhoneRaw,
    trustedCountryCode: params.trustedCountryCode,
    primaryPhoneE164: params.primaryPhoneE164,
  });

  if (!guard.allowed) {
    return {
      success: false,
      phoneE164: '',
      confirmationResult: null,
      recaptchaVerifier: null,
      message: guard.error || 'Número da Pessoa de Confiança inválido.',
    };
  }

  if (!params.recaptchaContainer) {
    return {
      success: false,
      phoneE164: guard.phoneE164,
      confirmationResult: null,
      recaptchaVerifier: null,
      message: 'Não foi possível inicializar a verificação de segurança.',
    };
  }

  let recaptcha: RecaptchaVerifier | null = null;
  try {
    const existingSecondary = getApps().find(
      (a) => a.name === TRUSTED_CONTACT_SECONDARY_APP_NAME
    );
    const secondaryApp =
      existingSecondary ||
      initializeApp(activeFirebaseConfig, TRUSTED_CONTACT_SECONDARY_APP_NAME);
    const secondaryAuth = getAuth(secondaryApp);

    params.recaptchaContainer.innerHTML = '';
    recaptcha = new RecaptchaVerifier(secondaryAuth, params.recaptchaContainer, {
      size: 'invisible',
    });

    const confirmationResult = await signInWithPhoneNumber(
      secondaryAuth,
      guard.phoneE164,
      recaptcha
    );

    return {
      success: true,
      phoneE164: guard.phoneE164,
      confirmationResult,
      recaptchaVerifier: recaptcha,
      message: `Código de confirmação enviado por SMS para ${guard.phoneE164}.`,
    };
  } catch (err) {
    if (recaptcha) {
      try {
        recaptcha.clear();
      } catch {
        // Ignore cleanup error
      }
    }
    const formatted = formatFirebasePhoneAuthError(err);
    return {
      success: false,
      phoneE164: guard.phoneE164,
      confirmationResult: null,
      recaptchaVerifier: null,
      message: formatted.userMessage,
    };
  }
}

/**
 * Confirms the 6-digit OTP received by the Pessoa de Confiança and marks
 * `trustedContact.status = 'confirmed'` in `/users/{uid}/private_identity/details`.
 */
export async function confirmTrustedContactOtpExplicit(params: {
  uid: string;
  code: string;
  expectedPhoneE164: string;
  confirmationResult: ConfirmationResult | null;
  trustedContactName?: string;
  trustedContactRelationship?: string;
  trustedContactCountryCode?: string;
}): Promise<{
  success: boolean;
  confirmedAtIso?: string;
  message: string;
}> {
  const cleanCode = (params.code ?? '').replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      success: false,
      message: 'Introduza o código de 6 dígitos enviado para a Pessoa de Confiança.',
    };
  }
  if (!params.confirmationResult) {
    return {
      success: false,
      message: 'Clique primeiro em "ENVIAR CÓDIGO DE CONFIRMAÇÃO".',
    };
  }

  try {
    const cred = await params.confirmationResult.confirm(cleanCode);
    const verifiedPhone = cred.user?.phoneNumber || '';

    // Cleanly sign out secondary isolated auth session immediately
    const existingSecondary = getApps().find(
      (a) => a.name === TRUSTED_CONTACT_SECONDARY_APP_NAME
    );
    if (existingSecondary) {
      try {
        await signOut(getAuth(existingSecondary));
        await deleteApp(existingSecondary);
      } catch {
        // Non-blocking cleanup
      }
    }

    if (verifiedPhone && params.expectedPhoneE164 && verifiedPhone !== params.expectedPhoneE164) {
      return {
        success: false,
        message: 'O número confirmado não corresponde ao número da Pessoa de Confiança indicado.',
      };
    }

    const confirmedAtIso = new Date().toISOString();
    const uid = sanitizeDocId(params.uid);
    const privateRef = doc(db, 'users', uid, 'private_identity', 'details');
    const snap = await getDoc(privateRef);
    if (snap.exists()) {
      const prev = snap.data() as MfPrivateIdentityDetails;
      await updateDoc(privateRef, {
        trustedContact: {
          ...prev.trustedContact,
          ...(params.trustedContactName ? { name: clampStr(params.trustedContactName, 120, '') } : {}),
          ...(params.trustedContactRelationship
            ? { relationship: clampStr(params.trustedContactRelationship, 60, '') }
            : {}),
          ...(params.trustedContactCountryCode
            ? { phoneCountryCode: clampStr(params.trustedContactCountryCode, 10, '+258') }
            : {}),
          phoneE164: params.expectedPhoneE164,
          status: 'confirmed',
          confirmedAtIso,
        },
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    try {
      await recordAuditLog({
        actorId: uid,
        actorName: params.trustedContactName || 'Utente MozFácil',
        operation: 'mf_trusted_contact_confirmed',
        targetCollection: 'users',
        targetRecordId: uid,
        details: 'Pessoa de Confiança confirmada explicitamente via OTP.',
      });
    } catch {
      // Non-blocking audit log
    }

    return {
      success: true,
      confirmedAtIso,
      message: 'Pessoa de Confiança confirmada com sucesso!',
    };
  } catch (err) {
    const formatted = formatFirebasePhoneAuthError(err);
    return {
      success: false,
      message: formatted.userMessage,
    };
  }
}

/**
 * Updates editable profile details from "Minha Identidade MF":
 * - Preserves the permanent Código MF identically.
 * - If trusted contact phone changed, resets trustedContact.status to 'pending' WITHOUT triggering OTP automatically.
 */
export async function updateMinhaIdentidadeProfile(params: {
  uid: string;
  fullName: string;
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter: string;
  streetOrAvenue: string;
  trustedContactName: string;
  trustedContactPhoneRaw: string;
  trustedContactCountryCode: string;
  trustedContactRelationship: string;
  safetySharingAutoEnabled?: boolean;
}): Promise<{ user: MozUser; privateDetails: MfPrivateIdentityDetails }> {
  const uid = sanitizeDocId(params.uid);
  const trustedCheck = normalizePhoneFlexible(
    params.trustedContactPhoneRaw,
    params.trustedContactCountryCode
  );
  if (!trustedCheck.valid) {
    throw new Error(trustedCheck.error || 'Telefone da Pessoa de Confiança inválido.');
  }

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private_identity', 'details');

  await runTransaction(db, async (tx) => {
    const [uSnap, pSnap] = await Promise.all([tx.get(userRef), tx.get(privateRef)]);
    if (!uSnap.exists()) {
      throw new Error('Conta não encontrada.');
    }
    const existingUser = uSnap.data() as MozUser;
    const primaryPhone = existingUser.whatsapp || existingUser.phone || '';
    if (primaryPhone && trustedCheck.e164 === primaryPhone) {
      throw new Error(
        'A Pessoa de Confiança não pode usar o mesmo telefone do seu contacto principal.'
      );
    }

    const existingPrivate = pSnap.exists()
      ? (pSnap.data() as MfPrivateIdentityDetails)
      : null;
    const phoneChanged = existingPrivate?.trustedContact?.phoneE164 !== trustedCheck.e164;
    const nextTrustedStatus: ContactConfirmationStatus = phoneChanged
      ? 'pending'
      : existingPrivate?.trustedContact?.status || 'pending';

    tx.update(userRef, {
      displayName: clampStr(params.fullName, 120, existingUser.displayName),
      province: clampStr(params.province, 80, ''),
      district: clampStr(params.district, 80, ''),
      neighborhood: clampStr(params.neighborhood, 100, ''),
      blockOrQuarter: clampStr(params.blockOrQuarter, 80, ''),
      streetOrAvenue: clampStr(params.streetOrAvenue, 200, ''),
      ...(typeof params.safetySharingAutoEnabled === 'boolean'
        ? { safetySharingAutoEnabled: params.safetySharingAutoEnabled }
        : {}),
      updatedAt: serverTimestamp(),
    });

    const nextPrivate = {
      id: 'details' as const,
      userId: uid,
      mfCode: existingUser.mfCode || '',
      primaryPhoneE164: primaryPhone,
      primaryPhoneCountryCode: existingUser.primaryPhoneCountryCode || '+258',
      primaryPhoneStatus: existingUser.primaryPhoneStatus || (existingUser.phoneVerified ? 'confirmed' : 'pending'),
      trustedContact: {
        name: clampStr(params.trustedContactName, 120, ''),
        phoneE164: trustedCheck.e164,
        phoneCountryCode: trustedCheck.countryCode,
        relationship: clampStr(params.trustedContactRelationship, 60, ''),
        status: nextTrustedStatus,
        confirmedAtIso: phoneChanged
          ? ''
          : existingPrivate?.trustedContact?.confirmedAtIso || '',
        lastOtpSentAtIso: existingPrivate?.trustedContact?.lastOtpSentAtIso || '',
      },
      residentialAddress: {
        province: clampStr(params.province, 80, ''),
        district: clampStr(params.district, 80, ''),
        neighborhood: clampStr(params.neighborhood, 100, ''),
        blockOrQuarter: clampStr(params.blockOrQuarter, 80, ''),
        streetOrAvenue: clampStr(params.streetOrAvenue, 200, ''),
      },
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
      ...(pSnap.exists() ? {} : { createdAt: serverTimestamp() }),
    };

    if (!pSnap.exists()) {
      tx.set(privateRef, nextPrivate);
    } else {
      tx.update(privateRef, nextPrivate);
    }

    if (existingUser.mfCode && isValidSequentialMfCode(existingUser.mfCode)) {
      const mfRef = doc(db, 'mf_codes', existingUser.mfCode);
      const mfSnap = await tx.get(mfRef);
      if (mfSnap.exists()) {
        tx.update(mfRef, {
          displayName: clampStr(params.fullName, 120, existingUser.displayName),
          ...(primaryPhone ? { maskedPhone: maskPhoneForPrivacy(primaryPhone) } : {}),
          ...(typeof params.safetySharingAutoEnabled === 'boolean'
            ? { safetySharingAutoEnabled: params.safetySharingAutoEnabled }
            : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
  });

  const [freshUser, freshPrivate] = await Promise.all([
    getDoc(userRef),
    getDoc(privateRef),
  ]);

  return {
    user: freshUser.data() as MozUser,
    privateDetails: freshPrivate.data() as MfPrivateIdentityDetails,
  };
}

/**
 * Changes the user's primary phone AFTER a verified OTP confirmation on Firebase Auth,
 * updating the phone deduplication index while strictly preserving the same immutable Código MF.
 */
export async function changePrimaryPhonePreservingMf(params: {
  uid: string;
  newPhoneRaw: string;
  newCountryCode: string;
}): Promise<{ user: MozUser; privateDetails: MfPrivateIdentityDetails | null }> {
  const uid = sanitizeDocId(params.uid);
  const check = normalizePhoneFlexible(params.newPhoneRaw, params.newCountryCode);
  if (!check.valid) {
    throw new Error(check.error || 'Novo número inválido.');
  }

  const dup = await checkPhoneAlreadyRegistered(check.e164, check.countryCode, uid);
  if (dup.belongsToDifferentUser) {
    throw new Error(
      'O novo número indicado já pertence a outra conta MOZFÁCIL e não pode ser duplicado.'
    );
  }

  const authPhone = auth.currentUser?.phoneNumber || '';
  if (!authPhone || authPhone !== check.e164) {
    throw new Error(
      'Confirme primeiro o novo número principal através do código OTP antes de guardar.'
    );
  }

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private_identity', 'details');
  const newIndexId = buildPhoneIndexDocId(check.e164);
  const newIndexRef = doc(db, 'mf_phone_index', newIndexId);

  await runTransaction(db, async (tx) => {
    const [uSnap, pSnap, newIdxSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(privateRef),
      tx.get(newIndexRef),
    ]);

    if (!uSnap.exists()) throw new Error('Conta não encontrada.');
    const existingUser = uSnap.data() as MozUser;

    if (newIdxSnap.exists()) {
      const idxData = newIdxSnap.data() as MfPhoneIndexRecord;
      if (idxData.userId && idxData.userId !== uid) {
        throw new Error('Este número já está associado a outro utilizador.');
      }
    }

    const oldPhone = existingUser.whatsapp || existingUser.phone || '';
    if (oldPhone && oldPhone !== check.e164) {
      const oldIdxId = buildPhoneIndexDocId(oldPhone);
      if (oldIdxId !== newIndexId) {
        const oldIdxRef = doc(db, 'mf_phone_index', oldIdxId);
        const oldIdxSnap = await tx.get(oldIdxRef);
        if (oldIdxSnap.exists() && (oldIdxSnap.data() as MfPhoneIndexRecord).userId === uid) {
          tx.delete(oldIdxRef);
        }
      }
    }

    if (!newIdxSnap.exists()) {
      tx.set(newIndexRef, {
        id: newIndexId,
        userId: uid,
        mfCode: existingUser.mfCode || '',
        accountStatus: existingUser.accountStatus || 'active',
        hasMfCode: Boolean(existingUser.mfCode),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      tx.update(newIndexRef, {
        userId: uid,
        mfCode: existingUser.mfCode || '',
        accountStatus: existingUser.accountStatus || 'active',
        hasMfCode: Boolean(existingUser.mfCode),
        updatedAt: serverTimestamp(),
      });
    }

    // Preserves existingUser.mfCode and existingUser.mfSequenceNumber untouched!
    tx.update(userRef, {
      phone: check.e164,
      whatsapp: check.e164,
      phoneVerified: true,
      primaryPhoneStatus: 'confirmed',
      primaryPhoneCountryCode: check.countryCode,
      updatedAt: serverTimestamp(),
    });

    if (pSnap.exists()) {
      tx.update(privateRef, {
        primaryPhoneE164: check.e164,
        primaryPhoneCountryCode: check.countryCode,
        primaryPhoneStatus: 'confirmed',
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    if (existingUser.mfCode && isValidSequentialMfCode(existingUser.mfCode)) {
      const mfRef = doc(db, 'mf_codes', existingUser.mfCode);
      const mfSnap = await tx.get(mfRef);
      if (mfSnap.exists()) {
        tx.update(mfRef, {
          maskedPhone: maskPhoneForPrivacy(check.e164),
          updatedAt: serverTimestamp(),
        });
      }
    }
  });

  const [freshUserSnap, freshPrivateSnap] = await Promise.all([
    getDoc(userRef),
    getDoc(privateRef),
  ]);

  try {
    await recordAuditLog({
      actorId: uid,
      actorName: (freshUserSnap.data() as MozUser)?.displayName || 'Utente',
      operation: 'mf_primary_phone_updated',
      targetCollection: 'users',
      targetRecordId: uid,
      details: `Contacto principal atualizado para ${check.e164} mantendo o Código MF ${(freshUserSnap.data() as MozUser)?.mfCode || 'atual'}.`,
    });
  } catch {
    // Non-blocking audit log
  }

  return {
    user: freshUserSnap.data() as MozUser,
    privateDetails: freshPrivateSnap.exists()
      ? (freshPrivateSnap.data() as MfPrivateIdentityDetails)
      : null,
  };
}

/**
 * Toggles automatic safety sharing preference in the user's profile and public MF projection.
 */
export async function toggleSafetySharingAutoPreferenceInDb(
  uid: string,
  enabled: boolean
): Promise<MozUser | null> {
  const cleanUid = sanitizeDocId(uid);
  const userRef = doc(db, 'users', cleanUid);

  await runTransaction(db, async (tx) => {
    const uSnap = await tx.get(userRef);
    if (!uSnap.exists()) {
      throw new Error('Conta não encontrada.');
    }
    const existingUser = uSnap.data() as MozUser;
    tx.update(userRef, {
      safetySharingAutoEnabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
    if (existingUser.mfCode && isValidSequentialMfCode(existingUser.mfCode)) {
      const mfRef = doc(db, 'mf_codes', existingUser.mfCode);
      const mfSnap = await tx.get(mfRef);
      if (mfSnap.exists()) {
        tx.update(mfRef, {
          safetySharingAutoEnabled: Boolean(enabled),
          updatedAt: serverTimestamp(),
        });
      }
    }
  });

  const fresh = await getDoc(userRef);
  return fresh.exists() ? (fresh.data() as MozUser) : null;
}

/**
 * Loads all modules, commercial pages, services, vehicles, accommodations, and tickets
 * associated with the user's single central MF identity.
 */
export async function loadMfAssociatedActivities(
  uid: string
): Promise<MfAssociatedActivityItem[]> {
  if (!uid) return [];
  const cleanUid = sanitizeDocId(uid);

  const queries = await Promise.allSettled([
    getDocs(query(collection(db, 'professional_profiles'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'companies'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'viagens_carriers'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'viagens_tickets'), where('passengerUserId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'rentacar_vehicles'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'imoveis_listings'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'onde_dormir_establishments'), where('ownerId', '==', cleanUid), limit(25))),
    getDocs(query(collection(db, 'moz_moda_stores'), where('ownerId', '==', cleanUid), limit(25))),
  ]);

  const items: MfAssociatedActivityItem[] = [];

  const statusPt = (raw?: string) => {
    switch (raw) {
      case 'published':
      case 'approved':
      case 'valid':
        return 'Ativo / Publicado';
      case 'pending_review':
      case 'pending':
        return 'Em revisão';
      case 'draft':
        return 'Rascunho';
      case 'used':
        return 'Utilizado';
      case 'rejected':
      case 'suspended':
      case 'cancelled':
        return 'Suspenso / Inativo';
      default:
        return raw || 'Ativo';
    }
  };

  // 0: Professionals
  if (queries[0].status === 'fulfilled') {
    queries[0].value.forEach((d) => {
      const data = d.data() as { id?: string; displayName?: string; primaryCategoryName?: string; publicationStatus?: string };
      items.push({
        id: `prof_${d.id}`,
        moduleKey: 'professionals',
        moduleLabel: 'Profissionais e Serviços',
        title: data.displayName || 'Perfil Profissional',
        subtitle: data.primaryCategoryName || 'Prestador de serviços',
        statusLabel: statusPt(data.publicationStatus),
      });
    });
  }

  // 1: Companies
  if (queries[1].status === 'fulfilled') {
    queries[1].value.forEach((d) => {
      const data = d.data() as { tradeName?: string; displayName?: string; officialName?: string; primaryCategoryName?: string; publicationStatus?: string };
      items.push({
        id: `comp_${d.id}`,
        moduleKey: 'companies',
        moduleLabel: 'Empresas e Instituições',
        title: data.tradeName || data.displayName || data.officialName || 'Empresa',
        subtitle: data.primaryCategoryName || 'Entidade registada',
        statusLabel: statusPt(data.publicationStatus),
      });
    });
  }

  // 2: Viagens Carriers
  if (queries[2].status === 'fulfilled') {
    queries[2].value.forEach((d) => {
      const data = d.data() as { name?: string; headOfficeProvince?: string; status?: string };
      items.push({
        id: `vcar_${d.id}`,
        moduleKey: 'viagens_carrier',
        moduleLabel: 'Viagens Moçambique · Transportadora',
        title: data.name || 'Transportadora',
        subtitle: data.headOfficeProvince || 'Transporte Interprovincial',
        statusLabel: statusPt(data.status),
        operationalCode: d.id,
      });
    });
  }

  // 3: Viagens Tickets
  if (queries[3].status === 'fulfilled') {
    queries[3].value.forEach((d) => {
      const data = d.data() as { mfCode?: string; originProvince?: string; destinationProvince?: string; departureDate?: string; status?: string };
      items.push({
        id: `vtkt_${d.id}`,
        moduleKey: 'viagens_tickets',
        moduleLabel: 'Viagens Moçambique · Bilhete',
        title: `${data.originProvince || ''} → ${data.destinationProvince || ''}`,
        subtitle: data.departureDate || '',
        statusLabel: statusPt(data.status),
        operationalCode: data.mfCode,
      });
    });
  }

  // 4: Rent-a-Car
  if (queries[4].status === 'fulfilled') {
    queries[4].value.forEach((d) => {
      const data = d.data() as { title?: string; brand?: string; model?: string; province?: string; status?: string };
      items.push({
        id: `rac_${d.id}`,
        moduleKey: 'rent_a_car',
        moduleLabel: 'Rent-a-Car',
        title: data.title || `${data.brand || ''} ${data.model || ''}`.trim() || 'Viatura',
        subtitle: data.province || 'Aluguer de viaturas',
        statusLabel: statusPt(data.status),
      });
    });
  }

  // 5: Imóveis
  if (queries[5].status === 'fulfilled') {
    queries[5].value.forEach((d) => {
      const data = d.data() as { title?: string; province?: string; district?: string; status?: string };
      items.push({
        id: `imv_${d.id}`,
        moduleKey: 'imoveis',
        moduleLabel: 'MOZFÁCIL Imóveis',
        title: data.title || 'Imóvel / Terreno',
        subtitle: [data.district, data.province].filter(Boolean).join(', '),
        statusLabel: statusPt(data.status),
      });
    });
  }

  // 6: Onde Dormir
  if (queries[6].status === 'fulfilled') {
    queries[6].value.forEach((d) => {
      const data = d.data() as { name?: string; category?: string; province?: string; status?: string };
      items.push({
        id: `od_${d.id}`,
        moduleKey: 'onde_dormir',
        moduleLabel: 'Onde Dormir',
        title: data.name || 'Alojamento',
        subtitle: [data.category, data.province].filter(Boolean).join(' · '),
        statusLabel: statusPt(data.status),
      });
    });
  }

  // 7: MOZ MODA
  if (queries[7].status === 'fulfilled') {
    queries[7].value.forEach((d) => {
      const data = d.data() as { storeName?: string; name?: string; province?: string; status?: string };
      items.push({
        id: `moda_${d.id}`,
        moduleKey: 'moz_moda',
        moduleLabel: 'MOZ MODA',
        title: data.storeName || data.name || 'Loja / Atelier',
        subtitle: data.province || 'Moda & Comércio',
        statusLabel: statusPt(data.status),
      });
    });
  }

  return items;
}
