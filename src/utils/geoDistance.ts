import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

export interface GeoCoords {
  lat: number;
  lng: number;
}

export interface GeoReferenceHub {
  id: string;
  label: string;
  province: string;
  lat: number;
  lng: number;
}

export const RESEARCHER_REFERENCE_HUBS: readonly GeoReferenceHub[] = [
  { id: 'maputo_polana', label: 'Maputo (Polana / Centro)', province: 'Maputo Cidade', lat: -25.9685, lng: 32.5832 },
  { id: 'maputo_baixa', label: 'Maputo (Baixa)', province: 'Maputo Cidade', lat: -25.9756, lng: 32.5718 },
  { id: 'matola', label: 'Matola', province: 'Maputo Província', lat: -25.9622, lng: 32.4589 },
  { id: 'marracuene', label: 'Marracuene', province: 'Maputo Província', lat: -25.7336, lng: 32.6714 },
  { id: 'boane', label: 'Boane', province: 'Maputo Província', lat: -26.0456, lng: 32.3264 },
  { id: 'xai_xai', label: 'Xai-Xai', province: 'Gaza', lat: -25.0519, lng: 33.6442 },
  { id: 'bilene', label: 'Bilene', province: 'Gaza', lat: -25.2767, lng: 33.2494 },
  { id: 'inhambane', label: 'Inhambane', province: 'Inhambane', lat: -23.865, lng: 35.3833 },
  { id: 'tofo', label: 'Praia do Tofo', province: 'Inhambane', lat: -23.8569, lng: 35.5453 },
  { id: 'maxixe', label: 'Maxixe', province: 'Inhambane', lat: -23.8602, lng: 35.3472 },
  { id: 'vilankulo', label: 'Vilankulo', province: 'Inhambane', lat: -22.0086, lng: 35.3136 },
  { id: 'beira', label: 'Beira', province: 'Sofala', lat: -19.8436, lng: 34.8389 },
  { id: 'chimoio', label: 'Chimoio', province: 'Manica', lat: -19.1164, lng: 33.4833 },
  { id: 'tete', label: 'Tete', province: 'Tete', lat: -16.1564, lng: 33.5867 },
  { id: 'quelimane', label: 'Quelimane', province: 'Zambézia', lat: -17.8786, lng: 36.8883 },
  { id: 'nampula', label: 'Nampula', province: 'Nampula', lat: -15.1165, lng: 39.2666 },
  { id: 'nacala', label: 'Nacala', province: 'Nampula', lat: -14.5626, lng: 40.6854 },
  { id: 'pemba', label: 'Pemba', province: 'Cabo Delgado', lat: -12.974, lng: 40.5178 },
  { id: 'lichinga', label: 'Lichinga', province: 'Niassa', lat: -13.3128, lng: 35.2406 },
] as const;

