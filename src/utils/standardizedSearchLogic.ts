import { getDistrictsByProvince, getNeighborhoodsByDistrict, getProvinces } from '../data/mozambiqueLocations';
import { haversineKm } from './geoDistance';
import { isValidSequentialMfCode } from './mfIdentityValidation';

export interface CustomBairroEntry {
  id: string;
  province: string;
  district: string;
  name: string;
  normalizedName: string;
  createdByUid?: string;
  createdAtIso: string;
}

export interface StandardizedSearchFilterState {
  mfCode: string;
  nearMeOnly: boolean;
  province: string;
  district: string;
  neighborhood: string;
  streetOrAvenue: string;
}

export const INITIAL_STANDARDIZED_SEARCH_FILTERS: StandardizedSearchFilterState = {
  mfCode: '',
  nearMeOnly: false,
  province: '',
  district: '',
  neighborhood: '',
  streetOrAvenue: '',
};

export function normalizeSearchText(raw: string | undefined | null): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function normalizeMfQueryCode(raw: string | undefined | null): string {
  const cleaned = String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^MF[0-9]+$/.test(cleaned)) {
    return `MF-${cleaned.slice(2)}`;
  }
  return cleaned;
}

export function buildDeterministicCustomBairroId(
  province: string,
  district: string,
  name: string
): string {
  const part = (s: string) =>
    normalizeSearchText(s)
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'geral';
  return `cb_${part(province)}_${part(district)}_${part(name)}`.slice(0, 120);
}

export function mergeHierarchicalBairros(params: {
  province: string;
  district: string;
  customBairros?: CustomBairroEntry[];
  extraKnownBairros?: string[];
}): string[] {
  const { province, district, customBairros = [], extraKnownBairros = [] } = params;
  const baseList =
    province && district
      ? getNeighborhoodsByDistrict(province, district)
      : province
        ? Array.from(
            new Set(
              getDistrictsByProvince(province).flatMap((d) =>
                getNeighborhoodsByDistrict(province, d)
              )
            )
          )
        : [];

  const normProv = normalizeSearchText(province);
  const normDist = normalizeSearchText(district);

  const byNormalized = new Map<string, string>();
  const addCandidate = (candidate: string) => {
    const trimmed = String(candidate || '').trim();
    if (!trimmed) return;
    const norm = normalizeSearchText(trimmed);
    if (!norm) return;
    if (!byNormalized.has(norm)) {
      byNormalized.set(norm, trimmed);
    }
  };

  baseList.forEach(addCandidate);
  extraKnownBairros.forEach(addCandidate);

  customBairros.forEach((cb) => {
    const sameProv = !normProv || normalizeSearchText(cb.province) === normProv;
    const sameDist = !normDist || normalizeSearchText(cb.district) === normDist;
    if (sameProv && sameDist) {
      addCandidate(cb.name);
    }
  });

  return Array.from(byNormalized.values()).sort((a, b) =>
    a.localeCompare(b, 'pt', { sensitivity: 'base' })
  );
}

export function getCascadingSearchGeoOptions(params: {
  province: string;
  district: string;
  customBairros?: CustomBairroEntry[];
  extraKnownBairros?: string[];
}): {
  provinces: string[];
  districts: string[];
  bairros: string[];
} {
  const provinces = getProvinces();
  const districts = params.province ? getDistrictsByProvince(params.province) : [];
  const bairros = mergeHierarchicalBairros({
    province: params.province,
    district: params.district,
    customBairros: params.customBairros,
    extraKnownBairros: params.extraKnownBairros,
  });
  return { provinces, districts, bairros };
}

export function matchesHierarchicalLocation(params: {
  itemProvince?: string | null;
  itemDistrict?: string | null;
  itemNeighborhood?: string | null;
  itemStreetTexts?: Array<string | undefined | null>;
  province?: string;
  district?: string;
  neighborhood?: string;
  streetOrAvenue?: string;
}): boolean {
  const normFilterProv = normalizeSearchText(params.province);
  if (normFilterProv && normFilterProv !== 'all') {
    const itemProv = normalizeSearchText(params.itemProvince);
    if (itemProv !== normFilterProv && !itemProv.includes(normFilterProv)) {
      return false;
    }
  }

  const normFilterDist = normalizeSearchText(params.district);
  if (normFilterDist && normFilterDist !== 'all') {
    const itemDist = normalizeSearchText(params.itemDistrict);
    if (itemDist !== normFilterDist && !itemDist.includes(normFilterDist)) {
      return false;
    }
  }

  const normFilterBairro = normalizeSearchText(params.neighborhood);
  if (normFilterBairro && normFilterBairro !== 'all') {
    const itemNeigh = normalizeSearchText(params.itemNeighborhood);
    const matchesNeigh =
      itemNeigh === normFilterBairro ||
      itemNeigh.includes(normFilterBairro) ||
      normFilterBairro.includes(itemNeigh);
    if (!matchesNeigh) {
      return false;
    }
  }

  const normFilterStreet = normalizeSearchText(params.streetOrAvenue);
  if (normFilterStreet) {
    const combinedStreetCorpus = normalizeSearchText(
      [
        params.itemNeighborhood,
        ...(params.itemStreetTexts || []),
      ]
        .filter(Boolean)
        .join(' ')
    );
    if (!combinedStreetCorpus.includes(normFilterStreet)) {
      return false;
    }
  }

  return true;
}

export function findDirectMatchByMfCode<
  T extends {
    id?: string;
    ownerId?: string;
    mfCode?: string;
    ownerMfCode?: string;
    referenceCode?: string;
    verificationCode?: string;
  },
>(params: {
  items: T[];
  rawMfCode: string;
  resolvedUserId?: string | null;
}): T | null {
  const cleanCode = normalizeMfQueryCode(params.rawMfCode);
  if (!cleanCode) return null;

  if (params.resolvedUserId) {
    const byResolvedUid = params.items.find(
      (item) => item.ownerId && item.ownerId === params.resolvedUserId
    );
    if (byResolvedUid) return byResolvedUid;
  }

  const byExactCode = params.items.find((item) => {
    const candidates = [
      item.mfCode,
      item.ownerMfCode,
      item.referenceCode,
      item.verificationCode,
      item.id,
    ];
    return candidates.some(
      (c) => c && normalizeMfQueryCode(c) === cleanCode
    );
  });
  if (byExactCode) return byExactCode;

  if (isValidSequentialMfCode(cleanCode)) {
    const byOwnerMatch = params.items.find(
      (item) =>
        normalizeMfQueryCode(item.mfCode) === cleanCode ||
        normalizeMfQueryCode(item.ownerMfCode) === cleanCode
    );
    if (byOwnerMatch) return byOwnerMatch;
  }

  return null;
}

export function computeNearbyDistanceKm(
  userCoords: { lat: number; lng: number } | null | undefined,
  targetLat?: number | null,
  targetLng?: number | null
): number | null {
  if (
    !userCoords ||
    typeof targetLat !== 'number' ||
    typeof targetLng !== 'number' ||
    !Number.isFinite(targetLat) ||
    !Number.isFinite(targetLng) ||
    (targetLat === 0 && targetLng === 0)
  ) {
    return null;
  }
  return haversineKm(userCoords.lat, userCoords.lng, targetLat, targetLng);
}
