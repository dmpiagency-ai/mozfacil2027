import {
  DEFAULT_ONDE_DORMIR_CATEGORIES,
  DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
  INITIAL_ONDE_DORMIR_FILTERS,
  STANDARD_ONDE_DORMIR_AMENITIES,
  type OndeDormirCatalogConfig,
  type OndeDormirCategoryConfig,
  type OndeDormirCustomLocationEntry,
  type OndeDormirDocValidationStatus,
  type OndeDormirEstablishment,
  type OndeDormirFilterState,
  type OndeDormirGeoPoint,
  type OndeDormirLocationTier,
  type OndeDormirPhotoItem,
  type OndeDormirPlanTier,
  type OndeDormirRoomItem,
} from '../types/ondeDormir';
import {
  getDistrictsByProvince,
  getLocalitiesByDistrict,
  getNeighborhoodsByDistrict,
  getProvinces,
} from '../data/mozambiqueLocations';
import { formatDistanceKm, haversineKm } from './geoDistance';
import { validateMozambiquePhone } from './moduleSecurityVerification';

export const ALLOWED_ALVARA_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export const MAX_ALVARA_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_OWNER_OTP_ATTEMPTS = 5;
export const OWNER_OTP_TTL_MS = 5 * 60 * 1000;
export const OWNER_OTP_RESEND_COOLDOWN_MS = 60 * 1000;

export function normalizeOndeDormirText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function formatNightPriceMt(priceMt: number | null | undefined): string {
  if (typeof priceMt !== 'number' || !Number.isFinite(priceMt) || priceMt <= 0) {
    return 'CONSULTAR PREÇO';
  }
  return `${Math.round(priceMt).toLocaleString('pt-PT')} MT / noite`;
}

export function formatPriceBadgeMt(priceMt: number | null | undefined): string {
  if (typeof priceMt !== 'number' || !Number.isFinite(priceMt) || priceMt <= 0) {
    return 'CONSULTAR PREÇO';
  }
  return `Desde ${Math.round(priceMt).toLocaleString('pt-PT')} MT / noite`;
}

export function getEffectiveRoomPriceMt(room: OndeDormirRoomItem): number | null {
  const candidates = [
    room.promoPriceMt,
    room.pricePerNightMt,
    room.priceSingleGuestMt,
    room.priceTwoGuestsMt,
  ].filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (candidates.length === 0) return null;
  return Math.min(...candidates);
}

export function computeEstablishmentMinPriceMt(rooms: OndeDormirRoomItem[]): {
  minPriceMt: number | null;
  hasPromo: boolean;
} {
  let min: number | null = null;
  let hasPromo = false;
  for (const r of rooms) {
    if (!r.available) continue;
    if (
      typeof r.promoPriceMt === 'number' &&
      Number.isFinite(r.promoPriceMt) &&
      r.promoPriceMt > 0
    ) {
      hasPromo = true;
    }
    const effective = getEffectiveRoomPriceMt(r);
    if (effective !== null && (min === null || effective < min)) {
      min = effective;
    }
  }
  return { minPriceMt: min, hasPromo };
}

export function getEstablishmentGalleryPhotos(
  est: Pick<OndeDormirEstablishment, 'photos' | 'mainPhotoUrl'>
): OndeDormirPhotoItem[] {
  const visible = (est.photos || [])
    .filter((p) => Boolean(p && p.url && !p.moderatedHidden))
    .slice()
    .sort((a, b) => {
      if (a.isMain && !b.isMain) return -1;
      if (!a.isMain && b.isMain) return 1;
      return (a.order ?? 0) - (b.order ?? 0);
    });
  if (visible.length > 0) return visible;
  if (est.mainPhotoUrl) {
    return [
      {
        id: 'main_fallback',
        url: est.mainPhotoUrl,
        category: 'fachada',
        isMain: true,
        order: 0,
      },
    ];
  }
  return [];
}

export function getEstablishmentMainPhotoUrl(
  est: Pick<OndeDormirEstablishment, 'photos' | 'mainPhotoUrl'>
): string {
  const sorted = getEstablishmentGalleryPhotos(est);
  return sorted[0]?.url || est.mainPhotoUrl || '';
}

