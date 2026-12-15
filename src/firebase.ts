import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  EmailAuthProvider,
  linkWithCredential,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export const activeFirebaseConfig = {
  ...firebaseConfig,
  apiKey: env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain,
  projectId: env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket,
  messagingSenderId:
    env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || firebaseConfig.appId,
  firestoreDatabaseId:
    env.VITE_FIREBASE_FIRESTORE_DATABASE_ID || firebaseConfig.firestoreDatabaseId,
};

export function isTokenServiceDisabledError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');
  const combined = `${code} ${msg}`;
  return (
    combined.includes('securetoken.googleapis.com') ||
    combined.includes('token-service-api-has-not-been-used') ||
    combined.includes('Token Service API')
  );
}

type TokenServiceDisabledListener = (error: unknown) => void;
const tokenServiceDisabledListeners = new Set<TokenServiceDisabledListener>();
let lastTokenServiceDisabledError: unknown = null;

function notifyTokenServiceDisabled(error: unknown): void {
  lastTokenServiceDisabledError = error;
  tokenServiceDisabledListeners.forEach((listener) => {
    try {
      listener(error);
    } catch {
      // Ignore listener errors
    }
  });
}

export function onTokenServiceDisabled(
  listener: TokenServiceDisabledListener
): () => void {
  tokenServiceDisabledListeners.add(listener);
  if (lastTokenServiceDisabledError !== null) {
    try {
      listener(lastTokenServiceDisabledError);
    } catch {
      // Ignore listener errors
    }
  }
  return () => {
    tokenServiceDisabledListeners.delete(listener);
  };
}

export const app = getApps().length > 0 ? getApp() : initializeApp(activeFirebaseConfig);
export const auth = getAuth(app);

// Protect Auth session restoration and Firestore AuthCredentialsProvider from crashing
// when a cached IndexedDB user tries to refresh a token while securetoken.googleapis.com is disabled.
(() => {
  const authAny = auth as unknown as {
    reloadAndSetCurrentUserOrClear?: (user: {
      getIdToken: (forceRefresh?: boolean) => Promise<string>;
    }) => Promise<void>;
    directlySetCurrentUser?: (user: unknown) => Promise<void>;
  };

  if (
    typeof authAny.reloadAndSetCurrentUserOrClear === 'function' &&
    typeof authAny.directlySetCurrentUser === 'function'
  ) {
    const origReloadAndSet = authAny.reloadAndSetCurrentUserOrClear.bind(authAny);
    const origDirectlySet = authAny.directlySetCurrentUser.bind(authAny);
    authAny.reloadAndSetCurrentUserOrClear = async (user) => {
      if (user && typeof user.getIdToken === 'function') {
        try {
          await user.getIdToken();
        } catch (err) {
          if (isTokenServiceDisabledError(err)) {
            notifyTokenServiceDisabled(err);
            return origDirectlySet(null);
          }
        }
      }
      return origReloadAndSet(user);
    };
  }

  const authInternal = (
    app as unknown as {
      container?: {
        getProvider?: (name: string) => {
          getImmediate?: (opts?: { optional?: boolean }) => {
            getToken?: (forceRefresh?: boolean) => Promise<{ accessToken: string } | null>;
          } | null;
        };
      };
    }
  ).container
    ?.getProvider?.('auth-internal')
    ?.getImmediate?.({ optional: true });

  if (authInternal && typeof authInternal.getToken === 'function') {
    const origGetToken = authInternal.getToken.bind(authInternal);
    authInternal.getToken = async (forceRefresh?: boolean) => {
      try {
        return await origGetToken(forceRefresh);
      } catch (err) {
        if (isTokenServiceDisabledError(err)) {
          notifyTokenServiceDisabled(err);
          try {
            if (typeof authAny.directlySetCurrentUser === 'function') {
              await authAny.directlySetCurrentUser(null);
            }
            await auth.signOut();
          } catch {
            // Ignore cleanup errors
          }
          return null;
        }
        throw err;
      }
    };
  }
})();

export const db = getFirestore(app, activeFirebaseConfig.firestoreDatabaseId);
export const storage = getStorage(app);
export { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
export const googleProvider = new GoogleAuthProvider();

export function getCurrentHostDomain(): string {
  if (typeof window !== 'undefined' && window.location?.hostname) {
    return window.location.hostname;
  }
  return 'moz-facil.vercel.app';
}

export function isUnauthorizedDomainError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'auth/unauthorized-domain' ||
    msg.includes('auth/unauthorized-domain')
  );
}

export function formatFirebaseAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');

  if (isTokenServiceDisabledError(error)) {
    return 'Não foi possível concluir a autenticação neste momento. Tente novamente mais tarde.';
  }

  if (isUnauthorizedDomainError(error)) {
    return 'O acesso por autenticação não está disponível neste endereço neste momento.';
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    msg.includes('auth/popup-closed-by-user') ||
    code === 'auth/cancelled-popup-request'
  ) {
    return 'A janela de início de sessão Google foi fechada antes de concluir. Tente novamente.';
  }

  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
  }

  if (
    code === 'auth/network-request-failed' ||
    msg.includes('auth/network-request-failed')
  ) {
    return 'Verifique a sua ligação à Internet e tente novamente.';
  }

  return toUserFriendlyError(error, 'Não foi possível iniciar sessão com Google.');
}

