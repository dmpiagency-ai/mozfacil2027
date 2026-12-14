import { useState, useMemo, useCallback } from 'react';
import { StandardizedSearchFilterState, INITIAL_STANDARDIZED_SEARCH_FILTERS } from '../utils/standardizedSearchLogic';
import { findDirectMatchByMfCode, matchesHierarchicalLocation, computeNearbyDistanceKm } from '../utils/standardizedSearchLogic';
import { getDefaultProvinceCoordinates } from '../utils/moduleSecurityVerification';
import { lookupPublicMfCode } from '../services/mfIdentityService';
import { normalizeMfQueryCode } from '../utils/standardizedSearchLogic';

export interface SearchableItem {
  id: string;
  mfCode?: string;
  ownerId?: string;
  ownerMfCode?: string;
  referenceCode?: string;
  verificationCode?: string;
  province?: string;
  district?: string;
  neighborhood?: string;
  streetOrReference?: string;
  nearestStop?: string;
  locality?: string;
  coverageLocations?: string;
  latitude?: number;
  longitude?: number;
  publicationStatus?: string;
  status?: string;
  displayName?: string;
  fullName?: string;
  responsibleName?: string;
  name?: string;
  tradeName?: string;
  officialName?: string;
  vehicleType?: string;
  plateNumber?: string;
  phone?: string;
  whatsapp?: string;
}

export interface UseStandardModuleSearchOptions<T extends SearchableItem> {
  items: T[];
  itemType: 'professional' | 'company' | 'txopela' | 'rentacar' | 'viagens' | 'imoveis' | 'onde_dormir' | 'moz_moda' | 'heartlink';
  userCoords?: { lat: number; lng: number } | null;
  userGpsActive?: boolean;
  currentUserId?: string | null;
  currentUserMfCode?: string;
  onOpenDetail?: (item: T) => void;
  getExtraKnownBairros?: () => string[];
}

export interface UseStandardModuleSearchReturn<T extends SearchableItem> {
  filters: StandardizedSearchFilterState;
  setFilters: React.Dispatch<React.SetStateAction<StandardizedSearchFilterState>>;
  filteredItems: T[];
  nearMeResultCount: number;
  isLocatingNearMe: boolean;
  handleToggleNearMe: () => void;
  handleOpenByMfCode: (mfCode: string) => Promise<{ ok: boolean; message?: string }>;
  handleResetAll: () => void;
}

const DEFAULT_EXTRA_BAIRROS = (): string[] => [];

export function useStandardModuleSearch<T extends SearchableItem>({
  items,
  itemType,
  userCoords,
  userGpsActive = false,
  currentUserId,
  currentUserMfCode,
  onOpenDetail,
  getExtraKnownBairros = DEFAULT_EXTRA_BAIRROS,
}: UseStandardModuleSearchOptions<T>): UseStandardModuleSearchReturn<T> {
  const [filters, setFilters] = useState<StandardizedSearchFilterState>(INITIAL_STANDARDIZED_SEARCH_FILTERS);
  const [isLocatingNearMe, setIsLocatingNearMe] = useState(false);

  const extraKnownBairros = useMemo(() => getExtraKnownBairros(), [getExtraKnownBairros]);

  const filteredItems = useMemo(() => {
    let result = items.filter((item) => {
      if (item.publicationStatus && item.publicationStatus !== 'published') return false;
      if (item.status && item.status === 'cancelled') return false;
      if (item.status && item.status === 'expired') return false;

      if (!matchesHierarchicalLocation({
        itemProvince: item.province,
        itemDistrict: item.district,
        itemNeighborhood: item.neighborhood,
        itemStreetTexts: [
          item.streetOrReference,
          item.nearestStop,
          item.locality,
          item.coverageLocations,
        ].filter(Boolean) as string[],
        province: filters.province === 'all' ? '' : filters.province,
        district: filters.district,
        neighborhood: filters.neighborhood,
        streetOrAvenue: filters.streetOrAvenue,
      })) {
        return false;
      }

      return true;
    });

    if (filters.nearMeOnly && userCoords) {
      const effectiveCoords = !userGpsActive && filters.province
        ? getDefaultProvinceCoordinates(filters.province)
        : userCoords;

      result = result.slice().sort((a, b) => {
        const dA = computeNearbyDistanceKm(effectiveCoords, a.latitude, a.longitude) ?? 999999;
        const dB = computeNearbyDistanceKm(effectiveCoords, b.latitude, b.longitude) ?? 999999;
        return dA - dB;
      });
    }

    return result;
  }, [items, filters, userCoords, userGpsActive]);

  const nearMeResultCount = useMemo(() => {
    if (!filters.nearMeOnly || !userCoords) return 0;
    return filteredItems.length;
  }, [filters.nearMeOnly, userCoords, filteredItems]);

  const handleToggleNearMe = useCallback(() => {
    if (filters.nearMeOnly) {
      setFilters((prev) => ({ ...prev, nearMeOnly: false }));
      return;
    }
    if (userCoords) {
      setFilters((prev) => ({ ...prev, nearMeOnly: true }));
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFilters((prev) => ({ ...prev, nearMeOnly: true }));
      return;
    }
    setIsLocatingNearMe(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setFilters((prev) => ({ ...prev, nearMeOnly: true }));
        setIsLocatingNearMe(false);
      },
      () => {
        setFilters((prev) => ({ ...prev, nearMeOnly: true }));
        setIsLocatingNearMe(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  }, [filters.nearMeOnly, userCoords]);

  const handleOpenByMfCode = useCallback(async (rawMfCode: string): Promise<{ ok: boolean; message?: string }> => {
    const cleanCode = normalizeMfQueryCode(rawMfCode);
    if (!cleanCode) {
      return { ok: false, message: 'Introduza um código MF válido (ex.: MF-12).' };
    }

    let resolvedUserId: string | null = null;
    try {
      const pub = await lookupPublicMfCode(cleanCode);
      if (pub.found && pub.userId) {
        resolvedUserId = pub.userId;
      }
    } catch {
      // Ignore network fallback error
    }

    const matched = findDirectMatchByMfCode({
      items: items as any,
      rawMfCode: cleanCode,
      resolvedUserId,
    });

    if (!matched) {
      return {
        ok: false,
        message: `Nenhum ${getModuleLabel(itemType)} encontrado para o código ${cleanCode}.`,
      };
    }

    if (onOpenDetail) {
      onOpenDetail(matched as T);
    }

    return { ok: true };
  }, [items, itemType, onOpenDetail]);

  const handleResetAll = useCallback(() => {
    setFilters(INITIAL_STANDARDIZED_SEARCH_FILTERS);
  }, []);

  return useMemo(
    () => ({
      filters,
      setFilters,
      filteredItems: filteredItems as T[],
      nearMeResultCount,
      isLocatingNearMe,
      handleToggleNearMe,
      handleOpenByMfCode,
      handleResetAll,
    }),
    [
      filters,
      filteredItems,
      nearMeResultCount,
      isLocatingNearMe,
      handleToggleNearMe,
      handleOpenByMfCode,
      handleResetAll,
    ]
  );
}

function getModuleLabel(type: string): string {
  const labels: Record<string, string> = {
    professional: 'profissional',
    company: 'empresa',
    txopela: 'mototaxista',
    rentacar: 'viatura',
    viagens: 'viagem',
    imoveis: 'imóvel',
    onde_dormir: 'alojamento',
    moz_moda: 'loja',
    heartlink: 'perfil',
  };
  return labels[type] || 'item';
}