export function setMainGalleryPhoto(
  photos: OndeDormirPhotoItem[],
  photoId: string
): OndeDormirPhotoItem[] {
  return photos.map((p, idx) => ({
    ...p,
    isMain: p.id === photoId,
    order: p.order ?? idx,
  }));
}

export function reorderGalleryPhotos(
  photos: OndeDormirPhotoItem[],
  fromIndex: number,
  toIndex: number
): OndeDormirPhotoItem[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= photos.length ||
    toIndex >= photos.length ||
    fromIndex === toIndex
  ) {
    return photos;
  }
  const copy = photos.slice();
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy.map((p, idx) => ({
    ...p,
    order: idx,
  }));
}

export function getPlanMaxPhotos(
  planTier: OndeDormirPlanTier,
  config: OndeDormirCatalogConfig = DEFAULT_ONDE_DORMIR_CATALOG_CONFIG
): number {
  const plan = config.plans?.[planTier];
  if (!plan) return 5;
  return Math.max(1, plan.maxPhotos || 5);
}

export function enforcePhotoLimitForPlan(
  photos: OndeDormirPhotoItem[],
  planTier: OndeDormirPlanTier,
  config: OndeDormirCatalogConfig = DEFAULT_ONDE_DORMIR_CATALOG_CONFIG
): { valid: boolean; maxAllowed: number; count: number; message?: string } {
  const maxAllowed = getPlanMaxPhotos(planTier, config);
  const count = photos.length;
  if (count > maxAllowed) {
    return {
      valid: false,
      maxAllowed,
      count,
      message: `O plano ${config.plans[planTier]?.name || planTier} permite no máximo ${maxAllowed} fotografias (atualmente ${count}).`,
    };
  }
  return { valid: true, maxAllowed, count };
}

