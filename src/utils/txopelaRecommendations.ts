import { normalizeMozPhoneE164 } from './referralValidation';

export const OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE =
  'Não pode recomendar o seu próprio perfil. Mas pode partilhar o MOZFÁCIL com outras pessoas e ganhar bónus através do seu link de referência.';

export interface TxopelaDriverIdentity {
  id: string;
  fullName: string;
  ownerId?: string;
  ownerPhoneE164?: string;
  phone?: string;
  whatsapp?: string;
}

export interface TxopelaViewerIdentity {
  userId?: string;
  displayName?: string;
  phone?: string;
  whatsapp?: string;
  isRegisteredUser?: boolean;
}

export interface TxopelaRecommendationEntry {
  id: string;
  providerId: string;
  ownerId: string;
  recommenderUserId: string;
  recommenderName: string;
  recommenderPhoneE164?: string;
  driverPhoneE164?: string;
  comment: string;
  status: 'valid' | 'removed';
  createdAtIso?: string;
}

export interface PlatformReferralStatsSummary {
  pessoasIndicadas: number;
  registosConfirmados: number;
  bonusPendentes: number;
  bonusAtribuidos: number;
  totalBonusRecebido: number;
}

export interface CopyRecommendationLinkDecision {
  blocked: boolean;
  message: string;
  url: string | null;
  showShareMozfacilCta: boolean;
}

export interface CanRecommendDriverDecision {
  allowed: boolean;
  reasonCode:
    | 'OK'
    | 'AUTH_REQUIRED'
    | 'REGISTRATION_REQUIRED'
    | 'SELF_OWNER_UID'
    | 'SELF_PHONE_MATCH'
    | 'ALREADY_RECOMMENDED_UID'
    | 'ALREADY_RECOMMENDED_PHONE';
  error?: string;
  showShareMozfacilCta?: boolean;
}

export function sanitizeTxopelaDocId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 128) || 'txp_item';
}

export function normalizeMozPhoneDigits(raw?: string | null): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const norm = normalizeMozPhoneE164(cleaned);
  if (norm.valid) {
    return norm.localDigits;
  }
  const digits = cleaned.replace(/\D+/g, '');
  if (digits.startsWith('00258') && digits.length >= 14) {
    return digits.slice(5, 14);
  }
  if (digits.startsWith('258') && digits.length >= 12) {
    return digits.slice(3, 12);
  }
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export function normalizeMozPhoneE164OrEmpty(raw?: string | null): string {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return '';
  const norm = normalizeMozPhoneE164(cleaned);
  if (norm.valid) return norm.e164;
  const digits = normalizeMozPhoneDigits(cleaned);
  return digits.length === 9 ? `+258${digits}` : '';
}

export function isDriverProfileOwner(
  driver: TxopelaDriverIdentity,
  viewer?: TxopelaViewerIdentity | null
): boolean {
  if (!viewer) return false;
  const viewerUid = (viewer.userId || '').trim();
  const driverOwnerId = (driver.ownerId || '').trim();

  if (viewerUid && driverOwnerId && viewerUid === driverOwnerId) {
    return true;
  }

  const viewerPhones = new Set(
    [viewer.phone, viewer.whatsapp]
      .map((p) => normalizeMozPhoneDigits(p))
      .filter((d) => d.length >= 9)
  );
  if (viewerPhones.size === 0) return false;

  const driverPhones = [driver.ownerPhoneE164, driver.phone, driver.whatsapp]
    .map((p) => normalizeMozPhoneDigits(p))
    .filter((d) => d.length >= 9);

  return driverPhones.some((d) => viewerPhones.has(d));
}

export function buildDeterministicTxopelaRecommendationId(
  recommenderUserId: string,
  providerId: string
): string {
  return sanitizeTxopelaDocId(
    `${sanitizeTxopelaDocId(recommenderUserId)}_${sanitizeTxopelaDocId(providerId)}`
  );
}

export function buildDeterministicTxopelaPhoneGuardId(
  providerId: string,
  phoneE164OrDigits: string
): string {
  const digits = normalizeMozPhoneDigits(phoneE164OrDigits);
  return sanitizeTxopelaDocId(`${sanitizeTxopelaDocId(providerId)}_${digits || 'sem_tel'}`);
}

export function buildDriverRecommendationUrl(
  providerId: string,
  originOverride?: string
): string {
  const baseOrigin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mozfacil.mz');
  return `${baseOrigin}/?recomendar_motorista=${encodeURIComponent(
    sanitizeTxopelaDocId(providerId)
  )}`;
}

export function parseDriverRecommendationParam(search: string): string | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('recomendar_motorista') || '').trim();
    if (!raw) return null;
    return sanitizeTxopelaDocId(raw);
  } catch {
    return null;
  }
}

export function attemptCopyDriverRecommendationLink(params: {
  driver: TxopelaDriverIdentity;
  viewer?: TxopelaViewerIdentity | null;
  originOverride?: string;
}): CopyRecommendationLinkDecision {
  if (isDriverProfileOwner(params.driver, params.viewer)) {
    return {
      blocked: true,
      message: OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE,
      url: null,
      showShareMozfacilCta: true,
    };
  }

  return {
    blocked: false,
    message:
      'Link de recomendação do profissional pronto para partilhar com outros clientes.',
    url: buildDriverRecommendationUrl(params.driver.id, params.originOverride),
    showShareMozfacilCta: false,
  };
}

