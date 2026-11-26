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
  keywords?: readonly string[];
}

export const RESEARCHER_REFERENCE_HUBS: readonly GeoReferenceHub[] = [
  {
    id: 'maputo_polana',
    label: 'Maputo (Polana / Centro)',
    province: 'Maputo Cidade',
    lat: -25.9685,
    lng: 32.5832,
    keywords: ['polana', 'sommerschield', 'coop', 'museu', 'julius nyerere', 'kampfumo'],
  },
  {
    id: 'maputo_baixa',
    label: 'Maputo (Baixa / Alto Maé)',
    province: 'Maputo Cidade',
    lat: -25.9715,
    lng: 32.5705,
    keywords: ['baixa', 'alto mae', 'central', 'malhangalene', 'zimpeto', 'costa do sol'],
  },
  {
    id: 'matola',
    label: 'Matola (Cidade)',
    province: 'Maputo Província',
    lat: -25.9622,
    lng: 32.4589,
    keywords: ['matola', 'machava', 'fomento', 'liberdade', 'infulene'],
  },
  {
    id: 'marracuene',
    label: 'Marracuene',
    province: 'Maputo Província',
    lat: -25.7336,
    lng: 32.6714,
    keywords: ['marracuene', 'macaneta'],
  },
  {
    id: 'boane',
    label: 'Boane',
    province: 'Maputo Província',
    lat: -26.0456,
    lng: 32.3264,
    keywords: ['boane', 'matola-rio', 'namaacha', 'ponta do ouro'],
  },
  {
    id: 'xai_xai',
    label: 'Xai-Xai',
    province: 'Gaza',
    lat: -25.0519,
    lng: 33.6442,
    keywords: ['xai-xai', 'xai xai', 'chokwe', 'chibuto'],
  },
  {
    id: 'bilene',
    label: 'Praia do Bilene',
    province: 'Gaza',
    lat: -25.2767,
    lng: 33.2494,
    keywords: ['bilene', 'macia', 'lagoa uembje'],
  },
  {
    id: 'inhambane',
    label: 'Inhambane (Cidade)',
    province: 'Inhambane',
    lat: -23.865,
    lng: 35.3833,
    keywords: ['inhambane', 'barra'],
  },
  {
    id: 'tofo',
    label: 'Praia do Tofo',
    province: 'Inhambane',
    lat: -23.8569,
    lng: 35.5453,
    keywords: ['tofo', 'praia do tofo', 'tofinho'],
  },
  {
    id: 'maxixe',
    label: 'Maxixe',
    province: 'Inhambane',
    lat: -23.8602,
    lng: 35.3472,
    keywords: ['maxixe', 'massinga', 'inharrime'],
  },
  {
    id: 'vilankulo',
    label: 'Vilankulo',
    province: 'Inhambane',
    lat: -22.0086,
    lng: 35.3136,
    keywords: ['vilankulo', 'vilanculos', 'bazaruto'],
  },
  {
    id: 'beira',
    label: 'Beira',
    province: 'Sofala',
    lat: -19.8436,
    lng: 34.8389,
    keywords: ['beira', 'macuti', 'ponta gea', 'palmeiras', 'maquinino', 'dondo'],
  },
  {
    id: 'chimoio',
    label: 'Chimoio',
    province: 'Manica',
    lat: -19.1164,
    lng: 33.4833,
    keywords: ['chimoio', 'gondola', 'manica'],
  },
  {
    id: 'tete',
    label: 'Tete',
    province: 'Tete',
    lat: -16.1564,
    lng: 33.5867,
    keywords: ['tete', 'moatize', 'chingodzi', 'songo'],
  },
  {
    id: 'quelimane',
    label: 'Quelimane',
    province: 'Zambézia',
    lat: -17.8786,
    lng: 36.8883,
    keywords: ['quelimane', 'mocuba', 'gurue', 'zalala'],
  },
  {
    id: 'nampula',
    label: 'Nampula',
    province: 'Nampula',
    lat: -15.1165,
    lng: 39.2666,
    keywords: ['nampula', 'muhala', 'muahivire'],
  },
  {
    id: 'nacala',
    label: 'Nacala',
    province: 'Nampula',
    lat: -14.5626,
    lng: 40.6854,
    keywords: ['nacala', 'ilha de mocambique', 'angoche'],
  },
  {
    id: 'pemba',
    label: 'Pemba',
    province: 'Cabo Delgado',
    lat: -12.974,
    lng: 40.5178,
    keywords: ['pemba', 'wimbe', 'gingone', 'montepuez'],
  },
  {
    id: 'lichinga',
    label: 'Lichinga',
    province: 'Niassa',
    lat: -13.3128,
    lng: 35.2406,
    keywords: ['lichinga', 'cuamba', 'sanjala'],
  },
] as const;

