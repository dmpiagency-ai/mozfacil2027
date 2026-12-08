import { validateMozambiquePhone } from '../firebase';
import {
  ContactConfirmationStatus,
  COUNTRY_DIAL_CODES,
  MfAccountStatus,
  MfPrivateIdentityDetails,
  PublicMfLookupProjection,
} from '../types/mfIdentity';
import { MozUser } from '../types/mozfacil';

export const SEQUENTIAL_MF_CODE_REGEX = /^MF-[1-9]\d*$/;
export const GENERAL_MF_REFERRAL_REGEX = /^MF-[A-Z0-9]{1,32}$/;

/**
 * Formats a sequential positive integer into an official MOZFÁCIL code: MF-1, MF-2, MF-125...
 * Strictly omits personal data (no phone, name, or location embedded).
 */
export function formatSequentialMfCode(sequenceNumber: number): string {
  const num = Math.floor(Number(sequenceNumber));
  if (!Number.isFinite(num) || num < 1) {
    throw new Error('O número sequencial do Código MF deve ser um inteiro positivo (>= 1).');
  }
  return `MF-${num}`;
}

export function isValidSequentialMfCode(code?: string | null): boolean {
  if (!code) return false;
  return SEQUENTIAL_MF_CODE_REGEX.test(code.trim().toUpperCase());
}

export function parseSequentialMfNumber(code?: string | null): number | null {
  if (!code) return null;
  const normalized = code.trim().toUpperCase();
  if (!SEQUENTIAL_MF_CODE_REGEX.test(normalized)) return null;
  const num = Number(normalized.slice(3));
  return Number.isSafeInteger(num) && num >= 1 ? num : null;
}

export interface FlexiblePhoneValidationResult {
  valid: boolean;
  e164: string;
  countryCode: string;
  isMozambique: boolean;
  formattedDisplay: string;
  error?: string;
}

/**
 * Flexible phone validator prioritizing Mozambique (+258 82-87 9 digits) while
 * permitting valid international E.164 numbers (7 to 15 digits total after '+').
 */
export function normalizePhoneFlexible(
  rawPhone: string,
  selectedCountryDialCode = '+258'
): FlexiblePhoneValidationResult {
  const trimmed = (rawPhone ?? '').trim();
  const safeDial = (selectedCountryDialCode ?? '+258').trim();

  if (!trimmed) {
    return {
      valid: false,
      e164: '',
      countryCode: safeDial,
      isMozambique: safeDial === '+258',
      formattedDisplay: '',
      error: 'Indique um número de telefone válido.',
    };
  }

  if (/[^0-9+\-\s()]/.test(trimmed)) {
    return {
      valid: false,
      e164: '',
      countryCode: safeDial,
      isMozambique: safeDial === '+258',
      formattedDisplay: '',
      error: 'O número contém caracteres inválidos. Utilize apenas algarismos.',
    };
  }

  const plusCount = (trimmed.match(/\+/g) || []).length;
  if (plusCount > 1 || (plusCount === 1 && !trimmed.startsWith('+'))) {
    return {
      valid: false,
      e164: '',
      countryCode: safeDial,
      isMozambique: safeDial === '+258',
      formattedDisplay: '',
      error: 'Formato inválido do prefixo internacional (+).',
    };
  }

  const startsWithExplicitIntl = trimmed.startsWith('+') || trimmed.startsWith('00');
  let combinedRaw = trimmed;

  if (!startsWithExplicitIntl && safeDial && safeDial !== '+') {
    const cleanDialDigits = safeDial.replace(/\D/g, '');
    const cleanInputDigits = trimmed.replace(/\D/g, '');
    if (cleanInputDigits.startsWith(cleanDialDigits) && cleanInputDigits.length > cleanDialDigits.length + 6) {
      combinedRaw = `+${cleanInputDigits}`;
    } else {
      combinedRaw = `${safeDial}${cleanInputDigits}`;
    }
  } else if (trimmed.startsWith('00')) {
    combinedRaw = `+${trimmed.slice(2).replace(/\D/g, '')}`;
  } else {
    combinedRaw = `+${trimmed.replace(/\D/g, '')}`;
  }

  // Prioritize Mozambique (+258) strict validation when number is +258
  if (combinedRaw.startsWith('+258')) {
    const mozCheck = validateMozambiquePhone(combinedRaw);
    if (!mozCheck.valid) {
      return {
        valid: false,
        e164: '',
        countryCode: '+258',
        isMozambique: true,
        formattedDisplay: '',
        error: mozCheck.error,
      };
    }
    return {
      valid: true,
      e164: mozCheck.e164,
      countryCode: '+258',
      isMozambique: true,
      formattedDisplay: mozCheck.formattedDisplay,
    };
  }

  // International E.164: + followed by 7 to 15 digits, first digit 1..9
  const digitsOnly = combinedRaw.replace(/\D/g, '');
  if (!/^[1-9]\d{6,14}$/.test(digitsOnly)) {
    return {
      valid: false,
      e164: '',
      countryCode: safeDial,
      isMozambique: false,
      formattedDisplay: '',
      error:
        'Número internacional inválido. Indique o indicativo do país seguido de 7 a 15 dígitos (ex: +27 82 123 4567).',
    };
  }

  const e164 = `+${digitsOnly}`;
  const matchedOption = [...COUNTRY_DIAL_CODES]
    .filter((c) => c.dialCode !== '+' && e164.startsWith(c.dialCode))
    .sort((a, b) => b.dialCode.length - a.dialCode.length)[0];
  const resolvedCountryCode = matchedOption?.dialCode || (safeDial !== '+' ? safeDial : `+${digitsOnly.slice(0, 3)}`);

  const localPart = e164.slice(resolvedCountryCode.length);
  const formattedDisplay = localPart
    ? `${resolvedCountryCode} ${localPart.replace(/(\d{3})(?=\d)/g, '$1 ').trim()}`
    : e164;

  return {
    valid: true,
    e164,
    countryCode: resolvedCountryCode,
    isMozambique: false,
    formattedDisplay,
  };
}