export function canRecommendDriver(params: {
  driver: TxopelaDriverIdentity;
  viewer?: TxopelaViewerIdentity | null;
  existingRecommendations: TxopelaRecommendationEntry[];
}): CanRecommendDriverDecision {
  const viewer = params.viewer;
  const uid = (viewer?.userId || '').trim();

  if (!uid) {
    return {
      allowed: false,
      reasonCode: 'AUTH_REQUIRED',
      error: 'Inicie sessão ou crie uma conta verificada para recomendar este profissional.',
    };
  }

  if (viewer?.isRegisteredUser === false) {
    return {
      allowed: false,
      reasonCode: 'REGISTRATION_REQUIRED',
      error: 'Conclua o seu cadastro com contacto confirmado antes de recomendar um motorista.',
    };
  }

  if (params.driver.ownerId && params.driver.ownerId.trim() === uid) {
    return {
      allowed: false,
      reasonCode: 'SELF_OWNER_UID',
      error: OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE,
      showShareMozfacilCta: true,
    };
  }

  if (isDriverProfileOwner(params.driver, viewer)) {
    return {
      allowed: false,
      reasonCode: 'SELF_PHONE_MATCH',
      error: OWNER_SELF_RECOMMENDATION_BLOCK_MESSAGE,
      showShareMozfacilCta: true,
    };
  }

  const validForDriver = params.existingRecommendations.filter(
    (r) => r.providerId === params.driver.id && r.status === 'valid'
  );

  if (validForDriver.some((r) => r.recommenderUserId === uid)) {
    return {
      allowed: false,
      reasonCode: 'ALREADY_RECOMMENDED_UID',
      error: 'Já registou a sua recomendação para este profissional.',
    };
  }

  const viewerPhoneDigits = normalizeMozPhoneDigits(viewer?.phone || viewer?.whatsapp);
  if (viewerPhoneDigits.length >= 9) {
    const duplicatePhoneRec = validForDriver.some(
      (r) => normalizeMozPhoneDigits(r.recommenderPhoneE164) === viewerPhoneDigits
    );
    if (duplicatePhoneRec) {
      return {
        allowed: false,
        reasonCode: 'ALREADY_RECOMMENDED_PHONE',
        error: 'Este número de telefone já recomendou este profissional.',
      };
    }
  }

  return {
    allowed: true,
    reasonCode: 'OK',
  };
}

export function computeDriverRecommendationsTotal(params: {
  baseCount?: number;
  verifiedDbEntries: TxopelaRecommendationEntry[];
  providerId: string;
}): number {
  const base = Math.max(0, Math.floor(Number(params.baseCount) || 0));
  const uniqueRecs = new Set<string>();

  for (const entry of params.verifiedDbEntries) {
    if (entry.providerId !== params.providerId || entry.status !== 'valid') continue;
    // Defesa adicional contra auto-recomendação histórica caso exista registo inválido
    if (entry.ownerId && entry.ownerId === entry.recommenderUserId) continue;
    const recPhone = normalizeMozPhoneDigits(entry.recommenderPhoneE164);
    const drvPhone = normalizeMozPhoneDigits(entry.driverPhoneE164);
    if (recPhone && drvPhone && recPhone === drvPhone) continue;
    uniqueRecs.add(entry.recommenderUserId || entry.id);
  }

  return base + uniqueRecs.size;
}

export function buildDriverPlatformReferralShareData(params: {
  referralCode: string;
  driverName: string;
  originOverride?: string;
}): { url: string; shareText: string; whatsappUrl: string } {
  const baseOrigin =
    params.originOverride ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://mozfacil.mz');
  const cleanCode = String(params.referralCode || '').trim().toUpperCase();
  const url = `${baseOrigin}/?convite=${encodeURIComponent(cleanCode)}`;
  const shareText = `Junta-te ao MOZFÁCIL usando o meu link de convite (${cleanCode}) e encontra Moto Táxi, Txopela, serviços e imóveis com segurança em Moçambique: ${url}`;
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
  return { url, shareText, whatsappUrl };
}

export function computePlatformReferralStats(params: {
  attributions: Array<{
    referredUserId: string;
    lifecycleState: string;
  }>;
  rewards: Array<{
    rewardState: string;
    rewardCredits?: number;
  }>;
}): PlatformReferralStatsSummary {
  const uniqueReferred = new Set<string>();
  const confirmedRegistrations = new Set<string>();

  for (const attr of params.attributions) {
    if (!attr.referredUserId) continue;
    uniqueReferred.add(attr.referredUserId);
    if (
      attr.lifecycleState === 'attributed' ||
      attr.lifecycleState === 'qualified' ||
      attr.lifecycleState === 'rewarded'
    ) {
      confirmedRegistrations.add(attr.referredUserId);
    }
  }

  let bonusPendentes = 0;
  let bonusAtribuidos = 0;
  let totalBonusRecebido = 0;

  for (const reward of params.rewards) {
    const credits = Math.max(0, Number(reward.rewardCredits) || 0);
    if (reward.rewardState === 'pending') {
      bonusPendentes += credits > 0 ? credits : 1;
    } else if (reward.rewardState === 'credited') {
      bonusAtribuidos += credits > 0 ? credits : 1;
      totalBonusRecebido += credits > 0 ? credits : 1;
    }
  }

  return {
    pessoasIndicadas: uniqueReferred.size,
    registosConfirmados: confirmedRegistrations.size,
    bonusPendentes,
    bonusAtribuidos,
    totalBonusRecebido,
  };
}
