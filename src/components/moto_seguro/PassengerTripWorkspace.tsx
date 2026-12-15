import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clipboard,
  KeyRound,
  Navigation,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  MotoSeguroSosIncident,
  MotoSeguroStarRating,
  MotoSeguroTrip,
} from '../../types/motoSeguroMf';
import {
  evaluateMotoSeguroGpsState,
  formatDispatchStatusForUser,
  formatMotoSeguroTripStateForUser,
  formatPinSmsStatusForUser,
  MOTO_SEGURO_EMERGENCY_INSTRUCTIONS,
  MOTO_SEGURO_PRIVACY_DISCLOSURE,
  shouldRevealCounterpartRating,
} from '../../utils/motoSeguroMfLogic';
import type { MfPrivateIdentityDetails } from '../../types/mfIdentity';
import {
  buildSafetyWhatsAppUrl,
  copyToClipboard,
  getDriverShareAlertMessage,
  getPassengerAlertMessage,
  sendDriverShareAlert,
  sendPassengerAlert,
  tryNativeShare,
} from '../../services/motoSeguroMfService';
import {
  cancelSosAlertInDb,
  cancelTripInDb,
  completeTripInDb,
  confirmPassengerVisualIdentityInDb,
  loadPrivateIdentityDetails,
  reportAbusiveStarRatingInDb,
  submitStarRatingInDb,
  subscribePassengerPinForTrip,
  toggleSharingConsentAndNotifyOwnTrustedContact,
  triggerSosInDb,
} from '../../services/motoSeguroMfService';

interface PassengerTripWorkspaceProps {
  currentUserId: string;
  currentUserName: string;
  currentUserMfCode: string;
  currentUserSafetySharingAutoEnabled?: boolean;
  isRegisteredUser: boolean;
  allTrips: MotoSeguroTrip[];
  allRatings: MotoSeguroStarRating[];
  sosIncidents: MotoSeguroSosIncident[];
  onNavigateUtenteRegistration?: () => void;
  onRequireAuth?: () => void;
}

