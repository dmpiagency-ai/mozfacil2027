import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  KeyRound,
  Navigation,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  UserCheck,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  DriverPublicProjection,
  MotoSeguroRoundEntry,
  MotoSeguroSosIncident,
  MotoSeguroStarRating,
  MotoSeguroTrip,
  PassengerSafeOperationalSummary,
} from '../../types/motoSeguroMf';
import {
  computeDriverAccountingSummary,
  evaluateMotoSeguroGpsState,
  formatDispatchStatusForUser,
  formatMotoSeguroTripStateForUser,
  formatPinSmsStatusForUser,
  MOTO_SEGURO_EMERGENCY_INSTRUCTIONS,
  MOTO_SEGURO_HELMET_CONFIRMATION_LABEL,
  MOTO_SEGURO_PRIVACY_DISCLOSURE,
  shouldRevealCounterpartRating,
} from '../../utils/motoSeguroMfLogic';
import type { MfPrivateIdentityDetails } from '../../types/mfIdentity';
import {
  buildSafetyWhatsAppUrl,
  copyToClipboard,
  getDriverAlertMessage,
  sendDriverAlert,
  tryNativeShare,
} from '../../services/motoSeguroMfService';
import {
  cancelSosAlertInDb,
  cancelTripInDb,
  completeTripInDb,
  confirmTripPinAndAwardRoundTx,
  createMotoSeguroTripInDb,
  linkLegacyProviderMfCodeInDb,
  loadPrivateIdentityDetails,
  lookupPassengerByMfCodeForDriver,
  pushTripGpsUpdateInDb,
  reportAbusiveStarRatingInDb,
  resendTripPinInDb,
  startMotoSeguroTripInDb,
  submitStarRatingInDb,
  toggleSharingConsentAndNotifyOwnTrustedContact,
  triggerSosInDb,
} from '../../services/motoSeguroMfService';
import { StylizedOrangeRIcon } from '../TxopelaProfileModal';

interface DriverWorkspacePanelProps {
  currentUserId: string;
  currentUserName: string;
  currentUserMfCode: string;
  currentUserSafetySharingAutoEnabled?: boolean;
  isRegisteredUser: boolean;
  driverProfiles: DriverPublicProjection[];
  allTrips: MotoSeguroTrip[];
  roundEntries: MotoSeguroRoundEntry[];
  allRatings: MotoSeguroStarRating[];
  sosIncidents: MotoSeguroSosIncident[];
  onNavigateUtenteRegistration?: () => void;
  onOpenCreditTopUp?: () => void;
  onRequireAuth?: () => void;
}

