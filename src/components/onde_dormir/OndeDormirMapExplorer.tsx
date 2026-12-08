import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  MOZAMBIQUE_PROVINCE_MAP_META,
  type MozambiqueRegion,
  type ProvinceMapMetadata,
} from '../../data/mozambiqueLocations';
import type {
  OndeDormirEstablishment,
  OndeDormirGeoPoint,
} from '../../types/ondeDormir';
import {
  buildGoogleMapsViewUrl,
  calculateEstablishmentDistanceKm,
  formatPriceBadgeMt,
  getEstablishmentMainPhotoUrl,
  normalizeOndeDormirText,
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
}

type MapRegionFocus = 'moz' | 'sul' | 'centro' | 'norte';

const REGION_BOUNDS: Record<
  MapRegionFocus,
  { minLat: number; maxLat: number; minLng: number; maxLng: number; label: string }
> = {
  moz: {
    minLat: -27.2,
    maxLat: -10.1,
    minLng: 29.7,
    maxLng: 41.4,
    label: 'Todo Moçambique',
  },
  sul: {
    minLat: -27.1,
    maxLat: -20.8,
    minLng: 31.0,
    maxLng: 36.2,
    label: 'Sul',
  },
  centro: {
    minLat: -21.7,
    maxLat: -13.7,
    minLng: 29.9,
    maxLng: 39.6,
    label: 'Centro',
  },
  norte: {
    minLat: -17.1,
    maxLat: -10.1,
    minLng: 34.2,
    maxLng: 41.3,
    label: 'Norte',
  },
};

const SVG_BASE_MIN_LAT = -27.2;
const SVG_BASE_MAX_LAT = -10.1;
const SVG_BASE_MIN_LNG = 29.7;
const SVG_BASE_MAX_LNG = 41.4;
const SVG_SCALE_X = 46;
const SVG_SCALE_Y = 44;

function geoToSvg(lat: number, lng: number): { x: number; y: number } {
  return {
    x: Number(((lng - SVG_BASE_MIN_LNG) * SVG_SCALE_X).toFixed(2)),
    y: Number(((SVG_BASE_MAX_LAT - lat) * SVG_SCALE_Y).toFixed(2)),
  };
}

function buildPolygonPoints(polygonGeo: Array<[number, number]>): string {
  return polygonGeo
    .map(([lat, lng]) => {
      const pt = geoToSvg(lat, lng);
      return `${pt.x},${pt.y}`;
    })
    .join(' ');
}

function computeSvgViewBox(bounds: {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}): string {
  const topLeft = geoToSvg(bounds.maxLat, bounds.minLng);
  const bottomRight = geoToSvg(bounds.minLat, bounds.maxLng);
  const padX = Math.max(18, (bottomRight.x - topLeft.x) * 0.08);
  const padY = Math.max(18, (bottomRight.y - topLeft.y) * 0.08);
  const vx = (topLeft.x - padX).toFixed(1);
  const vy = (topLeft.y - padY).toFixed(1);
  const vw = Math.max(120, bottomRight.x - topLeft.x + padX * 2).toFixed(1);
  const vh = Math.max(120, bottomRight.y - topLeft.y + padY * 2).toFixed(1);
  return `${vx} ${vy} ${vw} ${vh}`;
}

/**
 * Ordem geográfica Sul -> Centro -> Norte para listagem das 11 províncias no mapa
 */
const PROVINCE_DISPLAY_ORDER = [
  'Maputo Cidade',
  'Maputo Província',
  'Gaza',
  'Inhambane',
  'Sofala',
  'Manica',
  'Tete',
  'Zambézia',
  'Nampula',
  'Cabo Delgado',
  'Niassa',
];

function findProvinceMeta(provinceName: string): ProvinceMapMetadata | undefined {
  const norm = normalizeOndeDormirText(provinceName);
  return MOZAMBIQUE_PROVINCE_MAP_META.find(
    (p) => normalizeOndeDormirText(p.name) === norm
  );
}

