import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MOZAMBIQUE_PROVINCE_MAP_META,
  type ProvinceMapMetadata,
} from '../../data/mozambiqueLocations';
import type {
  OndeDormirEstablishment,
  OndeDormirGeoPoint,
} from '../../types/ondeDormir';
import {
  buildGoogleMapsViewUrl,
  calculateEstablishmentDistanceKm,
  formatEstablishmentLocationLine,
  formatPriceBadgeMt,
  getEstablishmentLocationTier,
  getEstablishmentLocationTierLabel,
  getEstablishmentMainPhotoUrl,
  isValidGeoPoint,
  normalizeOndeDormirText,
  summarizeEstablishmentLocationCounts,
} from '../../utils/ondeDormirLogic';

interface OndeDormirMapExplorerProps {
  establishments: OndeDormirEstablishment[];
  userGps: OndeDormirGeoPoint | null;
  gpsLoading: boolean;
  onRequestGps: () => void;
  onSelectEstablishment: (est: OndeDormirEstablishment) => void;
  onBack: () => void;
  selectedProvince?: string;
  onProvinceFilterChange?: (province: string) => void;
  hasMoreEstablishments?: boolean;
  onLoadMoreEstablishments?: () => void;
}

type MapLayerMode = 'streets' | 'satellite';

const MOZ_DEFAULT_CENTER: [number, number] = [35.5, -18.5];
const MOZ_DEFAULT_ZOOM = 4.6;

const STREET_TILES_URL =
  (import.meta.env.VITE_ONDE_DORMIR_STREET_TILES_URL as string | undefined)?.trim() ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

const SATELLITE_TILES_URL =
  (import.meta.env.VITE_ONDE_DORMIR_SATELLITE_TILES_URL as string | undefined)?.trim() ||
  '';

function findProvinceMeta(provinceName: string): ProvinceMapMetadata | undefined {
  const norm = normalizeOndeDormirText(provinceName);
  return MOZAMBIQUE_PROVINCE_MAP_META.find(
    (p) => normalizeOndeDormirText(p.name) === norm
  );
}

function buildRasterStyle(tileUrl: string, attribution: string): maplibregl.StyleSpecification {
  return {
    version: 8,
    sources: {
      'base-tiles': {
        type: 'raster',
        tiles: [tileUrl],
        tileSize: 256,
        attribution,
      },
    },
    layers: [
      {
        id: 'base-layer',
        type: 'raster',
        source: 'base-tiles',
        minzoom: 0,
        maxzoom: 19,
      },
    ],
  };
}

