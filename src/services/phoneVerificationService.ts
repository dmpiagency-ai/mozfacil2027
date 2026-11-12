import {
  ConfirmationResult,
  PhoneAuthProvider,
  RecaptchaVerifier,
  User as FirebaseUser,
  linkWithPhoneNumber,
  signInWithCredential,
  signInWithPhoneNumber,
  unlink,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  formatFirebasePhoneAuthError,
  OtpVerificationChannel,
  validateMozambiquePhone,
} from '../firebase';

export const OTP_DIGITS_LENGTH = 6;
export const OTP_EXPIRATION_MS = 5 * 60 * 1000; // 5 minutes
export const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5; // Maximum 5 confirmation attempts per challenge
export const OTP_MAX_REQUESTS_PER_WINDOW = 5; // Rate limit per phone/UID within 15 minutes
export const OTP_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export type PhoneVerificationLifecycleStatus =
  | 'pending'
  | 'verified'
  | 'expired'
  | 'failed';

export type OtpSmsProviderType = 'firebase_phone_auth' | 'disabled';
export type OtpWhatsAppProviderType = 'twilio_verify' | 'disabled';

export interface OtpEnvironmentConfig {
  otpEnabled: boolean;
  smsProvider: OtpSmsProviderType;
  whatsappProvider: OtpWhatsAppProviderType;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  functionsBaseUrl: string;
}

/**
 * Reads development vs production OTP & provider readiness flags from environment variables.
 * Never exposes provider secrets in frontend code.
 */
export function getOtpEnvironmentConfig(
  overrides?: Partial<Record<string, string | undefined>>
): OtpEnvironmentConfig {
  const metaEnv =
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};
  const procEnv =
    typeof process !== 'undefined' && process.env
      ? (process.env as Record<string, string | undefined>)
      : {};
  const merged = { ...procEnv, ...metaEnv, ...(overrides || {}) };

  const parseBool = (val: string | undefined, defaultVal: boolean): boolean => {
    if (val === undefined || val === '') return defaultVal;
    const norm = val.trim().toLowerCase();
    return norm === 'true' || norm === '1' || norm === 'yes';
  };

  const otpEnabled = parseBool(merged.VITE_OTP_ENABLED ?? merged.OTP_ENABLED, true);
  const rawSmsProvider = (
    merged.VITE_OTP_SMS_PROVIDER ??
    merged.OTP_SMS_PROVIDER ??
    'firebase_phone_auth'
  )
    .trim()
    .toLowerCase();
  const rawWhatsappProvider = (
    merged.VITE_OTP_WHATSAPP_PROVIDER ??
    merged.OTP_WHATSAPP_PROVIDER ??
    'twilio_verify'
  )
    .trim()
    .toLowerCase();

  const smsProvider: OtpSmsProviderType =
    rawSmsProvider === 'disabled' ? 'disabled' : 'firebase_phone_auth';
  const whatsappProvider: OtpWhatsAppProviderType =
    rawWhatsappProvider === 'disabled' ? 'disabled' : 'twilio_verify';

  const smsEnabled = parseBool(merged.VITE_OTP_SMS_ENABLED ?? merged.OTP_SMS_ENABLED, false);
  const whatsappEnabled = parseBool(
    merged.VITE_OTP_WHATSAPP_ENABLED ?? merged.OTP_WHATSAPP_ENABLED,
    false
  );
  const functionsBaseUrl = (merged.VITE_FUNCTIONS_BASE_URL || '').trim().replace(/\/+$/, '');

  return {
    otpEnabled,
    smsProvider,
    whatsappProvider,
    smsEnabled,
    whatsappEnabled,
    functionsBaseUrl,
  };
}

/**
 * Non-secret verification challenge state record.
 * CRITICAL: Never stores raw OTP codes or provider secrets.
 */
export interface PhoneVerificationChallengeRecord {
  challengeId: string;
  uid: string;
  phoneE164: string;
  formattedDisplay: string;
  channel: OtpVerificationChannel;
  provider: 'firebase_phone_auth' | 'twilio_verify';
  status: PhoneVerificationLifecycleStatus;
  attemptCount: number;
  maxAttempts: number;
  createdAtMs: number;
  expiresAtMs: number;
  resendAvailableAtMs: number;
  consumedAtMs: number | null;
}

interface ActiveChallengeRuntimeEntry {
  record: PhoneVerificationChallengeRecord;
  firebaseConfirmation: ConfirmationResult | null;
}

