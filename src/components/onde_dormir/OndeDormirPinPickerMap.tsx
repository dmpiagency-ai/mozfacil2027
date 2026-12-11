import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { MOZAMBIQUE_PROVINCE_MAP_META } from '../../data/mozambiqueLocations';
import type { OndeDormirGeoPoint } from '../../types/ondeDormir';
import { isValidGeoPoint, normalizeOndeDormirText } from '../../utils/ondeDormirLogic';

interface OndeDormirPinPickerMapProps {
  gps: OndeDormirGeoPoint | null;
  suggestedGps: OndeDormirGeoPoint | null;
  province: string;
  onPickPoint: (point: OndeDormirGeoPoint) => void;
}

const STREET_TILES_URL =
  (import.meta.env.VITE_ONDE_DORMIR_STREET_TILES_URL as string | undefined)?.trim() ||
  'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

export const OndeDormirPinPickerMap: React.FC<OndeDormirPinPickerMapProps> = ({
  gps,
  suggestedGps,
  province,
  onPickPoint,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const confirmedMarkerRef = useRef<maplibregl.Marker | null>(null);
  const suggestedMarkerRef = useRef<maplibregl.Marker | null>(null);
  const onPickRef = useRef(onPickPoint);
  onPickRef.current = onPickPoint;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const provMeta = MOZAMBIQUE_PROVINCE_MAP_META.find(
      (p) => normalizeOndeDormirText(p.name) === normalizeOndeDormirText(province)
    );
    const initialCenter: [number, number] = isValidGeoPoint(gps)
      ? [gps.lng, gps.lat]
      : isValidGeoPoint(suggestedGps)
        ? [suggestedGps.lng, suggestedGps.lat]
        : provMeta
          ? [provMeta.center.lng, provMeta.center.lat]
          : [32.5732, -25.9692];

    const initialZoom = isValidGeoPoint(gps) || isValidGeoPoint(suggestedGps) ? 14 : 10;

    const map = new maplibregl.Map({
      container,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: [STREET_TILES_URL],
            tileSize: 256,
            attribution: '© OpenStreetMap contributors',
          },
        },
        layers: [
          {
            id: 'osm-layer',
            type: 'raster',
            source: 'osm',
          },
        ],
      },
      center: initialCenter,
      zoom: initialZoom,
      minZoom: 4,
      maxZoom: 18,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('click', (e: maplibregl.MapMouseEvent) => {
      onPickRef.current({
        lat: Number(e.lngLat.lat.toFixed(6)),
        lng: Number(e.lngLat.lng.toFixed(6)),
      });
    });

    mapRef.current = map;
    return () => {
      confirmedMarkerRef.current?.remove();
      suggestedMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Sync confirmed GPS marker (draggable)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    confirmedMarkerRef.current?.remove();
    confirmedMarkerRef.current = null;

    if (isValidGeoPoint(gps)) {
      const marker = new maplibregl.Marker({
        color: '#0A2F5A',
        draggable: true,
      })
        .setLngLat([gps.lng, gps.lat])
        .addTo(map);

      marker.on('dragend', () => {
        const lngLat = marker.getLngLat();
        onPickRef.current({
          lat: Number(lngLat.lat.toFixed(6)),
          lng: Number(lngLat.lng.toFixed(6)),
        });
      });

      confirmedMarkerRef.current = marker;
      map.flyTo({ center: [gps.lng, gps.lat], zoom: Math.max(map.getZoom(), 14), duration: 450 });
    }
  }, [gps]);

  // Sync suggested GPS marker (pending confirmation)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    suggestedMarkerRef.current?.remove();
    suggestedMarkerRef.current = null;

    if (isValidGeoPoint(suggestedGps) && !isValidGeoPoint(gps)) {
      const marker = new maplibregl.Marker({
        color: '#FF6B00',
        draggable: false,
      })
        .setLngLat([suggestedGps.lng, suggestedGps.lat])
        .addTo(map);
      suggestedMarkerRef.current = marker;
      map.flyTo({
        center: [suggestedGps.lng, suggestedGps.lat],
        zoom: Math.max(map.getZoom(), 14),
        duration: 450,
      });
    }
  }, [suggestedGps, gps]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
      <div
        ref={containerRef}
        aria-label="Mapa para marcar localização do estabelecimento"
        className="w-full h-56 sm:h-64"
      />
      <div className="px-3 py-2 bg-white border-t border-slate-200 text-[11px] text-slate-600 font-semibold flex flex-wrap items-center justify-between gap-2">
        <span>Clique no mapa ou arraste o marcador azul para ajustar a posição exata.</span>
        {isValidGeoPoint(suggestedGps) && !isValidGeoPoint(gps) && (
          <span className="text-[#FF6B00] font-bold">
            Pin laranja = sugestão pendente de confirmação
          </span>
        )}
      </div>
    </div>
  );
};
