import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Battery,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  KeyRound,
  Link2Off,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  DriverPublicProjection,
  MotoSeguroFamilyPortalView,
  MotoSeguroGpsReading,
  MotoSeguroSosIncident,
  MotoSeguroTrip,
} from '../types/motoSeguroMf';
import {
  cancelSosAlertInDb,
  cancelTripInDb,
  completeTripInDb,
  confirmPassengerVisualIdentityInDb,
  confirmTripPinAndAwardRoundTx,
  confirmTripRouteDeviationSafeInDb,
  copyToClipboard,
  createMotoSeguroTripInDb,
  fetchFamilyTrackingPortalView,
  flushQueuedSosToDb,
  getQueuedOfflineSosCount,
  lookupPassengerByMfCodeForDriver,
  pushTripGpsUpdateInDb,
  requestServerFamilyTrackingLink,
  revokeServerFamilyTrackingLink,
  startMotoSeguroTripInDb,
  subscribeAdminSecurityTrips,
  subscribeAdminSosIncidents,
  subscribePassengerPinForTrip,
  toggleSharingConsentAndNotifyOwnTrustedContact,
  triggerSosInDb,
  tryNativeShare,
  updateTripGpsWatchStatusInDb,
} from '../services/motoSeguroMfService';
import {
  evaluateMotoSeguroGpsState,
  formatDispatchStatusForUser,
  formatDriverOverallTierForUser,
  formatMotoSeguroTripStateForUser,
  formatPinSmsStatusForUser,
  MOTO_SEGURO_EMERGENCY_INSTRUCTIONS,
} from '../utils/motoSeguroMfLogic';
import {
  computeDistanceMeters,
  readDeviceBatteryStatus,
  type DeviceBatteryStatus,
} from '../utils/txopelaSafetySystem';
import type { TxopelaProvider } from './TxopelaMotoTaxiModule';

export interface TxopelaProtectedTripConsoleProps {
  providers: TxopelaProvider[];
  selectedProvider: TxopelaProvider;
  onSelectProvider: (provider: TxopelaProvider) => void;
  mode: 'protected_trip' | 'security_admin' | 'family_portal';
  onClose?: () => void;
  currentUserId?: string;
  userName?: string;
  userMfCode?: string;
  userPhone?: string;
  isRegisteredUser?: boolean;
  isAdmin?: boolean;
  trips?: MotoSeguroTrip[];
  driverProjections?: DriverPublicProjection[];
  sosIncidents?: MotoSeguroSosIncident[];
  familyTrackingToken?: string | null;
  onClearFamilyTrackingToken?: () => void;
  onRequireAuth?: () => void;
  onNavigateUtenteRegistration?: () => void;
}

const GPS_STALE_CHECK_INTERVAL_MS = 15 * 1000;
const GPS_WRITE_MIN_INTERVAL_MS = 10 * 1000;
const GPS_WRITE_MIN_DISTANCE_METERS = 25;

function describeAccuracyBadge(accuracyMeters?: number): {
  label: string;
  toneClass: string;
} {
  if (typeof accuracyMeters !== 'number' || !Number.isFinite(accuracyMeters)) {
    return { label: 'Precisão não informada', toneClass: 'bg-slate-100 text-slate-600' };
  }
  const rounded = Math.round(accuracyMeters);
  if (rounded <= 20) {
    return { label: `Elevada (~${rounded}m)`, toneClass: 'bg-emerald-100 text-emerald-800' };
  }
  if (rounded <= 50) {
    return { label: `Média (~${rounded}m)`, toneClass: 'bg-sky-100 text-sky-800' };
  }
  return { label: `Fraca (~${rounded}m)`, toneClass: 'bg-amber-100 text-amber-800' };
}

function buildMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}`;
}

export const TxopelaProtectedTripConsole: React.FC<TxopelaProtectedTripConsoleProps> = ({
  selectedProvider,
  mode,
  onClose,
  currentUserId = '',
  userMfCode = '',
  isRegisteredUser = false,
  isAdmin = false,
  trips = [],
  driverProjections = [],
  sosIncidents = [],
  familyTrackingToken = null,
  onClearFamilyTrackingToken,
  onRequireAuth,
  onNavigateUtenteRegistration,
}) => {
  // ============================================================================
  // 1. REAL NETWORK, BATTERY, OFFLINE SOS QUEUE & REAL-TIME GPS TELEMETRY
  // ============================================================================
  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineSosPendingCount, setOfflineSosPendingCount] = useState<number>(() =>
    getQueuedOfflineSosCount()
  );
  const [batteryStatus, setBatteryStatus] = useState<DeviceBatteryStatus>({
    available: false,
    levelPct: null,
  });

  // Real active MotoSeguroTrip from persistent Firestore trips (never a parallel store)
  const activeTrip = useMemo(() => {
    const nonTerminal = trips.find(
      (t) => t.state !== 'Viagem concluída' && t.state !== 'Viagem cancelada'
    );
    return nonTerminal || trips[0] || null;
  }, [trips]);

  const activeTripId = activeTrip?.id || '';
  const activeTripState = activeTrip?.state || '';
  const isDriverOnActiveTrip = Boolean(
    activeTrip && currentUserId && activeTrip.driverUserId === currentUserId
  );
  const isPassengerOnActiveTrip = Boolean(
    activeTrip && currentUserId && activeTrip.passengerUserId === currentUserId
  );

  // Passenger real PIN from `/moto_seguro_passenger_pins/{tripId}` (never visible to driver)
  const [passengerVisiblePin, setPassengerVisiblePin] = useState<string | null>(null);
  useEffect(() => {
    if (!activeTripId || !isPassengerOnActiveTrip || !currentUserId) {
      setPassengerVisiblePin(null);
      return;
    }
    return subscribePassengerPinForTrip(activeTripId, currentUserId, setPassengerVisiblePin);
  }, [activeTripId, isPassengerOnActiveTrip, currentUserId]);

  // Real Battery Status API (only when browser/hardware supports it; never fabricated)
  useEffect(() => {
    let mounted = true;
    const refreshBattery = async () => {
      const next = await readDeviceBatteryStatus();
      if (mounted) setBatteryStatus(next);
    };
    void refreshBattery();
    const timer = setInterval(() => {
      void refreshBattery();
    }, 60 * 1000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  // Network online/offline listeners + automatic SOS queue flush when connection recovers
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setIsNetworkOnline(true);
      void flushQueuedSosToDb().then((res) => {
        setOfflineSosPendingCount(res.remaining);
        if (res.flushed > 0) {
          setTripNotice(
            `Ligação restabelecida: ${res.flushed} alerta(s) SOS guardado(s) localmente foram transmitidos ao servidor.`
          );
        }
      });
    };
    const handleOffline = () => {
      setIsNetworkOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Consented Passenger Backup GPS opt-in
  const passengerBackupAuthorized = Boolean(activeTrip?.passengerGpsBackupConsent?.authorized);

  // Real GPS `watchPosition()` lifecycle — runs only when trip is active & device belongs to active sender
  const gpsWatchIdRef = useRef<number | null>(null);
  const lastGpsSentRef = useRef<{ lat: number; lng: number; timeMs: number } | null>(null);
  const lastGpsUpdateMsRef = useRef<number>(0);

  const [localGpsWatchFeedback, setLocalGpsWatchFeedback] = useState<string | null>(null);

  const shouldRunDeviceGpsWatch = Boolean(
    mode === 'protected_trip' &&
      activeTrip &&
      (activeTrip.state === 'Viagem iniciada' || activeTrip.state === 'Ocorrência registada') &&
      (isDriverOnActiveTrip ||
        (isPassengerOnActiveTrip && passengerBackupAuthorized))
  );

  useEffect(() => {
    const clearCurrentWatch = () => {
      if (
        gpsWatchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    };

    if (!shouldRunDeviceGpsWatch || !activeTripId) {
      clearCurrentWatch();
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocalGpsWatchFeedback('Geolocalização indisponível neste dispositivo/navegador.');
      void updateTripGpsWatchStatusInDb({
        tripId: activeTripId,
        status: 'unavailable',
        errorCode: 'GEOLOCATION_UNSUPPORTED',
        batteryLevelPct: batteryStatus.available ? batteryStatus.levelPct : null,
      });
      return;
    }

    const activeSource = isDriverOnActiveTrip ? 'MOTOCICLISTA_GPS' : 'PASSAGEIRO_APOIO';

    gpsWatchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nowMs = Date.now();
        lastGpsUpdateMsRef.current = nowMs;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracyMeters = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : undefined;

        setLocalGpsWatchFeedback(null);

        const prev = lastGpsSentRef.current;
        const elapsedMs = prev ? nowMs - prev.timeMs : Infinity;
        const movedMeters = prev ? computeDistanceMeters(prev, { lat, lng }) : Infinity;

        if (
          elapsedMs < GPS_WRITE_MIN_INTERVAL_MS &&
          movedMeters < GPS_WRITE_MIN_DISTANCE_METERS
        ) {
          return;
        }

        lastGpsSentRef.current = { lat, lng, timeMs: nowMs };
        void (async () => {
          const bat = await readDeviceBatteryStatus();
          setBatteryStatus(bat);
          await pushTripGpsUpdateInDb({
            tripId: activeTripId,
            lat,
            lng,
            accuracyMeters,
            source: activeSource,
            batteryLevelPct: bat.available ? bat.levelPct : null,
          });
        })();
      },
      (err) => {
        const nextStatus = err.code === 1 ? 'permission_denied' : 'signal_lost';
        setLocalGpsWatchFeedback(
          err.code === 1
            ? 'Permissão de localização recusada no dispositivo.'
            : 'Sinal GPS perdido ou tempo limite excedido.'
        );
        void updateTripGpsWatchStatusInDb({
          tripId: activeTripId,
          status: nextStatus,
          errorCode: `GEO_ERR_${err.code}`,
          batteryLevelPct: batteryStatus.available ? batteryStatus.levelPct : null,
        });
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );

    const staleTimer = setInterval(() => {
      const refTime = activeTrip?.lastGpsUpdatedAtMs || lastGpsUpdateMsRef.current;
      if (refTime > 0 && Date.now() - refTime > 90 * 1000) {
        void updateTripGpsWatchStatusInDb({
          tripId: activeTripId,
          status: 'stale',
          errorCode: 'GPS_STALE_90S',
        });
      }
    }, GPS_STALE_CHECK_INTERVAL_MS);

    return () => {
      clearCurrentWatch();
      clearInterval(staleTimer);
    };
  }, [
    shouldRunDeviceGpsWatch,
    activeTripId,
    activeTripState,
    isDriverOnActiveTrip,
    isPassengerOnActiveTrip,
    passengerBackupAuthorized,
  ]);

  // ============================================================================
  // 2. CONSOLE ACTION STATES (TRIP CREATION, PIN, GPS ACTIONS, FAMILY LINK, SOS)
  // ============================================================================
  const [tripError, setTripError] = useState<string | null>(null);
  const [tripNotice, setTripNotice] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Quick Trip Creation from Console (Driver enters Passenger MF Code -> creates real MotoSeguroTrip)
  const [passengerMfInput, setPassengerMfInput] = useState('');
  const [tripOriginInput, setTripOriginInput] = useState(
    `${selectedProvider.neighborhood}, ${selectedProvider.district}`
  );
  const [tripDestinationInput, setTripDestinationInput] = useState('');
  const [tripTimeInput, setTripTimeInput] = useState('Imediata');

  // PIN & Start confirmations
  const [enteredPin, setEnteredPin] = useState('');
  const [driverVisualConfirmed, setDriverVisualConfirmed] = useState(false);
  const [helmetConfirmed, setHelmetConfirmed] = useState(false);

  // SOS reason / accidental cancel reason
  const [sosReasonInput, setSosReasonInput] = useState('');
  const [cancelSosReasonInput, setCancelSosReasonInput] = useState('');

  // Server Family Tracking Link actions (token kept strictly transient in memory for share/copy, NEVER rendered in UI)
  const [transientShareUrl, setTransientShareUrl] = useState<string | null>(null);
  const [isFamilyLinkBusy, setIsFamilyLinkBusy] = useState(false);

  // Own driver profile lookup in driverProjections
  const ownDriverProjection = useMemo(
    () =>
      driverProjections.find(
        (d) =>
          (currentUserId && d.ownerId === currentUserId) ||
          (userMfCode && d.mfCode.toUpperCase() === userMfCode.toUpperCase())
      ) || null,
    [driverProjections, currentUserId, userMfCode]
  );

  const handleTogglePassengerBackupGps = async (authorized: boolean) => {
    if (!activeTrip || !isPassengerOnActiveTrip) return;
    setTripError(null);
    setTripNotice(null);

    if (!authorized) {
      await updateTripGpsWatchStatusInDb({
        tripId: activeTrip.id,
        status: activeTrip.gpsWatchStatus || 'active',
        passengerGpsBackupConsent: {
          authorized: false,
          authorizedAtIso: null,
          permissionState: 'prompt',
        },
      });
      setTripNotice('GPS de apoio do passageiro desactivado.');
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setTripError('Este navegador/dispositivo não suporta geolocalização para GPS de apoio.');
      return;
    }

    setIsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const bat = await readDeviceBatteryStatus();
        await updateTripGpsWatchStatusInDb({
          tripId: activeTrip.id,
          status: 'active',
          batteryLevelPct: bat.available ? bat.levelPct : null,
          passengerGpsBackupConsent: {
            authorized: true,
            authorizedAtIso: new Date().toISOString(),
            permissionState: 'granted',
          },
        });
        await pushTripGpsUpdateInDb({
          tripId: activeTrip.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy),
          source: 'PASSAGEIRO_APOIO',
          batteryLevelPct: bat.available ? bat.levelPct : null,
        });
        setIsBusy(false);
        setTripNotice('GPS de apoio do passageiro autorizado e posição real registada.');
      },
      async (err) => {
        await updateTripGpsWatchStatusInDb({
          tripId: activeTrip.id,
          status: err.code === 1 ? 'permission_denied' : 'signal_lost',
          passengerGpsBackupConsent: {
            authorized: false,
            authorizedAtIso: null,
            permissionState: err.code === 1 ? 'denied' : 'unavailable',
          },
        });
        setIsBusy(false);
        setTripError(
          'Permissão de localização recusada no dispositivo do passageiro. O GPS de apoio não pode ser activado.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCopyFamilyLink = async () => {
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsFamilyLinkBusy(true);
    try {
      let url = transientShareUrl;
      if (!url || activeTrip.familyTrackingLink?.status !== 'active') {
        const res = await requestServerFamilyTrackingLink(activeTrip.id);
        if (!res.ok || !res.trackingUrl) {
          setTripError(res.error || 'Não foi possível gerar o link familiar no servidor.');
          return;
        }
        url = res.trackingUrl;
        setTransientShareUrl(url);
      }
      const copied = await copyToClipboard(url);
      if (copied) {
        setTripNotice(
          'Link seguro de acompanhamento familiar copiado para a área de transferência.'
        );
      } else {
        setTripError(
          'Não foi possível copiar automaticamente. Utilize "Partilhar link".'
        );
      }
    } finally {
      setIsFamilyLinkBusy(false);
    }
  };

  const handleShareFamilyLink = async () => {
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsFamilyLinkBusy(true);
    try {
      let url = transientShareUrl;
      if (!url || activeTrip.familyTrackingLink?.status !== 'active') {
        const res = await requestServerFamilyTrackingLink(activeTrip.id);
        if (!res.ok || !res.trackingUrl) {
          setTripError(res.error || 'Não foi possível gerar o link familiar no servidor.');
          return;
        }
        url = res.trackingUrl;
        setTransientShareUrl(url);
      }
      const text = `Acompanhamento de Viagem Protegida MozFácil (${activeTrip.tripCode}): ${activeTrip.origin} → ${activeTrip.destination}`;
      const sharedNative = await tryNativeShare(`${text}\n${url}`, 'Viagem Protegida MozFácil');
      if (sharedNative) {
        setTripNotice('Menu de partilha do dispositivo concluído.');
        return;
      }
      const waHref = `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
      window.location.href = waHref;
    } finally {
      setIsFamilyLinkBusy(false);
    }
  };

  const handleRevokeFamilyLink = async () => {
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsFamilyLinkBusy(true);
    try {
      const res = await revokeServerFamilyTrackingLink(
        activeTrip.id,
        activeTrip.familyTrackingLink?.linkId
      );
      if (!res.ok) {
        setTripError(res.error || 'Falha ao revogar o link familiar.');
        return;
      }
      setTransientShareUrl(null);
      setTripNotice('Acesso do link familiar revogado de imediato no servidor.');
    } finally {
      setIsFamilyLinkBusy(false);
    }
  };

  // ============================================================================
  // 3. MODE STATES & SUBSCRIPTIONS (UNCONDITIONAL HOOK ORDER)
  // ============================================================================
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);
  const [portalView, setPortalView] = useState<MotoSeguroFamilyPortalView | null>(null);
  const [adminTrips, setAdminTrips] = useState<MotoSeguroTrip[]>([]);
  const [adminSosIncidents, setAdminSosIncidents] = useState<MotoSeguroSosIncident[]>([]);

  useEffect(() => {
    if (mode !== 'family_portal' || !familyTrackingToken) return;
    let active = true;
    const loadPortal = async (showSpinner: boolean) => {
      if (showSpinner) setPortalLoading(true);
      const res = await fetchFamilyTrackingPortalView(familyTrackingToken);
      if (!active) return;
      if (res.authorized && res.readOnlyView) {
        setPortalView(res.readOnlyView);
        setPortalError(null);
      } else {
        setPortalView(null);
        setPortalError(
          res.error || 'Link de acompanhamento inválido, expirado ou revogado.'
        );
      }
      setPortalLoading(false);
    };

    void loadPortal(true);
    const poll = setInterval(() => {
      void loadPortal(false);
    }, 10 * 1000);

    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [mode, familyTrackingToken]);

  useEffect(() => {
    if (mode !== 'security_admin' || !isAdmin) {
      setAdminTrips([]);
      setAdminSosIncidents([]);
      return;
    }
    const unsubTrips = subscribeAdminSecurityTrips(true, setAdminTrips);
    const unsubSos = subscribeAdminSosIncidents(true, setAdminSosIncidents);
    return () => {
      unsubTrips();
      unsubSos();
    };
  }, [mode, isAdmin]);

  if (mode === 'family_portal') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-4 sm:p-5 space-y-4 text-slate-800">
        {portalLoading ? (
          <div className="py-8 text-center space-y-2">
            <RefreshCw className="w-7 h-7 text-[#092452] animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-600">
              A validar link de acompanhamento no servidor...
            </p>
          </div>
        ) : portalError || !portalView ? (
          <div className="p-6 rounded-2xl bg-red-50 border border-red-200 text-center space-y-2.5">
            <Link2Off className="w-8 h-8 text-red-600 mx-auto" />
            <h2 className="text-sm font-black text-red-900">
              Acompanhamento Familiar Indisponível
            </h2>
            <p className="text-xs text-red-700 max-w-md mx-auto">
              {portalError || 'Este link de acompanhamento é inválido, expirou ou foi revogado.'}
            </p>
            {onClearFamilyTrackingToken && (
              <button
                type="button"
                onClick={onClearFamilyTrackingToken}
                className="h-9 px-4 rounded-full bg-[#092452] text-white text-xs font-extrabold cursor-pointer"
              >
                Ir para o Directório
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase">
                  Viagem Protegida · Somente Leitura
                </p>
                <h2 className="text-base font-black text-[#092452]">
                  {portalView.tripCode} · {formatMotoSeguroTripStateForUser(portalView.state)}
                </h2>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
                Expira às {new Date(portalView.expiresAtMs).toLocaleTimeString('pt-MZ')}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-black text-[#092452] uppercase text-[11px]">
                  Trajecto &amp; Participantes
                </p>
                <p>
                  Passageiro: <strong>{portalView.passengerName}</strong>
                </p>
                <p>
                  Origem: <strong>{portalView.origin}</strong>
                </p>
                <p>
                  Destino: <strong>{portalView.destination}</strong>
                </p>
                {portalView.startedAtIso && (
                  <p className="text-slate-600">
                    Iniciada às {new Date(portalView.startedAtIso).toLocaleTimeString('pt-MZ')}
                  </p>
                )}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-black text-[#092452] uppercase text-[11px]">
                  Motociclista &amp; Veículo
                </p>
                <p>
                  Motorista: <strong>{portalView.driverName}</strong>
                </p>
                <p>
                  Veículo: <strong>{portalView.driverVehicleType}</strong> ·{' '}
                  {portalView.driverVehicleModel || portalView.driverVehicleBrand}
                </p>
                <p>
                  Matrícula:{' '}
                  <strong className="font-mono text-[#EA580C]">
                    {portalView.driverPlateNumber}
                  </strong>
                </p>
                {portalView.driverOperationalPhone && (
                  <p>
                    Contacto Operacional: <strong>{portalView.driverOperationalPhone}</strong>
                  </p>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#092452] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#EA580C]" />
                  <span>Estado da Localização: {portalView.gpsStatus}</span>
                </span>
                {portalView.lastKnownGps && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                      describeAccuracyBadge(portalView.lastKnownGps.accuracyMeters).toneClass
                    }`}
                  >
                    {describeAccuracyBadge(portalView.lastKnownGps.accuracyMeters).label}
                  </span>
                )}
              </div>

              {portalView.lastKnownGps ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-slate-700">
                    <p>
                      Última leitura real às{' '}
                      <strong>
                        {new Date(portalView.lastKnownGps.recordedAtMs).toLocaleTimeString('pt-MZ')}
                      </strong>{' '}
                      ({portalView.lastKnownGps.source === 'PASSAGEIRO_APOIO'
                        ? 'Apoio do Passageiro'
                        : 'GPS do Motociclista'})
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Coordenadas: {portalView.lastKnownGps.lat.toFixed(5)},{' '}
                      {portalView.lastKnownGps.lng.toFixed(5)}
                    </p>
                  </div>
                  <a
                    href={buildMapsUrl(
                      portalView.lastKnownGps.lat,
                      portalView.lastKnownGps.lng
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-3 rounded-lg bg-[#092452] text-white font-bold text-[11px] inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Ver no Mapa</span>
                  </a>
                </div>
              ) : (
                <p className="text-slate-600">
                  Nenhuma coordenada real transmitida até ao momento.
                </p>
              )}
            </div>

            {portalView.alerts.length > 0 && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 space-y-1.5 text-xs">
                <p className="font-black text-red-900">Alertas de Segurança Registados</p>
                {portalView.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="p-2 rounded-lg bg-white border border-red-200 flex items-center justify-between gap-2"
                  >
                    <span className="font-bold text-red-900">{al.title}</span>
                    <span className="text-[10.5px] text-slate-500">
                      {new Date(al.createdAtIso).toLocaleTimeString('pt-MZ')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 4. MODE: SECURITY ADMIN PANEL (REAL `isAdmin` ENFORCED, REAL FIRESTORE DATA)
  // ============================================================================
  if (mode === 'security_admin') {
    if (!isAdmin) {
      return (
        <div className="bg-white rounded-2xl border border-red-200 shadow-lg p-6 text-center space-y-2.5">
          <Lock className="w-8 h-8 text-red-600 mx-auto" />
          <h2 className="text-sm font-black text-red-900">
            Acesso Restrito à Equipa de Segurança Autorizada MOZFÁCIL
          </h2>
          <p className="text-xs text-red-700">
            Apenas administradores autenticados têm permissão para consultar o painel operacional.
          </p>
        </div>
      );
    }

    const activeAdminTrips = adminTrips.filter(
      (t) => t.state !== 'Viagem concluída' && t.state !== 'Viagem cancelada'
    );
    const activeSosCount = adminSosIncidents.filter((s) => s.status === 'active').length;
    const approvedDriversCount = driverProjections.filter(
      (d) => d.verification.overallTier === 'verified_full'
    ).length;

    return (
      <div className="relative w-full max-w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-4 sm:p-5 space-y-4 text-slate-800">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar Painel de Segurança"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 pr-10">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#092452] text-[#FB923C] flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-[#092452] uppercase">
                Painel Administrativo de Segurança · MOZFÁCIL
              </h2>
              <p className="text-[11px] text-slate-500">
                Monitorização persistente em tempo real (dados reais do Firestore)
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-extrabold">
            ✓ Administrador Autenticado
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500">Viagens Activas</span>
            <p className="text-lg font-black text-[#092452] tabular-nums">
              {activeAdminTrips.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-red-50/70 border border-red-200">
            <span className="text-[11px] font-bold text-red-700">Alertas SOS Activos</span>
            <p className="text-lg font-black text-red-700 tabular-nums">{activeSosCount}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500">Total Viagens Registadas</span>
            <p className="text-lg font-black text-[#092452] tabular-nums">
              {adminTrips.length}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <span className="text-[11px] font-bold text-slate-500">Motociclistas Verificados</span>
            <p className="text-lg font-black text-emerald-700 tabular-nums">
              {approvedDriversCount} / {driverProjections.length}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-black text-[#092452] uppercase">
            1. Viagens Monitorizadas ({adminTrips.length})
          </h3>
          {adminTrips.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-50 border border-slate-200">
              Nenhuma viagem registada até ao momento.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {adminTrips.slice(0, 15).map((t) => {
                const gpsEval = evaluateMotoSeguroGpsState(t);
                return (
                  <div
                    key={t.id}
                    className="p-3 bg-white flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-black text-[#092452]">
                        {t.tripCode} · {formatMotoSeguroTripStateForUser(t.state)}
                      </p>
                      <p className="text-slate-600">
                        Motociclista: <strong>{t.driverName}</strong> ({t.driverPlateNumber}) ·
                        Passageiro: <strong>{t.passengerName}</strong> ({t.passengerMfCode})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {t.origin} → {t.destination} · GPS: {gpsEval.statusLabel}
                      </p>
                    </div>
                    {t.state !== 'Viagem concluída' && t.state !== 'Viagem cancelada' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await completeTripInDb({
                            tripId: t.id,
                            mode: 'alternative_controlled_closure',
                            actorUid: currentUserId,
                            actorRole: 'ADMIN',
                            alternativeClosureReason:
                              'Encerramento administrativo controlado após análise de segurança.',
                          });
                        }}
                        className="h-8 px-3 rounded-lg bg-[#092452] text-white font-bold text-[11px] cursor-pointer"
                      >
                        Encerramento Controlado
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <h3 className="text-xs font-black text-red-900 uppercase">
            2. Ocorrências SOS ({adminSosIncidents.length})
          </h3>
          {adminSosIncidents.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-xl bg-slate-50 border border-slate-200">
              Nenhuma ocorrência SOS registada.
            </p>
          ) : (
            <div className="divide-y divide-red-100 border border-red-200 rounded-xl overflow-hidden">
              {adminSosIncidents.slice(0, 15).map((inc) => (
                <div key={inc.id} className="p-3 bg-red-50/40 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-red-900">
                      {inc.tripCode} · Accionado por {inc.triggeredByRole} ({inc.status})
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {new Date(inc.createdAtMs).toLocaleString('pt-MZ')}
                    </span>
                  </div>
                  <p className="text-slate-700">{inc.reason}</p>
                  {inc.lastKnownCoords && (
                    <a
                      href={buildMapsUrl(inc.lastKnownCoords.lat, inc.lastKnownCoords.lng)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#092452] underline"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>
                        Última coordenada real ({inc.lastKnownCoords.lat.toFixed(5)},{' '}
                        {inc.lastKnownCoords.lng.toFixed(5)})
                      </span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // 5. MODE: OPERATIONAL PROTECTED TRIP CONSOLE (`MotoSeguroTrip` INTEGRATED)
  // ============================================================================
  if (!currentUserId || !isRegisteredUser) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 text-center space-y-3">
        <ShieldCheck className="w-8 h-8 text-[#EA580C] mx-auto" />
        <h2 className="text-sm sm:text-base font-black text-[#092452]">
          Viagem Protegida · Identidade Digital MF Obrigatória
        </h2>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Para iniciar ou acompanhar a sua Viagem Protegida com PIN, GPS real e link familiar
          seguro, entre na sua conta e conclua o Cadastro Geral MF.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {!currentUserId && onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="h-9 px-4 rounded-full bg-[#092452] text-white font-extrabold text-xs cursor-pointer"
            >
              Entrar / Autenticar
            </button>
          )}
          {onNavigateUtenteRegistration && (
            <button
              type="button"
              onClick={onNavigateUtenteRegistration}
              className="h-9 px-4 rounded-full bg-[#EA580C] text-white font-extrabold text-xs cursor-pointer"
            >
              Concluir Cadastro Geral MF
            </button>
          )}
        </div>
      </div>
    );
  }

  const handleCreateTripFromConsole = async (e: React.FormEvent) => {
    e.preventDefault();
    setTripError(null);
    setTripNotice(null);
    if (!ownDriverProjection) {
      setTripError(
        'Apenas motociclistas com perfil activo e documentos submetidos podem registar uma viagem pelo Código MF do passageiro.'
      );
      return;
    }
    setIsBusy(true);
    try {
      const lookup = await lookupPassengerByMfCodeForDriver(passengerMfInput);
      if (!lookup.found || !lookup.passenger) {
        setTripError(lookup.errorMessage || 'Passageiro não encontrado pelo Código MF.');
        return;
      }
      const res = await createMotoSeguroTripInDb({
        driver: ownDriverProjection,
        passenger: lookup.passenger,
        origin: tripOriginInput,
        destination: tripDestinationInput,
        scheduledDepartureTime: tripTimeInput || 'Imediata',
        existingActiveTrips: trips,
      });
      if (!res.ok || !res.trip) {
        setTripError(res.errorMessage || 'Não foi possível criar a viagem.');
        return;
      }
      setPassengerMfInput('');
      setTripDestinationInput('');
      setTripNotice(
        `Viagem ${res.trip.tripCode} registada! O passageiro deve confirmar os dados e fornecer o PIN de 4 dígitos.`
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmServerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsBusy(true);
    try {
      const res = await confirmTripPinAndAwardRoundTx({
        tripId: activeTrip.id,
        actorDriverUserId: currentUserId,
        enteredPin,
      });
      if (!res.ok) {
        setTripError(res.message);
        return;
      }
      setEnteredPin('');
      setTripNotice(res.message);
    } finally {
      setIsBusy(false);
    }
  };

  const handleStartTripWithRealGps = async () => {
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsBusy(true);

    const finalizeStart = async (initialReading: MotoSeguroGpsReading | null, gpsEnabled: boolean) => {
      const res = await startMotoSeguroTripInDb({
        tripId: activeTrip.id,
        actorDriverUserId: currentUserId,
        driverVisualConfirmed,
        helmetConfirmed,
        initialCoords: initialReading,
        gpsEnabled,
      });
      if (!res.ok) {
        setTripError(res.message);
      } else {
        setTripNotice(res.message);
      }
      setIsBusy(false);
    };

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      await finalizeStart(null, false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const reading: MotoSeguroGpsReading = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
          source: 'MOTOCICLISTA_GPS',
          batteryLevelPct: batteryStatus.available ? batteryStatus.levelPct : null,
          recordedAtMs: Date.now(),
          recordedAtIso: new Date().toISOString(),
        };
        void finalizeStart(reading, true);
      },
      () => {
        void finalizeStart(null, false);
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleTriggerSos = async () => {
    if (!activeTrip) return;
    setTripError(null);
    setTripNotice(null);
    setIsBusy(true);
    try {
      const role = isDriverOnActiveTrip ? 'MOTOCICLISTA' : 'PASSAGEIRO';
      const res = await triggerSosInDb({
        tripId: activeTrip.id,
        actorUid: currentUserId,
        actorRole: role,
        reason: sosReasonInput.trim() || `Pedido de socorro SOS pelo ${role.toLowerCase()}.`,
      });
      setOfflineSosPendingCount(getQueuedOfflineSosCount());
      if (!res.ok) {
        if (res.queuedOffline) {
          setTripNotice(res.message);
        } else {
          setTripError(res.message);
        }
        return;
      }
      setSosReasonInput('');
      setTripNotice(res.message);
    } finally {
      setIsBusy(false);
    }
  };

  const gpsEval = activeTrip ? evaluateMotoSeguroGpsState(activeTrip) : null;
  const activeTripSos = activeTrip
    ? sosIncidents.find((s) => s.tripId === activeTrip.id && s.status === 'active') || null
    : null;
  const linkMeta = activeTrip?.familyTrackingLink;

  return (
    <div className="w-full max-w-full space-y-3 text-slate-800">
      {/* BARRA DE ESTADO REAL (REDE, BATERIA REAL, FILA SOS OFFLINE) */}
      <div className="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-extrabold text-[11px] ${
              isNetworkOnline
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-red-100 text-red-800'
            }`}
          >
            {isNetworkOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span>{isNetworkOnline ? 'Ligação Online' : 'Sem Internet (Offline)'}</span>
          </span>

          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">
            <Battery className="w-3.5 h-3.5 text-[#092452]" />
            <span>
              {batteryStatus.available && batteryStatus.levelPct !== null
                ? `Bateria: ${batteryStatus.levelPct}%${batteryStatus.charging ? ' (A carregar)' : ''}`
                : 'Bateria: Indisponível neste dispositivo'}
            </span>
          </span>
        </div>

        {offlineSosPendingCount > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[11px]">
            {offlineSosPendingCount} SOS por transmitir (aguarda rede)
          </span>
        )}
      </div>

      {tripError && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center justify-between gap-2">
          <span>{tripError}</span>
          <button type="button" onClick={() => setTripError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {tripNotice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2">
          <span>{tripNotice}</span>
          <button type="button" onClick={() => setTripNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SECÇÃO 1: CRIAR VIAGEM REAL (SE FOR MOTORISTA SEM VIAGEM ACTIVA) OU VER VIAGEM ACTIVA */}
      {!activeTrip ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#EA580C]" />
            <h3 className="text-sm font-black text-[#092452] uppercase">
              Nenhuma Viagem Protegida Activa
            </h3>
          </div>

          {ownDriverProjection ? (
            <form onSubmit={handleCreateTripFromConsole} className="space-y-2.5">
              <p className="text-xs text-slate-600">
                Registe uma viagem real utilizando o <strong>Código MF do passageiro</strong>.
                Estado do seu perfil:{' '}
                <strong>
                  {formatDriverOverallTierForUser(ownDriverProjection.verification.overallTier)}
                </strong>
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <input
                  type="text"
                  required
                  value={passengerMfInput}
                  onChange={(e) => setPassengerMfInput(e.target.value)}
                  placeholder="Código MF do Passageiro (ex.: MF-104)"
                  className="h-9 px-3 rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  value={tripTimeInput}
                  onChange={(e) => setTripTimeInput(e.target.value)}
                  placeholder="Hora (ex.: Imediata ou 14:30)"
                  className="h-9 px-3 rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  required
                  value={tripOriginInput}
                  onChange={(e) => setTripOriginInput(e.target.value)}
                  placeholder="Local de partida"
                  className="h-9 px-3 rounded-lg border border-slate-300"
                />
                <input
                  type="text"
                  required
                  value={tripDestinationInput}
                  onChange={(e) => setTripDestinationInput(e.target.value)}
                  placeholder="Destino da viagem"
                  className="h-9 px-3 rounded-lg border border-slate-300"
                />
              </div>
              <button
                type="submit"
                disabled={isBusy}
                className="h-9 px-4 rounded-full bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
              >
                {isBusy ? 'A registar...' : 'Registar Viagem Protegida'}
              </button>
            </form>
          ) : (
            <div className="text-xs text-slate-600 space-y-2">
              <p>
                Para iniciar uma Viagem Protegida como passageiro, forneça o seu Código MF (
                <strong>{userMfCode || 'MF'}</strong>) ao motociclista seleccionado no
                directório (<strong>{selectedProvider.fullName}</strong>).
              </p>
              {selectedProvider.phone && (
                <a
                  href={`tel:${selectedProvider.phone}`}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#092452] text-white font-extrabold text-[11px]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Contactar {selectedProvider.fullName}</span>
                </a>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* CARTÃO PRINCIPAL DA VIAGEM PERSISTENTE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div>
                <p className="text-[11px] font-bold text-slate-500 uppercase">
                  Viagem {activeTrip.tripCode}
                </p>
                <h3 className="text-base font-black text-[#092452]">
                  {formatMotoSeguroTripStateForUser(activeTrip.state)}
                </h3>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-900 text-[11px] font-extrabold">
                {isDriverOnActiveTrip ? 'Papel: Motociclista' : 'Papel: Passageiro'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-black text-[#092452] text-[11px] uppercase">Motociclista</p>
                <p className="font-bold text-slate-900">
                  {activeTrip.driverName} ({activeTrip.driverMfCode})
                </p>
                <p className="text-slate-600">
                  {activeTrip.driverVehicleType} · {activeTrip.driverVehicleBrand} · Matrícula:{' '}
                  <strong className="font-mono text-[#EA580C]">
                    {activeTrip.driverPlateNumber}
                  </strong>
                </p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                <p className="font-black text-[#092452] text-[11px] uppercase">
                  Passageiro &amp; Trajecto
                </p>
                <p className="font-bold text-slate-900">
                  {activeTrip.passengerName} ({activeTrip.passengerMfCode})
                </p>
                <p className="text-slate-600">
                  {activeTrip.origin} → {activeTrip.destination}
                </p>
              </div>
            </div>

            {/* CONFIRMAÇÃO DO PIN NO SERVIDOR E INÍCIO EFECTIVO */}
            {activeTrip.state === 'Aguardando PIN' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-amber-900 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#EA580C]" />
                    <span>Confirmação por PIN de 4 Dígitos (Validado no Servidor)</span>
                  </span>
                  <span className="text-[11px] font-bold text-amber-800">
                    SMS PIN: {formatPinSmsStatusForUser(activeTrip.pinSmsStatus)}
                  </span>
                </div>

                {isPassengerOnActiveTrip && (
                  <div className="space-y-2">
                    {passengerVisiblePin ? (
                      <div className="p-2.5 rounded-lg bg-white border border-amber-300 flex items-center justify-between">
                        <span className="font-bold text-slate-700">
                          O seu PIN confidencial de embarque:
                        </span>
                        <span className="text-lg font-black font-mono tracking-widest text-[#092452]">
                          {passengerVisiblePin}
                        </span>
                      </div>
                    ) : (
                      <p className="text-slate-600">
                        Aguardando leitura do seu PIN de embarque. Partilhe-o apenas presencialmente
                        com o motociclista.
                      </p>
                    )}

                    <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                      <input
                        type="checkbox"
                        checked={activeTrip.passengerVisualConfirmed}
                        onChange={(e) => {
                          void confirmPassengerVisualIdentityInDb({
                            tripId: activeTrip.id,
                            passengerUid: currentUserId,
                            confirmed: e.target.checked,
                          });
                        }}
                        className="w-4 h-4 accent-[#EA580C]"
                      />
                      <span>Confirmo visualmente o motociclista, capacete e matrícula.</span>
                    </label>
                  </div>
                )}

                {isDriverOnActiveTrip && (
                  <form onSubmit={handleConfirmServerPin} className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={enteredPin}
                      onChange={(e) => setEnteredPin(e.target.value.replace(/\D+/g, '').slice(0, 4))}
                      placeholder="PIN (4 dígitos)"
                      className="h-9 w-36 px-3 rounded-lg border border-slate-300 bg-white font-mono text-sm font-black text-center"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || enteredPin.length !== 4}
                      className="h-9 px-4 rounded-lg bg-[#092452] hover:bg-[#123A7A] text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {isBusy ? 'A validar no servidor...' : 'Confirmar PIN no Servidor'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeTrip.state === 'Aguardando confirmação de segurança' && isDriverOnActiveTrip && (
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 space-y-2 text-xs">
                <p className="font-black text-[#092452]">
                  PIN confirmado! Valide segurança &amp; capacete para iniciar a viagem e GPS:
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={driverVisualConfirmed}
                    onChange={(e) => setDriverVisualConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-[#EA580C]"
                  />
                  <span>Confirmo a presença do passageiro correcto no ponto de partida.</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={helmetConfirmed}
                    onChange={(e) => setHelmetConfirmed(e.target.checked)}
                    className="w-4 h-4 accent-[#EA580C]"
                  />
                  <span>Capacete de protecção verificado e colocado.</span>
                </label>
                <button
                  type="button"
                  disabled={isBusy || !driverVisualConfirmed || !helmetConfirmed}
                  onClick={() => void handleStartTripWithRealGps()}
                  className="h-9 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer disabled:opacity-50"
                >
                  Iniciar Viagem com GPS Real
                </button>
              </div>
            )}
          </div>

          {/* TELEMETRIA GPS REAL E GPS DE APOIO CONSENTIDO */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-[#092452] uppercase flex items-center gap-1.5">
                <Radio className="w-4 h-4 text-[#EA580C]" />
                <span>Localização GPS Real ({gpsEval?.statusLabel || 'Inactiva'})</span>
              </span>
              {activeTrip.lastGpsCoords && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                    describeAccuracyBadge(activeTrip.lastGpsCoords.accuracyMeters).toneClass
                  }`}
                >
                  {describeAccuracyBadge(activeTrip.lastGpsCoords.accuracyMeters).label}
                </span>
              )}
            </div>

            {(localGpsWatchFeedback || gpsEval?.warningMessage) && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                {localGpsWatchFeedback || gpsEval?.warningMessage}
              </div>
            )}

            {activeTrip.lastGpsCoords ? (
              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="space-y-0.5">
                  <p className="font-bold text-slate-800">
                    Origem:{' '}
                    {activeTrip.lastGpsCoords.source === 'PASSAGEIRO_APOIO'
                      ? 'GPS de Apoio do Passageiro'
                      : 'GPS do Motociclista'}
                  </p>
                  <p className="text-slate-600 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    <span>
                      Última actualização real às{' '}
                      <strong>
                        {new Date(activeTrip.lastGpsCoords.recordedAtMs).toLocaleTimeString('pt-MZ')}
                      </strong>
                    </span>
                  </p>
                </div>
                <a
                  href={buildMapsUrl(activeTrip.lastGpsCoords.lat, activeTrip.lastGpsCoords.lng)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-8 px-3 rounded-lg bg-[#092452] text-white font-bold inline-flex items-center gap-1"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Abrir Mapa</span>
                </a>
              </div>
            ) : (
              <p className="text-slate-500">
                Nenhuma coordenada real registada ainda para esta viagem.
              </p>
            )}

            {isPassengerOnActiveTrip &&
              (activeTrip.state === 'Viagem iniciada' ||
                activeTrip.state === 'Ocorrência registada') && (
                <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="font-bold text-[#092452]">GPS de Apoio do Passageiro</p>
                    <p className="text-[11px] text-slate-600">
                      {passengerBackupAuthorized
                        ? 'Activo com o seu consentimento e permissão do dispositivo.'
                        : 'Opcional quando o GPS do motociclista falhar ou tiver bateria fraca.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTogglePassengerBackupGps(!passengerBackupAuthorized)}
                    className={`h-8 px-3 rounded-lg font-extrabold text-[11px] cursor-pointer ${
                      passengerBackupAuthorized
                        ? 'bg-red-100 text-red-800 hover:bg-red-200'
                        : 'bg-[#092452] text-white hover:bg-[#123A7A]'
                    }`}
                  >
                    {passengerBackupAuthorized
                      ? 'Desactivar Apoio GPS'
                      : 'Autorizar GPS de Apoio'}
                  </button>
                </div>
              )}

            {/* ALERTAS DEDUPLICADOS DE BATERIA / DESVIO / GPS */}
            {Array.isArray(activeTrip.alerts) && activeTrip.alerts.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {activeTrip.alerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-2.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                      al.resolved
                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                        : 'bg-amber-50 border-amber-200 text-amber-950'
                    }`}
                  >
                    <div>
                      <p className="font-extrabold">
                        {al.title} {al.resolved ? '(Confirmado seguro)' : ''}
                      </p>
                      <p className="text-[11px]">{al.description}</p>
                    </div>
                    {al.requiresUserConfirmation && !al.resolved && (
                      <button
                        type="button"
                        onClick={() =>
                          void confirmTripRouteDeviationSafeInDb({
                            tripId: activeTrip.id,
                            alertId: al.id,
                            confirmedSafe: true,
                          })
                        }
                        className="h-7 px-2.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px] cursor-pointer"
                      >
                        Confirmar Desvio Seguro
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* LINK FAMILIAR REAL (SEM MOSTRAR O TOKEN NO PAINEL) + NOTIFICAÇÕES */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-black text-[#092452] uppercase flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#EA580C]" />
                <span>Link Familiar Seguro &amp; Rede de Confiança</span>
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full font-extrabold text-[11px] ${
                  linkMeta?.status === 'active'
                    ? 'bg-emerald-100 text-emerald-800'
                    : linkMeta?.status === 'revoked'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {linkMeta?.status === 'active'
                  ? `Link Activo (expira ${new Date(linkMeta.expiresAtMs).toLocaleTimeString('pt-MZ')})`
                  : linkMeta?.status === 'revoked'
                    ? 'Acesso Revogado'
                    : 'Sem link gerado'}
              </span>
            </div>

            <p className="text-[11px] text-slate-600">
              Por segurança, o código secreto do link nunca é exposto no ecrã. Gere e partilhe
              directamente apenas com o seu familiar de confiança.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isFamilyLinkBusy}
                onClick={() => void handleCopyFamilyLink()}
                className="h-8 px-3 rounded-lg bg-[#092452] hover:bg-[#123A7A] text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copiar link</span>
              </button>

              <button
                type="button"
                disabled={isFamilyLinkBusy}
                onClick={() => void handleShareFamilyLink()}
                className="h-8 px-3 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Partilhar link</span>
              </button>

              {linkMeta?.status === 'active' && (
                <button
                  type="button"
                  disabled={isFamilyLinkBusy}
                  onClick={() => void handleRevokeFamilyLink()}
                  className="h-8 px-3 rounded-lg bg-red-100 hover:bg-red-200 text-red-800 font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Link2Off className="w-3.5 h-3.5" />
                  <span>Revogar acesso</span>
                </button>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-bold text-slate-700">
                  SMS Contacto de Confiança:{' '}
                  <strong>
                    {formatDispatchStatusForUser(
                      (isDriverOnActiveTrip
                        ? activeTrip.driverSharingConsent.dispatchStatus
                        : activeTrip.passengerSharingConsent.dispatchStatus) || 'not_authorized'
                    )}
                  </strong>
                </p>
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={async () => {
                  const currentAuth = isDriverOnActiveTrip
                    ? activeTrip.driverSharingConsent.authorized
                    : activeTrip.passengerSharingConsent.authorized;
                  const res = await toggleSharingConsentAndNotifyOwnTrustedContact({
                    tripId: activeTrip.id,
                    actorUid: currentUserId,
                    actorRole: isDriverOnActiveTrip ? 'MOTOCICLISTA' : 'PASSAGEIRO',
                    authorized: !currentAuth,
                  });
                  setTripNotice(res.message);
                }}
                className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 font-bold text-[11px] cursor-pointer"
              >
                {(isDriverOnActiveTrip
                  ? activeTrip.driverSharingConsent.authorized
                  : activeTrip.passengerSharingConsent.authorized)
                  ? 'Revogar Notificação Automática'
                  : 'Autorizar & Notificar Familiar'}
              </button>
            </div>
          </div>

          {/* BOTÃO SOS REAL + CONCLUSÃO / CANCELAMENTO PERSISTENTE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm text-xs">
            <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-red-900 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                  <span>Emergência SOS Bilateral</span>
                </span>
              </div>
              <ul className="text-[11px] text-red-800 space-y-0.5 list-disc pl-4">
                {MOTO_SEGURO_EMERGENCY_INSTRUCTIONS.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>

              {activeTripSos ? (
                <div className="space-y-2 pt-1">
                  <p className="font-bold text-red-900">
                    SOS Activo registado às{' '}
                    {new Date(activeTripSos.createdAtMs).toLocaleTimeString('pt-MZ')}.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={cancelSosReasonInput}
                      onChange={(e) => setCancelSosReasonInput(e.target.value)}
                      placeholder="Motivo para cancelar SOS acidental..."
                      className="h-8 flex-1 min-w-[180px] px-2.5 rounded-lg border border-red-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await cancelSosAlertInDb({
                          tripId: activeTrip.id,
                          incidentId: activeTripSos.id,
                          actorUid: currentUserId,
                          actorRole: isDriverOnActiveTrip ? 'MOTOCICLISTA' : 'PASSAGEIRO',
                          cancelReason: cancelSosReasonInput,
                        });
                        if (!res.ok) setTripError(res.message);
                        else {
                          setCancelSosReasonInput('');
                          setTripNotice(res.message);
                        }
                      }}
                      className="h-8 px-3 rounded-lg bg-slate-800 text-white font-bold text-[11px] cursor-pointer"
                    >
                      Cancelar SOS Acidental
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={sosReasonInput}
                    onChange={(e) => setSosReasonInput(e.target.value)}
                    placeholder="Motivo opcional da emergência..."
                    className="h-9 flex-1 min-w-[180px] px-3 rounded-lg border border-red-300 bg-white text-xs"
                  />
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTriggerSos()}
                    className="h-9 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                  >
                    Accionar SOS
                  </button>
                </div>
              )}
            </div>

            {activeTrip.state !== 'Viagem concluída' &&
              activeTrip.state !== 'Viagem cancelada' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {isDriverOnActiveTrip &&
                      (activeTrip.state === 'Viagem iniciada' ||
                        activeTrip.state === 'Ocorrência registada') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            const res = await completeTripInDb({
                              tripId: activeTrip.id,
                              mode: 'driver_requests_completion',
                              actorUid: currentUserId,
                              actorRole: 'MOTOCICLISTA',
                              finalCoords: activeTrip.lastGpsCoords,
                            });
                            if (!res.ok) setTripError(res.message);
                            else setTripNotice(res.message);
                          }}
                          className="h-9 px-4 rounded-full bg-[#092452] text-white font-extrabold text-xs cursor-pointer"
                        >
                          Solicitar Conclusão (Motorista)
                        </button>
                      )}

                    {isPassengerOnActiveTrip &&
                      (activeTrip.state === 'Viagem iniciada' ||
                        activeTrip.state === 'Ocorrência registada') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={async () => {
                            const res = await completeTripInDb({
                              tripId: activeTrip.id,
                              mode: 'passenger_confirms',
                              actorUid: currentUserId,
                              actorRole: 'PASSAGEIRO',
                              finalCoords: activeTrip.lastGpsCoords,
                            });
                            if (!res.ok) setTripError(res.message);
                            else setTripNotice(res.message);
                          }}
                          className="h-9 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                          <span>Confirmar Chegada em Segurança</span>
                        </button>
                      )}
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={async () => {
                      const res = await cancelTripInDb({
                        tripId: activeTrip.id,
                        actorUid: currentUserId,
                        actorRole: isDriverOnActiveTrip ? 'MOTOCICLISTA' : 'PASSAGEIRO',
                        reason: 'Cancelamento solicitado pelo participante na consola.',
                      });
                      if (!res.ok) setTripError(res.message);
                      else setTripNotice(res.message);
                    }}
                    className="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-[11px] cursor-pointer"
                  >
                    Cancelar Viagem
                  </button>
                </div>
              )}
          </div>
        </>
      )}
    </div>
  );
};