const activeChallengesById = new Map<string, ActiveChallengeRuntimeEntry>();
const latestChallengeIdByPhone = new Map<string, string>();
const requestHistoryByKey = new Map<string, number[]>();

function sanitizeChallengeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function checkAndRecordRateLimit(key: string, nowMs: number): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const existing = (requestHistoryByKey.get(key) || []).filter(
    (ts) => nowMs - ts < OTP_RATE_LIMIT_WINDOW_MS
  );
  if (existing.length >= OTP_MAX_REQUESTS_PER_WINDOW) {
    const oldest = existing[0] || nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((OTP_RATE_LIMIT_WINDOW_MS - (nowMs - oldest)) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }
  existing.push(nowMs);
  requestHistoryByKey.set(key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}

async function persistChallengeMetadataToFirestore(
  record: PhoneVerificationChallengeRecord
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== record.uid) return;
  try {
    const ref = doc(db, 'phone_verification_challenges', record.challengeId);
    await setDoc(
      ref,
      {
        id: record.challengeId,
        uid: record.uid,
        phoneE164: record.phoneE164,
        channel: record.channel,
        provider: record.provider,
        status: record.status,
        attemptCount: record.attemptCount,
        maxAttempts: record.maxAttempts,
        expiresAt: Timestamp.fromMillis(record.expiresAtMs),
        resendAvailableAt: Timestamp.fromMillis(record.resendAvailableAtMs),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch {
    // Non-blocking if user is not yet authenticated or offline
  }
}

async function updateChallengeMetadataInFirestore(
  challengeId: string,
  uid: string,
  updates: {
    status: PhoneVerificationLifecycleStatus;
    attemptCount: number;
  }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  try {
    const ref = doc(db, 'phone_verification_challenges', challengeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: updates.status,
        attemptCount: updates.attemptCount,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking metadata sync
  }
}

export interface SendPhoneVerificationInput {
  rawPhone: string;
  channel: OtpVerificationChannel;
  recaptchaContainer?: HTMLElement | null;
  existingRecaptchaVerifier?: RecaptchaVerifier | null;
  allowUnauthenticatedSignIn?: boolean;
  envOverrides?: Partial<Record<string, string | undefined>>;
}

export interface SendPhoneVerificationResult {
  success: boolean;
  status: PhoneVerificationLifecycleStatus | 'already_verified';
  challengeId: string | null;
  phoneE164: string;
  formattedDisplay: string;
  channel: OtpVerificationChannel;
  cooldownSeconds: number;
  expiresAtMs: number | null;
  confirmationResult: ConfirmationResult | null;
  recaptchaVerifier: RecaptchaVerifier | null;
  userMessage: string;
  errorCode?: string;
}

export interface ConfirmPhoneVerificationInput {
  challengeId?: string | null;
  rawPhone: string;
  code: string;
  confirmationResult?: ConfirmationResult | null;
  allowUnauthenticatedSignIn?: boolean;
  envOverrides?: Partial<Record<string, string | undefined>>;
}

export interface ConfirmPhoneVerificationResult {
  success: boolean;
  status: PhoneVerificationLifecycleStatus;
  phoneE164: string;
  verifiedUid: string | null;
  remainingAttempts: number;
  userMessage: string;
  errorCode?: string;
}

/**
 * B. Independent WhatsApp Verification Adapter (Twilio Verify / Backend Function).
 * Never generates OTP codes in the frontend and never exposes provider credentials in React.
 * Remains disabled until OTP_WHATSAPP_ENABLED=true and external WhatsApp Business sender is configured.
 */
export async function requestWhatsAppVerification(params: {
  phoneE164?: string;
  phoneNumber?: string;
  formattedDisplay?: string;
  envOverrides?: Partial<Record<string, string | undefined>>;
}): Promise<{
  accepted: boolean;
  challengeId: string | null;
  userMessage: string;
  message: string;
  errorCode?: string;
}> {
  const effectivePhone = (params.phoneE164 || params.phoneNumber || '').trim();
  const displayPhone = params.formattedDisplay || effectivePhone;
  const cfg = getOtpEnvironmentConfig(params.envOverrides);
  if (!cfg.otpEnabled || !cfg.whatsappEnabled || cfg.whatsappProvider === 'disabled') {
    const msg =
      'A verificação por WhatsApp aguarda configuração do fornecedor externo (Twilio Verify / WhatsApp Business). Por favor, selecione a opção SMS para verificar o seu número.';
    return {
      accepted: false,
      challengeId: null,
      errorCode: 'whatsapp/provider-not-configured',
      userMessage: msg,
      message: msg,
    };
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    const msg = 'Inicie sessão antes de solicitar o código de verificação.';
    return {
      accepted: false,
      challengeId: null,
      errorCode: 'auth/unauthenticated',
      userMessage: msg,
      message: msg,
    };
  }

  try {
    const idToken = await currentUser.getIdToken();
    const endpoint = cfg.functionsBaseUrl
      ? `${cfg.functionsBaseUrl}/requestPhoneVerification`
      : '/api/verification/whatsapp/request';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        phoneE164: effectivePhone,
        channel: 'whatsapp',
      }),
    });

    if (!response.ok) {
      const msg =
        'O serviço de verificação por WhatsApp não está disponível neste momento. Utilize a verificação por SMS.';
      return {
        accepted: false,
        challengeId: null,
        errorCode: 'whatsapp/provider-error',
        userMessage: msg,
        message: msg,
      };
    }

    const data = (await response.json()) as {
      accepted?: boolean;
      challengeId?: string;
      message?: string;
    };

    if (!data.accepted || !data.challengeId) {
      const msg =
        data.message ||
        'Não foi possível enviar o código por WhatsApp. Utilize a verificação por SMS.';
      return {
        accepted: false,
        challengeId: null,
        errorCode: 'whatsapp/request-rejected',
        userMessage: msg,
        message: msg,
      };
    }

    const msg = `Código de verificação enviado para ${displayPhone}.`;
    return {
      accepted: true,
      challengeId: data.challengeId,
      userMessage: msg,
      message: msg,
    };
  } catch {
    const msg =
      'Falha de ligação ao serviço de verificação WhatsApp. Verifique a sua internet ou utilize SMS.';
    return {
      accepted: false,
      challengeId: null,
      errorCode: 'whatsapp/network-error',
      userMessage: msg,
      message: msg,
    };
  }
}