function regionKeyFromLabel(region: MozambiqueRegion): MapRegionFocus {
  if (region === 'Sul') return 'sul';
  if (region === 'Centro') return 'centro';
  return 'norte';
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
}) => {
  const [internalProvince, setInternalProvince] = useState<string>('');
  const activeProvince =
    controlledProvince !== undefined ? controlledProvince : internalProvince;

  const [focusRegion, setFocusRegion] = useState<MapRegionFocus>('moz');
  const [selectedId, setSelectedId] = useState<string | null>(
    establishments[0]?.id || null
  );

  const setActiveProvince = (provName: string) => {
    if (onProvinceFilterChange) {
      onProvinceFilterChange(provName);
    } else {
      setInternalProvince(provName);
    }
    if (provName) {
      const meta = findProvinceMeta(provName);
      if (meta) {
        setFocusRegion(regionKeyFromLabel(meta.region));
      }
    }
  };

  // Ordered metadata matching official national order (Sul -> Centro -> Norte)
  const orderedProvinceMeta = useMemo(() => {
    const byName = new Map(MOZAMBIQUE_PROVINCE_MAP_META.map((m) => [m.name, m]));
    return PROVINCE_DISPLAY_ORDER.map((name) => byName.get(name)).filter(
      (m): m is ProvinceMapMetadata => Boolean(m)
    );
  }, []);

  // Count establishments per province across the current list
  const provinceCounts = useMemo(() => {
    const counts = new Map<string, number>();
    establishments.forEach((est) => {
      const meta = findProvinceMeta(est.province);
      if (meta) {
        counts.set(meta.name, (counts.get(meta.name) || 0) + 1);
      }
    });
    return counts;
  }, [establishments]);

  // Visible establishments filtered by active region/province
  const visibleEstablishments = useMemo(() => {
    return establishments.filter((est) => {
      const meta = findProvinceMeta(est.province);
      if (activeProvince) {
        return (
          normalizeOndeDormirText(est.province) ===
          normalizeOndeDormirText(activeProvince)
        );
      }
      if (focusRegion !== 'moz' && meta) {
        return regionKeyFromLabel(meta.region) === focusRegion;
      }
      return true;
    });
  }, [establishments, activeProvince, focusRegion]);

  // Map markers: use real GPS when present, or deterministic centroid in province when missing
  const mappedEstablishments = useMemo(() => {
    const centroidCounters = new Map<string, number>();
    return visibleEstablishments
      .map((est) => {
        if (est.gps && Number.isFinite(est.gps.lat) && Number.isFinite(est.gps.lng)) {
          return {
            est,
            point: est.gps,
            isApproximate: false,
          };
        }
        const meta = findProvinceMeta(est.province);
        if (!meta) return null;
        const idx = centroidCounters.get(meta.name) || 0;
        centroidCounters.set(meta.name, idx + 1);
        const angle = (idx * 137.5 * Math.PI) / 180;
        const radius = idx === 0 ? 0 : 0.14 + Math.min(idx, 6) * 0.04;
        return {
          est,
          point: {
            lat: meta.center.lat + Math.sin(angle) * radius,
            lng: meta.center.lng + Math.cos(angle) * radius,
          },
          isApproximate: true,
        };
      })
      .filter(
        (
          item
        ): item is {
          est: OndeDormirEstablishment;
          point: OndeDormirGeoPoint;
          isApproximate: boolean;
        } => item !== null
      );
  }, [visibleEstablishments]);

  const activeProvinceMeta = activeProvince ? findProvinceMeta(activeProvince) : undefined;

  const currentViewBox = useMemo(() => {
    if (activeProvinceMeta) {
      return computeSvgViewBox(activeProvinceMeta.bounds);
    }
    return computeSvgViewBox(REGION_BOUNDS[focusRegion]);
  }, [activeProvinceMeta, focusRegion]);

  const selectedEst = useMemo(
    () =>
      visibleEstablishments.find((e) => e.id === selectedId) ||
      visibleEstablishments[0] ||
      null,
    [visibleEstablishments, selectedId]
  );

  const selectedDistKm =
    selectedEst && userGps
      ? calculateEstablishmentDistanceKm(userGps, selectedEst.gps)
      : null;

  const exactGpsCount = useMemo(
    () => visibleEstablishments.filter((e) => Boolean(e.gps)).length,
    [visibleEstablishments]
  );

  return (
    <div className="space-y-4">
      {/* Top Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3">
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
              Mapa Provincial de Moçambique — Onde Dormir
            </h2>
            <p className="text-[11px] text-slate-600 font-semibold tabular-nums">
              {visibleEstablishments.length} alojamento(s) · {exactGpsCount} com GPS exacto
              {activeProvince ? ` · ${activeProvince}` : ` · ${REGION_BOUNDS[focusRegion].label}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['moz', 'sul', 'centro', 'norte'] as MapRegionFocus[]).map((reg) => {
            const isActive = !activeProvince && focusRegion === reg;
            return (
              <button
                key={reg}
                type="button"
                onClick={() => {
                  setActiveProvince('');
                  setFocusRegion(reg);
                }}
                className={`h-9 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#0A2F5A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {REGION_BOUNDS[reg].label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="h-9 px-3 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{userGps ? 'GPS Ativo' : 'Perto de mim'}</span>
          </button>
        </div>
      </div>

      {/* Main Map + Provincial Explorer Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Interactive SVG Mozambique Map with all 11 real provinces */}
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden border border-slate-200 bg-[#e6eff7] flex flex-col justify-between min-h-[430px] sm:min-h-[500px]">
          {/* Map Overlay Toolbar */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 p-3 bg-white/95 border-b border-slate-200 text-[11px]">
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
                Em Destaque
              </span>
            </div>

            {activeProvince && (
              <button
                type="button"
                onClick={() => {
                  setActiveProvince('');
                  setFocusRegion('moz');
                }}
                className="h-7 px-2.5 rounded-lg bg-[#0A2F5A] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <X className="w-3 h-3" />
                <span>Ver todas as 11 províncias</span>
              </button>
            )}
          </div>

          {/* Accurate Projected Mozambique SVG */}
          <div className="relative flex-1 w-full flex items-center justify-center p-2">
            <svg
              viewBox={currentViewBox}
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label="Mapa das 11 províncias de Moçambique"
              className="w-full h-[380px] sm:h-[450px] select-none"
            >
              {/* Coordinate Grid */}
              <defs>
                <pattern
                  id="odGeoGridSvg"
                  width="32"
                  height="32"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 32 0 L 0 0 0 32"
                    fill="none"
                    stroke="#cbd5e1"
                    strokeWidth="0.6"
                  />
                </pattern>
              </defs>
              <rect
                x="-100"
                y="-100"
                width="900"
                height="1100"
                fill="url(#odGeoGridSvg)"
              />

              {/* Indian Ocean Label */}
              <text
                x={geoToSvg(-20.2, 37.8).x}
                y={geoToSvg(-20.2, 37.8).y}
                fill="#64748b"
                fontSize="11"
                fontWeight="700"
                letterSpacing="2"
                opacity="0.55"
              >
                OCEANO ÍNDICO
              </text>

              {/* Province Polygons */}
              {MOZAMBIQUE_PROVINCE_MAP_META.map((prov) => {
                const isSelected =
                  normalizeOndeDormirText(activeProvince) ===
                  normalizeOndeDormirText(prov.name);
                const inFocusedRegion =
                  focusRegion === 'moz' || regionKeyFromLabel(prov.region) === focusRegion;
                const count = provinceCounts.get(prov.name) || 0;
                const centerPt = geoToSvg(prov.center.lat, prov.center.lng);
                const isMaputoCidade = prov.name === 'Maputo Cidade';

                return (
                  <g
                    key={prov.name}
                    onClick={() => setActiveProvince(isSelected ? '' : prov.name)}
                    className="cursor-pointer group"
                  >
                    <polygon
                      points={buildPolygonPoints(prov.polygonGeo)}
                      fill={
                        isSelected
                          ? '#0A2F5A'
                          : count > 0 && inFocusedRegion
                            ? '#ffffff'
                            : inFocusedRegion
                              ? '#f8fafc'
                              : '#e2e8f0'
                      }
                      stroke={isSelected ? '#FF6B00' : '#475569'}
                      strokeWidth={isSelected ? (isMaputoCidade ? 1.8 : 2.2) : 1.1}
                      strokeLinejoin="round"
                      className="transition-colors duration-150 group-hover:fill-[#dbeafe]"
                    />

                    {/* Province Name + Count */}
                    {!isMaputoCidade && (
                      <g pointerEvents="none">
                        <text
                          x={centerPt.x}
                          y={centerPt.y - 2}
                          textAnchor="middle"
                          fontSize={activeProvinceMeta ? '7.5' : '9.5'}
                          fontWeight="800"
                          fill={isSelected ? '#ffffff' : '#0A2F5A'}
                        >
                          {prov.shortLabel}
                        </text>
                        <text
                          x={centerPt.x}
                          y={centerPt.y + 8}
                          textAnchor="middle"
                          fontSize={activeProvinceMeta ? '6.5' : '7.5'}
                          fontWeight="700"
                          fill={isSelected ? '#fed7aa' : '#64748b'}
                        >
                          {prov.capital}
                          {count > 0 ? ` · ${count}` : ''}
                        </text>
                      </g>
                    )}

                    {/* Maputo Cidade Capital Marker */}
                    {isMaputoCidade && (
                      <g>
                        <circle
                          cx={centerPt.x}
                          cy={centerPt.y}
                          r={isSelected ? 5.5 : 4.2}
                          fill={isSelected ? '#FF6B00' : '#0A2F5A'}
                          stroke="#ffffff"
                          strokeWidth="1.4"
                        />
                        <text
                          x={centerPt.x + 8}
                          y={centerPt.y + 3}
                          fontSize={activeProvinceMeta ? '6.5' : '8.5'}
                          fontWeight="800"
                          fill={isSelected ? '#FF6B00' : '#0A2F5A'}
                        >
                          Maputo Cidade{count > 0 ? ` (${count})` : ''}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}

              {/* User GPS Marker */}
              {userGps && (() => {
                const uPt = geoToSvg(userGps.lat, userGps.lng);
                return (
                  <g pointerEvents="none">
                    <circle
                      cx={uPt.x}
                      cy={uPt.y}
                      r="6"
                      fill="#0284c7"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />
                    <text
                      x={uPt.x}
                      y={uPt.y - 9}
                      textAnchor="middle"
                      fontSize="8"
                      fontWeight="800"
                      fill="#0f172a"
                    >
                      A sua posição
                    </text>
                  </g>
                );
              })()}

              {/* Establishment Pins */}
              {mappedEstablishments.map(({ est, point, isApproximate }) => {
                const pt = geoToSvg(point.lat, point.lng);
                const isSelected = selectedEst?.id === est.id;
                const fillColor = est.isFeatured
                  ? '#FF6B00'
                  : est.verifiedBadge
                    ? '#059669'
                    : '#0A2F5A';

                return (
                  <g
                    key={est.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(est.id);
                    }}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 8 : 6}
                      fill={fillColor}
                      fillOpacity={isApproximate ? 0.78 : 1}
                      stroke={isSelected ? '#fbbf24' : '#ffffff'}
                      strokeWidth={isSelected ? 2.6 : 1.8}
                      strokeDasharray={isApproximate ? '2 1.5' : undefined}
                    />
                    {isSelected && (
                      <text
                        x={pt.x}
                        y={pt.y - 11}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="900"
                        fill="#0A2F5A"
                      >
                        {est.name.slice(0, 24)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: All 11 Provinces Directory & Selected Establishment Card */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          {/* 11 Provinces Interactive Selector */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-black text-[#0A2F5A]">
                Províncias de Moçambique (11)
              </h3>
              {activeProvince && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveProvince('');
                    setFocusRegion('moz');
                  }}
                  className="text-[11px] font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  Mostrar todas
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
              {orderedProvinceMeta.map((prov) => {
                const count = provinceCounts.get(prov.name) || 0;
                const isSelected =
                  normalizeOndeDormirText(activeProvince) ===
                  normalizeOndeDormirText(prov.name);
                return (
                  <button
                    key={prov.name}
                    type="button"
                    onClick={() => setActiveProvince(isSelected ? '' : prov.name)}
                    className={`px-2.5 py-2 rounded-xl border text-left transition cursor-pointer flex items-center justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-[#0A2F5A] border-[#0A2F5A] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-[#0A2F5A] hover:bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-[11.5px] font-extrabold block truncate">
                        {prov.name}
                      </span>
                      <span
                        className={`text-[10px] block truncate ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {prov.region} · {prov.capital}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-black tabular-nums shrink-0 ${
                        isSelected
                          ? 'text-[#FF6B00]'
                          : count > 0
                            ? 'text-[#0A2F5A]'
                            : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Establishment Preview or Empty State */}
          {selectedEst ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3">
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
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 inline-flex items-center gap-0.5 font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          Verificado
                        </span>
                      </>
                    )}
                    {selectedDistKm !== null && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-sky-700 tabular-nums">a {selectedDistKm} km</span>
                      </>
                    )}
                  </div>

                  <h3 className="text-sm font-black text-[#0A2F5A] truncate">
                    {selectedEst.name}
                  </h3>

                  <p className="text-xs text-slate-600 font-semibold truncate">
                    {selectedEst.neighborhood ? `${selectedEst.neighborhood}, ` : ''}
                    {selectedEst.district || selectedEst.city}, {selectedEst.province}
                  </p>

                  <p className="text-xs font-black text-[#FF6B00] tabular-nums">
                    {formatPriceBadgeMt(selectedEst.minPriceMt)}
                  </p>
                </div>
              </div>

              {!selectedEst.gps && (
                <p className="text-[11px] text-slate-500 font-semibold">
                  Marcado pela localização provincial ({selectedEst.district || selectedEst.province}) — coordenadas GPS exatas ainda não registadas pelo proprietário.
                </p>
              )}

              <div className="flex items-center gap-2">
                <a
                  href={buildGoogleMapsViewUrl(selectedEst)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>VER NO MAPA</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => onSelectEstablishment(selectedEst)}
                  className="flex-1 h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Ver Perfil</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 text-center space-y-1.5">
              <MapPin className="w-6 h-6 text-[#0A2F5A] mx-auto" />
              <p className="text-xs font-extrabold text-[#0A2F5A]">
                Sem estabelecimentos nesta província ou filtro
              </p>
              <p className="text-[11px] text-slate-500">
                Selecione outra província no mapa ou limpe os filtros para visualizar todos os alojamentos publicados.
              </p>
            </div>
          )}

          {/* Quick list of visible establishments in the focused province/region */}
          {visibleEstablishments.length > 1 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-2 max-h-48 overflow-y-auto">
              <span className="text-[11px] font-black text-slate-500 block">
                Alojamentos nesta vista ({visibleEstablishments.length})
              </span>
              {visibleEstablishments.map((est) => {
                const isCurrent = selectedEst?.id === est.id;
                return (
                  <button
                    key={est.id}
                    type="button"
                    onClick={() => setSelectedId(est.id)}
                    className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition ${
                      isCurrent
                        ? 'bg-blue-50 text-[#0A2F5A] font-black'
                        : 'hover:bg-slate-50 text-slate-700 font-semibold'
                    }`}
                  >
                    <span className="truncate">
                      {est.name} · {est.district || est.province}
                    </span>
                    <span className="text-[11px] font-black text-[#FF6B00] tabular-nums shrink-0">
                      {formatPriceBadgeMt(est.minPriceMt)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