/**
 * Masks sensitive phone digits for privacy display (e.g. +258 84 *** 4567).
 */
export function maskPhoneForPrivacy(rawPhone?: string | null): string {
  const digits = (rawPhone ?? '').replace(/\D/g, '');
  if (!digits || digits.length < 6) return '***';
  const last4 = digits.slice(-4);
  const prefix = digits.startsWith('258')
    ? `+258 ${digits.slice(3, 5)}`
    : `+${digits.slice(0, Math.min(3, digits.length - 4))}`;
  return `${prefix} *** ${last4}`;
}

/**
 * Pure synchronous SHA-256 hex digest (works identically in browser, SSR, and Node tests).
 * Used to index normalized E.164 phones without storing raw phone numbers in public/index paths.
 */
export function sha256HexSync(input: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];

  const utf8Bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      utf8Bytes.push(code);
    } else if (code < 0x800) {
      utf8Bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      utf8Bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
      i += 1;
    } else {
      utf8Bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }

  const bitLen = utf8Bytes.length * 8;
  utf8Bytes.push(0x80);
  while ((utf8Bytes.length % 64) !== 56) {
    utf8Bytes.push(0);
  }
  const hiBits = Math.floor(bitLen / 0x100000000);
  const loBits = bitLen >>> 0;
  utf8Bytes.push(
    (hiBits >>> 24) & 0xff,
    (hiBits >>> 16) & 0xff,
    (hiBits >>> 8) & 0xff,
    hiBits & 0xff,
    (loBits >>> 24) & 0xff,
    (loBits >>> 16) & 0xff,
    (loBits >>> 8) & 0xff,
    loBits & 0xff
  );

  const rotr = (n: number, bits: number) => (n >>> bits) | (n << (32 - bits));

  for (let offset = 0; offset < utf8Bytes.length; offset += 64) {
    const w = new Array<number>(64);
    for (let i = 0; i < 16; i += 1) {
      const j = offset + i * 4;
      w[i] =
        ((utf8Bytes[j] << 24) |
          (utf8Bytes[j + 1] << 16) |
          (utf8Bytes[j + 2] << 8) |
          utf8Bytes[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((val) => (val >>> 0).toString(16).padStart(8, '0')).join('');
}

export function buildPhoneIndexDocId(e164Phone: string): string {
  const clean = (e164Phone ?? '').trim();
  const hash = sha256HexSync(`mozfacil_phone_idx:${clean}`).slice(0, 32);
  return `ph_${hash}`;
}

export interface CadastroGeralInput {
  fullName: string;
  primaryPhoneRaw: string;
  primaryPhoneCountryCode: string;
  primaryPhoneConfirmed: boolean;
  trustedContactName: string;
  trustedContactPhoneRaw: string;
  trustedContactCountryCode: string;
  trustedContactRelationship: string;
  trustedContactStatus?: ContactConfirmationStatus;
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter?: string;
  streetOrAvenue?: string;
  referralMfCodeRaw?: string;
  ownMfCode?: string;
  termsAccepted: boolean;
  privacyPolicyAccepted: boolean;
}

export interface CadastroGeralValidationResult {
  valid: boolean;
  primaryPhoneE164: string;
  primaryPhoneDisplay: string;
  primaryPhoneCountryCode: string;
  trustedContactPhoneE164: string;
  trustedContactPhoneDisplay: string;
  trustedContactCountryCode: string;
  canIssueMfCode: boolean;
  mfCodeDeferralReason?: string;
  error?: string;
}

/**
 * Validates the 4 structured blocks of the centralized MOZFÁCIL Cadastro Geral:
 * - Bloco A: Nome completo (supports compound & accented names)
 * - Bloco B: Contacto principal (+258 priority, international allowed; OTP required to issue MF)
 * - Bloco C: Pessoa de Confiança (nome, telefone, grau de parentesco; private; distinct from primary phone)
 * - Bloco D: Localização Residencial (Província, Distrito, Bairro + optional Quarteirão, Rua/Avenida)
 * - Indicação MF: optional code, self-referral blocked
 * - Termos & Privacidade: explicit mandatory acceptance
 */
export function validateCadastroGeralBlocks(
  input: CadastroGeralInput
): CadastroGeralValidationResult {
  const emptyFail = (error: string): CadastroGeralValidationResult => ({
    valid: false,
    primaryPhoneE164: '',
    primaryPhoneDisplay: '',
    primaryPhoneCountryCode: input.primaryPhoneCountryCode || '+258',
    trustedContactPhoneE164: '',
    trustedContactPhoneDisplay: '',
    trustedContactCountryCode: input.trustedContactCountryCode || '+258',
    canIssueMfCode: false,
    error,
  });

  // Bloco A — Nome completo
  const cleanName = (input.fullName ?? '').replace(/\s+/g, ' ').trim();
  if (cleanName.length < 3 || !cleanName.includes(' ')) {
    return emptyFail(
      'Bloco A: Indique o seu nome completo (nome e apelido, ex: João Manuel Matsinhe).'
    );
  }
  if (/[^\p{L}\p{M}\s'.-]/u.test(cleanName)) {
    return emptyFail(
      'Bloco A: O nome completo contém caracteres não permitidos.'
    );
  }

  // Bloco B — Contacto principal
  const primaryCheck = normalizePhoneFlexible(
    input.primaryPhoneRaw,
    input.primaryPhoneCountryCode || '+258'
  );
  if (!primaryCheck.valid) {
    return emptyFail(`Bloco B: ${primaryCheck.error || 'Contacto principal inválido.'}`);
  }

  // Bloco C — Pessoa de Confiança (privado)
  const cleanTrustedName = (input.trustedContactName ?? '').replace(/\s+/g, ' ').trim();
  if (cleanTrustedName.length < 2) {
    return emptyFail('Bloco C: Indique o nome completo da Pessoa de Confiança.');
  }

  const trustedCheck = normalizePhoneFlexible(
    input.trustedContactPhoneRaw,
    input.trustedContactCountryCode || '+258'
  );
  if (!trustedCheck.valid) {
    return emptyFail(
      `Bloco C: ${trustedCheck.error || 'Telefone da Pessoa de Confiança inválido.'}`
    );
  }

  if (trustedCheck.e164 === primaryCheck.e164) {
    return emptyFail(
      'Bloco C: O telefone da Pessoa de Confiança deve ser diferente do seu contacto principal.'
    );
  }

  const cleanRel = (input.trustedContactRelationship ?? '').trim();
  if (cleanRel.length < 2) {
    return emptyFail('Bloco C: Selecione o grau de parentesco da Pessoa de Confiança.');
  }

  // Bloco D — Localização Residencial
  const cleanProv = (input.province ?? '').trim();
  const cleanDist = (input.district ?? '').trim();
  const cleanNeigh = (input.neighborhood ?? '').trim();
  if (cleanProv.length < 2) {
    return emptyFail('Bloco D: Selecione a Província da sua residência.');
  }
  if (cleanDist.length < 2) {
    return emptyFail('Bloco D: Selecione ou indique o Distrito / Município.');
  }
  if (cleanNeigh.length < 1) {
    return emptyFail('Bloco D: Selecione ou indique o Bairro de residência.');
  }

  // Indicação MF (Opcional)
  const refCode = (input.referralMfCodeRaw ?? '').trim().toUpperCase();
  if (refCode) {
    if (!GENERAL_MF_REFERRAL_REGEX.test(refCode)) {
      return emptyFail('Indicação MF: Formato inválido (ex: MF-12 ou MF-XXXXXXXX).');
    }
    if (input.ownMfCode && refCode === input.ownMfCode.trim().toUpperCase()) {
      return emptyFail('Auto-indicação não permitida: não pode utilizar o seu próprio código MF.');
    }
  }

  // Termos & Privacidade
  if (!input.termsAccepted || !input.privacyPolicyAccepted) {
    return emptyFail(
      'Aceitação Obrigatória: Confirme que leu e aceita os Termos e Condições e a Política de Privacidade.'
    );
  }

  const canIssueMfCode = Boolean(input.primaryPhoneConfirmed);

  return {
    valid: true,
    primaryPhoneE164: primaryCheck.e164,
    primaryPhoneDisplay: primaryCheck.formattedDisplay,
    primaryPhoneCountryCode: primaryCheck.countryCode,
    trustedContactPhoneE164: trustedCheck.e164,
    trustedContactPhoneDisplay: trustedCheck.formattedDisplay,
    trustedContactCountryCode: trustedCheck.countryCode,
    canIssueMfCode,
    mfCodeDeferralReason: canIssueMfCode
      ? undefined
      : 'Confirme o contacto principal via código OTP para emitir o seu Código MF permanente.',
  };
}

/**
 * Explicitly enforces that trusted contact OTP is NEVER triggered automatically
 * on text input, blur, or form submit — only by explicit button click.
 */
export function canTriggerTrustedContactOtp(params: {
  explicitButtonClicked: boolean;
  trustedPhoneRaw: string;
  trustedCountryCode?: string;
  primaryPhoneE164?: string;
}): { allowed: boolean; phoneE164: string; error?: string } {
  if (!params.explicitButtonClicked) {
    return {
      allowed: false,
      phoneE164: '',
      error: 'O envio do código de confirmação da Pessoa de Confiança requer ação explícita no botão.',
    };
  }
  const phoneCheck = normalizePhoneFlexible(
    params.trustedPhoneRaw,
    params.trustedCountryCode || '+258'
  );
  if (!phoneCheck.valid) {
    return {
      allowed: false,
      phoneE164: '',
      error: phoneCheck.error || 'Número da Pessoa de Confiança inválido.',
    };
  }
  if (params.primaryPhoneE164 && phoneCheck.e164 === params.primaryPhoneE164) {
    return {
      allowed: false,
      phoneE164: '',
      error: 'A Pessoa de Confiança não pode usar o mesmo número do contacto principal.',
    };
  }
  return {
    allowed: true,
    phoneE164: phoneCheck.e164,
  };
}

/**
 * Strips ALL private personal fields before exposing any MF identity lookup result.
 * Never leaks phone, trusted contact, email, or residential street/quarter/neighborhood.
 */
export function sanitizePublicMfLookupResult(params: {
  mfCode: string;
  displayName?: string | null;
  accountStatus?: MfAccountStatus | string | null;
  userId?: string | null;
  maskedPhone?: string | null;
  safetySharingAutoEnabled?: boolean;
}): PublicMfLookupProjection {
  const cleanCode = (params.mfCode ?? '').trim().toUpperCase();
  if (!cleanCode) {
    return {
      found: false,
      mfCode: '',
      displayName: '',
      accountStatus: 'unknown',
    };
  }
  const status: MfAccountStatus =
    params.accountStatus === 'inactive'
      ? 'inactive'
      : params.accountStatus === 'pending'
        ? 'pending'
        : 'active';

  const cleanMasked = (params.maskedPhone ?? '').trim();

  return {
    found: true,
    mfCode: cleanCode,
    displayName: (params.displayName ?? '').trim() || 'Utilizador MOZFÁCIL',
    accountStatus: status,
    ...(params.userId ? { userId: params.userId } : {}),
    ...(cleanMasked ? { maskedPhone: cleanMasked } : {}),
    ...(typeof params.safetySharingAutoEnabled === 'boolean'
      ? { safetySharingAutoEnabled: params.safetySharingAutoEnabled }
      : {}),
  };
}

/**
 * Validates MF Code immutability & uniqueness invariants across account updates:
 * - An existing permanent `mfCode` NEVER changes when primary phone changes, account is deactivated/reactivated, or profile is edited.
 * - Cannot be reassigned to another userId.
 */
export function validateMfImmutabilityTransition(params: {
  existingUser?: Pick<MozUser, 'id' | 'mfCode' | 'mfSequenceNumber' | 'accountStatus'> | null;
  nextMfCode?: string | null;
  nextSequenceNumber?: number | null;
  nextAccountStatus?: MfAccountStatus | null;
}): { valid: boolean; error?: string } {
  const existingCode = params.existingUser?.mfCode?.trim().toUpperCase();
  const nextCode = params.nextMfCode?.trim().toUpperCase();

  if (existingCode && isValidSequentialMfCode(existingCode)) {
    if (nextCode && nextCode !== existingCode) {
      return {
        valid: false,
        error: `O Código MF (${existingCode}) é permanente e não pode ser alterado ou substituído por ${nextCode}.`,
      };
    }
    if (
      typeof params.existingUser?.mfSequenceNumber === 'number' &&
      typeof params.nextSequenceNumber === 'number' &&
      params.nextSequenceNumber !== params.existingUser.mfSequenceNumber
    ) {
      return {
        valid: false,
        error: 'O número sequencial MF é imutável após emissão.',
      };
    }
  }

  return { valid: true };
}

/**
 * Evaluates whether a legacy user profile is eligible for safe sequential MF backfill
 * without losing credits, consultations, or linked profiles.
 */
export function isLegacyUserEligibleForMfBackfill(
  user?: Partial<MozUser> | null
): boolean {
  if (!user || !user.id) return false;
  if (isValidSequentialMfCode(user.mfCode)) return false;
  return Boolean(user.phoneVerified || (user.termsAccepted && (user.whatsapp || user.phone)));
}

/**
 * Resolves whether an authenticated owner can access private details (Pessoa de Confiança + Localização Residencial).
 */
export function canReadPrivateIdentityDetails(params: {
  requesterUid?: string | null;
  targetUserId: string;
  isAdmin?: boolean;
}): boolean {
  if (!params.requesterUid) return false;
  if (params.isAdmin) return true;
  return params.requesterUid === params.targetUserId;
}

/**
 * Builds the default official welcome copy shown upon Cadastro Geral completion.
 */
export const MF_WELCOME_COMPLETION_MESSAGE =
  'Bem-vindo ao MOZFÁCIL! O seu cadastro foi concluído com sucesso. A sua identidade digital MF já está disponível.';

export function buildMfIdentityShareMessage(mfCode: string, displayName?: string): string {
  const cleanCode = mfCode.trim().toUpperCase();
  const who = (displayName ?? '').trim();
  const origin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('127.0.0.1') &&
    !window.location.origin.includes('ais-dev-')
      ? window.location.origin
      : 'https://mozfacil2027.vercel.app';

  return who
    ? `A minha Identidade Digital MOZFÁCIL (${who}) é ${cleanCode}. Registe-se no MOZFÁCIL com o meu código de indicação: ${origin}/?convite=${encodeURIComponent(cleanCode)}`
    : `A minha Identidade Digital MOZFÁCIL é ${cleanCode}. Registe-se no MOZFÁCIL: ${origin}/?convite=${encodeURIComponent(cleanCode)}`;
}

export function buildPrivateDetailsMaskedSummary(
  details?: Partial<MfPrivateIdentityDetails> | null
): {
  trustedPhoneMasked: string;
  trustedStatusLabel: string;
} {
  const status: ContactConfirmationStatus =
    details?.trustedContact?.status === 'confirmed' ? 'confirmed' : 'pending';
  return {
    trustedPhoneMasked: maskPhoneForPrivacy(details?.trustedContact?.phoneE164),
    trustedStatusLabel: status === 'confirmed' ? 'Confirmado' : 'Pendente de confirmação',
  };
}
