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

async function postMfIdentityApi<T extends Record<string, unknown>>(
  body: Record<string, unknown>
): Promise<T> {
  const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
  if (!idToken) {
    throw new Error('Sessão autenticada obrigatória para operar na Identidade Digital MF.');
  }
  const resp = await fetch('/api/mf-identity', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = (await resp.json().catch(() => ({}))) as T & {
    ok?: boolean;
    message?: string;
  };
  if (!resp.ok || data.ok === false) {
    throw new Error(
      data.message || `Falha na operação de Identidade MF (HTTP ${resp.status}).`
    );
  }
  return data;
}

/**
 * Checks whether a normalized phone number is already registered via backend HMAC index (`/api/mf-identity`).
 * Fails closed when unauthenticated or server HMAC unavailable — never leaks PII.
 */
export async function checkPhoneAlreadyRegistered(
  rawPhone: string,
  countryCode = '+258',
  _currentUid?: string | null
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

  try {
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : '';
    if (!idToken) {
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

    const resp = await fetch('/api/mf-identity', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        action: 'check_phone',
        phoneE164: check.e164,
        countryCode: check.countryCode,
      }),
    });

    if (!resp.ok) {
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

    const data = (await resp.json()) as {
      ok?: boolean;
      exists?: boolean;
      belongsToDifferentUser?: boolean;
      hasMfCode?: boolean;
      accountStatus?: MfAccountStatus;
    };

    return {
      checked: Boolean(data.ok),
      validFormat: true,
      phoneE164: check.e164,
      formattedDisplay: check.formattedDisplay,
      exists: Boolean(data.exists),
      belongsToDifferentUser: Boolean(data.belongsToDifferentUser),
      hasMfCode: Boolean(data.hasMfCode),
      ...(data.accountStatus ? { accountStatus: data.accountStatus } : {}),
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
 * Public-safe MF lookup by sequential Código MF via `/api/mf-identity?mfCode=...`.
 * Returns strictly `{ found, mfCode, displayName, accountStatus }` — never UIDs, phones, or preferences.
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
    const resp = await fetch(
      `/api/mf-identity?mfCode=${encodeURIComponent(cleanCode)}`,
      { method: 'GET' }
    );
    if (!resp.ok) {
      return {
        found: false,
        mfCode: cleanCode,
        displayName: '',
        accountStatus: 'unknown',
      };
    }
    const payload = (await resp.json()) as Partial<PublicMfLookupProjection>;
    if (!payload.found) {
      return {
        found: false,
        mfCode: cleanCode,
        displayName: '',
        accountStatus: 'unknown',
      };
    }
    return sanitizePublicMfLookupResult({
      mfCode: payload.mfCode || cleanCode,
      displayName: payload.displayName,
      accountStatus: payload.accountStatus || 'active',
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

  // 1. Try sequential MF registry via backend public lookup first (e.g., MF-12)
  if (isValidSequentialMfCode(clean)) {
    const pub = await lookupPublicMfCode(clean);
    if (pub.found) {
      if (pub.accountStatus === 'inactive') {
        return {
          valid: false,
          error: `O código de indicação ${clean} pertence a uma conta inativa.`,
        };
      }
      const link = await resolveReferralLinkByIdOrCode({ code: clean });
      if (link && params.currentUid && link.referrerUserId === params.currentUid) {
        return {
          valid: false,
          error: 'Auto-indicação não permitida: o código MF pertence à sua própria conta.',
        };
      }
      return {
        valid: true,
        ...(link?.referrerUserId ? { referrerUserId: link.referrerUserId } : {}),
        referrerDisplayName: pub.displayName,
        mfCode: pub.mfCode,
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
 * Authoritatively allocates a sequential permanent Código MF (`MF-1`, `MF-2`, ...)
 * or syncs identity details strictly via `/api/mf-identity` (`action: 'issue_or_sync'`).
 * Never writes directly to `mf_identity_meta`, `mf_phone_index`, or `mf_codes` from the client.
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
  const uid = sanitizeDocId(auth.currentUser?.uid || params.uid);
  const res = await postMfIdentityApi<{
    ok: boolean;
    mfCode: string;
    sequenceNumber: number | null;
    alreadyIssued: boolean;
  }>({
    action: 'issue_or_sync',
    displayName: clampStr(params.displayName, VALIDATION_LIMITS.DISPLAY_NAME_MAX, 'Utente MozFácil'),
    primaryPhoneE164: params.primaryPhoneE164,
    primaryPhoneCountryCode: params.primaryPhoneCountryCode,
    trustedContact: {
      name: clampStr(params.trustedContactName, 120, ''),
      phoneE164: clampStr(params.trustedContactPhoneE164, 40, ''),
      phoneCountryCode: clampStr(params.trustedContactCountryCode, 10, '+258'),
      relationship: clampStr(params.trustedContactRelationship, 60, ''),
    },
    residentialAddress: {
      province: clampStr(params.province, 80, ''),
      district: clampStr(params.district, 80, ''),
      neighborhood: clampStr(params.neighborhood, 100, ''),
      blockOrQuarter: clampStr(params.blockOrQuarter, 80, ''),
      streetOrAvenue: clampStr(params.streetOrAvenue, 200, ''),
    },
    referredByMfCode: params.referredByMfCode || '',
    safetySharingAutoEnabled: Boolean(params.safetySharingAutoEnabled),
    termsAccepted: true,
    privacyPolicyAccepted: true,
    termsVersion: CURRENT_TERMS_VERSION,
    privacyPolicyVersion: CURRENT_PRIVACY_POLICY_VERSION,
  });

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private_identity', 'details');
  const [freshUserSnap, freshPrivateSnap] = await Promise.all([
    getDoc(userRef),
    getDoc(privateRef),
  ]);

  const updatedUser = freshUserSnap.data() as MozUser;
  const privateDetails = freshPrivateSnap.data() as MfPrivateIdentityDetails;

  return {
    mfCode: res.mfCode || updatedUser?.mfCode || '',
    mfSequenceNumber:
      typeof res.sequenceNumber === 'number'
        ? res.sequenceNumber
        : typeof updatedUser?.mfSequenceNumber === 'number'
          ? updatedUser.mfSequenceNumber
          : null,
    newlyIssuedMfCode: Boolean(res.mfCode && !res.alreadyIssued),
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
 * Loads private identity details (`/users/{uid}/private_identity/details`) strictly for the authenticated owner.
 */
export async function loadPrivateIdentityDetails(
  uid: string
): Promise<MfPrivateIdentityDetails | null> {
  if (!uid) return null;
  const cleanUid = sanitizeDocId(uid);
  if (!auth.currentUser || auth.currentUser.uid !== cleanUid) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'users', cleanUid, 'private_identity', 'details'));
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
    const secondaryIdToken = cred.user ? await cred.user.getIdToken() : '';

    // Cleanly sign out secondary isolated auth session immediately after obtaining proof token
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

    if (!secondaryIdToken) {
      return {
        success: false,
        message: 'Prova criptográfica OTP indisponível. Solicite novo código SMS.',
      };
    }

    const serverConfirm = await postMfIdentityApi<{
      ok: boolean;
      confirmedAtIso?: string;
      status?: string;
    }>({
      action: 'confirm_trusted_contact',
      trustedPhoneE164: params.expectedPhoneE164,
      countryCode: params.trustedContactCountryCode || '+258',
      secondaryIdToken,
      trustedName: params.trustedContactName || '',
      trustedRelationship: params.trustedContactRelationship || 'Outro',
    });

    return {
      success: Boolean(serverConfirm.ok),
      confirmedAtIso: serverConfirm.confirmedAtIso || new Date().toISOString(),
      message: 'Pessoa de Confiança confirmada no servidor com sucesso!',
    };
  } catch (err) {
    const formatted = formatFirebasePhoneAuthError(err);
    return {
      success: false,
      message: err instanceof Error && err.message ? err.message : formatted.userMessage,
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
 * Changes the user's primary phone AFTER verified OTP confirmation on Firebase Auth,
 * strictly via backend `/api/mf-identity` (`change_primary_phone`), preserving the immutable Código MF.
 */
export async function changePrimaryPhonePreservingMf(params: {
  uid: string;
  newPhoneRaw: string;
  newCountryCode: string;
}): Promise<{ user: MozUser; privateDetails: MfPrivateIdentityDetails | null }> {
  const uid = sanitizeDocId(auth.currentUser?.uid || params.uid);
  const check = normalizePhoneFlexible(params.newPhoneRaw, params.newCountryCode);
  if (!check.valid) {
    throw new Error(check.error || 'Novo número inválido.');
  }

  const authPhone = auth.currentUser?.phoneNumber || '';
  if (!authPhone || authPhone !== check.e164) {
    throw new Error(
      'Confirme primeiro o novo número principal através do código OTP antes de guardar.'
    );
  }

  await postMfIdentityApi<{ ok: boolean }>({
    action: 'change_primary_phone',
    newPhoneE164: check.e164,
    newCountryCode: check.countryCode,
  });

  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private_identity', 'details');
  const [freshUserSnap, freshPrivateSnap] = await Promise.all([
    getDoc(userRef),
    getDoc(privateRef),
  ]);

  return {
    user: freshUserSnap.data() as MozUser,
    privateDetails: freshPrivateSnap.exists()
      ? (freshPrivateSnap.data() as MfPrivateIdentityDetails)
      : null,
  };
}

/**
 * Toggles automatic safety sharing preference strictly inside the owner's private `/users/{uid}` document.
 * Never exposes `safetySharingAutoEnabled` to public `/mf_codes`.
 */
export async function toggleSafetySharingAutoPreferenceInDb(
  uid: string,
  enabled: boolean
): Promise<MozUser | null> {
  const cleanUid = sanitizeDocId(auth.currentUser?.uid || uid);
  const userRef = doc(db, 'users', cleanUid);

  await runTransaction(db, async (tx) => {
    const uSnap = await tx.get(userRef);
    if (!uSnap.exists()) {
      throw new Error('Conta não encontrada.');
    }
    tx.update(userRef, {
      safetySharingAutoEnabled: Boolean(enabled),
      updatedAt: serverTimestamp(),
    });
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