export {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  EmailAuthProvider,
  linkWithCredential,
};

export function formatFirebaseEmailAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error || '');

  if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
    return 'Este endereço de e-mail já está registado. Utilize "Entrar com E-mail" na mesma conta para preservar o seu Código MF.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('auth/invalid-credential')
  ) {
    return 'E-mail ou palavra-passe incorretos. Verifique os dados ou recupere a palavra-passe.';
  }
  if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
    return 'Introduza um endereço de e-mail válido.';
  }
  if (code === 'auth/weak-password' || msg.includes('auth/weak-password')) {
    return 'A palavra-passe deve ter pelo menos 6 caracteres.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
    return 'O acesso por E-mail/Palavra-passe não está ativado no Firebase Console deste projeto.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('auth/too-many-requests')) {
    return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.';
  }
  return formatFirebaseAuthError(error);
}

export interface MozPhoneValidationResult {
  valid: boolean;
  e164: string;
  localDigits: string;
  formattedDisplay: string;
  error?: string;
}

/**
 * Validates and normalizes a Mozambique phone number (+258) to E.164 format.
 * Rejects invalid characters, duplicate country prefixes, invalid mobile prefixes,
 * or incomplete/excess digits.
 */
export function validateMozambiquePhone(raw: string): MozPhoneValidationResult {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'Indique o número de telefone de Moçambique (ex: 84 123 4567).',
    };
  }

  // Reject invalid characters (only digits, spaces, +, -, (, ) allowed)
  if (/[^0-9+\-\s()]/.test(trimmed)) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'O número contém caracteres inválidos. Utilize apenas algarismos (ex: 84 123 4567).',
    };
  }

  // Reject multiple '+' signs or duplicate country code prefixes like "+258 +258" or "258258..."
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

  // Strip leading 00258 or 258 once
  if (digits.startsWith('00258')) {
    digits = digits.slice(5);
  } else if (digits.startsWith('258') && digits.length > 9) {
    digits = digits.slice(3);
  }

  // Detect duplicate 258 prefix (e.g. "+258 258 84 123 4567")
  if (digits.startsWith('258') && digits.length >= 12) {
    return {
      valid: false,
      e164: '',
      localDigits: '',
      formattedDisplay: '',
      error: 'Prefixo +258 duplicado. Indique apenas os 9 dígitos do número móvel (ex: 84 123 4567).',
    };
  }

  if (digits.length < 9) {
    return {
      valid: false,
      e164: '',
      localDigits: digits,
      formattedDisplay: '',
      error: `Número incompleto (${digits.length} de 9 dígitos). Introduza um número válido de 9 dígitos (ex: 84 123 4567).`,
    };
  }

  if (digits.length > 9) {
    return {
      valid: false,
      e164: '',
      localDigits: digits,
      formattedDisplay: '',
      error: `Número com dígitos em excesso (${digits.length} dígitos). Em Moçambique o número móvel tem 9 dígitos (ex: 84 123 4567).`,
    };
  }

  // Mozambique mobile operators start with 82, 83 (Tmcel), 84, 85 (Vodacom), 86, 87 (Movitel)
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

export type OtpVerificationChannel = 'whatsapp' | 'sms';

export interface FormattedPhoneAuthError {
  code: string;
  userMessage: string;
  isGatewayConfigIssue: boolean;
}

/**
 * Translates real Firebase Phone Authentication errors into accurate, actionable
 * Portuguese messages without masking real failures or leaking sensitive tokens.
 */