export const OndeDormirMapExplorer: React.FC<OndeDormirMapExplorerProps> = ({
  establishments,
  userGps,
  gpsLoading,
  onRequestGps,
  onSelectEstablishment,
  onBack,
  selectedProvince: controlledProvince,
  onProvinceFilterChange,
  hasMoreEstablishments = false,
  onLoadMoreEstablishments,
}) => {
  const [internalProvince, setInternalProvince] = useState<string>('');
  const activeProvince =
    controlledProvince !== undefined ? controlledProvince : internalProvince;

  const [mapSearch, setMapSearch] = useState('');
  const [layerMode, setLayerMode] = useState<MapLayerMode>('streets');
  const [selectedId, setSelectedId] = useState<string | null>(
    establishments.find((e) => isValidGeoPoint(e.gps))?.id ||
      establishments[0]?.id ||
      null
  );
  const [mapError, setMapError] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);

  const setActiveProvince = (provName: string) => {
    if (onProvinceFilterChange) {
      onProvinceFilterChange(provName);
    } else {
      setInternalProvince(provName);
    }
  };

  // Filter establishments by province & local map search (name, category, province, district, municipality, neighborhood, address)
  const visibleEstablishments = useMemo(() => {
    const q = normalizeOndeDormirText(mapSearch);
    return establishments.filter((est) => {
      if (
        activeProvince &&
        normalizeOndeDormirText(est.province) !==
          normalizeOndeDormirText(activeProvince)
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeOndeDormirText(
        [
          est.name,
          est.categoryLabel,
          est.province,
          est.district,
          est.municipality,
          est.city,
          est.neighborhood,
          est.fullAddress,
          est.referencePoint,
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [establishments, activeProvince, mapSearch]);

  // Only establishments with real validated GPS coordinates are plotted on the map
  const mappableEstablishments = useMemo(
    () => visibleEstablishments.filter((est) => isValidGeoPoint(est.gps)),
    [visibleEstablishments]
  );

  const addressOnlyEstablishments = useMemo(
    () =>
      visibleEstablishments.filter(
        (est) => getEstablishmentLocationTier(est) === 'address_only'
      ),
    [visibleEstablishments]
  );

  const locationCounts = useMemo(
    () => summarizeEstablishmentLocationCounts(visibleEstablishments),
    [visibleEstablishments]
  );

  const selectedEst = useMemo(
    () =>
      visibleEstablishments.find((e) => e.id === selectedId) ||
      mappableEstablishments[0] ||
      visibleEstablishments[0] ||
      null,
    [visibleEstablishments, mappableEstablishments, selectedId]
  );

  const selectedDistKm =
    selectedEst && userGps
      ? calculateEstablishmentDistanceKm(userGps, selectedEst.gps)
      : null;

  const geoJsonData = useMemo(
    () => ({
      type: 'FeatureCollection' as const,
      features: mappableEstablishments.map((est) => {
        const tier = getEstablishmentLocationTier(est);
        return {
          type: 'Feature' as const,
          geometry: {
            type: 'Point' as const,
            coordinates: [est.gps!.lng, est.gps!.lat] as [number, number],
          },
          properties: {
            id: est.id,
            name: est.name,
            categoryLabel: est.categoryLabel,
            isFeatured: est.isFeatured ? 1 : 0,
            verifiedBadge: est.verifiedBadge ? 1 : 0,
            tier,
            isSelected: selectedEst?.id === est.id ? 1 : 0,
          },
        };
      }),
    }),
    [mappableEstablishments, selectedEst?.id]
  );

  const geoJsonRef = useRef(geoJsonData);
  geoJsonRef.current = geoJsonData;

  const focusEstablishmentOnMap = (est: OndeDormirEstablishment) => {
    setSelectedId(est.id);
    const map = mapRef.current;
    if (!map) return;
    if (isValidGeoPoint(est.gps)) {
      map.flyTo({
        center: [est.gps.lng, est.gps.lat],
        zoom: Math.max(map.getZoom(), 14),
        duration: 650,
      });
    } else {
      const provMeta = findProvinceMeta(est.province);
      if (provMeta) {
        map.flyTo({
          center: [provMeta.center.lng, provMeta.center.lat],
          zoom: 7.5,
          duration: 650,
        });
      }
    }
  };

  // Initialize MapLibre GL JS
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container) return;

    const tileUrl =
      layerMode === 'satellite' && SATELLITE_TILES_URL
        ? SATELLITE_TILES_URL
        : STREET_TILES_URL;
    const attribution =
      layerMode === 'satellite' && SATELLITE_TILES_URL
        ? '© Fornecedor de Satélite Configurado'
        : '© OpenStreetMap contributors';

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container,
        style: buildRasterStyle(tileUrl, attribution),
        center: MOZ_DEFAULT_CENTER,
        zoom: MOZ_DEFAULT_ZOOM,
        minZoom: 3,
        maxZoom: 18,
      });
    } catch {
      setMapError('Não foi possível inicializar o mapa interativo neste dispositivo.');
      return;
    }

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right');
    mapRef.current = map;

    const setupLayers = () => {
      if (map.getSource('onde-dormir-points')) return;

      map.addSource('onde-dormir-points', {
        type: 'geojson',
        data: geoJsonRef.current,
        cluster: true,
        clusterMaxZoom: 13,
        clusterRadius: 48,
      });

      map.addLayer({
        id: 'clusters',
        type: 'circle',
        source: 'onde-dormir-points',
        filter: ['has', 'point_count'],
        paint: {
          'circle-color': [
            'step',
            ['get', 'point_count'],
            '#0A2F5A',
            10,
            '#0d3b70',
            30,
            '#FF6B00',
          ],
          'circle-radius': ['step', ['get', 'point_count'], 18, 10, 22, 30, 26],
          'circle-stroke-width': 2.5,
          'circle-stroke-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'cluster-count',
        type: 'symbol',
        source: 'onde-dormir-points',
        filter: ['has', 'point_count'],
        layout: {
          'text-field': ['get', 'point_count_abbreviated'],
          'text-size': 12,
        },
        paint: {
          'text-color': '#ffffff',
        },
      });

      map.addLayer({
        id: 'unclustered-point',
        type: 'circle',
        source: 'onde-dormir-points',
        filter: ['!', ['has', 'point_count']],
        paint: {
          'circle-color': [
            'case',
            ['==', ['get', 'isFeatured'], 1],
            '#FF6B00',
            ['==', ['get', 'verifiedBadge'], 1],
            '#059669',
            '#0A2F5A',
          ],
          'circle-radius': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            10,
            7.5,
          ],
          'circle-stroke-width': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            3,
            2,
          ],
          'circle-stroke-color': [
            'case',
            ['==', ['get', 'isSelected'], 1],
            '#fbbf24',
            '#ffffff',
          ],
        },
      });

      map.on('click', 'clusters', (e: maplibregl.MapLayerMouseEvent) => {
        const features = map.queryRenderedFeatures(e.point, { layers: ['clusters'] });
        const clusterId = features[0]?.properties?.cluster_id;
        const source = map.getSource('onde-dormir-points') as maplibregl.GeoJSONSource | undefined;
        if (!source || clusterId === undefined) return;
        source.getClusterExpansionZoom(Number(clusterId)).then((zoom: number) => {
          const geom = features[0].geometry as { coordinates: [number, number] };
          map.easeTo({ center: geom.coordinates, zoom });
        }).catch(() => {});
      });

      map.on('click', 'unclustered-point', (e: maplibregl.MapLayerMouseEvent) => {
        const feat = e.features?.[0];
        const estId = feat?.properties?.id;
        if (feat && typeof estId === 'string') {
          setSelectedId(estId);
          const geom = feat.geometry as { coordinates: [number, number] };
          map.easeTo({ center: geom.coordinates, zoom: Math.max(map.getZoom(), 13) });
        }
      });

      map.on('mouseenter', 'clusters', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'clusters', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('mouseenter', 'unclustered-point', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'unclustered-point', () => {
        map.getCanvas().style.cursor = '';
      });
    };

    map.on('load', setupLayers);

    return () => {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [layerMode]);

  // Sync GeoJSON data into MapLibre source when establishments or selection change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource('onde-dormir-points') as maplibregl.GeoJSONSource | undefined;
    if (source) {
      source.setData(geoJsonData);
    }
  }, [geoJsonData]);

  // Center on province when province filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (activeProvince) {
      const meta = findProvinceMeta(activeProvince);
      if (meta) {
        map.flyTo({
          center: [meta.center.lng, meta.center.lat],
          zoom: activeProvince === 'Maputo Cidade' ? 11.5 : 7.5,
          duration: 650,
        });
      }
    } else {
      map.flyTo({
        center: MOZ_DEFAULT_CENTER,
        zoom: MOZ_DEFAULT_ZOOM,
        duration: 650,
      });
    }
  }, [activeProvince]);

  // Show user GPS marker and center when authorized
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    userMarkerRef.current?.remove();
    userMarkerRef.current = null;
    if (userGps && isValidGeoPoint(userGps)) {
      const el = document.createElement('div');
      el.className =
        'w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow-md ring-4 ring-sky-400/40';
      el.title = 'A sua posição atual';
      userMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([userGps.lng, userGps.lat])
        .addTo(map);
      map.flyTo({
        center: [userGps.lng, userGps.lat],
        zoom: 12.5,
        duration: 700,
      });
    }
  }, [userGps]);

  const selectedTier = selectedEst ? getEstablishmentLocationTier(selectedEst) : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Top Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              className="h-10 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Explorar</span>
            </button>
            <div>
              <h2 className="text-sm font-black text-[#0A2F5A]">
                Mapa Geográfico — Onde Dormir
              </h2>
              <p className="text-[11px] text-slate-600 font-semibold tabular-nums">
                {visibleEstablishments.length} publicado(s) · {mappableEstablishments.length} com pin real no mapa
                {activeProvince ? ` · ${activeProvince}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLayerMode('streets')}
              className={`h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                layerMode === 'streets'
                  ? 'bg-[#0A2F5A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Ruas</span>
            </button>

            {SATELLITE_TILES_URL && (
              <button
                type="button"
                onClick={() => setLayerMode('satellite')}
                className={`h-9 px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition ${
                  layerMode === 'satellite'
                    ? 'bg-[#0A2F5A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Satélite</span>
              </button>
            )}

            <button
              type="button"
              onClick={onRequestGps}
              disabled={gpsLoading}
              className="h-9 px-3 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>{userGps ? 'GPS Ativo' : 'Minha Posição'}</span>
            </button>
          </div>
        </div>

        {/* Map Search by Name, Category, Province, District, Municipality, Neighborhood, Address */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={mapSearch}
              onChange={(e) => setMapSearch(e.target.value)}
              placeholder="Pesquisar no mapa: nome, categoria, província, distrito, bairro ou endereço..."
              className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-300 text-xs font-medium outline-none focus:border-[#0A2F5A]"
            />
            {mapSearch && (
              <button
                type="button"
                aria-label="Limpar pesquisa no mapa"
                onClick={() => setMapSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={activeProvince}
            onChange={(e) => setActiveProvince(e.target.value)}
            aria-label="Filtrar por província no mapa"
            className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0A2F5A]"
          >
            <option value="">Todas as províncias (11)</option>
            {MOZAMBIQUE_PROVINCE_MAP_META.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Location Quality Summary */}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-600">
          <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 tabular-nums">
            GPS confirmado: {locationCounts.gpsConfirmed}
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-[#0A2F5A] tabular-nums">
            GPS proprietário: {locationCounts.gpsOwnerConfirmed}
          </span>
          <span className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 tabular-nums">
            Só endereço: {locationCounts.addressOnly}
          </span>
          {locationCounts.insufficient > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-600 tabular-nums">
              Insuficiente: {locationCounts.insufficient}
            </span>
          )}
        </div>
      </div>

      {/* Map + Selected Establishment Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Real MapLibre GL JS Map */}
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 bg-slate-100 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-white border-b border-slate-200 text-[11px]">
            <div className="flex flex-wrap items-center gap-3 font-bold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0A2F5A]" />
                Alojamento
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                Verificado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00]" />
                Destaque
              </span>
            </div>
            {mappableEstablishments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const map = mapRef.current;
                  if (!map) return;
                  if (mappableEstablishments.length === 1) {
                    focusEstablishmentOnMap(mappableEstablishments[0]);
                    return;
                  }
                  const bounds = new maplibregl.LngLatBounds();
                  mappableEstablishments.forEach((e) => {
                    if (e.gps) bounds.extend([e.gps.lng, e.gps.lat]);
                  });
                  map.fitBounds(bounds, { padding: 48, maxZoom: 13 });
                }}
                className="text-[11px] font-extrabold text-[#0A2F5A] hover:text-[#FF6B00] cursor-pointer"
              >
                Ajustar aos pins ({mappableEstablishments.length})
              </button>
            )}
          </div>

          {mapError ? (
            <div className="h-[340px] sm:h-[460px] flex items-center justify-center p-6 text-center text-xs font-bold text-rose-700 bg-rose-50">
              {mapError}
            </div>
          ) : (
            <div
              ref={mapContainerRef}
              aria-label="Mapa geográfico interativo de Moçambique"
              className="w-full h-[340px] sm:h-[460px] lg:h-[520px]"
            />
          )}
        </div>

        {/* Right: Selected Card + Establishments List */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {selectedEst ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
              <div className="flex items-start gap-3">
                {getEstablishmentMainPhotoUrl(selectedEst) ? (
                  <img
                    src={getEstablishmentMainPhotoUrl(selectedEst)}
                    alt={selectedEst.name}
                    className="w-24 h-20 rounded-xl object-cover shrink-0 bg-slate-100"
                  />
                ) : (
                  <div className="w-24 h-20 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                )}

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[11px] font-bold text-slate-500 flex flex-wrap items-center gap-1.5">
                    <span className="text-[#0A2F5A] font-black">{selectedEst.categoryLabel}</span>
                    {selectedEst.verifiedBadge && (
                      <span className="text-emerald-700 inline-flex items-center gap-0.5 font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        Verificado
                      </span>
                    )}
                    {selectedDistKm !== null && (
                      <span className="text-sky-700 tabular-nums">· a {selectedDistKm} km</span>
                    )}
                  </div>

                  <h3 className="text-sm font-black text-[#0A2F5A] truncate">
                    {selectedEst.name}
                  </h3>

                  <p className="text-xs text-slate-600 font-semibold line-clamp-2">
                    {selectedEst.fullAddress
                      ? `${selectedEst.fullAddress} · `
                      : ''}
                    {formatEstablishmentLocationLine(selectedEst)}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-xs font-black text-[#FF6B00] tabular-nums">
                      {formatPriceBadgeMt(selectedEst.minPriceMt)}
                    </span>
                    {selectedTier && (
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-md ${
                          selectedTier === 'gps_confirmed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : selectedTier === 'gps_owner_confirmed'
                              ? 'bg-blue-50 text-[#0A2F5A]'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {getEstablishmentLocationTierLabel(selectedTier)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {isValidGeoPoint(selectedEst.gps) ? (
                  <a
                    href={buildGoogleMapsViewUrl(selectedEst)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Navigation className="w-3.5 h-3.5" />
                    <span>Rotas</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ) : (
                  <span className="flex-1 h-10 px-3 rounded-xl bg-amber-50 text-amber-800 text-[11px] font-bold inline-flex items-center justify-center text-center">
                    Sem pin GPS confirmado
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onSelectEstablishment(selectedEst)}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Abrir Perfil</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center space-y-1.5">
              <MapPin className="w-6 h-6 text-[#0A2F5A] mx-auto" />
              <p className="text-xs font-extrabold text-[#0A2F5A]">
                Sem estabelecimentos neste filtro
              </p>
              <p className="text-[11px] text-slate-500">
                Ajuste a pesquisa ou limpe o filtro de província para ver todos os alojamentos publicados.
              </p>
            </div>
          )}

          {/* List of results (clicking centers map on real GPS or focuses province for address-only) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2 max-h-64 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black text-slate-500">
                Resultados ({visibleEstablishments.length})
              </span>
              {addressOnlyEstablishments.length > 0 && (
                <span className="text-[10px] font-bold text-amber-700">
                  {addressOnlyEstablishments.length} apenas com endereço
                </span>
              )}
            </div>
            {visibleEstablishments.map((est) => {
              const isCurrent = selectedEst?.id === est.id;
              const hasRealGps = isValidGeoPoint(est.gps);
              return (
                <button
                  key={est.id}
                  type="button"
                  onClick={() => focusEstablishmentOnMap(est)}
                  className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                    isCurrent
                      ? 'bg-blue-50 text-[#0A2F5A] font-black'
                      : 'hover:bg-slate-50 text-slate-700 font-semibold'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="truncate block">{est.name}</span>
                    <span className="text-[10px] text-slate-500 truncate block">
                      {est.fullAddress || formatEstablishmentLocationLine(est)}
                      {!hasRealGps ? ' · Sem GPS' : ''}
                    </span>
                  </div>
                  <span className="text-[11px] font-black text-[#FF6B00] tabular-nums shrink-0">
                    {formatPriceBadgeMt(est.minPriceMt)}
                  </span>
                </button>
              );
            })}

            {hasMoreEstablishments && onLoadMoreEstablishments && (
              <button
                type="button"
                onClick={onLoadMoreEstablishments}
                className="w-full h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold cursor-pointer"
              >
                Carregar mais alojamentos
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