export async function verifyWhatsAppCode(params: {
  challengeId?: string;
  phoneE164?: string;
  phoneNumber?: string;
  code: string;
  envOverrides?: Partial<Record<string, string | undefined>>;
}): Promise<{
  verified: boolean;
  userMessage: string;
  message: string;
  errorCode?: string;
}> {
  const effectivePhone = (params.phoneE164 || params.phoneNumber || '').trim();
  const cfg = getOtpEnvironmentConfig(params.envOverrides);
  if (!cfg.otpEnabled || !cfg.whatsappEnabled || cfg.whatsappProvider === 'disabled') {
    const msg =
      'O fornecedor de verificação por WhatsApp não está ativo. Utilize a verificação por SMS.';
    return {
      verified: false,
      errorCode: 'whatsapp/provider-not-configured',
      userMessage: msg,
      message: msg,
    };
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    const msg = 'Sessão expirada. Inicie sessão novamente.';
    return {
      verified: false,
      errorCode: 'auth/unauthenticated',
      userMessage: msg,
      message: msg,
    };
  }

  try {
    const idToken = await currentUser.getIdToken();
    const endpoint = cfg.functionsBaseUrl
      ? `${cfg.functionsBaseUrl}/verifyPhoneVerification`
      : '/api/verification/whatsapp/verify';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        challengeId: params.challengeId || '',
        phoneE164: effectivePhone,
        code: params.code,
        channel: 'whatsapp',
      }),
    });

    if (!response.ok) {
      const msg = 'O código introduzido está incorreto ou expirou.';
      return {
        verified: false,
        errorCode: 'auth/invalid-verification-code',
        userMessage: msg,
        message: msg,
      };
    }

    const data = (await response.json()) as {
      verified?: boolean;
      message?: string;
    };

    if (!data.verified) {
      const msg = data.message || 'O código introduzido está incorreto.';
      return {
        verified: false,
        errorCode: 'auth/invalid-verification-code',
        userMessage: msg,
        message: msg,
      };
    }

    await currentUser.getIdToken(true);
    await currentUser.reload();

    const msg = 'Número verificado com sucesso.';
    return {
      verified: true,
      userMessage: msg,
      message: msg,
    };
  } catch {
    const msg = 'Falha de ligação à rede ao confirmar o código. Tente novamente.';
    return {
      verified: false,
      errorCode: 'auth/network-request-failed',
      userMessage: msg,
      message: msg,
    };
  }
}