export const DriverWorkspacePanel: React.FC<DriverWorkspacePanelProps> = ({
  currentUserId,
  currentUserName,
  currentUserMfCode,
  currentUserSafetySharingAutoEnabled = false,
  isRegisteredUser,
  driverProfiles,
  allTrips,
  roundEntries,
  allRatings,
  sosIncidents,
  onNavigateUtenteRegistration,
  onOpenCreditTopUp,
  onRequireAuth,
}) => {
  const ownedDriver = useMemo(() => {
    if (!currentUserId) return driverProfiles[0] || null;
    const byOwner = driverProfiles.find(
      (d) =>
        d.ownerId === currentUserId ||
        (currentUserMfCode &&
          d.mfCode.toUpperCase() === currentUserMfCode.trim().toUpperCase())
    );
    return byOwner || driverProfiles[0] || null;
  }, [driverProfiles, currentUserId, currentUserMfCode]);

  const effectiveDriver: DriverPublicProjection | null = useMemo(() => {
    if (!ownedDriver) return null;
    return {
      ...ownedDriver,
      ownerId: ownedDriver.ownerId || currentUserId,
      mfCode:
        ownedDriver.mfCode ||
        (currentUserMfCode ? currentUserMfCode.trim().toUpperCase() : ''),
    };
  }, [ownedDriver, currentUserId, currentUserMfCode]);

  const driverTrips = useMemo(
    () =>
      allTrips.filter(
        (t) =>
          (currentUserId && t.driverUserId === currentUserId) ||
          (effectiveDriver && t.driverId === effectiveDriver.id)
      ),
    [allTrips, currentUserId, effectiveDriver]
  );

  const accounting = useMemo(() => {
    if (!effectiveDriver) {
      return {
        totalSolicitacoes: 0,
        totalConfirmadasPin: 0,
        totalIniciadas: 0,
        totalConcluidas: 0,
        totalCanceladas: 0,
        roundsConquistados: 0,
        mediaEstrelas: 0,
        numeroAvaliacoes: 0,
        percentagemConclusao: 0,
      };
    }
    return computeDriverAccountingSummary({
      driverProviderId: effectiveDriver.id,
      driverUserId: currentUserId,
      trips: driverTrips,
      roundEntries,
      ratings: allRatings,
    });
  }, [effectiveDriver, currentUserId, driverTrips, roundEntries, allRatings]);

  // 4-field REGISTAR NOVA VIAGEM state
  const [passengerMfInput, setPassengerMfInput] = useState('');
  const [lookedUpPassenger, setLookedUpPassenger] =
    useState<PassengerSafeOperationalSummary | null>(null);
  const [lookupPhotoFailed, setLookupPhotoFailed] = useState(false);
  const [activeTripPhotoFailed, setActiveTripPhotoFailed] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const lookupSeqRef = React.useRef(0);

  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [scheduledDepartureDate, setScheduledDepartureDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [scheduledDepartureTime, setScheduledDepartureTime] = useState('Imediata');
  const [tripCreateError, setTripCreateError] = useState<string | null>(null);
  const [needsCreditsPrompt, setNeedsCreditsPrompt] = useState(false);
  const [tripCreateSuccess, setTripCreateSuccess] = useState<string | null>(null);
  const [isCreatingTrip, setIsCreatingTrip] = useState(false);

  // Active Trip interaction state
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [pinInputs, setPinInputs] = useState<Record<string, string>>({});
  const [driverVisualChecks, setDriverVisualChecks] = useState<Record<string, boolean>>({});
  const [helmetChecks, setHelmetChecks] = useState<Record<string, boolean>>({});
  const [cancelReasonInputs, setCancelReasonInputs] = useState<Record<string, string>>({});
  const [sosReasonInputs, setSosReasonInputs] = useState<Record<string, string>>({});
  const [sosCancelReasonInputs, setSosCancelReasonInputs] = useState<Record<string, string>>({});
  const [ratingStarsMap, setRatingStarsMap] = useState<Record<string, number>>({});
  const [ratingCommentMap, setRatingCommentMap] = useState<Record<string, string>>({});
  const [reportReasonMap, setReportReasonMap] = useState<Record<string, string>>({});
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isLinkingMf, setIsLinkingMf] = useState(false);
  const [activeSubView, setActiveSubView] = useState<'operacao' | 'rounds' | 'historico'>(
    'operacao'
  );

  const [passengerPrivateDetails, setPassengerPrivateDetails] = useState<MfPrivateIdentityDetails | null>(null);
  const [loadingPassengerDetails, setLoadingPassengerDetails] = useState(false);

  const activeTrip = useMemo(() => {
    if (selectedTripId) {
      const exact = driverTrips.find((t) => t.id === selectedTripId);
      if (exact) return exact;
    }
    return (
      driverTrips.find(
        (t) => t.state !== 'Viagem concluída' && t.state !== 'Viagem cancelada'
      ) ||
      driverTrips[0] ||
      null
    );
  }, [driverTrips, selectedTripId]);

  // Never read another user's private identity details cross-user
  useEffect(() => {
    setPassengerPrivateDetails(null);
    setLoadingPassengerDetails(false);
  }, [activeTrip?.passengerUserId]);

  const handleDriverAlert = async (channel: 'whatsapp' | 'native' | 'clipboard' | 'sms', includePassengerPhone: boolean) => {
    if (!activeTrip || !currentUserId) return;
    const message = getDriverAlertMessage(activeTrip, passengerPrivateDetails, includePassengerPhone);
    let result: { ok: boolean; channel: string; message: string; error?: string } = { ok: false, channel: 'clipboard', message: '', error: 'Canal não suportado' };
    if (channel === 'whatsapp') {
      const phone = passengerPrivateDetails?.primaryPhoneE164 || '';
      if (phone) {
        const url = buildSafetyWhatsAppUrl(phone, message);
        window.open(url, '_blank');
        result = { ok: true, channel: 'whatsapp', message, error: '' };
      } else {
        result = { ok: false, channel: 'whatsapp', message, error: 'Telefone do passageiro não disponível' };
      }
    } else if (channel === 'native') {
      const shared = await tryNativeShare(message, 'Alerta do Motorista — MozFácil');
      result = { ok: shared, channel: 'native_share', message, error: shared ? '' : 'Partilha nativa não disponível' };
    } else if (channel === 'clipboard') {
      const copied = await copyToClipboard(message);
      result = { ok: copied, channel: 'clipboard', message, error: copied ? '' : 'Falha ao copiar' };
    } else if (channel === 'sms') {
      const smsResult = await sendDriverAlert({ tripId: activeTrip.id, actorUid: currentUserId, actorRole: 'MOTOCICLISTA', includePassengerPhone });
      result = { ok: smsResult.ok, channel: 'sms', message: smsResult.message, error: smsResult.error };
    }
    setActionFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.ok
        ? `Alerta do motorista enviado via ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : channel === 'native' ? 'Partilha Nativa' : 'Clipboard'}.`
        : `Falha ao enviar alerta: ${result.error}`,
    });
  };

  const handleLookupPassenger = async (rawCode?: string) => {
    const code = (rawCode ?? passengerMfInput).trim().toUpperCase();
    const seq = ++lookupSeqRef.current;
    setLookupError(null);
    setLookedUpPassenger(null);
    setLookupPhotoFailed(false);
    if (!code) {
      setIsLookingUp(false);
      return;
    }
    setIsLookingUp(true);
    try {
      const res = await lookupPassengerByMfCodeForDriver(code);
      if (seq !== lookupSeqRef.current) return;
      if (!res.found || !res.passenger) {
        setLookupError(
          res.errorMessage ||
            'Código MF não encontrado ou não autorizado. Solicite ao passageiro um código válido.'
        );
      } else {
        setLookedUpPassenger(res.passenger);
      }
    } finally {
      if (seq === lookupSeqRef.current) {
        setIsLookingUp(false);
      }
    }
  };

  // Auto-lookup passenger identity when driver types a complete sequential MF code (MF-1, MF-12, ...)
  useEffect(() => {
    const clean = passengerMfInput.trim().toUpperCase();
    if (!/^MF-[1-9][0-9]*$/.test(clean)) {
      return;
    }
    if (lookedUpPassenger?.mfCode === clean) {
      return;
    }
    let cancelled = false;
    let rafId = 0;
    const startedAt = performance.now();
    const waitThenLookup = (now: number) => {
      if (cancelled) return;
      if (now - startedAt >= 450) {
        void handleLookupPassenger(clean);
        return;
      }
      rafId = window.requestAnimationFrame(waitThenLookup);
    };
    rafId = window.requestAnimationFrame(waitThenLookup);
    return () => {
      cancelled = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passengerMfInput]);

  useEffect(() => {
    setActiveTripPhotoFailed(false);
  }, [activeTrip?.id, activeTrip?.passengerPhotoUrl]);

  const handleCreateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    setTripCreateError(null);
    setTripCreateSuccess(null);
    setNeedsCreditsPrompt(false);

    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth?.();
      return;
    }

    if (!effectiveDriver) {
      setTripCreateError('Registe ou associe primeiro o seu perfil de motociclista.');
      return;
    }

    setIsCreatingTrip(true);
    try {
      let passenger = lookedUpPassenger;
      if (!passenger || passenger.mfCode !== passengerMfInput.trim().toUpperCase()) {
        const res = await lookupPassengerByMfCodeForDriver(passengerMfInput);
        if (!res.found || !res.passenger) {
          setTripCreateError(
            res.errorMessage ||
              'Código MF não encontrado ou não autorizado. Solicite ao passageiro um código válido.'
          );
          setIsCreatingTrip(false);
          return;
        }
        passenger = res.passenger;
        setLookedUpPassenger(passenger);
      }

      const created = await createMotoSeguroTripInDb({
        driver: effectiveDriver,
        passenger,
        origin,
        destination,
        scheduledDepartureDate,
        scheduledDepartureTime,
        driverAutoShareEnabled: Boolean(currentUserSafetySharingAutoEnabled),
        existingActiveTrips: driverTrips,
        requiredCreditsPerTrip: 0,
      });

      if (!created.ok || !created.trip) {
        setTripCreateError(created.errorMessage || 'Não foi possível gerar a viagem.');
        setNeedsCreditsPrompt(Boolean(created.requiresCreditTopUp));
        return;
      }

      setSelectedTripId(created.trip.id);
      setTripCreateSuccess(
        `Viagem ${created.trip.tripCode} criada! AGUARDANDO CONFIRMAÇÃO DO PASSAGEIRO.`
      );
      setPassengerMfInput('');
      setLookedUpPassenger(null);
      setOrigin('');
      setDestination('');
    } catch (err) {
      setTripCreateError(
        err instanceof Error ? err.message : 'Erro ao registar a viagem.'
      );
    } finally {
      setIsCreatingTrip(false);
    }
  };

  const handleConfirmPin = async (trip: MotoSeguroTrip) => {
    setActionFeedback(null);
    const code = (pinInputs[trip.id] || '').trim();
    if (!/^\d{4}$/.test(code)) {
      setActionFeedback({
        type: 'error',
        text: 'Introduza o PIN de 4 dígitos comunicado pelo passageiro.',
      });
      return;
    }
    try {
      const res = await confirmTripPinAndAwardRoundTx({
        tripId: trip.id,
        actorDriverUserId: currentUserId,
        enteredPin: code,
      });
      setActionFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
      if (res.ok) {
        setPinInputs((prev) => ({ ...prev, [trip.id]: '' }));
      }
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erro na validação do PIN.',
      });
    }
  };

  const handleResendPin = async (trip: MotoSeguroTrip) => {
    setActionFeedback(null);
    try {
      const res = await resendTripPinInDb({
        tripId: trip.id,
        actorDriverUserId: currentUserId,
      });
      setActionFeedback({
        type: res.ok ? 'success' : 'error',
        text: res.message,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Falha ao reenviar PIN.',
      });
    }
  };

  const handleStartTrip = async (trip: MotoSeguroTrip) => {
    setActionFeedback(null);
    const driverVisualConfirmed = Boolean(
      driverVisualChecks[trip.id] ?? trip.driverVisualConfirmed
    );
    const helmetConfirmed = Boolean(helmetChecks[trip.id] ?? trip.helmetConfirmed);

    const finalizeStart = async (
      initialCoords: { lat: number; lng: number; accuracyMeters?: number; recordedAtMs: number; recordedAtIso: string } | null,
      gpsEnabled: boolean
    ) => {
      try {
        const res = await startMotoSeguroTripInDb({
          tripId: trip.id,
          actorDriverUserId: currentUserId,
          driverVisualConfirmed,
          helmetConfirmed,
          initialCoords,
          gpsEnabled,
        });
        setActionFeedback({
          type: res.ok ? 'success' : 'error',
          text: res.message,
        });
      } catch (err) {
        setActionFeedback({
          type: 'error',
          text: err instanceof Error ? err.message : 'Erro ao iniciar viagem.',
        });
      }
    };

    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const nowMs = Date.now();
          void finalizeStart(
            {
              lat: Number(pos.coords.latitude.toFixed(6)),
              lng: Number(pos.coords.longitude.toFixed(6)),
              accuracyMeters: Math.round(pos.coords.accuracy),
              recordedAtMs: nowMs,
              recordedAtIso: new Date(nowMs).toISOString(),
            },
            true
          );
        },
        () => {
          void finalizeStart(null, false);
        },
        { enableHighAccuracy: true, timeout: 4500 }
      );
    } else {
      await finalizeStart(null, false);
    }
  };

  const handleUpdateGps = (trip: MotoSeguroTrip) => {
    setActionFeedback(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setActionFeedback({
        type: 'error',
        text: 'GPS não disponível neste dispositivo. LOCALIZAÇÃO NÃO ACTUALIZADA.',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const res = await pushTripGpsUpdateInDb({
          tripId: trip.id,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracyMeters: pos.coords.accuracy,
        });
        setActionFeedback({
          type: res.ok ? 'success' : 'error',
          text: res.message,
        });
      },
      () => {
        setActionFeedback({
          type: 'error',
          text: 'Sinal GPS indisponível ou permissão negada. LOCALIZAÇÃO NÃO ACTUALIZADA.',
        });
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  if (!currentUserId || !isRegisteredUser || !currentUserMfCode) {
    return (
      <div className="bg-white rounded-3xl border-2 border-[#0A2F5A] p-5 shadow-md space-y-3 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#0A2F5A] text-white mx-auto flex items-center justify-center">
          <ShieldCheck className="w-6 h-6 text-[#FF6B00]" />
        </div>
        <h2 className="text-base sm:text-lg font-black text-[#0A2F5A]">
          Identidade Digital MF Obrigatória (Motociclista)
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Nenhum utilizador pode registar ou iniciar viagens sem possuir um{' '}
          <strong>Código MF válido e activo</strong> no Cadastro Geral do MOZFÁCIL.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {!currentUserId && onRequireAuth ? (
            <button
              type="button"
              onClick={onRequireAuth}
              className="h-10 px-5 rounded-full bg-[#0A2F5A] text-white font-extrabold text-xs cursor-pointer"
            >
              Entrar / Autenticar Conta
            </button>
          ) : null}
          {onNavigateUtenteRegistration && (
            <button
              type="button"
              onClick={onNavigateUtenteRegistration}
              className="h-10 px-5 rounded-full bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs cursor-pointer"
            >
              Concluir Cadastro Geral (Obter Código MF)
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 select-none">
      {/* Cabeçalho do Motociclista + Destaque ROUNDS MOZFÁCIL */}
      <div className="bg-gradient-to-br from-[#0A2F5A] via-[#0E3B6E] to-[#134685] rounded-3xl p-4 sm:p-5 text-white border border-[#FF6B00]/60 shadow-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-amber-300 font-black text-xs">
                {currentUserMfCode}
              </span>
              <span className="text-[11px] font-bold text-blue-100">
                Painel Operacional · Moto Seguro MF
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight mt-1 truncate">
              {currentUserName || effectiveDriver?.fullName || 'Motociclista MozFácil'}
            </h2>
            {effectiveDriver && (
              <p className="text-xs text-blue-100 truncate">
                {effectiveDriver.vehicleType} · {effectiveDriver.vehicleModel} · Matrícula{' '}
                <strong className="text-white font-mono">{effectiveDriver.plateNumber}</strong>
              </p>
            )}
          </div>

          {/* Indicador Destacado ROUNDS CONQUISTADOS com R estilizado exclusivo */}
          <div className="px-4 py-3 rounded-2xl bg-white text-[#0A2F5A] shadow-md border-2 border-[#FF6B00] flex items-center gap-3 shrink-0">
            <div className="w-11 h-11 rounded-xl bg-[#FFF3EA] border border-[#FF6B00]/30 flex items-center justify-center shrink-0">
              <StylizedOrangeRIcon className="w-7 h-7" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                ROUNDS CONQUISTADOS
              </p>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black text-[#FF6B00] tabular-nums leading-none">
                  {accounting.roundsConquistados}
                </span>
                <span className="text-[10px] font-bold text-slate-500">
                  (1 PIN = 1 R)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Estado de Validação de 4 Camadas & Associação MF */}
        {effectiveDriver && (
          <div className="rounded-2xl bg-white/10 border border-white/20 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-2 py-0.5 rounded-full font-extrabold text-[10.5px] ${
                  effectiveDriver.verification.overallTier === 'verified_full'
                    ? 'bg-emerald-500/25 text-emerald-100 border border-emerald-400/40'
                    : 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                }`}
              >
                {effectiveDriver.verification.tierLabel}
              </span>
              <span className="text-[11px] text-blue-100">
                BI: {effectiveDriver.verification.biStatus === 'approved' ? 'Validado' : 'Pendente'} · Carta:{' '}
                {effectiveDriver.verification.licenseStatus === 'approved' ? 'Validada' : 'Pendente'} · Veículo:{' '}
                {effectiveDriver.verification.vehicleStatus === 'approved' ? 'Validado' : 'Pendente'}
              </span>
            </div>
            {effectiveDriver.id &&
              effectiveDriver.mfCode !== currentUserMfCode &&
              currentUserMfCode && (
                <button
                  type="button"
                  disabled={isLinkingMf}
                  onClick={async () => {
                    setIsLinkingMf(true);
                    try {
                      await linkLegacyProviderMfCodeInDb({
                        providerId: effectiveDriver.id,
                        driverUserId: currentUserId,
                        mfCode: currentUserMfCode,
                      });
                      setActionFeedback({
                        type: 'success',
                        text: `Perfil profissional associado com segurança ao código ${currentUserMfCode}.`,
                      });
                    } finally {
                      setIsLinkingMf(false);
                    }
                  }}
                  className="h-7 px-3 rounded-lg bg-[#FF6B00] text-white font-extrabold text-[11px] cursor-pointer"
                >
                  {isLinkingMf ? 'A associar...' : `Associar ${currentUserMfCode}`}
                </button>
              )}
          </div>
        )}

        {/* MINHAS VIAGENS & DESEMPENHO */}
        <div>
          <p className="text-[11px] font-black uppercase tracking-wider text-amber-300 mb-2">
            MINHAS VIAGENS &amp; DESEMPENHO
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.totalSolicitacoes}</div>
              <div className="text-[10px] text-blue-100 font-bold">Solicitações registadas</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.totalConfirmadasPin}</div>
              <div className="text-[10px] text-blue-100 font-bold">Confirmadas por PIN</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.totalIniciadas}</div>
              <div className="text-[10px] text-blue-100 font-bold">Viagens iniciadas</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.totalConcluidas}</div>
              <div className="text-[10px] text-blue-100 font-bold">
                Concluídas ({accounting.percentagemConclusao}%)
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.totalCanceladas}</div>
              <div className="text-[10px] text-blue-100 font-bold">Canceladas</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="inline-flex items-center justify-center gap-1 text-base font-black text-[#FF6B00] tabular-nums">
                <StylizedOrangeRIcon className="w-4 h-4" />
                <span>{accounting.roundsConquistados}</span>
              </div>
              <div className="text-[10px] text-blue-100 font-bold">Rounds conquistados</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="inline-flex items-center justify-center gap-1 text-base font-black text-amber-300 tabular-nums">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span>
                  {accounting.numeroAvaliacoes > 0
                    ? accounting.mediaEstrelas.toFixed(1).replace('.', ',')
                    : '—'}
                </span>
              </div>
              <div className="text-[10px] text-blue-100 font-bold">Classificação média</div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/10 border border-white/15">
              <div className="text-base font-black tabular-nums">{accounting.numeroAvaliacoes}</div>
              <div className="text-[10px] text-blue-100 font-bold">Avaliações recebidas</div>
            </div>
          </div>
        </div>

        {/* Sub-navegação do Painel do Motociclista */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => setActiveSubView('operacao')}
            className={`h-8 px-3.5 rounded-full text-xs font-extrabold cursor-pointer ${
              activeSubView === 'operacao'
                ? 'bg-[#FF6B00] text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Nova Viagem &amp; Viagem Activa
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('rounds')}
            className={`h-8 px-3.5 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
              activeSubView === 'rounds'
                ? 'bg-[#FF6B00] text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <StylizedOrangeRIcon className="w-3.5 h-3.5" />
            <span>MEUS ROUNDS ({roundEntries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubView('historico')}
            className={`h-8 px-3.5 rounded-full text-xs font-extrabold cursor-pointer ${
              activeSubView === 'historico'
                ? 'bg-[#FF6B00] text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            Histórico ({driverTrips.length})
                       </button>
                       
                       {/* BOTÕES DE ALERTA DO MOTORISTA (QUANDO AUTORIZADO) */}
                       {activeTrip.driverSharingConsent.authorized && activeTrip.driverSharingConsent.dispatchStatus === 'sent' && (
                         <div className="space-y-2 pt-2 border-t border-slate-200">
                           <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Alertas de Segurança Rápidos</p>
                           
                           {/* ALERTA DO MOTORISTA */}
                           <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
                             <p className="text-[11px] font-extrabold text-[#0A2F5A] flex items-center gap-1.5">
                               <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                               Alerta do Motorista
                             </p>
                             <p className="text-[10px] text-slate-600">
                               Envia alerta com dados do passageiro (nome, telefone se autorizado), origem, destino, GPS e código da viagem ao seu Contacto de Confiança.
                             </p>
                             <label className="flex items-center gap-2 text-[11px] text-slate-700">
                               <input
                                 type="checkbox"
                                 id="driverAlertIncludePhone"
                                 defaultChecked={false}
                                 className="w-4 h-4 accent-[#FF6B00]"
                               />
                               Incluir telefone do passageiro (requer consentimento explícito)
                             </label>
                             <div className="flex flex-wrap gap-1.5">
                               <button type="button" onClick={() => handleDriverAlert('whatsapp', (document.getElementById('driverAlertIncludePhone') as HTMLInputElement)?.checked || false)} className="h-8 px-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Share2 className="w-3.5 h-3.5" />WhatsApp</button>
                               <button type="button" onClick={() => handleDriverAlert('native', (document.getElementById('driverAlertIncludePhone') as HTMLInputElement)?.checked || false)} className="h-8 px-3 rounded-lg bg-[#0A2F5A] hover:bg-[#134685] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Send className="w-3.5 h-3.5" />Partilhar</button>
                               <button type="button" onClick={() => handleDriverAlert('clipboard', (document.getElementById('driverAlertIncludePhone') as HTMLInputElement)?.checked || false)} className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Clipboard className="w-3.5 h-3.5" />Copiar</button>
                               <button type="button" onClick={() => handleDriverAlert('sms', (document.getElementById('driverAlertIncludePhone') as HTMLInputElement)?.checked || false)} className="h-8 px-3 rounded-lg bg-[#FF6B00] hover:bg-[#E05E00] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer" disabled={loadingPassengerDetails}>SMS</button>
                             </div>
                           </div>
                         </div>
                       )}
                     </div>
      </div>

      {actionFeedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-extrabold flex items-center gap-2 ${
            actionFeedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          {actionFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{actionFeedback.text}</span>
        </div>
      )}

      {activeSubView === 'rounds' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <StylizedOrangeRIcon className="w-5 h-5" />
              <div>
                <h3 className="text-sm sm:text-base font-black text-[#0A2F5A]">
                  MEUS ROUNDS · Histórico de Atribuições
                </h3>
                <p className="text-[11px] text-slate-500">
                  Cada viagem elegível confirmada por PIN atribui automaticamente 1 R.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#FFF3EA] border border-[#FF6B00]/30 text-[#FF6B00] font-black text-xs">
              Total: {accounting.roundsConquistados} R
            </span>
          </div>

          {roundEntries.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Ainda não existem Rounds registados. Confirme uma viagem com PIN do passageiro para conquistar o primeiro R.
            </p>
          ) : (
            <div className="space-y-2">
              {roundEntries.map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
                      <StylizedOrangeRIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="font-black text-[#0A2F5A]">
                        Viagem {r.tripCode} · Passageiro {r.passengerMfCode}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {r.reason} · Estado: <strong>{r.tripStateSnapshot}</strong>
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(r.awardedAtIso).toLocaleString('pt-PT')}
                        {r.authorizedByAdminName
                          ? ` · Ajuste autorizado por ${r.authorizedByAdminName}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full font-black text-xs ${
                      r.delta > 0
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {r.delta > 0 ? `+${r.delta} R` : `${r.delta} R`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeSubView === 'historico' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <h3 className="text-sm sm:text-base font-black text-[#0A2F5A]">
            Histórico de Viagens Registadas ({driverTrips.length})
          </h3>
          {driverTrips.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Nenhuma viagem registada até ao momento.
            </p>
          ) : (
            driverTrips.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSelectedTripId(t.id);
                  setActiveSubView('operacao');
                }}
                className="w-full text-left p-3 rounded-2xl border border-slate-200 hover:border-[#FF6B00] bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs cursor-pointer"
              >
                <div>
                  <p className="font-black text-[#0A2F5A]">
                    {t.tripCode} · {t.passengerName} ({t.passengerMfCode})
                  </p>
                  <p className="text-slate-600">
                    {t.origin} → {t.destination}
                    {t.scheduledDepartureDate ? ` · ${t.scheduledDepartureDate}` : ''}
                    {t.scheduledDepartureTime ? ` · ${t.scheduledDepartureTime}` : ''}
                  </p>
                  <p className="text-[10px] text-slate-400">
                    {new Date(t.createdAtIso).toLocaleString('pt-PT')}
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white border border-slate-300 font-extrabold text-[11px] text-[#0A2F5A]">
                  {t.state}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {activeSubView === 'operacao' && (
        <div className="space-y-4">
          {/* FORMULÁRIO SIMPLES: REGISTAR NOVA VIAGEM */}
          <form
            onSubmit={handleCreateTrip}
            className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-black text-[#0A2F5A]">
                REGISTAR NOVA VIAGEM
              </h3>
              <span className="text-[11px] font-bold text-slate-500">
                Identificação automática por MF
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-extrabold text-[#0A2F5A] mb-1">
                  Código MF do passageiro
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    value={passengerMfInput}
                    onChange={(e) => {
                      lookupSeqRef.current += 1;
                      setPassengerMfInput(e.target.value.toUpperCase());
                      setLookupError(null);
                      setLookedUpPassenger(null);
                      setLookupPhotoFailed(false);
                      setIsLookingUp(false);
                    }}
                    placeholder="Ex.: MF-12"
                    className="flex-1 min-h-[44px] px-3 rounded-xl border border-slate-300 font-mono font-bold text-xs uppercase text-[#0A2F5A] focus:outline-none focus:border-[#FF6B00]"
                  />
                  <button
                    type="button"
                    disabled={isLookingUp}
                    onClick={() => void handleLookupPassenger()}
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0A2F5A] text-white font-extrabold text-xs inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-60"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{isLookingUp ? 'A validar...' : 'Validar'}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#0A2F5A] mb-1">
                  Data prevista da partida
                </label>
                <input
                  type="date"
                  required
                  value={scheduledDepartureDate}
                  onChange={(e) => setScheduledDepartureDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#0A2F5A] mb-1">
                  Hora prevista da partida
                </label>
                <input
                  type="text"
                  required
                  value={scheduledDepartureTime}
                  onChange={(e) => setScheduledDepartureTime(e.target.value)}
                  placeholder="Ex.: 14:30 ou Imediata"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#0A2F5A] mb-1">
                  Local de partida
                </label>
                <input
                  type="text"
                  required
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Ex.: Matola / Paragem Central"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#0A2F5A] mb-1">
                  Destino
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Ex.: Baixa de Maputo"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>
            </div>

            {lookedUpPassenger && (() => {
              const initials = (lookedUpPassenger.displayName || 'MF')
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0]?.toUpperCase() || '')
                .join('') || 'MF';
              const accountStatusLabel =
                lookedUpPassenger.accountStatus === 'active'
                  ? 'Conta ativa'
                  : lookedUpPassenger.accountStatus === 'pending'
                    ? 'Conta pendente'
                    : 'Conta inativa';
              return (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-3 text-xs">
                  <div className="w-12 h-12 rounded-full overflow-hidden bg-[#0A2F5A] text-white border-2 border-emerald-300 flex items-center justify-center shrink-0 font-black text-sm">
                    {lookedUpPassenger.photoUrl && !lookupPhotoFailed ? (
                      <img
                        src={lookedUpPassenger.photoUrl}
                        alt={`Foto de ${lookedUpPassenger.displayName}`}
                        referrerPolicy="no-referrer"
                        onError={() => setLookupPhotoFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span aria-hidden="true">{initials}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="font-extrabold text-[#0A2F5A] text-sm truncate">
                        {lookedUpPassenger.displayName}
                      </p>
                      <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="font-mono font-extrabold text-[#0A2F5A]">
                        {lookedUpPassenger.mfCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-emerald-700">{accountStatusLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Identidade MF confirmada para viagem segura</span>
                    </p>
                  </div>
                </div>
              );
            })()}

            {(lookupError || tripCreateError) && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 space-y-2">
                <p>{lookupError || tripCreateError}</p>
                {needsCreditsPrompt && onOpenCreditTopUp && (
                  <button
                    type="button"
                    onClick={onOpenCreditTopUp}
                    className="h-8 px-3 rounded-lg bg-[#FF6B00] text-white font-extrabold text-xs cursor-pointer"
                  >
                    Adquirir Créditos no MOZFÁCIL
                  </button>
                )}
              </div>
            )}

            {tripCreateSuccess && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800">
                {tripCreateSuccess}
              </div>
            )}

            <button
              type="submit"
              disabled={isCreatingTrip}
              className="w-full h-11 rounded-full bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-black text-xs sm:text-sm shadow-md cursor-pointer disabled:opacity-60"
            >
              {isCreatingTrip ? 'A gerar viagem e PIN...' : 'GERAR VIAGEM'}
            </button>
          </form>

          {/* ÁREA DA VIAGEM ACTIVA DO MOTOCICLISTA */}
          {activeTrip && (() => {
            const gpsEval = evaluateMotoSeguroGpsState(activeTrip);
            const activeIncident = sosIncidents.find(
              (s) => s.tripId === activeTrip.id && s.status === 'active'
            );
            const tripRatings = allRatings.filter((r) => r.tripId === activeTrip.id);
            const driverSubmittedRating = tripRatings.find(
              (r) => r.raterRole === 'MOTOCICLISTA'
            );
            const revealCounterpart = shouldRevealCounterpartRating({
              trip: activeTrip,
              ratingsForTrip: tripRatings,
              viewerRole: 'MOTOCICLISTA',
            });

            return (
              <div className="bg-white rounded-3xl border-2 border-[#0A2F5A] p-4 shadow-md space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-full overflow-hidden bg-[#0A2F5A] text-white border border-slate-200 flex items-center justify-center shrink-0 font-black text-xs mt-0.5">
                      {activeTrip.passengerPhotoUrl && !activeTripPhotoFailed ? (
                        <img
                          src={activeTrip.passengerPhotoUrl}
                          alt={`Foto de ${activeTrip.passengerName}`}
                          referrerPolicy="no-referrer"
                          onError={() => setActiveTripPhotoFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span aria-hidden="true">
                          {(activeTrip.passengerName || 'MF')
                            .split(/\s+/)
                            .filter(Boolean)
                            .slice(0, 2)
                            .map((w) => w[0]?.toUpperCase() || '')
                            .join('') || 'MF'}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-lg bg-[#0A2F5A] text-white font-mono font-black text-xs">
                          {activeTrip.tripCode}
                        </span>
                        <span className="text-xs font-extrabold text-[#FF6B00]">
                          {formatMotoSeguroTripStateForUser(activeTrip.state)}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-black text-[#0A2F5A] mt-1 truncate">
                        Passageiro: {activeTrip.passengerName}{' '}
                        <span className="font-mono font-bold text-slate-600">
                          ({activeTrip.passengerMfCode})
                        </span>
                      </p>
                      <p className="text-xs text-slate-600">
                        {activeTrip.origin} → {activeTrip.destination} · Partida prevista:{' '}
                        <strong>
                          {activeTrip.scheduledDepartureDate
                            ? `${activeTrip.scheduledDepartureDate} · `
                            : ''}
                          {activeTrip.scheduledDepartureTime}
                        </strong>
                      </p>
                    </div>
                  </div>

                  {activeTrip.roundAwarded && (
                    <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-300 text-emerald-800 font-black text-xs inline-flex items-center gap-1">
                      <StylizedOrangeRIcon className="w-3.5 h-3.5" />
                      <span>
                        {activeTrip.roundReversed ? 'Round revertido' : '+1 R atribuído'}
                      </span>
                    </span>
                  )}
                </div>

                {/* ETAPA: AGUARDANDO PIN */}
                {activeTrip.state === 'Aguardando PIN' && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-black text-[#0A2F5A] flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-[#FF6B00]" />
                        <span>AGUARDANDO CONFIRMAÇÃO DO PASSAGEIRO.</span>
                      </p>
                      <span className="text-[10.5px] font-bold text-slate-600">
                        SMS: {formatPinSmsStatusForUser(activeTrip.pinSmsStatus)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-700 leading-snug">
                      O passageiro recebeu o PIN de segurança de 4 dígitos. Peça ao passageiro para o comunicar pessoalmente e introduza-o abaixo:
                    </p>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={pinInputs[activeTrip.id] || ''}
                        onChange={(e) =>
                          setPinInputs((prev) => ({
                            ...prev,
                            [activeTrip.id]: e.target.value.replace(/\D+/g, '').slice(0, 4),
                          }))
                        }
                        placeholder="PIN 4 díg."
                        className="w-28 h-10 px-3 rounded-xl border border-slate-300 bg-white text-center font-mono font-black text-base tracking-widest text-[#0A2F5A]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleConfirmPin(activeTrip)}
                        className="h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#123A7A] text-white font-extrabold text-xs cursor-pointer"
                      >
                        Confirmar PIN (+1 R)
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResendPin(activeTrip)}
                        className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-[#0A2F5A] font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Reenviar PIN</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* ETAPA: CONFIRMAÇÃO DE IDENTIDADE, CAPACETE & PARTILHA ANTES DE INICIAR */}
                {(activeTrip.state === 'PIN confirmado' ||
                  activeTrip.state === 'Aguardando confirmação de segurança') && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <p className="text-xs font-black text-[#0A2F5A]">
                      PIN CONFIRMADO — Verificações obrigatórias antes do início
                    </p>

                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          driverVisualChecks[activeTrip.id] ?? activeTrip.driverVisualConfirmed
                        }
                        onChange={(e) =>
                          setDriverVisualChecks((prev) => ({
                            ...prev,
                            [activeTrip.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 w-4 h-4 accent-[#FF6B00]"
                      />
                      <span>
                        Confirmo visualmente que o passageiro{' '}
                        <strong>
                          {activeTrip.passengerName} ({activeTrip.passengerMfCode})
                        </strong>{' '}
                        corresponde à identificação apresentada.
                      </span>
                    </label>

                    <label className="flex items-start gap-2 text-xs font-bold text-[#0A2F5A] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={helmetChecks[activeTrip.id] ?? activeTrip.helmetConfirmed}
                        onChange={(e) =>
                          setHelmetChecks((prev) => ({
                            ...prev,
                            [activeTrip.id]: e.target.checked,
                          }))
                        }
                        className="mt-0.5 w-4 h-4 accent-[#FF6B00]"
                      />
                      <span>{MOTO_SEGURO_HELMET_CONFIRMATION_LABEL}</span>
                    </label>

                    {/* Autorização Independente de Partilha (Motociclista) */}
                    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#0A2F5A]">
                          Partilha com o meu Contacto de Confiança
                        </span>
                        <span className="text-[11px] font-bold text-slate-500">
                          {activeTrip.driverSharingConsent.authorized
                            ? `Autorizada (${formatDispatchStatusForUser(activeTrip.driverSharingConsent.dispatchStatus)})`
                            : 'Não autorizada'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug">
                        {MOTO_SEGURO_PRIVACY_DISCLOSURE.sharedData}
                        {currentUserSafetySharingAutoEnabled
                          ? ' · Partilha automática activa no seu perfil MF.'
                          : ''}
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await toggleSharingConsentAndNotifyOwnTrustedContact({
                            tripId: activeTrip.id,
                            actorUid: currentUserId,
                            actorRole: 'MOTOCICLISTA',
                            authorized: !activeTrip.driverSharingConsent.authorized,
                          });
                          setActionFeedback({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className={`h-8 px-3 rounded-lg font-extrabold text-[11px] cursor-pointer ${
                          activeTrip.driverSharingConsent.authorized
                            ? 'bg-slate-100 text-slate-700 border border-slate-300'
                            : 'bg-[#0A2F5A] text-white'
                        }`}
                      >
                        {activeTrip.driverSharingConsent.authorized
                          ? 'Revogar Autorização'
                          : 'Autorizar Partilha de Segurança'}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleStartTrip(activeTrip)}
                      className="w-full h-11 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs sm:text-sm cursor-pointer"
                    >
                      Iniciar Viagem (VIAGEM INICIADA)
                    </button>
                  </div>
                )}

                {/* DURANTE A VIAGEM: GPS + SOS + CONCLUIR */}
                {(activeTrip.state === 'Viagem iniciada' ||
                  activeTrip.state === 'Ocorrência registada') && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        {gpsEval.isLiveAndFresh ? (
                          <Navigation className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <WifiOff className="w-4 h-4 text-red-600" />
                        )}
                        <div>
                          <p
                            className={`font-black ${
                              gpsEval.isLiveAndFresh ? 'text-emerald-800' : 'text-red-700'
                            }`}
                          >
                            {gpsEval.statusLabel}
                          </p>
                          {gpsEval.lastValidCoords && (
                            <p className="text-[11px] text-slate-500">
                              Última posição registada: {gpsEval.lastValidCoords.lat},{' '}
                              {gpsEval.lastValidCoords.lng} (
                              {new Date(gpsEval.lastValidCoords.recordedAtIso).toLocaleTimeString(
                                'pt-PT'
                              )}
                              )
                            </p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUpdateGps(activeTrip)}
                        className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-extrabold text-[11px] cursor-pointer"
                      >
                        Actualizar GPS
                      </button>
                    </div>

                    {/* Botão SOS e Gestão de Ocorrência */}
                    <div className="p-3 rounded-2xl bg-red-50/70 border border-red-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black text-red-800 flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4" />
                          <span>Botão de Emergência — SOS</span>
                        </span>
                      </div>
                      {!activeIncident ? (
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={sosReasonInputs[activeTrip.id] || ''}
                            onChange={(e) =>
                              setSosReasonInputs((prev) => ({
                                ...prev,
                                [activeTrip.id]: e.target.value,
                              }))
                            }
                            placeholder="Descrição breve da ocorrência (opcional)"
                            className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-red-200 bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await triggerSosInDb({
                                tripId: activeTrip.id,
                                actorUid: currentUserId,
                                actorRole: 'MOTOCICLISTA',
                                reason:
                                  sosReasonInputs[activeTrip.id] ||
                                  'Alerta SOS accionado pelo motociclista.',
                              });
                              setActionFeedback({
                                type: res.ok ? 'success' : 'error',
                                text: res.message,
                              });
                            }}
                            className="h-9 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black text-xs cursor-pointer"
                          >
                            ACCIONAR SOS
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2 text-xs">
                          <p className="font-bold text-red-900">
                            Ocorrência activa ({activeIncident.triggeredByRole}):{' '}
                            {activeIncident.reason}
                          </p>
                          <ul className="list-disc pl-4 text-[11px] text-red-800 space-y-0.5">
                            {MOTO_SEGURO_EMERGENCY_INSTRUCTIONS.map((inst) => (
                              <li key={inst}>{inst}</li>
                            ))}
                          </ul>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <input
                              type="text"
                              value={sosCancelReasonInputs[activeIncident.id] || ''}
                              onChange={(e) =>
                                setSosCancelReasonInputs((prev) => ({
                                  ...prev,
                                  [activeIncident.id]: e.target.value,
                                }))
                              }
                              placeholder="Justificação para cancelar alerta acidental"
                              className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const res = await cancelSosAlertInDb({
                                  tripId: activeTrip.id,
                                  incidentId: activeIncident.id,
                                  actorUid: currentUserId,
                                  actorRole: 'MOTOCICLISTA',
                                  cancelReason:
                                    sosCancelReasonInputs[activeIncident.id] || '',
                                });
                                setActionFeedback({
                                  type: res.ok ? 'success' : 'error',
                                  text: res.message,
                                });
                              }}
                              className="h-9 px-3 rounded-xl bg-slate-800 text-white font-bold text-xs cursor-pointer"
                            >
                              Cancelar Alerta Acidental
                            </button>
                          </div>
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={async () => {
                        const res = await completeTripInDb({
                          tripId: activeTrip.id,
                          mode: 'driver_requests_completion',
                          actorUid: currentUserId,
                          actorRole: 'MOTOCICLISTA',
                        });
                        setActionFeedback({
                          type: res.ok ? 'success' : 'error',
                          text: res.message,
                        });
                      }}
                      className="w-full h-11 rounded-full bg-[#0A2F5A] hover:bg-[#123A7A] text-white font-black text-xs sm:text-sm cursor-pointer"
                    >
                      CONCLUIR VIAGEM
                    </button>
                  </div>
                )}

                {/* CANCELAMENTO ANTES DA CONCLUSÃO */}
                {activeTrip.state !== 'Viagem concluída' &&
                  activeTrip.state !== 'Viagem cancelada' && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={cancelReasonInputs[activeTrip.id] || ''}
                        onChange={(e) =>
                          setCancelReasonInputs((prev) => ({
                            ...prev,
                            [activeTrip.id]: e.target.value,
                          }))
                        }
                        placeholder="Motivo de cancelamento (ex.: divergência ou desistência)"
                        className="flex-1 min-w-[200px] h-9 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await cancelTripInDb({
                            tripId: activeTrip.id,
                            actorUid: currentUserId,
                            actorRole: 'MOTOCICLISTA',
                            reason: cancelReasonInputs[activeTrip.id] || '',
                          });
                          setActionFeedback({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className="h-9 px-3 rounded-xl border border-red-300 text-red-700 hover:bg-red-50 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancelar Viagem</span>
                      </button>
                    </div>
                  )}

                {/* CONCLUSÃO E CLASSIFICAÇÃO BILATERAL POR ESTRELAS (MOTOCICLISTA -> PASSAGEIRO) */}
                {activeTrip.state === 'Viagem concluída' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#0A2F5A]">
                        {activeTrip.completionSubtype}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {activeTrip.completedAtIso
                          ? new Date(activeTrip.completedAtIso).toLocaleString('pt-PT')
                          : ''}
                      </span>
                    </div>

                    {!driverSubmittedRating ? (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                        <p className="text-xs font-black uppercase tracking-wide text-[#0A2F5A]">
                          AVALIE A SUA EXPERIÊNCIA
                        </p>
                        <p className="text-xs font-semibold text-slate-700">
                          Como classifica a experiência com o passageiro?
                        </p>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((starVal) => {
                            const selected = (ratingStarsMap[activeTrip.id] || 0) >= starVal;
                            return (
                              <button
                                key={starVal}
                                type="button"
                                aria-label={`${starVal} estrelas`}
                                onClick={() =>
                                  setRatingStarsMap((prev) => ({
                                    ...prev,
                                    [activeTrip.id]: starVal,
                                  }))
                                }
                                className="p-1 cursor-pointer"
                              >
                                <Star
                                  className={`w-6 h-6 ${
                                    selected
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'text-slate-300'
                                  }`}
                                />
                              </button>
                            );
                          })}
                        </div>
                        <textarea
                          rows={2}
                          value={ratingCommentMap[activeTrip.id] || ''}
                          onChange={(e) =>
                            setRatingCommentMap((prev) => ({
                              ...prev,
                              [activeTrip.id]: e.target.value,
                            }))
                          }
                          placeholder="Comentário facultativo (sujeito a moderação)..."
                          className="w-full p-2 rounded-xl border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const stars = ratingStarsMap[activeTrip.id] || 0;
                            const res = await submitStarRatingInDb({
                              trip: activeTrip,
                              raterUid: currentUserId,
                              raterRole: 'MOTOCICLISTA',
                              stars,
                              comment: ratingCommentMap[activeTrip.id],
                            });
                            setActionFeedback({
                              type: res.ok ? 'success' : 'error',
                              text: res.message,
                            });
                          }}
                          className="h-9 px-4 rounded-xl bg-[#FF6B00] text-white font-extrabold text-xs cursor-pointer"
                        >
                          Enviar Avaliação por Estrelas
                        </button>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1.5">
                        <p className="font-bold text-emerald-700">
                          ✓ Avaliação enviada: {driverSubmittedRating.stars} estrela(s).
                        </p>
                        {revealCounterpart.revealed && revealCounterpart.counterpartRating ? (
                          <div className="pt-1 border-t border-slate-100 space-y-1">
                            <p className="font-bold text-[#0A2F5A]">
                              Avaliação recebida do passageiro:{' '}
                              {revealCounterpart.counterpartRating.stars} estrela(s)
                            </p>
                            {revealCounterpart.counterpartRating.comment && (
                              <p className="text-slate-600">
                                “{revealCounterpart.counterpartRating.comment}”
                              </p>
                            )}
                            {revealCounterpart.counterpartRating.moderationStatus === 'clean' && (
                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={
                                    reportReasonMap[revealCounterpart.counterpartRating.id] || ''
                                  }
                                  onChange={(e) =>
                                    setReportReasonMap((prev) => ({
                                      ...prev,
                                      [revealCounterpart.counterpartRating!.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Motivo de denúncia de comentário abusivo"
                                  className="flex-1 h-8 px-2 rounded-lg border border-slate-300 text-[11px]"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await reportAbusiveStarRatingInDb({
                                      ratingId: revealCounterpart.counterpartRating!.id,
                                      reporterUid: currentUserId,
                                      reason:
                                        reportReasonMap[revealCounterpart.counterpartRating!.id] ||
                                        '',
                                    });
                                    setActionFeedback({
                                      type: res.ok ? 'success' : 'error',
                                      text: res.message,
                                    });
                                  }}
                                  className="h-8 px-2.5 rounded-lg border border-red-300 text-red-700 font-bold text-[11px] cursor-pointer"
                                >
                                  Denunciar
                                </button>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="text-slate-500">{revealCounterpart.reason}</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