export const PassengerTripWorkspace: React.FC<PassengerTripWorkspaceProps> = ({
  currentUserId,
  currentUserName,
  currentUserMfCode,
  currentUserSafetySharingAutoEnabled = false,
  isRegisteredUser,
  allTrips,
  allRatings,
  sosIncidents,
  onNavigateUtenteRegistration,
  onRequireAuth,
}) => {
  const passengerTrips = useMemo(
    () => allTrips.filter((t) => currentUserId && t.passengerUserId === currentUserId),
    [allTrips, currentUserId]
  );

  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const activeTrip = useMemo(() => {
    if (selectedTripId) {
      const exact = passengerTrips.find((t) => t.id === selectedTripId);
      if (exact) return exact;
    }
    return (
      passengerTrips.find(
        (t) => t.state !== 'Viagem concluída' && t.state !== 'Viagem cancelada'
      ) ||
      passengerTrips[0] ||
      null
    );
  }, [passengerTrips, selectedTripId]);

  const [passengerPinCode, setPassengerPinCode] = useState<string | null>(null);
  const [alternativeClosureReason, setAlternativeClosureReason] = useState('');
  const [showAlternativeClosure, setShowAlternativeClosure] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [sosReason, setSosReason] = useState('');
  const [sosCancelReason, setSosCancelReason] = useState('');
  const [stars, setStars] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [reportReason, setReportReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const autoShareAttemptedRef = useRef<Set<string>>(new Set());

  const [driverPrivateDetails, setDriverPrivateDetails] = useState<MfPrivateIdentityDetails | null>(null);
  const [loadingDriverDetails, setLoadingDriverDetails] = useState(false);

  // Never read another user's private identity details cross-user; load only signed-in user's own private details
  useEffect(() => {
    if (currentUserId && activeTrip) {
      setLoadingDriverDetails(true);
      loadPrivateIdentityDetails(currentUserId)
        .then((details) => setDriverPrivateDetails(details))
        .catch(() => setDriverPrivateDetails(null))
        .finally(() => setLoadingDriverDetails(false));
    } else {
      setDriverPrivateDetails(null);
    }
  }, [currentUserId, activeTrip]);

  const handleShareDriver = async (channel: 'whatsapp' | 'native' | 'clipboard' | 'sms') => {
    if (!activeTrip || !currentUserId) return;
    const message = getDriverShareAlertMessage(activeTrip, driverPrivateDetails);
    let result: { ok: boolean; channel: string; message: string; error?: string } = { ok: false, channel: 'clipboard', message: '', error: 'Canal não suportado' };
    if (channel === 'whatsapp') {
      const phone = driverPrivateDetails?.primaryPhoneE164 || '';
      if (phone) {
        const url = buildSafetyWhatsAppUrl(phone, message);
        window.open(url, '_blank');
        result = { ok: true, channel: 'whatsapp', message, error: '' };
      } else {
        result = { ok: false, channel: 'whatsapp', message, error: 'Telefone do motorista não disponível' };
      }
    } else if (channel === 'native') {
      const shared = await tryNativeShare(message, 'Partilhar Motorista — MozFácil');
      result = { ok: shared, channel: 'native_share', message, error: shared ? '' : 'Partilha nativa não disponível' };
    } else if (channel === 'clipboard') {
      const copied = await copyToClipboard(message);
      result = { ok: copied, channel: 'clipboard', message, error: copied ? '' : 'Falha ao copiar' };
    } else if (channel === 'sms') {
      const smsResult = await sendDriverShareAlert({ tripId: activeTrip.id, actorUid: currentUserId, actorRole: 'PASSAGEIRO' });
      result = { ok: smsResult.ok, channel: 'sms', message: smsResult.message, error: smsResult.error };
    }
    setFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.ok
        ? `Motorista partilhado via ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : channel === 'native' ? 'Partilha Nativa' : 'Clipboard'}.`
        : `Falha ao partilhar motorista: ${result.error}`,
    });
  };

  const handlePassengerAlert = async (channel: 'whatsapp' | 'native' | 'clipboard' | 'sms') => {
    if (!activeTrip || !currentUserId) return;
    const message = getPassengerAlertMessage(activeTrip, driverPrivateDetails);
    let result: { ok: boolean; channel: string; message: string; error?: string } = { ok: false, channel: 'clipboard', message: '', error: 'Canal não suportado' };
    if (channel === 'whatsapp') {
      const phone = driverPrivateDetails?.primaryPhoneE164 || '';
      if (phone) {
        const url = buildSafetyWhatsAppUrl(phone, message);
        window.open(url, '_blank');
        result = { ok: true, channel: 'whatsapp', message, error: '' };
      } else {
        result = { ok: false, channel: 'whatsapp', message, error: 'Telefone do motorista não disponível' };
      }
    } else if (channel === 'native') {
      const shared = await tryNativeShare(message, 'Alerta do Passageiro — MozFácil');
      result = { ok: shared, channel: 'native_share', message, error: shared ? '' : 'Partilha nativa não disponível' };
    } else if (channel === 'clipboard') {
      const copied = await copyToClipboard(message);
      result = { ok: copied, channel: 'clipboard', message, error: copied ? '' : 'Falha ao copiar' };
    } else if (channel === 'sms') {
      const smsResult = await sendPassengerAlert({ tripId: activeTrip.id, actorUid: currentUserId, actorRole: 'PASSAGEIRO' });
      result = { ok: smsResult.ok, channel: 'sms', message: smsResult.message, error: smsResult.error };
    }
    setFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.ok
        ? `Alerta do passageiro enviado via ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : channel === 'native' ? 'Partilha Nativa' : 'Clipboard'}.`
        : `Falha ao enviar alerta: ${result.error}`,
    });
  };

  useEffect(() => {
    if (!activeTrip || !currentUserId || activeTrip.state !== 'Aguardando PIN') {
      setPassengerPinCode(null);
      return;
    }
    return subscribePassengerPinForTrip(activeTrip.id, currentUserId, setPassengerPinCode);
  }, [activeTrip, currentUserId]);

  useEffect(() => {
    if (!activeTrip || !currentUserId) return;
    if (
      activeTrip.state === 'Viagem concluída' ||
      activeTrip.state === 'Viagem cancelada'
    ) {
      return;
    }
    const passengerEnabledAutoShare = Boolean(
      currentUserSafetySharingAutoEnabled || activeTrip.passengerAutoShareEnabled
    );
    if (!passengerEnabledAutoShare) return;
    if (
      activeTrip.passengerSharingConsent.authorized ||
      activeTrip.passengerSharingConsent.dispatchStatus !== 'not_authorized'
    ) {
      return;
    }
    if (autoShareAttemptedRef.current.has(activeTrip.id)) return;
    autoShareAttemptedRef.current.add(activeTrip.id);

    void toggleSharingConsentAndNotifyOwnTrustedContact({
      tripId: activeTrip.id,
      actorUid: currentUserId,
      actorRole: 'PASSAGEIRO',
      authorized: true,
    });
  }, [activeTrip, currentUserId, currentUserSafetySharingAutoEnabled]);

  if (!currentUserId || !isRegisteredUser || !currentUserMfCode) {
    return (
      <div className="bg-white rounded-3xl border-2 border-[#0A2F5A] p-5 shadow-md space-y-3 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#0A2F5A] text-white mx-auto flex items-center justify-center">
          <ShieldCheck className="w-6 h-6 text-[#FF6B00]" />
        </div>
        <h2 className="text-base sm:text-lg font-black text-[#0A2F5A]">
          Identidade Digital MF Obrigatória (Passageiro)
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
          Para consultar o seu código MF, receber o PIN de segurança de 4 dígitos, autorizar a partilha com a sua Pessoa de Confiança e acompanhar a viagem, conclua primeiro o Cadastro Geral.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {!currentUserId && onRequireAuth && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="h-10 px-5 rounded-full bg-[#0A2F5A] text-white font-extrabold text-xs cursor-pointer"
            >
              Entrar / Autenticar
            </button>
          )}
          {onNavigateUtenteRegistration && (
            <button
              type="button"
              onClick={onNavigateUtenteRegistration}
              className="h-10 px-5 rounded-full bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs cursor-pointer"
            >
              Concluir Cadastro Geral (Código MF)
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 select-none">
      {/* Banner do Passageiro com o seu Código MF */}
      <div className="bg-gradient-to-r from-[#0A2F5A] to-[#134685] rounded-3xl p-4 text-white border border-[#FF6B00]/50 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold text-blue-100">
            Área do Passageiro · Moto Seguro MF
          </p>
          <h2 className="text-base sm:text-lg font-black">
            {currentUserName || 'Passageiro MozFácil'}
          </h2>
          <p className="text-[11px] text-blue-100 mt-0.5">
            Ao contactar o motociclista por chamada ou WhatsApp, indique o seu código MF, partida e destino.
          </p>
        </div>
        <div className="px-4 py-2 rounded-2xl bg-white text-[#0A2F5A] text-center border-2 border-[#FF6B00]">
          <p className="text-[10px] font-extrabold text-slate-500 uppercase">Seu Código MF</p>
          <p className="text-base font-black text-[#FF6B00] font-mono">{currentUserMfCode}</p>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-2xl border text-xs font-extrabold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {passengerTrips.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-5 text-center space-y-2 shadow-sm">
          <p className="text-sm font-black text-[#0A2F5A]">
            Ainda não tem viagens registadas no seu Código MF ({currentUserMfCode})
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            1. Escolha um motociclista no separador <strong>Motociclistas</strong> · 2. Contacte por chamada ou WhatsApp informando o seu código{' '}
            <strong>{currentUserMfCode}</strong> · 3. Assim que o motociclista gerar a viagem, o PIN e a protecção bilateral aparecem aqui em tempo real.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Seletor rápido de viagens do passageiro */}
          {passengerTrips.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {passengerTrips.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTripId(t.id)}
                  className={`h-8 px-3 rounded-full text-xs font-extrabold border cursor-pointer ${
                    activeTrip?.id === t.id
                      ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                      : 'bg-white text-[#0A2F5A] border-slate-300'
                  }`}
                >
                  {t.tripCode} ({t.state})
                </button>
              ))}
            </div>
          )}

          {activeTrip && (() => {
            const gpsEval = evaluateMotoSeguroGpsState(activeTrip);
            const activeIncident = sosIncidents.find(
              (s) => s.tripId === activeTrip.id && s.status === 'active'
            );
            const tripRatings = allRatings.filter((r) => r.tripId === activeTrip.id);
            const passengerSubmittedRating = tripRatings.find(
              (r) => r.raterRole === 'PASSAGEIRO'
            );
            const revealCounterpart = shouldRevealCounterpartRating({
              trip: activeTrip,
              ratingsForTrip: tripRatings,
              viewerRole: 'PASSAGEIRO',
            });

            return (
              <div className="bg-white rounded-3xl border-2 border-[#0A2F5A] p-4 shadow-md space-y-3.5">
                {/* Identidade Profissional do Motociclista & Viatura (Apenas Dados Operacionais Autorizados) */}
                <div className="flex flex-wrap items-center gap-3 pb-3 border-b border-slate-100">
                  <img
                    src={activeTrip.driverPhotoUrl}
                    alt={activeTrip.driverName}
                    onError={(e) => {
                      e.currentTarget.src = '/assets/aistudio/explore_mod6_txopela.jpg';
                    }}
                    className="w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-lg bg-[#0A2F5A] text-white font-mono font-black text-[11px]">
                        {activeTrip.tripCode}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-orange-50 border border-[#FF6B00]/30 text-[#FF6B00] font-extrabold text-[11px]">
                        {formatMotoSeguroTripStateForUser(activeTrip.state)}
                      </span>
                    </div>
                    <p className="text-sm font-black text-[#0A2F5A] truncate mt-1">
                      {activeTrip.driverName} · {activeTrip.driverMfCode}
                    </p>
                    <p className="text-xs text-slate-600 truncate">
                      {activeTrip.driverVehicleType} ({activeTrip.driverVehicleModel}) · Matrícula:{' '}
                      <strong className="font-mono text-[#0A2F5A]">
                        {activeTrip.driverPlateNumber}
                      </strong>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {activeTrip.origin} → {activeTrip.destination}
                      {activeTrip.scheduledDepartureDate
                        ? ` · ${activeTrip.scheduledDepartureDate}`
                        : ''}
                      {activeTrip.scheduledDepartureTime
                        ? ` · ${activeTrip.scheduledDepartureTime}`
                        : ''}
                    </p>
                  </div>
                  {activeTrip.driverVehiclePhotoUrl && (
                    <img
                      src={activeTrip.driverVehiclePhotoUrl}
                      alt={`Viatura ${activeTrip.driverPlateNumber}`}
                      onError={(e) => {
                        e.currentTarget.src = '/assets/aistudio/explore_mod6_txopela.jpg';
                      }}
                      className="w-16 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  )}
                </div>

                {/* PIN ÚNICO DE 4 DÍGITOS (Visível apenas para o passageiro autenticado) */}
                {activeTrip.state === 'Aguardando PIN' && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-[#0A2F5A] flex items-center gap-1.5">
                        <KeyRound className="w-4 h-4 text-[#FF6B00]" />
                        <span>O Seu PIN de Segurança (4 dígitos)</span>
                      </span>
                      <span className="text-[10.5px] font-bold text-slate-600">
                        SMS: {formatPinSmsStatusForUser(activeTrip.pinSmsStatus)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="px-4 py-2 rounded-xl bg-white border-2 border-[#0A2F5A] font-mono text-2xl font-black tracking-widest text-[#FF6B00]">
                        {passengerPinCode || '••••'}
                      </span>
                      <p className="text-[11px] text-slate-700 leading-snug">
                        Comunique este PIN pessoalmente ao motociclista apenas depois de confirmar a identidade e a matrícula acima. Não partilhe com terceiros.
                      </p>
                    </div>
                  </div>
                )}

                {/* CONFIRMAÇÃO DE IDENTIDADE DO MOTOCICLISTA & VEÍCULO */}
                {activeTrip.state !== 'Viagem concluída' &&
                  activeTrip.state !== 'Viagem cancelada' && (
                    <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-[#0A2F5A] font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeTrip.passengerVisualConfirmed}
                        onChange={async (e) => {
                          try {
                            await confirmPassengerVisualIdentityInDb({
                              tripId: activeTrip.id,
                              passengerUid: currentUserId,
                              confirmed: e.target.checked,
                            });
                            setFeedback({
                              type: 'success',
                              text: e.target.checked
                                ? 'Identidade do motociclista e matrícula confirmadas.'
                                : 'Confirmação visual removida.',
                            });
                          } catch (err) {
                            setFeedback({
                              type: 'error',
                              text:
                                err instanceof Error
                                  ? err.message
                                  : 'Não foi possível actualizar a confirmação visual.',
                            });
                          }
                        }}
                        className="mt-0.5 w-4 h-4 accent-[#FF6B00]"
                      />
                      <span>
                        Confirmo que o motociclista corresponde à fotografia apresentada, a motocicleta corresponde ao veículo registado e a matrícula é{' '}
                        <strong className="font-mono">{activeTrip.driverPlateNumber}</strong>.
                      </span>
                    </label>
                  )}

                {/* PARTILHA DE INFORMAÇÕES DE SEGURANÇA (INDEPENDENTE & REVOGÁVEL + PRIVACIDADE) */}
                {activeTrip.pinConfirmedAtIso &&
                  activeTrip.state !== 'Viagem cancelada' && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-[#0A2F5A]">
                          Partilha com o meu Contacto de Confiança
                          {(currentUserSafetySharingAutoEnabled ||
                            activeTrip.passengerAutoShareEnabled) && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px]">
                              Automática
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600">
                          {activeTrip.passengerSharingConsent.authorized
                            ? `Autorizada (${formatDispatchStatusForUser(activeTrip.passengerSharingConsent.dispatchStatus)})`
                            : 'Não autorizada'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 space-y-0.5 leading-snug">
                        <p>
                          <strong>Dados partilhados:</strong> {MOTO_SEGURO_PRIVACY_DISCLOSURE.sharedData}
                        </p>
                        <p>
                          <strong>Destinatário &amp; Finalidade:</strong>{' '}
                          {MOTO_SEGURO_PRIVACY_DISCLOSURE.recipients}{' '}
                          {MOTO_SEGURO_PRIVACY_DISCLOSURE.purpose}
                        </p>
                        <p>
                          <strong>Retenção &amp; Revogação:</strong>{' '}
                          {MOTO_SEGURO_PRIVACY_DISCLOSURE.retention}{' '}
                          {MOTO_SEGURO_PRIVACY_DISCLOSURE.revocation}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await toggleSharingConsentAndNotifyOwnTrustedContact({
                            tripId: activeTrip.id,
                            actorUid: currentUserId,
                            actorRole: 'PASSAGEIRO',
                            authorized: !activeTrip.passengerSharingConsent.authorized,
                          });
                          setFeedback({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className={`h-8 px-3.5 rounded-lg font-extrabold text-[11px] cursor-pointer ${
                          activeTrip.passengerSharingConsent.authorized
                            ? 'bg-white border border-slate-300 text-slate-700'
                            : 'bg-[#0A2F5A] text-white'
                        }`}
                      >
                        {activeTrip.passengerSharingConsent.authorized
                          ? 'Revogar Autorização'
                          : 'Autorizar Partilha de Segurança'}
                      </button>
                    </div>
                  )}

                {/* ACOMPANHAMENTO GPS ACTIVO (APENAS DURANTE VIAGEM INICIADA / OCORRÊNCIA) */}
                {gpsEval.visibleToAuthorized && (
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center gap-2">
                      {gpsEval.isLiveAndFresh ? (
                        <Navigation className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <WifiOff className="w-4 h-4 text-red-600" />
                      )}
                      <span
                        className={`font-black ${
                          gpsEval.isLiveAndFresh ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {gpsEval.statusLabel}
                      </span>
                    </div>
                    {gpsEval.warningMessage && (
                      <p className="text-[11px] text-amber-800">{gpsEval.warningMessage}</p>
                    )}
                    {gpsEval.lastValidCoords && (
                      <p className="text-[11px] text-slate-600">
                        Última coordenada: {gpsEval.lastValidCoords.lat},{' '}
                        {gpsEval.lastValidCoords.lng} (
                        {new Date(gpsEval.lastValidCoords.recordedAtIso).toLocaleTimeString(
                          'pt-PT'
                        )}
                        )
                      </p>
                    )}
                  </div>
                )}

                {/* SOS BILATERAL DO PASSAGEIRO */}
                {(activeTrip.state === 'Viagem iniciada' ||
                  activeTrip.state === 'Ocorrência registada' ||
                  activeTrip.state === 'Aguardando confirmação de segurança') && (
                  <div className="p-3 rounded-2xl bg-red-50/70 border border-red-200 space-y-2 text-xs">
                    <p className="font-black text-red-800 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      <span>Botão de Emergência — SOS (Passageiro)</span>
                    </p>
                    {!activeIncident ? (
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={sosReason}
                          onChange={(e) => setSosReason(e.target.value)}
                          placeholder="Motivo da emergência (opcional)"
                          className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-red-200 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await triggerSosInDb({
                              tripId: activeTrip.id,
                              actorUid: currentUserId,
                              actorRole: 'PASSAGEIRO',
                              reason:
                                sosReason || 'Alerta SOS accionado pelo passageiro.',
                            });
                            setFeedback({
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
                      <div className="space-y-2">
                        <p className="font-bold text-red-900">
                          SOS activo ({activeIncident.triggeredByRole}):{' '}
                          {activeIncident.reason}
                        </p>
                        <ul className="list-disc pl-4 text-[11px] text-red-800 space-y-0.5">
                          {MOTO_SEGURO_EMERGENCY_INSTRUCTIONS.map((inst) => (
                            <li key={inst}>{inst}</li>
                          ))}
                        </ul>
                        <div className="flex flex-wrap gap-2">
                          <input
                            type="text"
                            value={sosCancelReason}
                            onChange={(e) => setSosCancelReason(e.target.value)}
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
                                actorRole: 'PASSAGEIRO',
                                cancelReason: sosCancelReason,
                              });
                              setFeedback({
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
                )}

                {/* CONFIRMAÇÃO DE CHEGADA / ENCERRAMENTO ALTERNATIVO */}
                {(activeTrip.state === 'Viagem iniciada' ||
                  (activeTrip.state === 'Viagem concluída' &&
                    activeTrip.completionSubtype ===
                      'Viagem concluída pelo motociclista, aguardando confirmação')) && (
                  <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2">
                    <p className="text-xs font-black text-emerald-900">
                      Confirmação de Chegada ao Destino
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await completeTripInDb({
                            tripId: activeTrip.id,
                            mode: 'passenger_confirms',
                            actorUid: currentUserId,
                            actorRole: 'PASSAGEIRO',
                          });
                          setFeedback({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs cursor-pointer"
                      >
                        Confirmar Chegada e Concluir Viagem
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAlternativeClosure((p) => !p)}
                        className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-slate-700 font-bold text-xs cursor-pointer"
                      >
                        Procedimento Alternativo
                      </button>
                    </div>
                    {showAlternativeClosure && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="text"
                          value={alternativeClosureReason}
                          onChange={(e) => setAlternativeClosureReason(e.target.value)}
                          placeholder="Motivo do encerramento alternativo"
                          className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await completeTripInDb({
                              tripId: activeTrip.id,
                              mode: 'alternative_controlled_closure',
                              actorUid: currentUserId,
                              actorRole: 'PASSAGEIRO',
                              alternativeClosureReason,
                            });
                            setFeedback({
                              type: res.ok ? 'success' : 'error',
                              text: res.message,
                            });
                          }}
                          className="h-9 px-3 rounded-xl bg-[#0A2F5A] text-white font-bold text-xs cursor-pointer"
                        >
                          Encerrar Viagem
                      </button>
                      
                      {/* BOTÕES DE ALERTA DE SEGURANÇA (QUANDO AUTORIZADO) */}
                      {activeTrip.passengerSharingConsent.authorized && activeTrip.passengerSharingConsent.dispatchStatus === 'sent' && (
                        <div className="space-y-2 pt-2 border-t border-slate-200">
                          <p className="text-[10px] font-bold text-slate-600 uppercase tracking-wide">Alertas de Segurança Rápidos</p>
                          
                          {/* PARTILHAR MOTORISTA */}
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
                            <p className="text-[11px] font-extrabold text-[#0A2F5A] flex items-center gap-1.5">
                              <Send className="w-3.5 h-3.5 text-[#FF6B00]" />
                              Partilhar Motorista
                            </p>
                            <p className="text-[10px] text-slate-600">
                              Envia dados do motorista (nome, veículo, matrícula, contacto) ao seu Contacto de Confiança.
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              <button type="button" onClick={() => handleShareDriver('whatsapp')} className="h-8 px-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Share2 className="w-3.5 h-3.5" />WhatsApp</button>
                              <button type="button" onClick={() => handleShareDriver('native')} className="h-8 px-3 rounded-lg bg-[#0A2F5A] hover:bg-[#134685] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Send className="w-3.5 h-3.5" />Partilhar</button>
                              <button type="button" onClick={() => handleShareDriver('clipboard')} className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Clipboard className="w-3.5 h-3.5" />Copiar</button>
                              <button type="button" onClick={() => handleShareDriver('sms')} className="h-8 px-3 rounded-lg bg-[#FF6B00] hover:bg-[#E05E00] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer" disabled={loadingDriverDetails}>SMS</button>
                            </div>
                          </div>
                          
                          {/* ALERTA DO PASSAGEIRO */}
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-2">
                            <p className="text-[11px] font-extrabold text-[#0A2F5A] flex items-center gap-1.5">
                              <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                              Alerta do Passageiro
                            </p>
                            <p className="text-[10px] text-slate-600">
                              Envia alerta completo com origem, destino, GPS e código da viagem ao seu Contacto de Confiança.
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              <button type="button" onClick={() => handlePassengerAlert('whatsapp')} className="h-8 px-3 rounded-lg bg-green-600 hover:bg-green-700 text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Share2 className="w-3.5 h-3.5" />WhatsApp</button>
                              <button type="button" onClick={() => handlePassengerAlert('native')} className="h-8 px-3 rounded-lg bg-[#0A2F5A] hover:bg-[#134685] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Send className="w-3.5 h-3.5" />Partilhar</button>
                              <button type="button" onClick={() => handlePassengerAlert('clipboard')} className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer"><Clipboard className="w-3.5 h-3.5" />Copiar</button>
                              <button type="button" onClick={() => handlePassengerAlert('sms')} className="h-8 px-3 rounded-lg bg-[#FF6B00] hover:bg-[#E05E00] text-white font-bold text-[10.5px] flex items-center gap-1.5 cursor-pointer" disabled={loadingDriverDetails}>SMS</button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  </div>
                )}

                {/* CANCELAMENTO ANTES DO INÍCIO */}
                {activeTrip.state !== 'Viagem concluída' &&
                  activeTrip.state !== 'Viagem cancelada' && (
                    <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
                      <input
                        type="text"
                        value={cancelReason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        placeholder="Motivo caso deseje cancelar antes da viagem"
                        className="flex-1 min-w-[180px] h-9 px-3 rounded-xl border border-slate-300 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await cancelTripInDb({
                            tripId: activeTrip.id,
                            actorUid: currentUserId,
                            actorRole: 'PASSAGEIRO',
                            reason: cancelReason,
                          });
                          setFeedback({
                            type: res.ok ? 'success' : 'error',
                            text: res.message,
                          });
                        }}
                        className="h-9 px-3 rounded-xl border border-red-300 text-red-700 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Cancelar</span>
                      </button>
                    </div>
                  )}

                {/* CLASSIFICAÇÃO BILATERAL POR ESTRELAS (PASSAGEIRO -> MOTOCICLISTA) */}
                {activeTrip.state === 'Viagem concluída' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <p className="text-xs font-black text-[#0A2F5A]">
                      {activeTrip.completionSubtype}
                    </p>
                    {!passengerSubmittedRating ? (
                      <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                        <p className="text-xs font-black uppercase tracking-wide text-[#0A2F5A]">
                          AVALIE A SUA EXPERIÊNCIA
                        </p>
                        <p className="text-xs font-semibold text-slate-700">
                          Como classifica o serviço prestado pelo motociclista?
                        </p>
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((starVal) => (
                            <button
                              key={starVal}
                              type="button"
                              aria-label={`${starVal} estrelas`}
                              onClick={() => setStars(starVal)}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`w-6 h-6 ${
                                  stars >= starVal
                                    ? 'fill-amber-400 text-amber-500'
                                    : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={comment}
                          onChange={(e) => setComment(e.target.value)}
                          placeholder="Comentário facultativo (sujeito a moderação)..."
                          className="w-full p-2 rounded-xl border border-slate-300 text-xs"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await submitStarRatingInDb({
                              trip: activeTrip,
                              raterUid: currentUserId,
                              raterRole: 'PASSAGEIRO',
                              stars,
                              comment,
                            });
                            setFeedback({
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
                          ✓ Avaliação submetida: {passengerSubmittedRating.stars} estrela(s).
                        </p>
                        {revealCounterpart.revealed && revealCounterpart.counterpartRating ? (
                          <div className="pt-1 border-t border-slate-100 space-y-1">
                            <p className="font-bold text-[#0A2F5A]">
                              Classificação recebida do motociclista:{' '}
                              {revealCounterpart.counterpartRating.stars} estrela(s)
                            </p>
                            {revealCounterpart.counterpartRating.moderationStatus === 'clean' && (
                              <div className="flex items-center gap-1.5 pt-1">
                                <input
                                  type="text"
                                  value={reportReason}
                                  onChange={(e) => setReportReason(e.target.value)}
                                  placeholder="Motivo de denúncia"
                                  className="flex-1 h-8 px-2 rounded-lg border border-slate-300 text-[11px]"
                                />
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const res = await reportAbusiveStarRatingInDb({
                                      ratingId: revealCounterpart.counterpartRating!.id,
                                      reporterUid: currentUserId,
                                      reason: reportReason,
                                    });
                                    setFeedback({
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
