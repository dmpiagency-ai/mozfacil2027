import { Timestamp } from 'firebase/firestore';

export type MfAccountStatus = 'active' | 'inactive' | 'pending';

export type ContactConfirmationStatus = 'pending' | 'confirmed';

export type TrustedContactRelationship =
  | 'Pai'
  | 'Mãe'
  | 'Cônjuge'
  | 'Irmão/Irmã'
  | 'Filho/Filha'
  | 'Tio/Tia'
  | 'Primo/Prima'
  | 'Amigo/Amiga'
  | 'Colega'
  | 'Outro';

export const TRUSTED_CONTACT_RELATIONSHIPS: readonly TrustedContactRelationship[] = [
  'Pai',
  'Mãe',
  'Cônjuge',
  'Irmão/Irmã',
  'Filho/Filha',
  'Tio/Tia',
  'Primo/Prima',
  'Amigo/Amiga',
  'Colega',
  'Outro',
] as const;

export interface CountryDialCodeOption {
  iso2: string;
  countryName: string;
  dialCode: string; // e.g. '+258'
  examplePlaceholder: string;
  priority: number;
}

export const COUNTRY_DIAL_CODES: readonly CountryDialCodeOption[] = [
  { iso2: 'MZ', countryName: 'Moçambique', dialCode: '+258', examplePlaceholder: '84 123 4567', priority: 1 },
  { iso2: 'ZA', countryName: 'África do Sul', dialCode: '+27', examplePlaceholder: '82 123 4567', priority: 2 },
  { iso2: 'ZW', countryName: 'Zimbabué', dialCode: '+263', examplePlaceholder: '77 123 4567', priority: 3 },
  { iso2: 'MW', countryName: 'Malawi', dialCode: '+265', examplePlaceholder: '99 123 4567', priority: 4 },
  { iso2: 'ZM', countryName: 'Zâmbia', dialCode: '+260', examplePlaceholder: '97 123 4567', priority: 5 },
  { iso2: 'TZ', countryName: 'Tanzânia', dialCode: '+255', examplePlaceholder: '71 234 5678', priority: 6 },
  { iso2: 'SZ', countryName: 'Essuatíni', dialCode: '+268', examplePlaceholder: '76 123 456', priority: 7 },
  { iso2: 'AO', countryName: 'Angola', dialCode: '+244', examplePlaceholder: '923 123 456', priority: 8 },
  { iso2: 'PT', countryName: 'Portugal', dialCode: '+351', examplePlaceholder: '912 345 678', priority: 9 },
  { iso2: 'BR', countryName: 'Brasil', dialCode: '+55', examplePlaceholder: '11 91234 5678', priority: 10 },
  { iso2: 'GB', countryName: 'Reino Unido', dialCode: '+44', examplePlaceholder: '7700 900123', priority: 11 },
  { iso2: 'US', countryName: 'EUA / Canadá', dialCode: '+1', examplePlaceholder: '202 555 0143', priority: 12 },
  { iso2: 'FR', countryName: 'França', dialCode: '+33', examplePlaceholder: '6 12 34 56 78', priority: 13 },
  { iso2: 'AE', countryName: 'Emirados Árabes', dialCode: '+971', examplePlaceholder: '50 123 4567', priority: 14 },
  { iso2: 'OTHER', countryName: 'Outro país (+código)', dialCode: '+', examplePlaceholder: '+XXX XXXXXXXXX', priority: 99 },
] as const;

export interface MfTrustedContactPrivate {
  name: string;
  phoneE164: string;
  phoneCountryCode: string;
  relationship: string;
  status: ContactConfirmationStatus;
  confirmedAtIso: string;
  lastOtpSentAtIso: string;
}

export interface MfResidentialAddressPrivate {
  province: string;
  district: string;
  neighborhood: string;
  blockOrQuarter: string;
  streetOrAvenue: string;
}

/**
 * Private user identity document stored at `/users/{userId}/private_identity/details`.
 * Strictly readable/writable ONLY by the owner (`request.auth.uid == userId`) or Admin.
 * NEVER exposed in public queries or MF lookup records.
 */
export interface MfPrivateIdentityDetails {
  id: 'details';
  userId: string;
  mfCode: string;
  primaryPhoneE164: string;
  primaryPhoneCountryCode: string;
  primaryPhoneStatus: ContactConfirmationStatus;
  trustedContact: MfTrustedContactPrivate;
  residentialAddress: MfResidentialAddressPrivate;
  updatedByUid: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Sequential atomic counter at `/mf_identity_meta/counter`.
 */
export interface MfIdentityMetaCounter {
  id: 'counter';
  lastSequenceNumber: number;
  updatedAt: Timestamp;
}

/**
 * Immutable public-safe MF Code Registry document at `/mf_codes/{mfCode}`.
 * Contains ZERO PII (no phone numbers, no email, no trusted contact, no address).
 */
export interface MfCodeRegistryRecord {
  id: string; // Same as mfCode, e.g. 'MF-1'
  mfCode: string; // e.g. 'MF-1'
  sequenceNumber: number;
  userId: string;
  accountStatus: MfAccountStatus;
  referralCode: string;
  displayName: string;
  maskedPhone?: string;
  safetySharingAutoEnabled?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/**
 * Privacy-preserving deduplication index at `/mf_phone_index/{phoneHashId}`.
 * Keyed by SHA-256 hash of normalized E.164 phone; never stores raw phone numbers.
 */
export interface MfPhoneIndexRecord {
  id: string; // 'ph_<32_hex>'
  userId: string;
  mfCode: string;
  accountStatus: MfAccountStatus;
  hasMfCode: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MfAssociatedActivityItem {
  id: string;
  moduleKey:
    | 'professionals'
    | 'companies'
    | 'txopela'
    | 'viagens_carrier'
    | 'viagens_tickets'
    | 'rent_a_car'
    | 'onde_dormir'
    | 'moz_moda'
    | 'imoveis';
  moduleLabel: string;
  title: string;
  subtitle: string;
  statusLabel: string;
  operationalCode?: string;
}

export interface MfProfileShareAllowedFields {
  displayName: boolean;
  mfCode: boolean;
  accountStatus: boolean;
  maskedPhone: boolean;
  province: boolean;
}

export interface MfProfileShareAuthorizedView {
  shareId: string;
  mfCode: string;
  allowedFields: MfProfileShareAllowedFields;
  profile: {
    mfCode?: string;
    displayName?: string;
    accountStatus?: MfAccountStatus | string;
    maskedPhone?: string;
    province?: string;
  };
  expiresAtMs: number;
  used: boolean;
  revoked: boolean;
}

export interface PublicMfLookupProjection {
  found: boolean;
  mfCode: string;
  displayName: string;
  accountStatus: MfAccountStatus | 'unknown';
}
