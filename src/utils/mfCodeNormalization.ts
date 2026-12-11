import { isValidSequentialMfCode, formatSequentialMfCode, parseSequentialMfNumber } from './mfIdentityValidation';

/**
 * Regular expression for MOZFÁCIL company/transporter MF codes (e.g., MF-TR-8010, MF-CM-123).
 * Format: MF-{PREFIX}-{NUMBER} where PREFIX is 2-4 uppercase letters/numbers, NUMBER is 1+ digits.
 */
export const COMPANY_MF_CODE_REGEX = /^MF-[A-Z0-9]{2,4}-\d+$/;

/**
 * Regular expression for any valid MOZFÁCIL MF code (sequential or company).
 * Sequential: MF-1, MF-2, MF-125 (only numbers after MF-)
 * Company: MF-TR-8010, MF-CM-123 (prefix + numbers after MF-)
 */
export const ANY_MF_CODE_REGEX = /^MF-(?:[1-9]\d*|[A-Z0-9]{2,4}-\d+)$/;

/**
 * Normalizes an MF code input for storage/search comparison.
 * Removes whitespace, converts to uppercase, normalizes separators.
 * Preserves full format if already valid (MF-TR-8010).
 * Normalizes sequential numbers to MF-N format.
 *
 * @param rawInput - Raw user input (e.g., "10", "mf10", "MF 10", "MF-TR-8010")
 * @returns Normalized MF code or empty string if input is empty
 */
export function normalizeMfCode(rawInput: string): string {
  if (!rawInput) return '';

  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // Remove all non-alphanumeric except hyphens, convert to uppercase
  const normalized = trimmed.toUpperCase().replace(/[^A-Z0-9-]/g, '');

  // If already a valid sequential MF code (MF-123), return as-is
  if (isValidSequentialMfCode(normalized)) {
    return normalized;
  }

  // If already a valid company MF code (MF-TR-8010), return as-is
  if (COMPANY_MF_CODE_REGEX.test(normalized)) {
    return normalized;
  }

  // If it's just digits (e.g., "10", "25", "100"), format as sequential MF
  if (/^\d+$/.test(normalized)) {
    const num = parseInt(normalized, 10);
    if (num > 0) {
      return formatSequentialMfCode(num);
    }
    return '';
  }

  // If it starts with MF but has no separator after (e.g., "MF10", "MFTR8010")
  if (normalized.startsWith('MF')) {
    const afterMf = normalized.slice(2);

    // If just numbers after MF (e.g., "MF10" -> "MF-10")
    if (/^\d+$/.test(afterMf)) {
      const num = parseInt(afterMf, 10);
      if (num > 0) {
        return formatSequentialMfCode(num);
      }
      return '';
    }

    // If it has a prefix pattern like MFTR8010 -> try to split into MF-TR-8010
    // Find the first digit position
    const firstDigitIndex = afterMf.search(/\d/);
    if (firstDigitIndex > 0 && firstDigitIndex <= 4) {
      const prefix = afterMf.slice(0, firstDigitIndex);
      const number = afterMf.slice(firstDigitIndex);
      if (/^\d+$/.test(number) && parseInt(number, 10) > 0) {
        return `MF-${prefix}-${number}`;
      }
    }
  }

  // If it looks like a partial company code without MF prefix (e.g., "TR8010")
  // Try to extract prefix and number
  const firstDigitIndex = normalized.search(/\d/);
  if (firstDigitIndex > 0 && firstDigitIndex <= 4) {
    const prefix = normalized.slice(0, firstDigitIndex);
    const number = normalized.slice(firstDigitIndex);
    if (/^\d+$/.test(number) && parseInt(number, 10) > 0) {
      return `MF-${prefix}-${number}`;
    }
  }

  // If we can't parse it meaningfully, return the normalized string as-is
  // (will be used for partial matching in search)
  return normalized;
}

/**
 * Formats an MF code for display in an input field during typing.
 * Adds MF- prefix naturally as user types numbers.
 * Does not add prefix to empty string.
 *
 * @param rawInput - Current input value
 * @returns Formatted value for display
 */
export function formatMfCodeForInput(rawInput: string): string {
  if (!rawInput) return '';

  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // If user is typing a company-style code with hyphens, don't interfere
  if (trimmed.includes('-') || /[A-Z]/i.test(trimmed.slice(0, Math.min(4, trimmed.length)))) {
    return trimmed.toUpperCase();
  }

  // If user is typing only digits, format as MF-N
  if (/^\d+$/.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (num > 0) {
      return `MF-${trimmed}`;
    }
    return '';
  }

  // If starts with MF and then digits (MF10)
  if (/^MF\d+$/i.test(trimmed)) {
    const num = parseInt(trimmed.slice(2), 10);
    if (num > 0) {
      return `MF-${num}`;
    }
    return '';
  }

  // For any other input during typing, just uppercase
  return trimmed.toUpperCase();
}

/**
 * Checks if a normalized MF code matches a search query after normalization.
 * For sequential codes: exact match on number (MF-10 != MF-100)
 * For company codes: exact match on full normalized code
 *
 * @param storedCode - The MF code stored in the database (already normalized)
 * @param searchQuery - The user's search query (will be normalized)
 * @returns true if the code matches the search query
 */
export function mfCodeMatchesSearch(storedCode: string, searchQuery: string): boolean {
  if (!storedCode || !searchQuery) return false;

  const normalizedStored = normalizeMfCode(storedCode);
  const normalizedQuery = normalizeMfCode(searchQuery);

  if (!normalizedStored || !normalizedQuery) return false;

  // Exact match after normalization
  return normalizedStored === normalizedQuery;
}

/**
 * Checks if a search query is an MF code search (starts with MF or is just digits).
 * Used to determine search strategy.
 *
 * @param query - User's search query
 * @returns true if query looks like an MF code search
 */
export function isMfCodeSearch(query: string): boolean {
  if (!query) return false;
  const trimmed = query.trim().toUpperCase();
  return trimmed === 'MF' || trimmed.startsWith('MF') || /^\d+$/.test(trimmed);
}

/**
 * Extracts the sequential number from an MF code if it's a sequential format.
 * Returns null for company-format codes or invalid codes.
 *
 * @param code - MF code (e.g., "MF-10", "MF-TR-8010")
 * @returns Sequential number or null
 */
export function getSequentialMfNumber(code: string): number | null {
  return parseSequentialMfNumber(code);
}

/**
 * Checks if an MF code is a sequential user code (MF-N) vs company code (MF-PREFIX-N).
 *
 * @param code - MF code to check
 * @returns true if sequential user code
 */
export function isSequentialMfCode(code: string): boolean {
  return isValidSequentialMfCode(code);
}

/**
 * Checks if an MF code is a company/transporter code format.
 *
 * @param code - MF code to check
 * @returns true if company format code
 */
export function isCompanyMfCode(code: string): boolean {
  return COMPANY_MF_CODE_REGEX.test(normalizeMfCode(code));
}