/**
 * C. Common Verification Interface — 1. sendVerification
 * Handles both SMS (Firebase Phone Auth) and WhatsApp (Twilio Verify backend adapter)
 * without generating any fake frontend OTP codes.
 */
export async function sendVerification(
  input: SendPhoneVerificationInput
): Promise<SendPhoneVerificationResult> {
  const phoneValidation = validateMozambiquePhone(input.rawPhone);
  if (!phoneValidation.valid) {
    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: '',
      formattedDisplay: '',
      channel: input.channel,
      cooldownSeconds: 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: 'auth/invalid-phone-number',
      userMessage:
        phoneValidation.error ||
        'Introduza um número de telefone válido de Moçambique (+258 82/83/84/85/86/87 XXX XXXX).',
    };
  }

  const e164Phone = phoneValidation.e164;
  const formattedDisplay = phoneValidation.formattedDisplay;
  const nowMs = Date.now();
  const uid = auth.currentUser?.uid || 'anonymous_signin';

  // If the current authenticated Firebase user already has this exact E.164 phone linked and verified
  if (auth.currentUser?.phoneNumber === e164Phone) {
    try {
      await auth.currentUser.getIdToken(true);
    } catch {
      // Ignore offline refresh warning
    }
    return {
      success: true,
      status: 'already_verified',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: input.channel,
      cooldownSeconds: 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      userMessage: `O número ${formattedDisplay} já se encontra verificado na sua conta.`,
    };
  }

  // Enforce 60-second resend cooldown on existing pending challenge for this phone
  const existingChallengeId = latestChallengeIdByPhone.get(e164Phone);
  if (existingChallengeId) {
    const existingEntry = activeChallengesById.get(existingChallengeId);
    if (existingEntry && existingEntry.record.status === 'pending') {
      const remainingCooldown = Math.ceil(
        (existingEntry.record.resendAvailableAtMs - nowMs) / 1000
      );
      if (remainingCooldown > 0) {
        return {
          success: false,
          status: 'pending',
          challengeId: existingEntry.record.challengeId,
          phoneE164: e164Phone,
          formattedDisplay,
          channel: input.channel,
          cooldownSeconds: remainingCooldown,
          expiresAtMs: existingEntry.record.expiresAtMs,
          confirmationResult: existingEntry.firebaseConfirmation,
          recaptchaVerifier: input.existingRecaptchaVerifier || null,
          errorCode: 'otp/cooldown-active',
          userMessage: `Reenvio temporariamente indisponível. Aguarde ${remainingCooldown}s antes de pedir um novo código.`,
        };
      }
    }
  }

  // Rate limit by phone number and account UID
  const phoneRate = checkAndRecordRateLimit(`phone:${e164Phone}`, nowMs);
  const uidRate = checkAndRecordRateLimit(`uid:${uid}`, nowMs);
  if (!phoneRate.allowed || !uidRate.allowed) {
    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: input.channel,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: 'auth/too-many-requests',
      userMessage:
        'Demasiados pedidos de verificação para este número ou conta. Aguarde alguns minutos antes de tentar novamente.',
    };
  }

  const cfg = getOtpEnvironmentConfig(input.envOverrides);
  if (!cfg.otpEnabled) {
    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: input.channel,
      cooldownSeconds: 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: 'otp/disabled',
      userMessage: 'O serviço de verificação de código está temporariamente desativado.',
    };
  }

  // Channel B: WhatsApp via independent provider adapter
  if (input.channel === 'whatsapp') {
    const waRes = await requestWhatsAppVerification({
      phoneE164: e164Phone,
      formattedDisplay,
      envOverrides: input.envOverrides,
    });

    if (!waRes.accepted || !waRes.challengeId) {
      return {
        success: false,
        status: 'failed',
        challengeId: null,
        phoneE164: e164Phone,
        formattedDisplay,
        channel: 'whatsapp',
        cooldownSeconds: 0,
        expiresAtMs: null,
        confirmationResult: null,
        recaptchaVerifier: null,
        errorCode: waRes.errorCode,
        userMessage: waRes.userMessage,
      };
    }

    const record: PhoneVerificationChallengeRecord = {
      challengeId: sanitizeChallengeId(waRes.challengeId),
      uid,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'whatsapp',
      provider: 'twilio_verify',
      status: 'pending',
      attemptCount: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + OTP_EXPIRATION_MS,
      resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000,
      consumedAtMs: null,
    };

    activeChallengesById.set(record.challengeId, {
      record,
      firebaseConfirmation: null,
    });
    latestChallengeIdByPhone.set(e164Phone, record.challengeId);
    await persistChallengeMetadataToFirestore(record);

    return {
      success: true,
      status: 'pending',
      challengeId: record.challengeId,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'whatsapp',
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      expiresAtMs: record.expiresAtMs,
      confirmationResult: null,
      recaptchaVerifier: null,
      userMessage: waRes.userMessage,
    };
  }

  // Channel A: Firebase Phone Authentication SMS
  if (cfg.smsProvider === 'disabled') {
    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'sms',
      cooldownSeconds: 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: 'sms/provider-disabled',
      userMessage: 'O fornecedor de envio de SMS está desativado na configuração atual.',
    };
  }

  if (!auth.currentUser && !input.allowUnauthenticatedSignIn) {
    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'sms',
      cooldownSeconds: 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: 'auth/unauthenticated',
      userMessage:
        'Inicie sessão com a sua conta antes de associar e verificar o número de telefone.',
    };
  }

  let activeRecaptcha = input.existingRecaptchaVerifier || null;
  try {
    if (
      auth.currentUser?.providerData.some((p) => p.providerId === 'phone') &&
      auth.currentUser.phoneNumber !== e164Phone
    ) {
      try {
        await unlink(auth.currentUser, 'phone');
      } catch {
        // Proceed if already unlinked
      }
    }

    if (activeRecaptcha) {
      try {
        activeRecaptcha.clear();
      } catch {
        // Ignore clear errors
      }
      activeRecaptcha = null;
    }

    if (input.recaptchaContainer) {
      input.recaptchaContainer.innerHTML = '';
      activeRecaptcha = new RecaptchaVerifier(auth, input.recaptchaContainer, {
        size: 'invisible',
      });
    }

    if (!activeRecaptcha) {
      throw new Error('Não foi possível inicializar o verificador reCAPTCHA.');
    }

    // Prefer linking the phone number to the existing authenticated Firebase user
    const confirmationResult = auth.currentUser
      ? await linkWithPhoneNumber(auth.currentUser, e164Phone, activeRecaptcha)
      : await signInWithPhoneNumber(auth, e164Phone, activeRecaptcha);

    const challengeId = sanitizeChallengeId(
      `chal_sms_${uid}_${e164Phone.replace(/\D/g, '')}_${nowMs}`
    );
    const record: PhoneVerificationChallengeRecord = {
      challengeId,
      uid,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'sms',
      provider: 'firebase_phone_auth',
      status: 'pending',
      attemptCount: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      createdAtMs: nowMs,
      expiresAtMs: nowMs + OTP_EXPIRATION_MS,
      resendAvailableAtMs: nowMs + OTP_RESEND_COOLDOWN_SECONDS * 1000,
      consumedAtMs: null,
    };

    activeChallengesById.set(challengeId, {
      record,
      firebaseConfirmation: confirmationResult,
    });
    latestChallengeIdByPhone.set(e164Phone, challengeId);
    await persistChallengeMetadataToFirestore(record);

    return {
      success: true,
      status: 'pending',
      challengeId,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'sms',
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      expiresAtMs: record.expiresAtMs,
      confirmationResult,
      recaptchaVerifier: activeRecaptcha,
      userMessage: `Código de verificação solicitado. Enviámos um SMS de 6 dígitos para ${formattedDisplay}.`,
    };
  } catch (err: unknown) {
    if (activeRecaptcha) {
      try {
        activeRecaptcha.clear();
      } catch {
        // Ignore cleanup error
      }
      activeRecaptcha = null;
    }

    const formattedErr = formatFirebasePhoneAuthError(err);
    if (
      formattedErr.code === 'auth/provider-already-linked' &&
      auth.currentUser?.phoneNumber === e164Phone
    ) {
      return {
        success: true,
        status: 'already_verified',
        challengeId: null,
        phoneE164: e164Phone,
        formattedDisplay,
        channel: 'sms',
        cooldownSeconds: 0,
        expiresAtMs: null,
        confirmationResult: null,
        recaptchaVerifier: null,
        userMessage: `O número ${formattedDisplay} já está verificado na sua conta.`,
      };
    }

    return {
      success: false,
      status: 'failed',
      challengeId: null,
      phoneE164: e164Phone,
      formattedDisplay,
      channel: 'sms',
      cooldownSeconds: formattedErr.code === 'auth/too-many-requests' ? OTP_RESEND_COOLDOWN_SECONDS : 0,
      expiresAtMs: null,
      confirmationResult: null,
      recaptchaVerifier: null,
      errorCode: formattedErr.code,
      userMessage: formattedErr.userMessage,
    };
  }
}