export function formatFirebasePhoneAuthError(error: unknown): FormattedPhoneAuthError {
  const rawCode = (error as { code?: string })?.code || '';
  const rawMsg = error instanceof Error ? error.message : String(error || '');
  const combined = `${rawCode} ${rawMsg}`;

  if (isUnauthorizedDomainError(error)) {
    return {
      code: 'auth/unauthorized-domain',
      isGatewayConfigIssue: true,
      userMessage:
        'A verificação por SMS não está disponível neste endereço neste momento. Tente novamente mais tarde.',
    };
  }

  if (combined.includes('auth/invalid-phone-number')) {
    return {
      code: 'auth/invalid-phone-number',
      isGatewayConfigIssue: false,
      userMessage:
        'O número de telefone indicado não é válido. Confirme que segue o formato +258 82/83/84/85/86/87 XXX XXXX.',
    };
  }

  if (combined.includes('auth/missing-phone-number')) {
    return {
      code: 'auth/missing-phone-number',
      isGatewayConfigIssue: false,
      userMessage: 'Indique o número de telefone antes de solicitar o código SMS.',
    };
  }

  if (combined.includes('auth/captcha-check-failed')) {
    return {
      code: 'auth/captcha-check-failed',
      isGatewayConfigIssue: true,
      userMessage:
        'Não foi possível validar a verificação de segurança. Atualize a página e tente novamente.',
    };
  }

  if (
    combined.includes('auth/missing-client-identifier') ||
    combined.includes('auth/missing-app-credential') ||
    combined.includes('auth/invalid-app-credential')
  ) {
    return {
      code: 'auth/missing-client-identifier',
      isGatewayConfigIssue: true,
      userMessage:
        'Não foi possível iniciar a verificação por SMS neste momento. Tente novamente mais tarde.',
    };
  }

  if (combined.includes('auth/billing-not-enabled')) {
    return {
      code: 'auth/billing-not-enabled',
      isGatewayConfigIssue: true,
      userMessage:
        'O envio de SMS encontra-se temporariamente indisponível. Tente novamente mais tarde.',
    };
  }

  if (combined.includes('auth/operation-not-allowed')) {
    return {
      code: 'auth/operation-not-allowed',
      isGatewayConfigIssue: true,
      userMessage:
        'A verificação por SMS encontra-se temporariamente indisponível para esta região.',
    };
  }

  if (combined.includes('auth/quota-exceeded')) {
    return {
      code: 'auth/quota-exceeded',
      isGatewayConfigIssue: true,
      userMessage:
        'O limite diário de envios de SMS foi atingido. Tente novamente mais tarde.',
    };
  }

  if (combined.includes('auth/too-many-requests')) {
    return {
      code: 'auth/too-many-requests',
      isGatewayConfigIssue: true,
      userMessage:
        'Demasiadas tentativas de verificação para este número ou dispositivo. Aguarde alguns minutos antes de tentar novamente.',
    };
  }

  if (combined.includes('auth/code-expired') || combined.includes('auth/session-expired')) {
    return {
      code: 'auth/code-expired',
      isGatewayConfigIssue: false,
      userMessage:
        'O código SMS expirou. Clique em "Reenviar" para receber um novo código de 6 dígitos.',
    };
  }

  if (combined.includes('auth/invalid-verification-code')) {
    return {
      code: 'auth/invalid-verification-code',
      isGatewayConfigIssue: false,
      userMessage:
        'O código de 6 dígitos introduzido está incorreto. Verifique o SMS recebido e tente novamente.',
    };
  }

  if (
    combined.includes('auth/credential-already-in-use') ||
    combined.includes('auth/account-exists-with-different-credential')
  ) {
    return {
      code: 'auth/credential-already-in-use',
      isGatewayConfigIssue: false,
      userMessage:
        'Este número de telefone já está verificado e associado a outra conta no MozFácil.',
    };
  }

  if (combined.includes('auth/provider-already-linked')) {
    return {
      code: 'auth/provider-already-linked',
      isGatewayConfigIssue: false,
      userMessage:
        'A sua conta já possui um número de telefone verificado associado.',
    };
  }

  if (combined.includes('auth/network-request-failed')) {
    return {
      code: 'auth/network-request-failed',
      isGatewayConfigIssue: true,
      userMessage: 'Verifique a sua ligação à Internet e tente novamente.',
    };
  }

  return {
    code: rawCode || 'auth/unknown',
    isGatewayConfigIssue: true,
    userMessage: 'Não foi possível concluir a verificação por SMS. Tente novamente.',
  };
}

/**
 * Sanitizes thrown errors before displaying in UI so raw JSON (FirestoreErrorInfo),
 * stack traces, database paths, API errors, or internal codes are never exposed to users.
 */
export function toUserFriendlyError(error: unknown, fallback: string): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  const trimmed = raw.trim();
  if (!trimmed) return fallback;

  if (
    trimmed.startsWith('{') &&
    (trimmed.includes('"operationType"') ||
      trimmed.includes('"authInfo"') ||
      trimmed.includes('"path"'))
  ) {
    const lower = trimmed.toLowerCase();
    if (
      lower.includes('permission') ||
      lower.includes('insufficient') ||
      lower.includes('unauthenticated') ||
      lower.includes('unauthorized')
    ) {
      return 'Sem permissão para concluir esta operação.';
    }
    if (
      lower.includes('network') ||
      lower.includes('offline') ||
      lower.includes('unavailable')
    ) {
      return 'Verifique a sua ligação à Internet.';
    }
    return fallback;
  }

  if (
    /firebase|firestore|googleapis|securetoken|recaptcha|auth\/[a-z-]+|permission-denied|missing or insufficient|failed-precondition|deadline-exceeded|resource-exhausted|unauthenticated|webrtc|rtcpeerconnection|typeerror:|referenceerror:|syntaxerror:|at\s+[a-z0-9_$.]+\s*\(|https?:\/\/|\/databases\/|quota-exceeded|network-request-failed|client is offline/i.test(
      trimmed
    )
  ) {
    if (/permission|insufficient|unauthenticated|unauthorized/i.test(trimmed)) {
      return 'Sem permissão para concluir esta operação.';
    }
    if (/network|offline|unavailable|timeout|deadline/i.test(trimmed)) {
      return 'Verifique a sua ligação à Internet.';
    }
    return fallback;
  }

  return trimmed;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
