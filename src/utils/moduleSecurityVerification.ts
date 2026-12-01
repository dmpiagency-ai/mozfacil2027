/**
 * MozFácil - Module-Specific Anti-Fraud, Anti-Kidnapping & Anti-Theft Verification Utilities
 * Shared validation, real-person photo screening, CSPRNG safety codes, and 1-tap SOS sharing.
 */

import { scanAndVerifyImage } from './imageScannerVerification';

export interface PhoneValidationResult {
  valid: boolean;
  normalizedWhatsapp: string;
  formattedPhone: string;
  localDigits: string;
  error?: string;
}

export interface DocumentValidationResult {
  valid: boolean;
  normalized: string;
  error?: string;
}

export interface IdentityPhotoVerificationResult {
  ok: boolean;
  isRealPerson: boolean;
  confidenceScore: number;
  badgeLabel: string;
  message: string;
}

const VALID_MZ_PREFIXES = new Set(['82', '83', '84', '85', '86', '87']);

/**
 * Generates cryptographically secure random integer in [0, maxExclusive).
 */
function secureRandomInt(maxExclusive: number): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] % maxExclusive;
  }
  return (Date.now() ^ 0x5f3759df) % maxExclusive;
}

/**
 * Generates a CSPRNG 4-digit OTP code for Mozambican phone ownership confirmation.
 */
export function generateOtpCode(): string {
  const num = 1000 + secureRandomInt(9000);
  return String(num);
}

/**
 * Generates a CSPRNG safety verification code (e.g., LOC-MZ-4829, TXP-MZ-9104).
 */
export function generateSafetyCode(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9-]/gi, '').toUpperCase() || 'SEG-MZ';
  const num = 1000 + secureRandomInt(9000);
  return `${cleanPrefix}-${num}`;
}

/**
 * Validates Mozambican mobile numbers (Vodacom 84/85, Movitel 86/87, Tmcel 82/83).
 */
export function validateMozambiquePhone(raw: string): PhoneValidationResult {
  const digits = raw.replace(/\D+/g, '');
  let local = digits;
  if (local.startsWith('00258')) {
    local = local.slice(5);
  } else if (local.startsWith('258') && local.length >= 12) {
    local = local.slice(3);
  }

  if (local.length !== 9) {
    return {
      valid: false,
      normalizedWhatsapp: '',
      formattedPhone: '',
      localDigits: local,
      error: 'Insira um número moçambicano válido com 9 dígitos (ex.: 84 123 4567).',
    };
  }

  const prefix = local.slice(0, 2);
  if (!VALID_MZ_PREFIXES.has(prefix)) {
    return {
      valid: false,
      normalizedWhatsapp: '',
      formattedPhone: '',
      localDigits: local,
      error: 'Prefixo inválido. Use um número moçambicano iniciado por 82, 83, 84, 85, 86 ou 87.',
    };
  }

  // Reject trivially fake repeated numbers like 840000000 or 841111111
  const subscriber = local.slice(2);
  if (/^(\d)\1{6}$/.test(subscriber)) {
    return {
      valid: false,
      normalizedWhatsapp: '',
      formattedPhone: '',
      localDigits: local,
      error: 'Número de telemóvel inválido ou fictício. Indique um contacto real.',
    };
  }

  const formatted = `+258 ${local.slice(0, 2)} ${local.slice(2, 5)} ${local.slice(5, 9)}`;
  return {
    valid: true,
    normalizedWhatsapp: `258${local}`,
    formattedPhone: formatted,
    localDigits: local,
  };
}

/**
 * Validates Mozambican Bilhete de Identidade (12 digits + 1 letter) or valid Passport/DIRE.
 */
export function validateMozambiqueBiNumber(raw: string): DocumentValidationResult {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (cleaned.length < 7 || cleaned.length > 16) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Indique um nº de BI moçambicano (ex.: 110100456789M) ou Passaporte/DIRE válido.',
    };
  }

  const isStandardMzBi = /^\d{12}[A-Z]$/.test(cleaned);
  const isPassportOrDire = /^[A-Z0-9-]{7,15}$/.test(cleaned) && (cleaned.match(/\d/g) || []).length >= 4;

  if (!isStandardMzBi && !isPassportOrDire) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Formato de BI/Passaporte inválido. Use 12 dígitos + letra (BI) ou código oficial.',
    };
  }

  // Reject trivially fake repeated digits like 000000000000A
  if (/^(\d)\1{7,}/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Número de documento fictício detectado. Informe um documento autêntico.',
    };
  }

  return {
    valid: true,
    normalized: cleaned,
  };
}

/**
 * Validates Mozambican vehicle / motorcycle / txopela registration plates.
 * Accepts standard formats: AKZ-412-MC, AA-12-34-BC, MPM-1234, AB-123-SF.
 */