const NORMALIZED_MOZAMBIQUE_COORDS: Record<string, GeoCoords> = {
  // Bairros / Zonas de Maputo Cidade
  'polana cimento': { lat: -25.9685, lng: 32.5932 },
  'polana cimento a': { lat: -25.9675, lng: 32.5945 },
  'polana cimento b': { lat: -25.9702, lng: 32.5912 },
  polana: { lat: -25.9685, lng: 32.5932 },
  sommerschield: { lat: -25.9553, lng: 32.5966 },
  'alto mae': { lat: -25.9665, lng: 32.567 },
  'alto mae a': { lat: -25.9665, lng: 32.567 },
  'alto mae b': { lat: -25.965, lng: 32.569 },
  baixa: { lat: -25.9756, lng: 32.5718 },
  central: { lat: -25.971, lng: 32.576 },
  'central a': { lat: -25.971, lng: 32.576 },
  'central b': { lat: -25.9695, lng: 32.578 },
  'central c': { lat: -25.972, lng: 32.574 },
  coop: { lat: -25.9598, lng: 32.5875 },
  malhangalene: { lat: -25.9575, lng: 32.5765 },
  'costa do sol': { lat: -25.9255, lng: 32.6335 },
  triunfo: { lat: -25.919, lng: 32.638 },
  zimpeto: { lat: -25.8453, lng: 32.5803 },
  magoanine: { lat: -25.869, lng: 32.593 },
  hulene: { lat: -25.899, lng: 32.594 },
  maxaquene: { lat: -25.946, lng: 32.584 },
  kampumo: { lat: -25.9692, lng: 32.5832 },
  kampfumo: { lat: -25.9692, lng: 32.5832 },
  nlhamankulu: { lat: -25.951, lng: 32.556 },
  kamavota: { lat: -25.902, lng: 32.61 },
  kamubukwana: { lat: -25.878, lng: 32.571 },
  katembe: { lat: -26.017, lng: 32.561 },
  inhaca: { lat: -26.03, lng: 32.915 },
  maputo: { lat: -25.9692, lng: 32.5732 },
  'maputo cidade': { lat: -25.9692, lng: 32.5732 },

  // Maputo Província
  matola: { lat: -25.9622, lng: 32.4589 },
  'matola sede': { lat: -25.9622, lng: 32.4589 },
  machava: { lat: -25.923, lng: 32.463 },
  fomento: { lat: -25.952, lng: 32.478 },
  liberdade: { lat: -25.941, lng: 32.495 },
  infulene: { lat: -25.915, lng: 32.52 },
  t3: { lat: -25.899, lng: 32.502 },
  boane: { lat: -26.0456, lng: 32.3264 },
  'matola-rio': { lat: -26.008, lng: 32.398 },
  marracuene: { lat: -25.7336, lng: 32.6714 },
  manhica: { lat: -25.405, lng: 32.807 },
  namaacha: { lat: -25.99, lng: 32.02 },
  moamba: { lat: -25.595, lng: 32.244 },
  'ponta do ouro': { lat: -26.8427, lng: 32.8886 },
  'maputo provincia': { lat: -25.9622, lng: 32.4589 },

  // Gaza
  'xai-xai': { lat: -25.0519, lng: 33.6442 },
  'praia do xai-xai': { lat: -25.115, lng: 33.733 },
  bilene: { lat: -25.2767, lng: 33.2494 },
  chokwe: { lat: -24.5333, lng: 32.9833 },
  chibuto: { lat: -24.6867, lng: 33.5306 },
  macia: { lat: -25.0269, lng: 33.0989 },
  gaza: { lat: -25.0519, lng: 33.6442 },

  // Inhambane
  inhambane: { lat: -23.865, lng: 35.3833 },
  'praia do tofo': { lat: -23.8569, lng: 35.5453 },
  tofo: { lat: -23.8569, lng: 35.5453 },
  barra: { lat: -23.798, lng: 35.524 },
  maxixe: { lat: -23.8602, lng: 35.3472 },
  vilankulo: { lat: -22.0086, lng: 35.3136 },
  vilanculos: { lat: -22.0086, lng: 35.3136 },
  inharrime: { lat: -24.476, lng: 35.028 },
  massinga: { lat: -23.33, lng: 35.374 },

  // Sofala
  beira: { lat: -19.8436, lng: 34.8389 },
  macuti: { lat: -19.8436, lng: 34.8891 },
  'ponta gea': { lat: -19.8465, lng: 34.8435 },
  'ponta gea beira': { lat: -19.8465, lng: 34.8435 },
  palmeiras: { lat: -19.825, lng: 34.855 },
  dondo: { lat: -19.6094, lng: 34.7431 },
  gorongosa: { lat: -18.678, lng: 34.072 },
  sofala: { lat: -19.8436, lng: 34.8389 },

  // Manica
  chimoio: { lat: -19.1164, lng: 33.4833 },
  gondola: { lat: -19.08, lng: 33.65 },
  manica: { lat: -19.1164, lng: 33.4833 },

  // Tete
  tete: { lat: -16.1564, lng: 33.5867 },
  moatize: { lat: -16.112, lng: 33.732 },
  songo: { lat: -15.609, lng: 32.771 },

  // Zambézia
  quelimane: { lat: -17.8786, lng: 36.8883 },
  mocuba: { lat: -16.8392, lng: 36.9856 },
  gurue: { lat: -15.463, lng: 36.982 },
  zambezia: { lat: -17.8786, lng: 36.8883 },

  // Nampula
  nampula: { lat: -15.1165, lng: 39.2666 },
  nacala: { lat: -14.5626, lng: 40.6854 },
  'ilha de mocambique': { lat: -15.0342, lng: 40.7358 },
  angoche: { lat: -16.232, lng: 39.908 },

  // Cabo Delgado
  pemba: { lat: -12.974, lng: 40.5178 },
  wimbe: { lat: -12.968, lng: 40.556 },
  montepuez: { lat: -13.125, lng: 38.999 },
  'cabo delgado': { lat: -12.974, lng: 40.5178 },

  // Niassa
  lichinga: { lat: -13.3128, lng: 35.2406 },
  cuamba: { lat: -14.8031, lng: 36.5372 },
  niassa: { lat: -13.3128, lng: 35.2406 },
};

function normalizeGeoKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidCoordinatePair(lat?: number | null, lng?: number | null): boolean {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat === 0 && lng === 0) return false;
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

/**
 * Resolve coordenadas reais (quando capturadas por GPS) ou estima coordenadas exatas
 * a partir do bairro, cidade, distrito ou província em Moçambique.
 */
export function resolveMozambiqueCoords(input: {
  lat?: number | null;
  lng?: number | null;
  latitude?: number | null;
  longitude?: number | null;
  hasGps?: boolean;
  neighborhood?: string;
  city?: string;
  district?: string;
  province?: string;
}): { lat: number; lng: number; isExactGps: boolean } {
  const rawLat = input.lat ?? input.latitude;
  const rawLng = input.lng ?? input.longitude;

  if (isValidCoordinatePair(rawLat, rawLng) && input.hasGps !== false) {
    return {
      lat: Number(rawLat),
      lng: Number(rawLng),
      isExactGps: true,
    };
  }

  const candidates = [
    input.neighborhood,
    input.city,
    input.district,
    input.province,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (const candidate of candidates) {
    const key = normalizeGeoKey(candidate);
    if (NORMALIZED_MOZAMBIQUE_COORDS[key]) {
      return { ...NORMALIZED_MOZAMBIQUE_COORDS[key], isExactGps: false };
    }
    // Correspondência parcial inteligente (ex: "Polana Cimento A" -> "polana cimento")
    for (const [knownKey, coords] of Object.entries(NORMALIZED_MOZAMBIQUE_COORDS)) {
      if (key.includes(knownKey) || knownKey.includes(key)) {
        return { ...coords, isExactGps: false };
      }
    }
  }

  return { lat: -25.9692, lng: 32.5732, isExactGps: false };
}

/**
 * Distância Haversine em quilómetros entre duas coordenadas geográficas.
 */
export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Formata a distância partindo do pesquisador de forma natural e legível (metros abaixo de 1 km).
 */
export function formatDistanceKm(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return '—';
  if (distanceKm < 1) {
    const meters = Math.max(50, Math.round((distanceKm * 1000) / 10) * 10);
    return `${meters} m`;
  }
  if (distanceKm < 10) {
    return `${distanceKm.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(distanceKm)} km`;
}

export function formatDistanceFromResearcher(
  distanceKm: number,
  isLiveGps: boolean,
  originShortLabel?: string
): string {
  const distText = formatDistanceKm(distanceKm);
  if (isLiveGps) {
    return `a ${distText} de si`;
  }
  if (originShortLabel) {
    return `a ${distText} de ${originShortLabel}`;
  }
  return `a ${distText}`;
}

export function buildDirectionsUrl(
  origin: GeoCoords,
  destination: GeoCoords
): string {
  return `https://www.google.com/maps/dir/?api=1&origin=${origin.lat.toFixed(
    6
  )},${origin.lng.toFixed(6)}&destination=${destination.lat.toFixed(
    6
  )},${destination.lng.toFixed(6)}`;
}

export function findNearestHub(coords: GeoCoords): { hub: GeoReferenceHub; distanceKm: number } {
  let best = RESEARCHER_REFERENCE_HUBS[0];
  let bestDist = Infinity;
  for (const hub of RESEARCHER_REFERENCE_HUBS) {
    const d = haversineKm(coords.lat, coords.lng, hub.lat, hub.lng);
    if (d < bestDist) {
      bestDist = d;
      best = hub;
    }
  }
  return { hub: best, distanceKm: bestDist };
}

export type SmartGpsStatus = 'idle' | 'locating' | 'active' | 'denied' | 'unavailable';

export interface ResearcherOriginState {
  lat: number;
  lng: number;
  isLiveGps: boolean;
  accuracyMeters: number | null;
  label: string;
  shortLabel: string;
}

/**
 * Hook inteligente de GPS para o pesquisador:
 * - Sincroniza automaticamente se a permissão de localização já estiver concedida;
 * - Mantém atualização em tempo real via watchPosition quando o GPS está ativo;
 * - Oferece fallback inteligente por ponto de partida em Moçambique quando o GPS não está ativo.
 */
export function useSmartResearcherGps(defaultHubId = 'maputo_polana') {
  const [gpsStatus, setGpsStatus] = useState<SmartGpsStatus>('idle');
  const [liveCoords, setLiveCoords] = useState<{
    lat: number;
    lng: number;
    accuracyMeters: number;
  } | null>(null);
  const [selectedHubId, setSelectedHubId] = useState<string>(defaultHubId);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [sortByNearest, setSortByNearest] = useState<boolean>(false);
  const watchIdRef = useRef<number | null>(null);

  const stopWatcher = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation?.clearWatch
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const activateGps = useCallback(
    (options?: { enableSort?: boolean; silent?: boolean }) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsStatus('unavailable');
        if (!options?.silent) {
          setGpsMessage('GPS indisponível neste dispositivo. Selecione a sua cidade de partida.');
        }
        return;
      }

      if (!options?.silent) {
        setGpsStatus('locating');
        setGpsMessage('A obter a sua localização GPS exata...');
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const next = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy || 0),
          };
          setLiveCoords(next);
          setGpsStatus('active');
          if (options?.enableSort) {
            setSortByNearest(true);
          }

          const nearest = findNearestHub(next);
          setSelectedHubId(nearest.hub.id);
          setGpsMessage(
            options?.silent
              ? null
              : `GPS ativo · ${nearest.hub.label}${
                  next.accuracyMeters > 0 ? ` (±${next.accuracyMeters}m)` : ''
                }`
          );

          // Acompanha movimentos do pesquisador em tempo real enquanto estiver no módulo
          stopWatcher();
          if (navigator.geolocation.watchPosition) {
            watchIdRef.current = navigator.geolocation.watchPosition(
              (updated) => {
                setLiveCoords({
                  lat: updated.coords.latitude,
                  lng: updated.coords.longitude,
                  accuracyMeters: Math.round(updated.coords.accuracy || 0),
                });
              },
              () => {
                // Mantém a última coordenada válida em caso de oscilação momentânea do sinal
              },
              { enableHighAccuracy: true, maximumAge: 15000, timeout: 12000 }
            );
          }
        },
        (err) => {
          if (err.code === 1) {
            setGpsStatus('denied');
            if (!options?.silent) {
              setGpsMessage(
                'Permissão GPS negada. Escolha abaixo a sua cidade para calcular a distância.'
              );
            }
          } else {
            setGpsStatus('unavailable');
            if (!options?.silent) {
              setGpsMessage(
                'Sinal GPS fraco ou indisponível agora. Escolha a sua zona de partida abaixo.'
              );
            }
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    },
    [stopWatcher]
  );

  // Deteta silenciosamente se a permissão GPS já foi concedida anteriormente
  useEffect(() => {
    let active = true;
    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((result) => {
          if (!active) return;
          if (result.state === 'granted') {
            activateGps({ silent: true, enableSort: true });
          } else if (result.state === 'denied') {
            setGpsStatus('denied');
          }
        })
        .catch(() => {
          // Alguns navegadores móveis bloqueiam permissions.query; mantém estado idle
        });
    }

    return () => {
      active = false;
      stopWatcher();
    };
  }, [activateGps, stopWatcher]);

  const selectManualHub = useCallback(
    (hubId: string, enableSort = true) => {
      stopWatcher();
      setLiveCoords(null);
      setGpsStatus('idle');
      setSelectedHubId(hubId);
      if (enableSort) {
        setSortByNearest(true);
      }
      const found = RESEARCHER_REFERENCE_HUBS.find((h) => h.id === hubId);
      setGpsMessage(found ? `A calcular distâncias a partir de ${found.label}.` : null);
    },
    [stopWatcher]
  );

  const selectedHub = useMemo(
    () =>
      RESEARCHER_REFERENCE_HUBS.find((h) => h.id === selectedHubId) ||
      RESEARCHER_REFERENCE_HUBS[0],
    [selectedHubId]
  );

  const researcherOrigin: ResearcherOriginState = useMemo(() => {
    if (liveCoords && gpsStatus === 'active') {
      return {
        lat: liveCoords.lat,
        lng: liveCoords.lng,
        isLiveGps: true,
        accuracyMeters: liveCoords.accuracyMeters,
        label: `GPS Atual (${selectedHub.label})`,
        shortLabel: 'si',
      };
    }
    return {
      lat: selectedHub.lat,
      lng: selectedHub.lng,
      isLiveGps: false,
      accuracyMeters: null,
      label: selectedHub.label,
      shortLabel: selectedHub.label.split(' (')[0],
    };
  }, [liveCoords, gpsStatus, selectedHub]);

  return {
    gpsStatus,
    gpsMessage,
    setGpsMessage,
    sortByNearest,
    setSortByNearest,
    selectedHubId,
    selectManualHub,
    activateGps,
    researcherOrigin,
  };
}
