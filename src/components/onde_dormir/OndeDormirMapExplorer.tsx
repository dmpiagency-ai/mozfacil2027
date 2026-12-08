import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Compass,
  ExternalLink,
  MapPin,
  Navigation,
  ShieldCheck,
} from 'lucide-react';
import type {
  OndeDormirEstablishment,
  OndeDormirGeoPoint,
} from '../../types/ondeDormir';
import {
  buildGoogleMapsViewUrl,
  calculateEstablishmentDistanceKm,
  formatPriceBadgeMt,
  getEstablishmentMainPhotoUrl,
} from '../../utils/ondeDormirLogic';

interface OndeDormirMapExplorerProps {
  establishments: OndeDormirEstablishment[];
  userGps: OndeDormirGeoPoint | null;
  gpsLoading: boolean;
  onRequestGps: () => void;
  onSelectEstablishment: (est: OndeDormirEstablishment) => void;
  onBack: () => void;
}

type MapRegionFocus = 'moz' | 'sul' | 'centro' | 'norte';

const REGION_BOUNDS: Record<
  MapRegionFocus,
  { minLat: number; maxLat: number; minLng: number; maxLng: number; label: string }
> = {
  moz: {
    minLat: -26.9,
    maxLat: -10.4,
    minLng: 30.2,
    maxLng: 40.9,
    label: 'Todo Moçambique',
  },
  sul: {
    minLat: -26.5,
    maxLat: -23.0,
    minLng: 31.8,
    maxLng: 35.6,
    label: 'Sul',
  },
  centro: {
    minLat: -21.5,
    maxLat: -15.5,
    minLng: 32.5,
    maxLng: 37.5,
    label: 'Centro',
  },
  norte: {
    minLat: -16.5,
    maxLat: -10.5,
    minLng: 34.5,
    maxLng: 40.9,
    label: 'Norte',
  },
};

function projectCoord(
  gps: OndeDormirGeoPoint,
  focus: MapRegionFocus
): { leftPct: number; topPct: number } {
  const b = REGION_BOUNDS[focus];
  const x = ((gps.lng - b.minLng) / (b.maxLng - b.minLng)) * 100;
  const y = ((b.maxLat - gps.lat) / (b.maxLat - b.minLat)) * 100;
  return {
    leftPct: Math.max(8, Math.min(92, x)),
    topPct: Math.max(12, Math.min(88, y)),
  };
}

export const OndeDormirMapExplorer: React.FC<OndeDormirMapExplorerProps> = ({
  establishments,
  userGps,
  gpsLoading,
  onRequestGps,
  onSelectEstablishment,
  onBack,
}) => {
  const geoList = useMemo(
    () => establishments.filter((est) => Boolean(est.gps)),
    [establishments]
  );

  const [focusRegion, setFocusRegion] = useState<MapRegionFocus>('moz');
  const [selectedId, setSelectedId] = useState<string | null>(
    geoList[0]?.id || null
  );

  const selectedEst = useMemo(
    () => geoList.find((e) => e.id === selectedId) || geoList[0] || null,
    [geoList, selectedId]
  );

  const selectedDistKm =
    selectedEst && userGps
      ? calculateEstablishmentDistanceKm(userGps, selectedEst.gps)
      : null;

  return (
    <div className="space-y-3">
      {/* Control Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Explorar</span>
          </button>
          <div>
            <h2 className="text-sm font-black text-[#0A2F5A]">
              Mapa Nacional de Alojamentos
            </h2>
            <p className="text-[11px] text-slate-500 font-semibold">
              {geoList.length} estabelecimento(s) georreferenciado(s)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['moz', 'sul', 'centro', 'norte'] as MapRegionFocus[]).map((reg) => (
            <button
              key={reg}
              type="button"
              onClick={() => setFocusRegion(reg)}
              className={`h-9 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition ${
                focusRegion === reg
                  ? 'bg-[#0A2F5A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {REGION_BOUNDS[reg].label}
            </button>
          ))}
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="h-9 px-3 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{userGps ? 'GPS Ativo' : 'Perto de mim'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Geo Map Canvas */}
      <div className="relative h-[360px] sm:h-[430px] rounded-3xl overflow-hidden border border-slate-300 bg-gradient-to-br from-[#eaf1f8] via-[#dfeaf5] to-[#d2e2f2] shadow-inner">
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
        >
          <defs>
            <pattern id="odMapGrid" width="44" height="44" patternUnits="userSpaceOnUse">
              <path
                d="M 44 0 L 0 0 0 44"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="0.6"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#odMapGrid)" />
        </svg>

        {/* Legend */}
        <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200 px-3 py-2 shadow-sm flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-700">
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

        {/* User Marker */}
        {userGps && (
          <div
            style={{
              left: `${projectCoord(userGps, focusRegion).leftPct}%`,
              top: `${projectCoord(userGps, focusRegion).topPct}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center pointer-events-none"
          >
            <span className="w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow-md" />
            <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-900/85 text-[9px] font-black text-white whitespace-nowrap">
              A sua posição
            </span>
          </div>
        )}

        {geoList.length === 0 ? (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200 p-5 max-w-sm shadow-sm">
              <MapPin className="w-6 h-6 text-[#0A2F5A] mx-auto mb-2" />
              <p className="text-xs font-extrabold text-[#0A2F5A]">
                Sem estabelecimentos georreferenciados neste filtro
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Limpe os filtros ou aguarde novos estabelecimentos aprovados com
                coordenadas GPS.
              </p>
            </div>
          </div>
        ) : (
          geoList.map((est) => {
            if (!est.gps) return null;
            const pos = projectCoord(est.gps, focusRegion);
            const isSelected = selectedEst?.id === est.id;
            const pinClass = est.isFeatured
              ? 'bg-[#FF6B00] border-white'
              : est.verifiedBadge
                ? 'bg-emerald-600 border-white'
                : 'bg-[#0A2F5A] border-white';

            return (
              <button
                key={est.id}
                type="button"
                onClick={() => setSelectedId(est.id)}
                style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
                aria-label={`Selecionar ${est.name}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                  isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
              >
                <div
                  className={`px-2.5 py-1 rounded-xl border-2 text-white shadow-lg flex items-center gap-1 text-[10.5px] font-black whitespace-nowrap ${pinClass} ${
                    isSelected ? 'ring-3 ring-amber-400' : ''
                  }`}
                >
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span>{est.name.slice(0, 22)}</span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Selected Establishment Compact Card */}
      {selectedEst && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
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

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded bg-[#0A2F5A] text-white">
                  {selectedEst.categoryLabel}
                </span>
                {selectedEst.verifiedBadge && (
                  <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5">
                    <ShieldCheck className="w-3 h-3" />
                    Verificado
                  </span>
                )}
                {selectedDistKm !== null && (
                  <span className="text-[10px] font-bold text-sky-700">
                    a {selectedDistKm} km
                  </span>
                )}
              </div>
              <h3 className="text-sm font-black text-slate-900 truncate">
                {selectedEst.name}
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                <span className="font-black text-[#FF6B00]">
                  {formatPriceBadgeMt(selectedEst.minPriceMt)}
                </span>
                <span className="text-slate-500 font-semibold">
                  {selectedEst.neighborhood ? `${selectedEst.neighborhood}, ` : ''}
                  {selectedEst.district || selectedEst.city}, {selectedEst.province}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href={buildGoogleMapsViewUrl(selectedEst)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>VER NO MAPA</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => onSelectEstablishment(selectedEst)}
              className="h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Ver Perfil</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