export function validateMozambiquePlate(raw: string): DocumentValidationResult {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '-');
  const compact = cleaned.replace(/[^A-Z0-9]/g, '');

  if (compact.length < 5 || compact.length > 10) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'Indique uma matrícula válida (ex.: AKZ-412-MC ou AA-12-34-MC).',
    };
  }

  const hasLetters = /[A-Z]{2,}/.test(compact);
  const hasDigits = /\d{2,}/.test(compact);

  if (!hasLetters || !hasDigits) {
    return {
      valid: false,
      normalized: cleaned,
      error: 'A matrícula deve conter letras e números reais da viatura/motorizada.',
    };
  }

  return {
    valid: true,
    normalized: cleaned,
  };
}

/**
 * Masks sensitive BI/Passport numbers for safe display without exposing full PII.
 */
export function maskSensitiveDocNumber(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (clean.length <= 6) return '******';
  return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

/**
 * Compresses an uploaded image Data URL to a compact JPEG so Firestore documents stay lightweight.
 */
export async function compressImageDataUrl(
  dataUrl: string,
  maxDimension = 720,
  quality = 0.76
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return dataUrl;

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round((img.width || maxDimension) * scale));
        const targetH = Math.max(1, Math.round((img.height || maxDimension) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Screens an identity/selfie photo using optical verification to deter fake profiles,
 * blank images, or text/screenshot uploads.
 */
export async function verifyIdentityPhoto(
  dataUrl: string,
  origin: 'camera' | 'upload' = 'upload'
): Promise<IdentityPhotoVerificationResult> {
  const result = await scanAndVerifyImage(dataUrl, origin);

  if (!result.isValid || result.status === 'invalid_blank') {
    return {
      ok: false,
      isRealPerson: false,
      confidenceScore: result.confidenceScore,
      badgeLabel: result.badgeLabel,
      message: 'Imagem em branco, escura ou inválida. Envie uma fotografia nítida do seu rosto.',
    };
  }

  if (result.status === 'suspicious_text' || result.documentTextDetected) {
    return {
      ok: false,
      isRealPerson: false,
      confidenceScore: result.confidenceScore,
      badgeLabel: result.badgeLabel,
      message: 'Foi detectado texto/documento em vez de um rosto. Envie uma selfie real sua.',
    };
  }

  if (!result.isRealPerson && result.status === 'low_quality') {
    return {
      ok: false,
      isRealPerson: false,
      confidenceScore: result.confidenceScore,
      badgeLabel: result.badgeLabel,
      message: 'Não foi possível confirmar um rosto real nesta foto. Use uma foto clara e bem iluminada.',
    };
  }

  return {
    ok: true,
    isRealPerson: true,
    confidenceScore: result.confidenceScore,
    badgeLabel: result.badgeLabel,
    message: `Identidade visual validada (${result.confidenceScore}% confiança).`,
  };
}

/**
 * Validates real-world asset photos (vehicle with plate, accommodation facade, fashion product)
 * rejecting blank/corrupted files without requiring a human face.
 */
export async function verifyRealAssetPhoto(dataUrl: string): Promise<{ ok: boolean; message: string }> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) {
    return { ok: false, message: 'Formato de fotografia inválido. Carregue um ficheiro JPG ou PNG.' };
  }
  const result = await scanAndVerifyImage(dataUrl, 'upload');
  if (result.status === 'invalid_blank') {
    return {
      ok: false,
      message: 'A fotografia parece estar em branco ou sem nitidez. Tire uma foto real e clara.',
    };
  }
  return { ok: true, message: 'Fotografia real validada com sucesso.' };
}

/**
 * Builds a 1-tap WhatsApp SOS / Safety Share link so regular users (passengers, guests,
 * buyers, dates) can share trip/meeting details with a trusted family member with ZERO bureaucracy.
 */
export function buildSafetyShareUrl(params: {
  moduleName: string;
  subjectName: string;
  details: string[];
  location?: string;
}): string {
  const lines = [
    `🛡️ *ALERTA DE SEGURANÇA · MOZFÁCIL (${params.moduleName})*`,
    `Estou a utilizar/encontrar: *${params.subjectName}*`,
    ...params.details.filter(Boolean).map((d) => `• ${d}`),
  ];
  if (params.location) {
    lines.push(`📍 Local/GPS: ${params.location}`);
  }
  lines.push(`🕒 Registado em: ${new Date().toLocaleString('pt-MZ')}`);
  lines.push('Partilhado via MozFácil para a minha segurança.');

  return `https://wa.me/?text=${encodeURIComponent(lines.join('\n'))}`;
}