export function getEnabledCategories(
  config?: OndeDormirCatalogConfig | null
): OndeDormirCategoryConfig[] {
  const source =
    config && Array.isArray(config.categories) && config.categories.length > 0
      ? config.categories
      : DEFAULT_ONDE_DORMIR_CATEGORIES;
  return source
    .filter((c) => c.enabled)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export function getAmenityLabel(id: string): string {
  const found = STANDARD_ONDE_DORMIR_AMENITIES.find((a) => a.id === id);
  return found ? found.label : id;
}

export function getHierarchicalGeoOptions(
  customLocations: OndeDormirCustomLocationEntry[] = [],
  selectedProvince = '',
  selectedDistrict = '',
  selectedCity = ''
): {
  provinces: string[];
  districts: string[];
  cities: string[];
  municipalities: string[];
  neighborhoods: string[];
} {
  const enabledCustom = customLocations.filter((l) => l.enabled);

  const provinceSet = new Set<string>(getProvinces());
  enabledCustom.forEach((l) => {
    if (l.province) provinceSet.add(l.province);
  });

  const districtSet = new Set<string>(
    selectedProvince ? getDistrictsByProvince(selectedProvince) : []
  );
  enabledCustom.forEach((l) => {
    if ((!selectedProvince || l.province === selectedProvince) && l.district) {
      districtSet.add(l.district);
    }
  });

  const citySet = new Set<string>();
  const municipalitySet = new Set<string>();
  if (selectedProvince && selectedDistrict) {
    if (normalizeOndeDormirText(selectedProvince) === 'maputo cidade') {
      citySet.add('Maputo');
      municipalitySet.add('Maputo');
    }
    getLocalitiesByDistrict(selectedProvince, selectedDistrict).forEach((loc) =>
      citySet.add(loc)
    );
    citySet.add(selectedDistrict);
    municipalitySet.add(selectedDistrict);
  }
  enabledCustom.forEach((l) => {
    const matchProv =
      !selectedProvince ||
      normalizeOndeDormirText(l.province) === normalizeOndeDormirText(selectedProvince);
    const matchDist =
      !selectedDistrict ||
      normalizeOndeDormirText(l.district) === normalizeOndeDormirText(selectedDistrict);
    if (matchProv && matchDist) {
      if (l.city) citySet.add(l.city);
      if (l.municipality) municipalitySet.add(l.municipality);
    }
  });

  const neighborhoodSet = new Set<string>(
    selectedProvince && selectedDistrict
      ? getNeighborhoodsByDistrict(selectedProvince, selectedDistrict)
      : []
  );
  enabledCustom.forEach((l) => {
    const matchProv =
      !selectedProvince ||
      normalizeOndeDormirText(l.province) === normalizeOndeDormirText(selectedProvince);
    const matchDist =
      !selectedDistrict ||
      normalizeOndeDormirText(l.district) === normalizeOndeDormirText(selectedDistrict);
    const matchCity =
      !selectedCity ||
      !l.city ||
      normalizeOndeDormirText(l.city) === normalizeOndeDormirText(selectedCity);
    if (matchProv && matchDist && matchCity && l.neighborhood) {
      neighborhoodSet.add(l.neighborhood);
    }
  });

  return {
    provinces: Array.from(provinceSet),
    districts: Array.from(districtSet),
    cities: Array.from(citySet),
    municipalities: Array.from(municipalitySet),
    neighborhoods: Array.from(neighborhoodSet).sort((a, b) =>
      a.localeCompare(b, 'pt', { sensitivity: 'base' })
    ),
  };
}

export function calculateEstablishmentDistanceKm(
  userGps: OndeDormirGeoPoint | null,
  estGps: OndeDormirGeoPoint | null
): number | null {
  if (!userGps || !estGps) return null;
  if (
    !Number.isFinite(userGps.lat) ||
    !Number.isFinite(userGps.lng) ||
    !Number.isFinite(estGps.lat) ||
    !Number.isFinite(estGps.lng)
  ) {
    return null;
  }
  return Number(haversineKm(userGps.lat, userGps.lng, estGps.lat, estGps.lng).toFixed(1));
}

export function formatEstablishmentDistanceLabel(km: number | null): string {
  if (km === null || !Number.isFinite(km)) return 'Distância por confirmar';
  return `a ${formatDistanceKm(km)}`;
}

export function computePopularityScore(est: OndeDormirEstablishment): number {
  // Strictly grounded in real interactions — zero synthetic ratings
  return (est.favoritesCount || 0) * 5 + (est.inquiriesCount || 0) * 4 + (est.viewsCount || 0);
}

export function filterAndSortEstablishments(
  list: OndeDormirEstablishment[],
  filters: OndeDormirFilterState = INITIAL_ONDE_DORMIR_FILTERS,
  userGps: OndeDormirGeoPoint | null = null,
  includeNonPublished = false
): Array<OndeDormirEstablishment & { distanceKm: number | null }> {
  const q = normalizeOndeDormirText(filters.searchQuery);

  const enriched = list
    .filter((est) => {
      if (!includeNonPublished && est.publicationStatus !== 'published') return false;

      const normFilterProv = normalizeOndeDormirText(filters.province);
      if (
        normFilterProv &&
        normalizeOndeDormirText(est.province) !== normFilterProv
      ) {
        return false;
      }

      const normFilterDist = normalizeOndeDormirText(filters.district);
      if (normFilterDist) {
        const normEstDist = normalizeOndeDormirText(est.district);
        const normEstMun = normalizeOndeDormirText(est.municipality);
        const normEstCity = normalizeOndeDormirText(est.city);
        const districtMatches =
          normEstDist === normFilterDist ||
          (!normEstDist && (normEstMun === normFilterDist || normEstCity === normFilterDist)) ||
          (normEstDist === 'maputo' && normEstMun === normFilterDist);
        if (!districtMatches) return false;
      }

      if (filters.city) {
        const normFilterCity = normalizeOndeDormirText(filters.city);
        const normEstCity = normalizeOndeDormirText(est.city);
        const normEstDist = normalizeOndeDormirText(est.district);
        if (normEstCity !== normFilterCity && normEstDist !== normFilterCity) {
          return false;
        }
      }

      if (
        filters.municipality &&
        normalizeOndeDormirText(est.municipality) !==
          normalizeOndeDormirText(filters.municipality)
      ) {
        return false;
      }

      if (filters.neighborhood) {
        const normFilterNeigh = normalizeOndeDormirText(filters.neighborhood);
        const normEstNeigh = normalizeOndeDormirText(est.neighborhood);
        if (
          !normEstNeigh ||
          (normEstNeigh !== normFilterNeigh && !normEstNeigh.includes(normFilterNeigh))
        ) {
          return false;
        }
      }

      if (filters.streetOrAvenue && filters.streetOrAvenue.trim()) {
        const streetNeedle = normalizeOndeDormirText(filters.streetOrAvenue);
        const streetHaystack = normalizeOndeDormirText(
          [est.fullAddress, est.referencePoint, est.neighborhood].filter(Boolean).join(' ')
        );
        if (!streetHaystack.includes(streetNeedle)) {
          return false;
        }
      }

      if (
        filters.categoryIds.length > 0 &&
        !filters.categoryIds.includes(est.categoryId)
      ) {
        return false;
      }

      if (filters.onlyPromo && !est.hasPromo) return false;
      if (filters.onlyVerified && !est.verifiedBadge) return false;

      if (filters.minPriceMt !== null && filters.minPriceMt > 0) {
        if (est.minPriceMt === null || est.minPriceMt < filters.minPriceMt) return false;
      }
      if (filters.maxPriceMt !== null && filters.maxPriceMt > 0) {
        if (est.minPriceMt === null || est.minPriceMt > filters.maxPriceMt) return false;
      }

      if (filters.amenities.length > 0) {
        const allAmenities = new Set([
          ...(est.amenities || []).map(normalizeOndeDormirText),
          ...(est.customAmenities || []).map(normalizeOndeDormirText),
        ]);
        const hasAll = filters.amenities.every((a) =>
          allAmenities.has(normalizeOndeDormirText(a))
        );
        if (!hasAll) return false;
      }

      if (q) {
        const haystack = normalizeOndeDormirText(
          [
            est.name,
            est.categoryLabel,
            est.shortDescription,
            est.province,
            est.district,
            est.city,
            est.municipality,
            est.neighborhood,
            est.fullAddress,
            est.referencePoint,
            ...(est.amenities || []).map(getAmenityLabel),
            ...(est.customAmenities || []),
            ...(est.rooms || []).map((r) => `${r.name} ${r.categoryType}`),
          ].join(' ')
        );
        if (!haystack.includes(q)) return false;
      }

      return true;
    })
    .map((est) => ({
      ...est,
      distanceKm: calculateEstablishmentDistanceKm(userGps, est.gps),
    }))
    .filter((est) => {
      if (filters.nearMeOnly && userGps) {
        if (est.distanceKm === null) return false;
        if (filters.maxDistanceKm !== null && est.distanceKm > filters.maxDistanceKm) {
          return false;
        }
      }
      return true;
    });

  enriched.sort((a, b) => {
    switch (filters.sortBy) {
      case 'menor_preco': {
        const pa = a.minPriceMt ?? Number.MAX_SAFE_INTEGER;
        const pb = b.minPriceMt ?? Number.MAX_SAFE_INTEGER;
        if (pa !== pb) return pa - pb;
        return b.createdAtMs - a.createdAtMs;
      }
      case 'maior_preco': {
        const pa = a.minPriceMt ?? -1;
        const pb = b.minPriceMt ?? -1;
        if (pa !== pb) return pb - pa;
        return b.createdAtMs - a.createdAtMs;
      }
      case 'mais_proximos': {
        const da = a.distanceKm ?? Number.MAX_SAFE_INTEGER;
        const db = b.distanceKm ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
        return b.createdAtMs - a.createdAtMs;
      }
      case 'mais_populares': {
        const diff = computePopularityScore(b) - computePopularityScore(a);
        if (diff !== 0) return diff;
        return b.createdAtMs - a.createdAtMs;
      }
      case 'verificados_primeiro': {
        if (a.verifiedBadge !== b.verifiedBadge) return a.verifiedBadge ? -1 : 1;
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.createdAtMs - a.createdAtMs;
      }
      case 'recentes':
      default: {
        // Featured plans can appear prominently within recent ordering
        const weightDiff =
          (b.planTier === 'premium' ? 2 : b.planTier === 'destaque' ? 1 : 0) -
          (a.planTier === 'premium' ? 2 : a.planTier === 'destaque' ? 1 : 0);
        if (weightDiff !== 0) return weightDiff;
        return b.createdAtMs - a.createdAtMs;
      }
    }
  });

  return enriched;
}

export function sanitizeDialablePhone(rawPhone: string): string {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('258') && digits.length >= 12) return `+${digits}`;
  if (digits.length === 9 && /^8[2-7]/.test(digits)) return `+258${digits}`;
  return digits.length >= 8 ? `+${digits}` : '';
}

