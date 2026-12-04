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
import {
  PROPERTY_PURPOSE_BADGES,
  type PropertyGeoPoint,
  type PropertyListing,
  calculateDistanceKm,
  formatPropertyPriceMzn,
  getMainPhotoUrl,
  getPrimaryPropertyAreaM2,
} from '../../types/imoveis';

interface PropertyMapExplorerProps {
  listings: PropertyListing[];
  userGps: PropertyGeoPoint | null;
  gpsLoading: boolean;
  onRequestGps: () => void;
  onSelectProperty: (property: PropertyListing) => void;
  onBack: () => void;
}

const MOZ_MIN_LAT = -26.9;
const MOZ_MAX_LAT = -10.5;
const MOZ_MIN_LNG = 30.2;
const MOZ_MAX_LNG = 40.9;

function projectMozCoord(
  gps: PropertyGeoPoint,
  focusRegion: 'moz' | 'sul'
): { leftPct: number; topPct: number } {
  const minLat = focusRegion === 'sul' ? -26.25 : MOZ_MIN_LAT;
  const maxLat = focusRegion === 'sul' ? -24.4 : MOZ_MAX_LAT;
  const minLng = focusRegion === 'sul' ? 32.1 : MOZ_MIN_LNG;
  const maxLng = focusRegion === 'sul' ? 33.7 : MOZ_MAX_LNG;

  const x = ((gps.lng - minLng) / (maxLng - minLng)) * 100;
  const y = ((maxLat - gps.lat) / (maxLat - minLat)) * 100;
  return {
    leftPct: Math.max(8, Math.min(92, x)),
    topPct: Math.max(10, Math.min(88, y)),
  };
}

export const PropertyMapExplorer: React.FC<PropertyMapExplorerProps> = ({
  listings,
  userGps,
  gpsLoading,
  onRequestGps,
  onSelectProperty,
  onBack,
}) => {
  const geoListings = useMemo(
    () => listings.filter((item) => Boolean(item.gps)),
    [listings]
  );
  const [selectedId, setSelectedId] = useState<string | null>(
    geoListings[0]?.id || null
  );
  const [focusRegion, setFocusRegion] = useState<'moz' | 'sul'>('sul');

  const selectedProperty = useMemo(
    () =>
      geoListings.find((item) => item.id === selectedId) ||
      geoListings[0] ||
      null,
    [geoListings, selectedId]
  );

  const selectedDistKm =
    selectedProperty && userGps
      ? calculateDistanceKm(userGps, selectedProperty.gps)
      : null;

  return (
    <div className="space-y-3">
      {/* Map Header Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Lista</span>
          </button>
          <div>
            <h2 className="text-sm font-black text-[#0A2F5A]">
              Mapa de Imóveis em Moçambique
            </h2>
            <p className="text-[11px] text-slate-500 font-semibold">
              {geoListings.length} imóvel(eis) com coordenadas geográficas
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFocusRegion('sul')}
            className={`h-9 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              focusRegion === 'sul'
                ? 'bg-[#0A2F5A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Grande Maputo / Sul
          </button>
          <button
            type="button"
            onClick={() => setFocusRegion('moz')}
            className={`h-9 px-3 rounded-xl text-xs font-extrabold cursor-pointer transition ${
              focusRegion === 'moz'
                ? 'bg-[#0A2F5A] text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Todo Moçambique
          </button>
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
      <div className="relative h-[340px] sm:h-[420px] rounded-3xl overflow-hidden border border-slate-300 bg-gradient-to-br from-[#e8f0f8] via-[#dce7f3] to-[#cfe0f0] shadow-inner">
        {/* Coordinate Grid Lines */}
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-45 pointer-events-none"
        >
          <defs>
            <pattern id="mozGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="0.6"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mozGrid)" />
        </svg>

        {/* Legend Overlay */}
        <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200 px-3 py-2 shadow-sm flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-700">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0A2F5A]" />
            Alugar Casa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF6B00]" />
            Comprar Casa
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            Comprar Terreno
          </span>
        </div>

        {/* User Position Marker */}
        {userGps && (
          <div
            style={{
              left: `${projectMozCoord(userGps, focusRegion).leftPct}%`,
              top: `${projectMozCoord(userGps, focusRegion).topPct}%`,
            }}
            className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center pointer-events-none"
          >
            <span className="w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow-md" />
            <span className="mt-0.5 px-1.5 py-0.5 rounded bg-slate-900/80 text-[9px] font-black text-white whitespace-nowrap">
              Você
            </span>
          </div>
        )}

        {/* Property Pins */}
        {geoListings.map((item) => {
          if (!item.gps) return null;
          const pos = projectMozCoord(item.gps, focusRegion);
          const isSelected = selectedProperty?.id === item.id;
          const pinColor =
            item.purpose === 'rent_house'
              ? 'bg-[#0A2F5A] border-white'
              : item.purpose === 'buy_house'
                ? 'bg-[#FF6B00] border-white'
                : 'bg-emerald-600 border-white';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              style={{ left: `${pos.leftPct}%`, top: `${pos.topPct}%` }}
              aria-label={`Ver ${item.title}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform ${
                isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
              }`}
            >
              <div
                className={`px-2 py-1 rounded-xl border-2 text-white shadow-lg flex items-center gap-1 text-[10.5px] font-black whitespace-nowrap ${pinColor} ${
                  isSelected ? 'ring-3 ring-amber-400' : ''
                }`}
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span>{item.neighborhood || item.district}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Property Compact Map Card */}
      {selectedProperty && (
        <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={getMainPhotoUrl(selectedProperty)}
              alt={selectedProperty.title}
              className="w-24 h-20 rounded-xl object-cover shrink-0 bg-slate-100"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded bg-[#0A2F5A] text-white">
                  {PROPERTY_PURPOSE_BADGES[selectedProperty.purpose]}
                </span>
                {selectedProperty.verificationStatus === 'verificado' && (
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
                {selectedProperty.title}
              </h3>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                <span className="font-black text-[#FF6B00]">
                  {formatPropertyPriceMzn(selectedProperty)}
                </span>
                <span className="text-slate-500 font-semibold">
                  {selectedProperty.neighborhood}, {selectedProperty.district}
                </span>
                {getPrimaryPropertyAreaM2(selectedProperty) && (
                  <span className="text-slate-600 font-bold">
                    {getPrimaryPropertyAreaM2(selectedProperty)} m²
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedProperty.gps && !selectedProperty.hideExactAddress && (
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${selectedProperty.gps.lat},${selectedProperty.gps.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Rota GPS</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onSelectProperty(selectedProperty)}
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