/**
 * C. Common Verification Interface — 2. confirmVerification
 * Validates the 6-digit code with the provider, enforces 5-minute expiration,
 * maximum 5 attempts, one-time consumption, and verifies that the authenticated
 * Firebase user is linked to the exact intended E.164 phone number.
 */
export async function confirmVerification(
  input: ConfirmPhoneVerificationInput
): Promise<ConfirmPhoneVerificationResult> {
  const cleanCode = (input.code ?? '').replace(/\D/g, '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      success: false,
      status: 'pending',
      phoneE164: '',
      verifiedUid: null,
      remainingAttempts: OTP_MAX_ATTEMPTS,
      errorCode: 'auth/invalid-verification-code',
      userMessage: 'Introduza os 6 dígitos numéricos do código de verificação.',
    };
  }

  const phoneValidation = validateMozambiquePhone(input.rawPhone);
  const expectedE164 = phoneValidation.valid ? phoneValidation.e164 : input.rawPhone.trim();
  const nowMs = Date.now();

  const resolvedChallengeId =
    input.challengeId || latestChallengeIdByPhone.get(expectedE164) || null;
  const entry = resolvedChallengeId ? activeChallengesById.get(resolvedChallengeId) : undefined;

  if (entry) {
    // Prevent reuse of an already consumed challenge
    if (entry.record.consumedAtMs !== null || entry.record.status === 'verified') {
      return {
        success: true,
        status: 'verified',
        phoneE164: entry.record.phoneE164,
        verifiedUid: auth.currentUser?.uid || entry.record.uid,
        remainingAttempts: Math.max(0, entry.record.maxAttempts - entry.record.attemptCount),
        userMessage: 'Verificação concluída com sucesso.',
      };
    }

    // Prevent using a challenge created for one phone number to verify a different phone number
    if (expectedE164 && entry.record.phoneE164 !== expectedE164) {
      return {
        success: false,
        status: 'failed',
        phoneE164: expectedE164,
        verifiedUid: null,
        remainingAttempts: 0,
        errorCode: 'otp/phone-mismatch',
        userMessage:
          'O número de telefone foi alterado após o pedido do código. Solicite um novo código para o número atual.',
      };
    }

    // Enforce 5-minute challenge expiration
    if (nowMs > entry.record.expiresAtMs || entry.record.status === 'expired') {
      entry.record.status = 'expired';
      await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
        status: 'expired',
        attemptCount: entry.record.attemptCount,
      });
      return {
        success: false,
        status: 'expired',
        phoneE164: entry.record.phoneE164,
        verifiedUid: null,
        remainingAttempts: 0,
        errorCode: 'auth/code-expired',
        userMessage: 'O código expirou. Clique em "Reenviar" para solicitar um novo código.',
      };
    }

    // Enforce maximum 5 confirmation attempts per challenge
    if (entry.record.attemptCount >= entry.record.maxAttempts) {
      entry.record.status = 'failed';
      await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
        status: 'failed',
        attemptCount: entry.record.attemptCount,
      });
      return {
        success: false,
        status: 'failed',
        phoneE164: entry.record.phoneE164,
        verifiedUid: null,
        remainingAttempts: 0,
        errorCode: 'auth/too-many-requests',
        userMessage:
          'Excedeu o limite máximo de 5 tentativas para este código. Solicite um novo código.',
      };
    }

    entry.record.attemptCount += 1;

    // Channel B: WhatsApp verification
    if (entry.record.channel === 'whatsapp') {
      const waVerify = await verifyWhatsAppCode({
        challengeId: entry.record.challengeId,
        phoneE164: entry.record.phoneE164,
        code: cleanCode,
        envOverrides: input.envOverrides,
      });

      if (!waVerify.verified) {
        const remaining = Math.max(0, entry.record.maxAttempts - entry.record.attemptCount);
        if (remaining === 0) {
          entry.record.status = 'failed';
        }
        await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
          status: entry.record.status,
          attemptCount: entry.record.attemptCount,
        });
        return {
          success: false,
          status: entry.record.status,
          phoneE164: entry.record.phoneE164,
          verifiedUid: null,
          remainingAttempts: remaining,
          errorCode: waVerify.errorCode || 'auth/invalid-verification-code',
          userMessage: waVerify.userMessage,
        };
      }

      entry.record.status = 'verified';
      entry.record.consumedAtMs = nowMs;
      await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
        status: 'verified',
        attemptCount: entry.record.attemptCount,
      });

      return {
        success: true,
        status: 'verified',
        phoneE164: entry.record.phoneE164,
        verifiedUid: auth.currentUser?.uid || entry.record.uid,
        remainingAttempts: Math.max(0, entry.record.maxAttempts - entry.record.attemptCount),
        userMessage: 'Número verificado com sucesso.',
      };
    }
  }

  // Channel A: Firebase SMS ConfirmationResult
  const confirmation = input.confirmationResult || entry?.firebaseConfirmation || null;
  if (!confirmation) {
    return {
      success: false,
      status: 'failed',
      phoneE164: expectedE164,
      verifiedUid: null,
      remainingAttempts: 0,
      errorCode: 'auth/missing-verification-id',
      userMessage: 'Solicite primeiro o envio do código de verificação.',
    };
  }

  try {
    const userCred = await confirmation.confirm(cleanCode);
    const activeUser: FirebaseUser | null = userCred?.user || auth.currentUser;

    if (activeUser) {
      try {
        await activeUser.getIdToken(true);
        await activeUser.reload();
      } catch {
        // Ignore offline reload warning
      }
    }

    const finalUser = auth.currentUser || activeUser;
    if (
      finalUser?.phoneNumber &&
      expectedE164 &&
      finalUser.phoneNumber !== expectedE164
    ) {
      return {
        success: false,
        status: 'failed',
        phoneE164: expectedE164,
        verifiedUid: null,
        remainingAttempts: 0,
        errorCode: 'otp/phone-mismatch',
        userMessage:
          'O número confirmado pelo fornecedor não corresponde ao número indicado no formulário.',
      };
    }

    if (entry) {
      entry.record.status = 'verified';
      entry.record.consumedAtMs = nowMs;
      await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
        status: 'verified',
        attemptCount: entry.record.attemptCount,
      });
    }

    return {
      success: true,
      status: 'verified',
      phoneE164: finalUser?.phoneNumber || expectedE164,
      verifiedUid: finalUser?.uid || null,
      remainingAttempts: entry
        ? Math.max(0, entry.record.maxAttempts - entry.record.attemptCount)
        : OTP_MAX_ATTEMPTS - 1,
      userMessage: 'Número verificado com sucesso.',
    };
  } catch (err: unknown) {
    const firebaseErr = err as { code?: string };
    if (
      firebaseErr?.code === 'auth/credential-already-in-use' &&
      confirmation.verificationId &&
      input.allowUnauthenticatedSignIn &&
      !auth.currentUser
    ) {
      try {
        const cred = PhoneAuthProvider.credential(confirmation.verificationId, cleanCode);
        const signedIn = await signInWithCredential(auth, cred);
        if (entry) {
          entry.record.status = 'verified';
          entry.record.consumedAtMs = nowMs;
        }
        return {
          success: true,
          status: 'verified',
          phoneE164: signedIn.user.phoneNumber || expectedE164,
          verifiedUid: signedIn.user.uid,
          remainingAttempts: OTP_MAX_ATTEMPTS - 1,
          userMessage: 'Número verificado com sucesso.',
        };
      } catch {
        // Fall through to standard error formatting
      }
    }

    const formatted = formatFirebasePhoneAuthError(err);
    const remaining = entry
      ? Math.max(0, entry.record.maxAttempts - entry.record.attemptCount)
      : OTP_MAX_ATTEMPTS - 1;

    if (entry) {
      if (formatted.code === 'auth/code-expired') {
        entry.record.status = 'expired';
      } else if (remaining === 0) {
        entry.record.status = 'failed';
      }
      await updateChallengeMetadataInFirestore(entry.record.challengeId, entry.record.uid, {
        status: entry.record.status,
        attemptCount: entry.record.attemptCount,
      });
    }

    return {
      success: false,
      status: formatted.code === 'auth/code-expired' ? 'expired' : remaining === 0 ? 'failed' : 'pending',
      phoneE164: expectedE164,
      verifiedUid: null,
      remainingAttempts: remaining,
      errorCode: formatted.code,
      userMessage: formatted.userMessage,
    };
  }
}