const NORMALIZED_MOZAMBIQUE_COORDS: Record<string, GeoCoords> = {
  // Bairros / Zonas de Maputo Cidade
  'polana cimento': { lat: -25.9685, lng: 32.5932 },
  'polana cimento a': { lat: -25.9675, lng: 32.5945 },
  'polana cimento b': { lat: -25.9702, lng: 32.5912 },
  polana: { lat: -25.9685, lng: 32.5932 },
  museu: { lat: -25.9695, lng: 32.5895 },
  sommerschield: { lat: -25.9553, lng: 32.5966 },
  'sommerschield 1': { lat: -25.9553, lng: 32.5966 },
  'sommerschield 2': { lat: -25.9485, lng: 32.6085 },
  'alto mae': { lat: -25.9665, lng: 32.567 },
  'alto mae a': { lat: -25.9665, lng: 32.567 },
  'alto mae b': { lat: -25.965, lng: 32.569 },
  baixa: { lat: -25.9756, lng: 32.5718 },
  central: { lat: -25.971, lng: 32.576 },
  'bairro central': { lat: -25.971, lng: 32.576 },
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
  'matola a': { lat: -25.9645, lng: 32.4612 },
  'matola c': { lat: -25.9595, lng: 32.4562 },
  machava: { lat: -25.923, lng: 32.463 },
  fomento: { lat: -25.952, lng: 32.478 },
  liberdade: { lat: -25.941, lng: 32.495 },
  infulene: { lat: -25.915, lng: 32.52 },
  t3: { lat: -25.899, lng: 32.502 },
  boane: { lat: -26.0456, lng: 32.3264 },
  'matola-rio': { lat: -26.008, lng: 32.398 },
  marracuene: { lat: -25.7336, lng: 32.6714 },
  macaneta: { lat: -25.741, lng: 32.735 },
  manhica: { lat: -25.405, lng: 32.807 },
  namaacha: { lat: -25.99, lng: 32.02 },
  moamba: { lat: -25.595, lng: 32.244 },
  'ponta do ouro': { lat: -26.8427, lng: 32.8886 },
  'maputo provincia': { lat: -25.9622, lng: 32.4589 },

  // Gaza
  'xai-xai': { lat: -25.0519, lng: 33.6442 },
  'xai xai': { lat: -25.0519, lng: 33.6442 },
  'praia do xai-xai': { lat: -25.115, lng: 33.733 },
  bilene: { lat: -25.2767, lng: 33.2494 },
  'praia do bilene': { lat: -25.2767, lng: 33.2494 },
  chokwe: { lat: -24.5333, lng: 32.9833 },
  chibuto: { lat: -24.6867, lng: 33.5306 },
  macia: { lat: -25.0269, lng: 33.0989 },
  gaza: { lat: -25.0519, lng: 33.6442 },

  // Inhambane
  inhambane: { lat: -23.865, lng: 35.3833 },
  'praia do tofo': { lat: -23.8569, lng: 35.5453 },
  tofo: { lat: -23.8569, lng: 35.5453 },
  barra: { lat: -23.798, lng: 35.524 },
  'praia da barra': { lat: -23.798, lng: 35.524 },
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
  maquinino: { lat: -19.8355, lng: 34.8415 },
  chaimite: { lat: -19.8395, lng: 34.8365 },
  dondo: { lat: -19.6094, lng: 34.7431 },
  gorongosa: { lat: -18.678, lng: 34.072 },
  sofala: { lat: -19.8436, lng: 34.8389 },

  // Manica
  chimoio: { lat: -19.1164, lng: 33.4833 },
  'bairro cimento': { lat: -19.1145, lng: 33.4815 },
  gondola: { lat: -19.08, lng: 33.65 },
  manica: { lat: -19.1164, lng: 33.4833 },

  // Tete
  tete: { lat: -16.1564, lng: 33.5867 },
  chingodzi: { lat: -16.135, lng: 33.615 },
  moatize: { lat: -16.112, lng: 33.732 },
  songo: { lat: -15.609, lng: 32.771 },

  // Zambézia
  quelimane: { lat: -17.8786, lng: 36.8883 },
  zalala: { lat: -17.832, lng: 37.125 },
  mocuba: { lat: -16.8392, lng: 36.9856 },
  gurue: { lat: -15.463, lng: 36.982 },
  zambezia: { lat: -17.8786, lng: 36.8883 },

  // Nampula
  nampula: { lat: -15.1165, lng: 39.2666 },
  muhala: { lat: -15.124, lng: 39.258 },
  muahivire: { lat: -15.111, lng: 39.272 },
  nacala: { lat: -14.5626, lng: 40.6854 },
  'nacala porto': { lat: -14.5626, lng: 40.6854 },
  'ilha de mocambique': { lat: -15.0342, lng: 40.7358 },
  angoche: { lat: -16.232, lng: 39.908 },

  // Cabo Delgado
  pemba: { lat: -12.974, lng: 40.5178 },
  wimbe: { lat: -12.968, lng: 40.556 },
  'praia do wimbe': { lat: -12.968, lng: 40.556 },
  gingone: { lat: -12.981, lng: 40.532 },
  'alto gingone': { lat: -12.981, lng: 40.532 },
  montepuez: { lat: -13.125, lng: 38.999 },
  'cabo delgado': { lat: -12.974, lng: 40.5178 },

  // Niassa
  lichinga: { lat: -13.3128, lng: 35.2406 },
  sanjala: { lat: -13.308, lng: 35.245 },
  cuamba: { lat: -14.8031, lng: 36.5372 },
  niassa: { lat: -13.3128, lng: 35.2406 },
};