export function buildEstablishmentCallHref(phone: string): string | null {
  const dialable = sanitizeDialablePhone(phone);
  return dialable ? `tel:${dialable}` : null;
}

export function buildEstablishmentWhatsAppUrl(params: {
  whatsapp: string;
  establishmentName: string;
  roomName?: string;
}): string | null {
  const dialable = sanitizeDialablePhone(params.whatsapp).replace(/\D/g, '');
  if (!dialable) return null;
  const roomFragment = params.roomName
    ? ` (quarto: ${params.roomName})`
    : '';
  const message = `Olá, encontrei o estabelecimento ${params.establishmentName} no módulo Onde Dormir do MOZFÁCIL e gostaria de saber mais informações sobre disponibilidade e condições de hospedagem${roomFragment}.`;
  return `https://wa.me/${dialable}?text=${encodeURIComponent(message)}`;
}

export function buildGoogleMapsViewUrl(est: {
  gps: OndeDormirGeoPoint | null;
  name: string;
  city: string;
  province: string;
}): string {
  if (est.gps && Number.isFinite(est.gps.lat) && Number.isFinite(est.gps.lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${est.gps.lat},${est.gps.lng}`;
  }
  const q = encodeURIComponent(`${est.name}, ${est.city}, ${est.province}, Moçambique`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

export function validateAlvaraFileUpload(file: {
  name: string;
  type: string;
  size: number;
}): { valid: boolean; error?: string } {
  const mime = (file.type || '').toLowerCase();
  const ext = (file.name || '').split('.').pop()?.toLowerCase() || '';
  const extAllowed = ['pdf', 'jpg', 'jpeg', 'png'].includes(ext);
  if (!ALLOWED_ALVARA_MIME_TYPES.has(mime) && !extAllowed) {
    return {
      valid: false,
      error:
        'Formato inválido. Envie o Alvará ou Licença em PDF, JPG, JPEG ou PNG.',
    };
  }
  if (!file.size || file.size > MAX_ALVARA_FILE_BYTES) {
    return {
      valid: false,
      error: 'O ficheiro excede o limite de 5 MB. Reduza o tamanho antes de enviar.',
    };
  }
  return { valid: true };
}

export interface OwnerPhoneOtpGuardState {
  phoneE164: string;
  status: 'idle' | 'pending' | 'verified' | 'expired' | 'blocked';
  attempts: number;
  maxAttempts: number;
  requestedAtMs: number;
  expiresAtMs: number;
  resendAvailableAtMs: number;
}

export function evaluateOwnerPhoneOtpAction(params: {
  state: OwnerPhoneOtpGuardState;
  action: 'request' | 'resend' | 'confirm';
  nowMs?: number;
  providerVerified?: boolean;
}): {
  allowed: boolean;
  nextState: OwnerPhoneOtpGuardState;
  reason?: string;
} {
  const nowMs = params.nowMs ?? Date.now();
  const cur = params.state;

  if (params.action === 'request' || params.action === 'resend') {
    const check = validateMozambiquePhone(cur.phoneE164 || '');
    if (!check.valid) {
      return {
        allowed: false,
        nextState: cur,
        reason: check.error || 'Número de telefone moçambicano inválido.',
      };
    }
    if (
      params.action === 'resend' &&
      cur.status === 'pending' &&
      nowMs < cur.resendAvailableAtMs
    ) {
      const waitSec = Math.ceil((cur.resendAvailableAtMs - nowMs) / 1000);
      return {
        allowed: false,
        nextState: cur,
        reason: `Aguarde ${waitSec}s para reenviar o código SMS.`,
      };
    }
    return {
      allowed: true,
      nextState: {
        phoneE164: `+${check.normalizedWhatsapp}`,
        status: 'pending',
        attempts: 0,
        maxAttempts: MAX_OWNER_OTP_ATTEMPTS,
        requestedAtMs: nowMs,
        expiresAtMs: nowMs + OWNER_OTP_TTL_MS,
        resendAvailableAtMs: nowMs + OWNER_OTP_RESEND_COOLDOWN_MS,
      },
    };
  }

  // confirm
  if (cur.status !== 'pending') {
    return {
      allowed: false,
      nextState: cur,
      reason: 'Solicite um código SMS válido antes de confirmar.',
    };
  }
  if (nowMs > cur.expiresAtMs) {
    return {
      allowed: false,
      nextState: { ...cur, status: 'expired' },
      reason: 'O código SMS expirou. Solicite um novo código.',
    };
  }
  if (cur.attempts >= cur.maxAttempts) {
    return {
      allowed: false,
      nextState: { ...cur, status: 'blocked' },
      reason: 'Limite de tentativas atingido. Solicite um novo código SMS.',
    };
  }
  const nextAttempts = cur.attempts + 1;
  if (params.providerVerified) {
    return {
      allowed: true,
      nextState: {
        ...cur,
        status: 'verified',
        attempts: nextAttempts,
      },
    };
  }
  const exhausted = nextAttempts >= cur.maxAttempts;
  return {
    allowed: false,
    nextState: {
      ...cur,
      attempts: nextAttempts,
      status: exhausted ? 'blocked' : 'pending',
    },
    reason: exhausted
      ? 'Limite máximo de tentativas excedido. Solicite um novo código.'
      : 'Código SMS incorreto.',
  };
}

export function getDocValidationLabel(status: OndeDormirDocValidationStatus): string {
  switch (status) {
    case 'approved':
      return 'Aprovado';
    case 'under_review':
      return 'Em análise';
    case 'rejected':
      return 'Rejeitado';
    case 'pending':
    default:
      return 'Pendente';
  }
}

export function getPublicationStatusLabel(status: string): string {
  switch (status) {
    case 'published':
      return 'Publicado';
    case 'pending_review':
      return 'Pendente de revisão';
    case 'suspended':
      return 'Suspenso';
    case 'closed':
      return 'Encerrado';
    case 'rejected':
      return 'Rejeitado';
    default:
      return status;
  }
}

export function getPlanTierLabel(tier: OndeDormirPlanTier): string {
  switch (tier) {
    case 'premium':
      return 'Plano Premium';
    case 'destaque':
      return 'Plano Destaque';
    case 'gratuito':
    default:
      return 'Cadastro Gratuito';
  }
}

export function getInquiryStatusLabel(status: string): string {
  switch (status) {
    case 'pendente':
      return 'Pendente';
    case 'respondido':
      return 'Respondido';
    case 'arquivado':
      return 'Arquivado';
    case 'cancelado':
      return 'Cancelado';
    default:
      return status;
  }
}

export function getPlanRequestStatusLabel(status: string): string {
  switch (status) {
    case 'pending_payment_review':
      return 'Aguarda validação';
    case 'approved':
      return 'Aprovado';
    case 'rejected':
      return 'Rejeitado';
    default:
      return status;
  }
}

export function getReportStatusLabel(status: string): string {
  switch (status) {
    case 'aberto':
      return 'Aberto';
    case 'em_analise':
      return 'Em análise';
    case 'resolvido':
      return 'Resolvido';
    case 'descartado':
      return 'Descartado';
    default:
      return status;
  }
}

export function formatEstablishmentLocationLine(est: {
  neighborhood?: string;
  district?: string;
  municipality?: string;
  city?: string;
  province?: string;
}): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (val?: string) => {
    const trimmed = String(val || '').trim();
    if (!trimmed) return;
    const norm = normalizeOndeDormirText(trimmed);
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    parts.push(trimmed);
  };
  const isMaputoCidade =
    normalizeOndeDormirText(est.province || '') === 'maputo cidade';
  const districtLabel =
    isMaputoCidade &&
    (!est.district || normalizeOndeDormirText(est.district) === 'maputo')
      ? est.municipality || (est.city && normalizeOndeDormirText(est.city) !== 'maputo' ? est.city : '')
      : est.district || est.municipality || est.city;

  pushUnique(est.neighborhood);
  pushUnique(districtLabel);
  pushUnique(est.province);
  return parts.join(', ');
}

export function canPublishEstablishment(est: {
  phoneOtpVerified: boolean;
  docValidationStatus: OndeDormirDocValidationStatus;
  publicationStatus: string;
}): boolean {
  return (
    est.phoneOtpVerified &&
    est.docValidationStatus === 'approved' &&
    est.publicationStatus === 'published'
  );
}

export function isVerifiedVsSponsoredDistinct(est: {
  verifiedBadge: boolean;
  isFeatured: boolean;
  planTier: OndeDormirPlanTier;
}): {
  isVerified: boolean;
  isSponsored: boolean;
  verifiedLabel: string | null;
  sponsoredLabel: string | null;
} {
  return {
    isVerified: est.verifiedBadge,
    isSponsored: est.isFeatured && est.planTier !== 'gratuito',
    verifiedLabel: est.verifiedBadge ? 'Estabelecimento Verificado' : null,
    sponsoredLabel:
      est.planTier === 'premium'
        ? 'Premium · Patrocinado'
        : est.planTier === 'destaque'
          ? 'Em Destaque · Patrocinado'
          : null,
  };
}

export function isValidGeoPoint(
  pt: OndeDormirGeoPoint | null | undefined
): pt is OndeDormirGeoPoint {
  if (!pt || typeof pt !== 'object') return false;
  if (!Number.isFinite(pt.lat) || !Number.isFinite(pt.lng)) return false;
  if (pt.lat < -90 || pt.lat > 90 || pt.lng < -180 || pt.lng > 180) return false;
  if (pt.lat === 0 && pt.lng === 0) return false;
  return true;
}

export function getEstablishmentLocationTier(
  est: Pick<
    OndeDormirEstablishment,
    | 'gps'
    | 'gpsVerificationStatus'
    | 'verifiedBadge'
    | 'fullAddress'
    | 'neighborhood'
    | 'district'
    | 'municipality'
    | 'city'
    | 'province'
  >
): OndeDormirLocationTier {
  if (isValidGeoPoint(est.gps)) {
    if (est.gpsVerificationStatus === 'confirmed' || est.verifiedBadge) {
      return 'gps_confirmed';
    }
    return 'gps_owner_confirmed';
  }
  const hasAddress = Boolean(
    est.fullAddress?.trim() ||
      est.neighborhood?.trim() ||
      est.district?.trim() ||
      est.municipality?.trim() ||
      est.city?.trim()
  );
  return hasAddress ? 'address_only' : 'insufficient';
}

export function getEstablishmentLocationTierLabel(
  tier: OndeDormirLocationTier
): string {
  switch (tier) {
    case 'gps_confirmed':
      return 'GPS confirmado';
    case 'gps_owner_confirmed':
      return 'GPS confirmado pelo proprietário';
    case 'address_only':
      return 'Endereço sem coordenadas';
    case 'insufficient':
    default:
      return 'Localização insuficiente';
  }
}

export function summarizeEstablishmentLocationCounts(
  establishments: OndeDormirEstablishment[]
): {
  publishedTotal: number;
  gpsConfirmed: number;
  gpsOwnerConfirmed: number;
  addressOnly: number;
  insufficient: number;
} {
  let publishedTotal = 0;
  let gpsConfirmed = 0;
  let gpsOwnerConfirmed = 0;
  let addressOnly = 0;
  let insufficient = 0;

  for (const est of establishments) {
    if (est.publicationStatus !== 'published') continue;
    publishedTotal += 1;
    const tier = getEstablishmentLocationTier(est);
    if (tier === 'gps_confirmed') gpsConfirmed += 1;
    else if (tier === 'gps_owner_confirmed') gpsOwnerConfirmed += 1;
    else if (tier === 'address_only') addressOnly += 1;
    else insufficient += 1;
  }

  return {
    publishedTotal,
    gpsConfirmed,
    gpsOwnerConfirmed,
    addressOnly,
    insufficient,
  };
}

export async function geocodeMozambiqueAddress(params: {
  fullAddress?: string;
  neighborhood?: string;
  district?: string;
  city?: string;
  province?: string;
}): Promise<{ lat: number; lng: number; displayName: string } | null> {
  const parts = [
    params.fullAddress,
    params.neighborhood,
    params.city || params.district,
    params.province,
    'Moçambique',
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);
  if (parts.length <= 1) return null;

  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=mz&limit=1&q=${encodeURIComponent(
    parts.join(', ')
  )}`;
  const res = await fetch(url, {
    headers: {
      Accept: 'application/json',
    },
  });
  if (!res.ok) return null;
  const rows = (await res.json()) as Array<{
    lat?: string;
    lon?: string;
    display_name?: string;
  }>;
  const first = Array.isArray(rows) ? rows[0] : null;
  if (!first) return null;
  const lat = Number(first.lat);
  const lng = Number(first.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    displayName: String(first.display_name || parts.join(', ')),
  };
}