/**
 * C. Common Verification Interface — 3. resendVerification
 */
export async function resendVerification(
  input: SendPhoneVerificationInput
): Promise<SendPhoneVerificationResult> {
  return sendVerification(input);
}

/**
 * C. Common Verification Interface — 4. cancelVerification
 */
export function cancelVerification(challengeIdOrPhone?: string | null): void {
  if (!challengeIdOrPhone) return;
  const byId = activeChallengesById.get(challengeIdOrPhone);
  if (byId) {
    byId.record.status = 'failed';
    activeChallengesById.delete(challengeIdOrPhone);
    return;
  }
  const validation = validateMozambiquePhone(challengeIdOrPhone);
  const mappedId = latestChallengeIdByPhone.get(
    validation.valid ? validation.e164 : challengeIdOrPhone
  );
  if (mappedId) {
    activeChallengesById.delete(mappedId);
  }
}

/**
 * C. Common Verification Interface — 5. getVerificationStatus
 * Always checks Firebase Auth as the authoritative source of truth first.
 */
export function getVerificationStatus(rawPhone: string): {
  status: PhoneVerificationLifecycleStatus;
  isVerifiedByFirebaseAuth: boolean;
  phoneE164: string;
  challengeId: string | null;
  remainingAttempts: number;
  cooldownSeconds: number;
} {
  const validation = validateMozambiquePhone(rawPhone);
  const e164 = validation.valid ? validation.e164 : rawPhone.trim();
  const authPhone = auth.currentUser?.phoneNumber || '';

  if (authPhone && e164 && authPhone === e164) {
    return {
      status: 'verified',
      isVerifiedByFirebaseAuth: true,
      phoneE164: e164,
      challengeId: null,
      remainingAttempts: OTP_MAX_ATTEMPTS,
      cooldownSeconds: 0,
    };
  }

  const challengeId = latestChallengeIdByPhone.get(e164) || null;
  const entry = challengeId ? activeChallengesById.get(challengeId) : undefined;
  if (!entry) {
    return {
      status: 'pending',
      isVerifiedByFirebaseAuth: false,
      phoneE164: e164,
      challengeId: null,
      remainingAttempts: OTP_MAX_ATTEMPTS,
      cooldownSeconds: 0,
    };
  }

  const nowMs = Date.now();
  if (entry.record.status === 'pending' && nowMs > entry.record.expiresAtMs) {
    entry.record.status = 'expired';
  }
  const cooldownSeconds = Math.max(
    0,
    Math.ceil((entry.record.resendAvailableAtMs - nowMs) / 1000)
  );

  return {
    status: entry.record.status,
    isVerifiedByFirebaseAuth: false,
    phoneE164: e164,
    challengeId: entry.record.challengeId,
    remainingAttempts: Math.max(0, entry.record.maxAttempts - entry.record.attemptCount),
    cooldownSeconds,
  };
}

/**
 * 4. WebOTP Autofill (Optional enhancement for compatible HTTPS SMS messages).
 * Returns an AbortController so the caller can cancel listening on unmount or manual confirm.
 * Never bypasses provider verification.
 */
export function startWebOtpSmsAutofill(onCodeReceived: (sixDigitCode: string) => void): {
  abort: () => void;
} {
  const abortController = new AbortController();
  if (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    'OTPCredential' in window &&
    navigator.credentials
  ) {
    try {
      navigator.credentials
        .get({
          // @ts-expect-error WebOTP API transport option
          otp: { transport: ['sms'] },
          signal: abortController.signal,
        })
        .then((credential: unknown) => {
          const code = (credential as { code?: string } | null)?.code || '';
          const clean = code.replace(/\D/g, '').trim();
          if (/^\d{6}$/.test(clean)) {
            onCodeReceived(clean);
          }
        })
        .catch(() => {
          // User entered code manually or WebOTP timed out / was aborted
        });
    } catch {
      // Ignore unsupported browser environments
    }
  }
  return {
    abort: () => {
      try {
        abortController.abort();
      } catch {
        // Ignore abort errors
      }
    },
  };
}