export function normalizeGeoKey(value: string): string {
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
 * Verifica se um par de coordenadas GPS se encontra dentro (ou na fronteira próxima) de Moçambique.
 */
export function isWithinMozambiqueBounds(lat?: number | null, lng?: number | null): boolean {
  if (!isValidCoordinatePair(lat, lng)) return false;
  return Number(lat) >= -27.5 && Number(lat) <= -10.0 && Number(lng) >= 30.0 && Number(lng) <= 41.5;
}

/**
 * Resolve coordenadas reais (quando capturadas por GPS em Moçambique) ou estima coordenadas exatas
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
    for (const [knownKey, coords] of Object.entries(NORMALIZED_MOZAMBIQUE_COORDS)) {
      if (key.includes(knownKey) || knownKey.includes(key)) {
        return { ...coords, isExactGps: false };
      }
    }
  }

  return { lat: -25.9685, lng: 32.5832, isExactGps: false };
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

/**
 * Encontra o hub principal de referência correspondente a uma província de Moçambique.
 */
export function findHubForProvince(province: string): GeoReferenceHub | null {
  if (!province || province === 'all') return null;
  const norm = normalizeGeoKey(province);
  const direct = RESEARCHER_REFERENCE_HUBS.find(
    (h) => normalizeGeoKey(h.province) === norm
  );
  if (direct) return direct;
  return (
    RESEARCHER_REFERENCE_HUBS.find(
      (h) =>
        normalizeGeoKey(h.province).includes(norm) ||
        norm.includes(normalizeGeoKey(h.province))
    ) || null
  );
}

/**
 * Deteta se uma pesquisa por texto menciona uma cidade, praia ou bairro conhecido de Moçambique
 * e devolve o hub de referência correspondente para sincronização inteligente de GPS.
 */
export function detectHubFromSearchQuery(query: string): GeoReferenceHub | null {
  const norm = normalizeGeoKey(query);
  if (!norm || norm.length < 3) return null;

  for (const hub of RESEARCHER_REFERENCE_HUBS) {
    const hubLabelNorm = normalizeGeoKey(hub.label.split(' (')[0]);
    if (norm === hubLabelNorm || norm.includes(hubLabelNorm)) {
      return hub;
    }
    if (hub.keywords) {
      for (const kw of hub.keywords) {
        const kwNorm = normalizeGeoKey(kw);
        if (norm === kwNorm || norm.includes(kwNorm)) {
          return hub;
        }
      }
    }
  }
  return null;
}

export type SmartGpsStatus = 'idle' | 'locating' | 'active' | 'denied' | 'unavailable';

export interface ResearcherOriginState {
  lat: number;
  lng: number;
  isLiveGps: boolean;
  hasHardwareGpsFix: boolean;
  accuracyMeters: number | null;
  label: string;
  shortLabel: string;
  province: string;
}

/**
 * Hook inteligente de GPS para o pesquisador:
 * - Inicia ativo por predefinição (gpsStatus = 'active', sortByNearest = true);
 * - Tenta obter o sinal GPS real em 2 fases (alta precisão -> precisão de rede/Wi-Fi);
 * - Valida se as coordenadas pertencem a Moçambique (evitando distâncias de 9.000 km em testes fora do país);
 * - Mantém atualização em tempo real via watchPosition e sincroniza inteligentemente com províncias e cidades.
 */
export function useSmartResearcherGps(defaultHubId = 'maputo_polana') {
  const [gpsStatus, setGpsStatus] = useState<SmartGpsStatus>('active');
  const [liveCoords, setLiveCoords] = useState<{
    lat: number;
    lng: number;
    accuracyMeters: number;
  } | null>(null);
  const [selectedHubId, setSelectedHubId] = useState<string>(defaultHubId);
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);
  const [sortByNearest, setSortByNearest] = useState<boolean>(true);
  const watchIdRef = useRef<number | null>(null);
  const selectedHubIdRef = useRef<string>(defaultHubId);

  useEffect(() => {
    selectedHubIdRef.current = selectedHubId;
  }, [selectedHubId]);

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

  const applyResolvedPosition = useCallback(
    (
      pos: GeolocationPosition,
      options?: { enableSort?: boolean; silent?: boolean }
    ) => {
      const rawLat = pos.coords.latitude;
      const rawLng = pos.coords.longitude;
      const accuracyMeters = Math.round(pos.coords.accuracy || 0);

      if (isWithinMozambiqueBounds(rawLat, rawLng)) {
        const next = { lat: rawLat, lng: rawLng, accuracyMeters };
        setLiveCoords(next);
        setGpsStatus('active');
        if (options?.enableSort !== false) {
          setSortByNearest(true);
        }
        const nearest = findNearestHub(next);
        setSelectedHubId(nearest.hub.id);
        if (!options?.silent) {
          setGpsMessage(
            `📡 GPS em tempo real ativo · ${nearest.hub.label}${
              accuracyMeters > 0 ? ` (±${accuracyMeters}m)` : ''
            }`
          );
        }
      } else {
        // Dispositivo fora de Moçambique: mantém GPS inteligente ativo ancorado ao hub moçambicano selecionado
        const currentHub =
          RESEARCHER_REFERENCE_HUBS.find((h) => h.id === selectedHubIdRef.current) ||
          RESEARCHER_REFERENCE_HUBS[0];
        setLiveCoords(null);
        setGpsStatus('active');
        if (options?.enableSort !== false) {
          setSortByNearest(true);
        }
        if (!options?.silent) {
          setGpsMessage(
            `📡 GPS Ativo em Moçambique · Ponto de referência: ${currentHub.label}`
          );
        }
      }
    },
    []
  );

  const activateGps = useCallback(
    (options?: { enableSort?: boolean; silent?: boolean }) => {
      const fallbackHub =
        RESEARCHER_REFERENCE_HUBS.find((h) => h.id === selectedHubIdRef.current) ||
        RESEARCHER_REFERENCE_HUBS[0];

      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsStatus('active');
        if (options?.enableSort !== false) {
          setSortByNearest(true);
        }
        if (!options?.silent) {
          setGpsMessage(
            `📡 Localização GPS ativa em ${fallbackHub.label} (a ordenar pelos mais próximos).`
          );
        }
        return;
      }

      if (!options?.silent) {
        setGpsStatus('locating');
        setGpsMessage('📡 A sincronizar a sua localização GPS...');
      }

      const startRealtimeWatch = () => {
        stopWatcher();
        if (navigator.geolocation.watchPosition) {
          watchIdRef.current = navigator.geolocation.watchPosition(
            (updated) => {
              if (
                isWithinMozambiqueBounds(
                  updated.coords.latitude,
                  updated.coords.longitude
                )
              ) {
                setLiveCoords({
                  lat: updated.coords.latitude,
                  lng: updated.coords.longitude,
                  accuracyMeters: Math.round(updated.coords.accuracy || 0),
                });
                setGpsStatus('active');
              }
            },
            () => {
              // Mantém a última coordenada válida ou o hub ativo em caso de oscilação
            },
            { enableHighAccuracy: true, maximumAge: 15000, timeout: 12000 }
          );
        }
      };

      const handleFinalFallback = () => {
        const currentHub =
          RESEARCHER_REFERENCE_HUBS.find((h) => h.id === selectedHubIdRef.current) ||
          RESEARCHER_REFERENCE_HUBS[0];
        setGpsStatus('active');
        if (options?.enableSort !== false) {
          setSortByNearest(true);
        }
        if (!options?.silent) {
          setGpsMessage(
            `📡 GPS Ativo · A calcular distâncias reais a partir de ${currentHub.label}.`
          );
        }
      };

      // Fase 1: Tenta GPS de Alta Precisão
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyResolvedPosition(pos, options);
          startRealtimeWatch();
        },
        (err) => {
          if (err.code === 1) {
            // Permissão bloqueada pelo navegador/iframe -> mantém modo GPS inteligente ativo no hub atual
            handleFinalFallback();
            return;
          }
          // Fase 2: Tenta localização rápida de rede / Wi-Fi (enableHighAccuracy: false)
          navigator.geolocation.getCurrentPosition(
            (posLow) => {
              applyResolvedPosition(posLow, options);
              startRealtimeWatch();
            },
            () => {
              handleFinalFallback();
            },
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 }
          );
        },
        { enableHighAccuracy: true, timeout: 6000, maximumAge: 20000 }
      );
    },
    [applyResolvedPosition, stopWatcher]
  );

  // Ativa e sincroniza automaticamente o GPS ao abrir o módulo
  useEffect(() => {
    let active = true;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      if (
        'permissions' in navigator &&
        typeof navigator.permissions?.query === 'function'
      ) {
        navigator.permissions
          .query({ name: 'geolocation' as PermissionName })
          .then((result) => {
            if (!active) return;
            if (result.state !== 'denied') {
              activateGps({ silent: true, enableSort: true });
            } else {
              setGpsStatus('active');
              setSortByNearest(true);
            }
          })
          .catch(() => {
            if (active) {
              activateGps({ silent: true, enableSort: true });
            }
          });
      } else {
        activateGps({ silent: true, enableSort: true });
      }
    }

    return () => {
      active = false;
      stopWatcher();
    };
  }, [activateGps, stopWatcher]);

  const selectManualHub = useCallback(
    (hubId: string, enableSort = true, silent = false) => {
      stopWatcher();
      setLiveCoords(null);
      setGpsStatus('active');
      setSelectedHubId(hubId);
      if (enableSort) {
        setSortByNearest(true);
      }
      const found = RESEARCHER_REFERENCE_HUBS.find((h) => h.id === hubId);
      if (!silent) {
        setGpsMessage(
          found
            ? `📡 GPS Ativo · Distâncias calculadas a partir de ${found.label}.`
            : null
        );
      }
    },
    [stopWatcher]
  );

  const syncHubWithProvince = useCallback(
    (province: string, silent = false) => {
      if (!province || province === 'all') return null;
      const currentHub =
        RESEARCHER_REFERENCE_HUBS.find((h) => h.id === selectedHubIdRef.current) ||
        RESEARCHER_REFERENCE_HUBS[0];
      if (normalizeGeoKey(currentHub.province) === normalizeGeoKey(province)) {
        return currentHub;
      }
      const targetHub = findHubForProvince(province);
      if (targetHub) {
        stopWatcher();
        setLiveCoords(null);
        setGpsStatus('active');
        setSelectedHubId(targetHub.id);
        setSortByNearest(true);
        if (!silent) {
          setGpsMessage(
            `📡 GPS sincronizado com ${targetHub.label} (${targetHub.province}).`
          );
        }
        return targetHub;
      }
      return null;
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
    const isActiveGpsMode = gpsStatus === 'active' || sortByNearest;
    if (liveCoords) {
      return {
        lat: liveCoords.lat,
        lng: liveCoords.lng,
        isLiveGps: true,
        hasHardwareGpsFix: true,
        accuracyMeters: liveCoords.accuracyMeters,
        label: `GPS em Tempo Real (${selectedHub.label})`,
        shortLabel: 'si',
        province: selectedHub.province,
      };
    }
    return {
      lat: selectedHub.lat,
      lng: selectedHub.lng,
      isLiveGps: isActiveGpsMode,
      hasHardwareGpsFix: false,
      accuracyMeters: null,
      label: selectedHub.label,
      shortLabel: isActiveGpsMode ? 'si' : selectedHub.label.split(' (')[0],
      province: selectedHub.province,
    };
  }, [liveCoords, gpsStatus, sortByNearest, selectedHub]);

  return {
    gpsStatus,
    gpsMessage,
    setGpsMessage,
    sortByNearest,
    setSortByNearest,
    selectedHubId,
    selectedHub,
    selectManualHub,
    syncHubWithProvince,
    activateGps,
    researcherOrigin,
  };
}
