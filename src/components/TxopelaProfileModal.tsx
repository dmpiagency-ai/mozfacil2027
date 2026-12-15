import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Calendar,
  Car,
  Check,
  Clipboard,
  Clock,
  Copy,
  Gift,
  Link2,
  MapPin,
  MessageCircle,
  MoreVertical,
  Navigation,
  Phone,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Star,
  User,
  Users,
} from 'lucide-react';
import type { TxopelaProvider } from './TxopelaMotoTaxiModule';
import type { ReferralLink } from '../types/mozfacil';
import { copyTextToClipboardWithFallback } from '../utils/referralValidation';
import {
  attemptCopyDriverRecommendationLink,
  buildDriverPlatformReferralShareData,
  canRecommendDriver,
  isDriverProfileOwner,
  type PlatformReferralStatsSummary,
  type TxopelaRecommendationEntry,
  type TxopelaViewerIdentity,
} from '../utils/txopelaRecommendations';
import {
  buildSafetyWhatsAppUrl,
  copyToClipboard,
  getDriverShareAlertMessage,
  sendDriverShareAlert,
  tryNativeShare,
} from '../services/motoSeguroMfService';
import {
  ensureDriverPlatformReferralLink,
  submitTxopelaRecommendationInDb,
  subscribeDriverPlatformReferralMetrics,
} from '../services/txopelaService';
import { resolveDriverVerificationBreakdown } from '../utils/motoSeguroMfLogic';
import type { MfPrivateIdentityDetails } from '../types/mfIdentity';
import { loadPrivateIdentityDetails } from '../services/motoSeguroMfService';

/**
 * Selo de confirmação: apenas um visto laranja (#FF6B00),
 * sem círculo, escudo ou escrita.
 */
export const BareOrangeCheckmark: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    aria-label="Confirmado"
    className={`${className} shrink-0 inline-block`}
  >
    <path
      d="M4.5 12.75l5 5 10-10.5"
      stroke="#FF6B00"
      strokeWidth={3.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Símbolo R estilizado em laranja corporativo (#FF6B00),
 * sem círculos, escudos ou cartões adicionais.
 */
export const StylizedOrangeRIcon: React.FC<{ className?: string }> = ({
  className = 'w-5 h-5',
}) => (
  <svg
    viewBox="0 0 28 24"
    fill="none"
    aria-hidden="true"
    className={`${className} shrink-0 inline-block`}
  >
    <path
      d="M5.5 20.5L9.5 3.5H17.2C20.6 3.5 22.5 5.4 21.8 8.4C21.2 11 18.8 12.6 15.2 12.8L20.4 20.5M9 12.6H15.2"
      stroke="#FF6B00"
      strokeWidth={2.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

interface TxopelaProfileModalProps {
  provider: TxopelaProvider;
  recommendationsCount: number;
  providerRecommendations: TxopelaRecommendationEntry[];
  allRecommendations: TxopelaRecommendationEntry[];
  distanceFormatted: string;
  mapsUrl: string;
  viewer: TxopelaViewerIdentity;
  ownReferralLink?: ReferralLink | null;
  onRequireAuth?: () => void;
  onRecommendationCreated?: (entry: TxopelaRecommendationEntry) => void;
  onWhatsApp: (provider: TxopelaProvider) => void;
  onCall: (provider: TxopelaProvider) => void;
  onShareSos: (provider: TxopelaProvider) => void;
  onClose: () => void;
}

export const TxopelaProfileModal: React.FC<TxopelaProfileModalProps> = ({
  provider,
  recommendationsCount,
  providerRecommendations,
  allRecommendations,
  distanceFormatted,
  mapsUrl,
  viewer,
  ownReferralLink,
  onRequireAuth,
  onRecommendationCreated,
  onWhatsApp,
  onCall,
  onShareSos,
  onClose,
}) => {
  // Apenas dois separadores interativos: 'perfil' | 'moto'
  const [activeProfileTab, setActiveProfileTab] = useState<'perfil' | 'moto'>(
    'perfil'
  );
  const [isFullscreenPhotoOpen, setIsFullscreenPhotoOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Fluxo de recomendações & bloqueio de auto-recomendação
  const [linkActionFeedback, setLinkActionFeedback] = useState<{
    type: 'blocked' | 'copied' | 'error';
    text: string;
    url?: string | null;
    showShareMozfacilCta?: boolean;
  } | null>(null);

  const [showRecommendForm, setShowRecommendForm] = useState(false);
  const [recommendComment, setRecommendComment] = useState('');
  const [isSubmittingRec, setIsSubmittingRec] = useState(false);
  const [recommendStatusMsg, setRecommendStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Painel separado: Partilhar MOZFÁCIL & Bónus de Referência
  const [showMozfacilSharePanel, setShowMozfacilSharePanel] = useState(false);
  const [driverReferralLink, setDriverReferralLink] =
    useState<ReferralLink | null>(ownReferralLink || null);
  const [isLoadingReferralLink, setIsLoadingReferralLink] = useState(false);
  const [referralLinkError, setReferralLinkError] = useState<string | null>(null);
  const [referralCopied, setReferralCopied] = useState(false);
  const [platformStats, setPlatformStats] =
    useState<PlatformReferralStatsSummary>({
      pessoasIndicadas: 0,
      registosConfirmados: 0,
      bonusPendentes: 0,
      bonusAtribuidos: 0,
      totalBonusRecebido: 0,
    });

  const [driverPrivateDetails, setDriverPrivateDetails] = useState<MfPrivateIdentityDetails | null>(null);
  const [loadingDriverDetails, setLoadingDriverDetails] = useState(false);

  // Load private details ONLY if viewing own profile (never cross-user)
  useEffect(() => {
    if (provider.ownerId && viewer?.userId && provider.ownerId === viewer.userId) {
      setLoadingDriverDetails(true);
      loadPrivateIdentityDetails(viewer.userId)
        .then((details) => setDriverPrivateDetails(details))
        .catch(() => setDriverPrivateDetails(null))
        .finally(() => setLoadingDriverDetails(false));
    } else {
      setDriverPrivateDetails(null);
    }
  }, [provider.ownerId, viewer?.userId]);

  const handleShareDriver = async (channel: 'whatsapp' | 'native' | 'clipboard' | 'sms') => {
    const message = getDriverShareAlertMessage(
      {
        id: provider.id,
        driverName: provider.fullName,
        driverVehicleType: provider.vehicleType,
        driverPlateNumber: provider.plateNumber,
        driverVehicleBrand: provider.brand,
        driverVehicleModel: provider.vehicleModel,
        driverPhone: provider.phone,
        tripCode: '',
        origin: '',
        destination: '',
        startedAtIso: null,
        createdAtIso: new Date().toISOString(),
        gpsAuthorizedByDriver: false,
        gpsEnabled: false,
        lastGpsCoords: null,
        initialGpsCoords: null,
        passengerName: '',
        passengerUserId: '',
        passengerMfCode: '',
        passengerPhone: '',
        driverUserId: provider.ownerId || '',
        driverMfCode: provider.mfCode || '',
        passengerSharingConsent: { authorized: false, dispatchStatus: 'not_authorized', lastDriverShareDispatch: null, lastPassengerAlertDispatch: null },
        driverSharingConsent: { authorized: false, dispatchStatus: 'not_authorized', lastDriverAlertDispatch: null },
        pinConfirmedAtIso: null,
        state: 'Aguardando PIN',
        completedAtIso: null,
        completionSubtype: '',
        roundAwarded: false,
        roundReversed: false,
        helmetConfirmed: false,
        driverVisualConfirmed: false,
      } as any,
      driverPrivateDetails
    );
    let result: { ok: boolean; channel: string; message: string; error: string } = { ok: false, channel: 'clipboard', message: '', error: 'Canal não suportado' };
    if (channel === 'whatsapp') {
      const phone = driverPrivateDetails?.primaryPhoneE164 || provider.phone || '';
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
      // Need trip context for SMS - use placeholder tripId for now
      // In real usage, this would be called from PassengerTripWorkspace with actual trip
      result = { ok: false, channel: 'sms', message, error: 'SMS requer contexto de viagem activa. Use o Painel do Passageiro.' };
    }
    setLinkActionFeedback({
      type: result.ok ? 'copied' : 'error',
      text: result.ok
        ? `Motorista partilhado via ${channel === 'sms' ? 'SMS' : channel === 'whatsapp' ? 'WhatsApp' : channel === 'native' ? 'Partilha Nativa' : 'Clipboard'}.`
        : `Falha ao partilhar motorista: ${result.error}`,
    });
    setIsMenuOpen(false);
  };

  const isOwner = useMemo(
    () =>
      isDriverProfileOwner(
        {
          id: provider.id,
          fullName: provider.fullName,
          ownerId: provider.ownerId,
          ownerPhoneE164: provider.ownerPhoneE164,
          phone: provider.phone,
          whatsapp: provider.whatsapp,
        },
        viewer
      ),
    [provider, viewer]
  );

  const recommendationEligibility = useMemo(
    () =>
      canRecommendDriver({
        driver: {
          id: provider.id,
          fullName: provider.fullName,
          ownerId: provider.ownerId,
          ownerPhoneE164: provider.ownerPhoneE164,
          phone: provider.phone,
          whatsapp: provider.whatsapp,
        },
        viewer,
        existingRecommendations: allRecommendations,
      }),
    [provider, viewer, allRecommendations]
  );

  useEffect(() => {
    if (ownReferralLink) {
      setDriverReferralLink(ownReferralLink);
    }
  }, [ownReferralLink]);

  useEffect(() => {
    if (!showMozfacilSharePanel || !viewer.userId) return;
    const unsub = subscribeDriverPlatformReferralMetrics(
      viewer.userId,
      (stats) => {
        setPlatformStats(stats);
      }
    );
    return () => unsub();
  }, [showMozfacilSharePanel, viewer.userId]);

  const handleOpenMozfacilShare = async () => {
    setShowMozfacilSharePanel(true);
    setReferralLinkError(null);
    setReferralCopied(false);

    if (!viewer.userId) {
      setReferralLinkError(
        'Inicie sessão com a sua conta MOZFÁCIL para aceder ao seu link pessoal de referência e acompanhar os seus bónus.'
      );
      return;
    }

    if (driverReferralLink?.code) return;

    setIsLoadingReferralLink(true);
    try {
      const link = await ensureDriverPlatformReferralLink({
        userId: viewer.userId,
        displayName: viewer.displayName || provider.fullName,
        phone: viewer.phone || viewer.whatsapp || provider.phone,
      });
      setDriverReferralLink(link);
    } catch {
      setReferralLinkError(
        'Não foi possível obter o seu link pessoal de referência agora. Tente novamente.'
      );
    } finally {
      setIsLoadingReferralLink(false);
    }
  };

  const handleCopyRecommendationLink = async () => {
    setIsMenuOpen(false);
    const decision = attemptCopyDriverRecommendationLink({
      driver: {
        id: provider.id,
        fullName: provider.fullName,
        ownerId: provider.ownerId,
        ownerPhoneE164: provider.ownerPhoneE164,
        phone: provider.phone,
        whatsapp: provider.whatsapp,
      },
      viewer,
    });

    if (decision.blocked || !decision.url) {
      setLinkActionFeedback({
        type: 'blocked',
        text: decision.message,
        url: null,
        showShareMozfacilCta: true,
      });
      return;
    }

    const res = await copyTextToClipboardWithFallback(decision.url);
    if (res.copied) {
      setLinkActionFeedback({
        type: 'copied',
        text: 'Link de recomendações copiado! Outros utilizadores podem recomendá-lo através deste link.',
        url: decision.url,
        showShareMozfacilCta: false,
      });
    } else {
      setLinkActionFeedback({
        type: 'copied',
        text: 'Selecione e copie o link de recomendações abaixo:',
        url: decision.url,
        showShareMozfacilCta: false,
      });
    }
  };

  const handleSubmitRecommendation = async (e: React.FormEvent) => {
    e.preventDefault();
    setRecommendStatusMsg(null);

    if (!viewer.userId) {
      if (onRequireAuth) onRequireAuth();
      return;
    }

    if (!recommendationEligibility.allowed) {
      setRecommendStatusMsg({
        type: 'error',
        text:
          recommendationEligibility.error ||
          'Não foi possível registar a sua recomendação.',
      });
      if (recommendationEligibility.showShareMozfacilCta) {
        setLinkActionFeedback({
          type: 'blocked',
          text:
            recommendationEligibility.error ||
            'Não pode recomendar o seu próprio perfil.',
          showShareMozfacilCta: true,
        });
      }
      return;
    }

    setIsSubmittingRec(true);
    try {
      const created = await submitTxopelaRecommendationInDb({
        driver: {
          id: provider.id,
          fullName: provider.fullName,
          ownerId: provider.ownerId,
          ownerPhoneE164: provider.ownerPhoneE164,
          phone: provider.phone,
          whatsapp: provider.whatsapp,
        },
        viewer,
        comment: recommendComment,
        existingRecommendations: allRecommendations,
      });
      if (onRecommendationCreated) onRecommendationCreated(created);
      setRecommendComment('');
      setShowRecommendForm(false);
      setRecommendStatusMsg({
        type: 'success',
        text: `Recomendação registada com sucesso para ${provider.fullName}!`,
      });
    } catch (err) {
      setRecommendStatusMsg({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erro ao guardar recomendação. Tente novamente.',
      });
    } finally {
      setIsSubmittingRec(false);
    }
  };

  const referralShareData = useMemo(() => {
    if (!driverReferralLink?.code) return null;
    return buildDriverPlatformReferralShareData({
      referralCode: driverReferralLink.code,
      driverName: provider.fullName,
    });
  }, [driverReferralLink?.code, provider.fullName]);

  const handleCopyMozfacilReferralLink = async () => {
    if (!referralShareData) return;
    const res = await copyTextToClipboardWithFallback(referralShareData.url);
    if (res.copied) {
      setReferralCopied(true);
    }
  };

  const handleNativeShareMozfacil = async () => {
    if (!referralShareData) return;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Convite MOZFÁCIL',
          text: referralShareData.shareText,
          url: referralShareData.url,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await handleCopyMozfacilReferralLink();
  };

  const displayModel =
    provider.vehicleModel ||
    (provider.brand.includes('(')
      ? provider.brand
      : `${provider.brand} · ${provider.vehicleType}`);

  // ============================================================================
  // VISUALIZAÇÃO EM TELA CHEIA DA FOTOGRAFIA PRINCIPAL
  // Apenas botão Voltar + fotografia única + faixa Premium inferior (Nome e Apelido + visto laranja)
  // ============================================================================
  if (isFullscreenPhotoOpen) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Fotografia de ${provider.fullName}`}
        className="fixed inset-0 z-50 bg-slate-950 flex flex-col justify-between"
      >
        <div className="flex items-center justify-start p-3 sm:p-4 bg-gradient-to-b from-black/75 to-transparent z-10">
          <button
            type="button"
            onClick={() => setIsFullscreenPhotoOpen(false)}
            className="h-10 px-4 rounded-full bg-[#0A2F5A] hover:bg-[#0E3F78] text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 border border-[#FF6B00] shadow-lg cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
        </div>

        <div className="relative flex-1 flex items-center justify-center px-2 sm:px-6 overflow-hidden">
          <img
            src={provider.photo}
            alt={provider.fullName}
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== '/assets/aistudio/explore_mod6_txopela.jpg') {
                target.src = '/assets/aistudio/explore_mod6_txopela.jpg';
              }
            }}
            className="max-h-full max-w-full w-auto object-contain rounded-2xl shadow-2xl"
          />
        </div>

        <div className="px-4 pb-6 pt-3 flex justify-center bg-gradient-to-t from-black/80 to-transparent z-10">
          <div className="flex items-center justify-center gap-2">
            <span className="text-white font-black text-lg sm:text-xl tracking-tight truncate">
              {provider.fullName}
            </span>
            {provider.verified && (
              <BareOrangeCheckmark className="w-5 h-5 sm:w-6 sm:h-6" />
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // FICHA INDIVIDUAL DO MOTOCICLISTA (2 SEPARADORES EXCLUSIVOS: PERFIL | MOTO TÁXI)
  // ============================================================================
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Perfil de ${provider.fullName}`}
      className="fixed inset-0 z-40 bg-slate-900/75 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-2 sm:p-4"
    >
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-2 sm:my-4">
        {/* Barra Superior */}
        <div className="px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          <div className="text-center min-w-0">
            <p className="text-xs font-black tracking-tight text-[#0A2F5A] leading-none">
              MOZ<span className="text-[#FF6B00]">FÁCIL</span>
            </p>
            <p className="text-[10px] font-bold text-slate-500">
              Conexões Rápidas
            </p>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsMenuOpen((prev) => !prev)}
              aria-label="Opções do perfil"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] flex items-center justify-center cursor-pointer"
            >
              <MoreVertical className="w-4 h-4" />
            </button>
            {isMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-30 text-xs">
                <button
                  type="button"
                  onClick={handleCopyRecommendationLink}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Copiar link de recomendações</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    handleOpenMozfacilShare();
                  }}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Partilhar MOZFÁCIL</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    onShareSos(provider);
                  }}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Partilhar Corrida (SOS)</span>
                </button>
                
                {/* PARTILHAR MOTORISTA */}
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    handleShareDriver('whatsapp');
                  }}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5 text-green-600" />
                  <span>Partilhar Motorista (WhatsApp)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    handleShareDriver('native');
                  }}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#0A2F5A]" />
                  <span>Partilhar Motorista (Nativa)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsMenuOpen(false);
                    handleShareDriver('clipboard');
                  }}
                  className="w-full px-3.5 py-2 text-left font-bold text-[#0A2F5A] hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                >
                  <Clipboard className="w-3.5 h-3.5 text-slate-600" />
                  <span>Copiar Dados do Motorista</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Única Fotografia Principal Ampliada (clicável para tela cheia) + Faixa Premium Inferior */}
        <div className="p-3 sm:p-4 pb-2">
          <button
            type="button"
            onClick={() => setIsFullscreenPhotoOpen(true)}
            className="relative w-full aspect-[4/3] sm:aspect-[16/10] rounded-2xl overflow-hidden border border-slate-200 shadow-md block group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
            title="Tocar para ampliar fotografia"
          >
            <img
              src={provider.photo}
              alt={provider.fullName}
              onError={(e) => {
                const target = e.currentTarget;
                if (target.src !== '/assets/aistudio/explore_mod6_txopela.jpg') {
                  target.src = '/assets/aistudio/explore_mod6_txopela.jpg';
                }
              }}
              className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-300"
            />

          </button>

          {/* Nome, Código MF e Sinal de Confirmado (Sem barra) */}
          {(() => {
            const verification = resolveDriverVerificationBreakdown({
              hasBasicProfile: true,
              mfCode: provider.mfCode,
              mfAccountStatus: provider.mfCode ? 'active' : 'pending',
              biStatus: provider.biStatus,
              licenseStatus: provider.licenseStatus,
              vehicleStatus: provider.vehicleStatus,
              legacyVerified: provider.verified,
            });
            return (
              <div className="mt-2.5 px-1 space-y-1">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-lg font-black text-[#0A2F5A] tracking-tight truncate">
                    {provider.fullName}
                  </h2>
                  {verification.overallTier === 'verified_full' && (
                    <BareOrangeCheckmark className="w-4 h-4 sm:w-5 sm:h-5" />
                  )}
                  {provider.mfCode && (
                    <span className="px-2 py-0.5 rounded-full bg-[#0A2F5A] text-amber-300 font-mono font-black text-[10.5px]">
                      {provider.mfCode}
                    </span>
                  )}
                </div>
                <p className="text-center text-[10.5px] font-bold text-slate-500">
                  {verification.tierLabel}
                </p>
              </div>
            );
          })()}

          {/* Resumo Rápido de Métricas: Estrelas + R estilizado + Corridas */}
          <div className="mt-3 grid grid-cols-3 gap-2 py-2 px-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
            <div className="flex flex-col items-center justify-center">
              <div className="inline-flex items-center gap-1 font-black text-sm text-[#0A2F5A]">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                <span>{provider.rating.toFixed(1).replace('.', ',')}</span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">
                {typeof provider.ratingCount === 'number' && provider.ratingCount > 0
                  ? `${provider.ratingCount} avaliações`
                  : 'classificação'}
              </span>
            </div>

            <div className="flex flex-col items-center justify-center border-x border-slate-200/90 px-1">
              <div className="inline-flex items-center gap-1 font-black text-sm text-[#FF6B00] tabular-nums">
                <StylizedOrangeRIcon className="w-4 h-4" />
                <span>{recommendationsCount}</span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">
                recomendações
              </span>
            </div>

            <div className="flex flex-col items-center justify-center">
              <div className="inline-flex items-center gap-1 font-black text-sm text-[#0A2F5A] tabular-nums">
                <Car className="w-4 h-4 text-[#0A2F5A]" />
                <span>{provider.tripsCount.toLocaleString('pt-PT')}</span>
              </div>
              <span className="text-[10px] font-semibold text-slate-500">
                corridas
              </span>
            </div>
          </div>
        </div>

        {/* APENAS DOIS SEPARADORES INTERACTIVOS: Perfil | Moto Táxi */}
        <div className="px-3 sm:px-4 pt-1">
          <div
            role="tablist"
            aria-label="Separadores do profissional"
            className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeProfileTab === 'perfil'}
              onClick={() => setActiveProfileTab('perfil')}
              className={`h-11 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeProfileTab === 'perfil'
                  ? 'bg-[#FF6B00] text-white shadow-sm'
                  : 'bg-white text-[#0A2F5A] hover:bg-slate-50'
              }`}
            >
              <User className="w-4 h-4" />
              <span>Perfil</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeProfileTab === 'moto'}
              onClick={() => setActiveProfileTab('moto')}
              className={`h-11 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeProfileTab === 'moto'
                  ? 'bg-[#FF6B00] text-white shadow-sm'
                  : 'bg-white text-[#0A2F5A] hover:bg-slate-50'
              }`}
            >
              <Bike className="w-4 h-4" />
              <span>Moto Táxi</span>
            </button>
          </div>
        </div>

        {/* CONTEÚDO DINÂMICO DO SEPARADOR SELECIONADO */}
        <div className="p-3 sm:p-4 space-y-3">
          {activeProfileTab === 'perfil' ? (
            <div className="space-y-3">
              {/* Lista Limpa de Identificação & Localização */}
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 bg-white text-xs sm:text-sm">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <User className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Profissional</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-black text-[#0A2F5A]">
                    <span>{provider.fullName}</span>
                    {provider.verified && <BareOrangeCheckmark className="w-4 h-4" />}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Bike className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Serviço</span>
                  </span>
                  <span className="font-extrabold text-[#FF6B00]">
                    {provider.vehicleType}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <MapPin className="w-4 h-4 text-[#FF6B00]" />
                    <span>Localização</span>
                  </span>
                  <span className="font-bold text-[#0A2F5A] text-right">
                    {provider.neighborhood} – {provider.district} ({distanceFormatted})
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Navigation className="w-4 h-4 text-emerald-600" />
                    <span>Província &amp; GPS</span>
                  </span>
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-extrabold text-[#0A2F5A] hover:text-[#FF6B00] underline text-xs"
                  >
                    {provider.province} · Ver no GPS
                  </a>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Clock className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Horário</span>
                  </span>
                  <span className="font-bold text-emerald-700">
                    {provider.openingTime} – {provider.closingTime}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Calendar className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Dias de trabalho</span>
                  </span>
                  <span className="font-bold text-slate-700 text-xs">
                    {provider.workingDays.join(', ')}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-[#0A2F5A] mb-1">
                  Descrição dos serviços
                </p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {provider.servicesDescription}
                </p>
              </div>

              {/* Secção Independente de Recomendações (R) vs Partilha MOZFÁCIL */}
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StylizedOrangeRIcon className="w-4 h-4" />
                    <span className="text-xs sm:text-sm font-black text-[#0A2F5A]">
                      {recommendationsCount} recomendações de clientes
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyRecommendationLink}
                      className="h-8 px-2.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0A2F5A] font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3 text-[#FF6B00]" />
                      <span>Copiar link de recomendações</span>
                    </button>

                    {!isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!viewer.userId && onRequireAuth) {
                            onRequireAuth();
                            return;
                          }
                          setRecommendStatusMsg(null);
                          setShowRecommendForm((prev) => !prev);
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#0A2F5A] hover:bg-[#123A7A] text-white font-extrabold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Recomendar</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Aviso exato de bloqueio quando o dono tenta copiar link de recomendações */}
                {linkActionFeedback && (
                  <div
                    className={`p-3 rounded-xl border text-xs space-y-2 ${
                      linkActionFeedback.type === 'blocked'
                        ? 'bg-orange-50 border-[#FF6B00]/50 text-[#0A2F5A]'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <p className="font-bold leading-snug">
                      {linkActionFeedback.text}
                    </p>
                    {linkActionFeedback.url && (
                      <input
                        type="text"
                        readOnly
                        value={linkActionFeedback.url}
                        onClick={(e) => e.currentTarget.select()}
                        className="w-full h-8 px-2.5 rounded-lg bg-white border border-emerald-300 font-mono text-[11px] text-[#0A2F5A]"
                      />
                    )}
                    {linkActionFeedback.showShareMozfacilCta && (
                      <button
                        type="button"
                        onClick={handleOpenMozfacilShare}
                        className="h-9 px-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Partilhar MOZFÁCIL</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Formulário de Recomendação para Outros Utilizadores */}
                {showRecommendForm && !isOwner && (
                  <form
                    onSubmit={handleSubmitRecommendation}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={recommendComment}
                      onChange={(e) => setRecommendComment(e.target.value)}
                      placeholder={`Partilhe a sua experiência com ${provider.fullName} (pontualidade, segurança, simpatia)...`}
                      className="w-full p-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#FF6B00]"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowRecommendForm(false)}
                        className="h-8 px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold text-xs cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingRec}
                        className="h-8 px-3.5 rounded-lg bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs cursor-pointer disabled:opacity-60"
                      >
                        {isSubmittingRec ? 'A guardar...' : 'Confirmar Recomendação'}
                      </button>
                    </div>
                  </form>
                )}

                {recommendStatusMsg && (
                  <p
                    className={`text-xs font-bold p-2 rounded-lg ${
                      recommendStatusMsg.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-red-50 text-red-700 border border-red-200'
                    }`}
                  >
                    {recommendStatusMsg.text}
                  </p>
                )}

                {providerRecommendations.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                    {providerRecommendations.slice(0, 4).map((rec) => (
                      <div
                        key={rec.id}
                        className="px-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#0A2F5A]">
                            {rec.recommenderName}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#FF6B00]">
                            <StylizedOrangeRIcon className="w-3 h-3" />
                            <span>Recomendou</span>
                          </span>
                        </div>
                        {rec.comment && (
                          <p className="text-slate-600 mt-0.5 leading-snug">
                            {rec.comment}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Área Separada de Divulgação da Plataforma: Partilhar MOZFÁCIL & Bónus */}
              {showMozfacilSharePanel && (
                <div className="rounded-2xl border-2 border-[#0A2F5A]/20 bg-[#0A2F5A]/[0.03] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Gift className="w-4 h-4 text-[#FF6B00]" />
                      <h4 className="text-xs sm:text-sm font-black text-[#0A2F5A]">
                        Partilhar MOZFÁCIL — Link de Referência &amp; Bónus
                      </h4>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-600 leading-snug">
                    Ganhe bónus convidando clientes e motoristas para o MOZFÁCIL.
                    Estes convites são contabilizados separadamente e não alteram as
                    suas recomendações profissionais.
                  </p>

                  {isLoadingReferralLink ? (
                    <p className="text-xs font-bold text-[#0A2F5A]">
                      A carregar o seu link pessoal de referência...
                    </p>
                  ) : referralLinkError ? (
                    <div className="space-y-2">
                      <p className="text-xs font-bold text-red-700">
                        {referralLinkError}
                      </p>
                      {!viewer.userId && onRequireAuth && (
                        <button
                          type="button"
                          onClick={onRequireAuth}
                          className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-bold text-xs cursor-pointer"
                        >
                          Entrar / Criar Conta MOZFÁCIL
                        </button>
                      )}
                    </div>
                  ) : referralShareData ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        readOnly
                        value={referralShareData.url}
                        onClick={(e) => e.currentTarget.select()}
                        className="w-full h-9 px-2.5 rounded-xl bg-white border border-slate-300 font-mono text-[11px] text-[#0A2F5A]"
                      />
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={handleCopyMozfacilReferralLink}
                          className="h-9 px-2 rounded-xl bg-[#0A2F5A] hover:bg-[#123A7A] text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          {referralCopied ? (
                            <Check className="w-3.5 h-3.5 text-[#FF6B00]" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{referralCopied ? 'Copiado' : 'Copiar'}</span>
                        </button>

                        <a
                          href={referralShareData.whatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-9 px-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>

                        <button
                          type="button"
                          onClick={handleNativeShareMozfacil}
                          className="h-9 px-2 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Partilhar</span>
                        </button>
                      </div>

                      {/* Estatísticas Separadas de Divulgação da Plataforma */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
                        <div className="p-2 rounded-xl bg-white border border-slate-200 text-center">
                          <div className="text-sm font-black text-[#0A2F5A] tabular-nums">
                            {platformStats.pessoasIndicadas}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 leading-tight">
                            Pessoas indicadas
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200 text-center">
                          <div className="text-sm font-black text-[#0A2F5A] tabular-nums">
                            {platformStats.registosConfirmados}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 leading-tight">
                            Registos confirmados
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200 text-center">
                          <div className="text-sm font-black text-[#FF6B00] tabular-nums">
                            {platformStats.bonusPendentes}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 leading-tight">
                            Bónus pendentes
                          </div>
                        </div>
                        <div className="p-2 rounded-xl bg-white border border-slate-200 text-center">
                          <div className="text-sm font-black text-emerald-700 tabular-nums">
                            {platformStats.bonusAtribuidos}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500 leading-tight">
                            Bónus atribuídos
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ) : (
            /* SEPARADOR 2: MOTO TÁXI (Marca, modelo, matrícula e características da viatura) */
            <div className="space-y-3">
              <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 bg-white text-xs sm:text-sm">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Bike className="w-4 h-4 text-[#FF6B00]" />
                    <span>Categoria</span>
                  </span>
                  <span className="font-black text-[#0A2F5A]">
                    {provider.vehicleType}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Car className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Marca / Modelo</span>
                  </span>
                  <span className="font-extrabold text-[#0A2F5A] text-right">
                    {displayModel}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <ShieldCheck className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Matrícula</span>
                  </span>
                  <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 font-mono font-black text-[#0A2F5A]">
                    {provider.plateNumber}
                  </span>
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-600">
                    <Users className="w-4 h-4 text-[#0A2F5A]" />
                    <span>Capacidade &amp; Tarifa base</span>
                  </span>
                  <span className="font-extrabold text-[#FF6B00]">
                    {provider.vehicleType === 'Txopela (Tuk-Tuk)'
                      ? 'Até 3 passageiros'
                      : '1 passageiro'}{' '}
                    · {provider.baseFareMzn} MT
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-1.5 text-xs text-slate-700">
                <p className="font-extrabold text-[#0A2F5A]">
                  Características da {provider.vehicleType}
                </p>
                <p>
                  • Matrícula confirmada e inspeccionada ({provider.plateNumber}).
                </p>
                <p>
                  •{' '}
                  {provider.vehicleType === 'Txopela (Tuk-Tuk)'
                    ? 'Cobertura protectora contra sol/chuva e espaço para bagagem urbana.'
                    : 'Capacete higienizado disponível para passageiro e transporte ágil urbano.'}
                </p>
                <p>
                  • Rastreabilidade e viagem protegida por PIN + Rede de Confiança
                  MOZFÁCIL.
                </p>
              </div>
            </div>
          )}

          {/* Acções Rápidas de Contacto e Segurança */}
          <div className="pt-1 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onWhatsApp(provider)}
                className="h-11 px-3 rounded-full bg-gradient-to-b from-[#22C55E] to-[#15803D] hover:from-[#16A34A] hover:to-[#166534] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => onCall(provider)}
                className="h-11 px-3 rounded-full bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Phone className="w-4 h-4 fill-current" />
                <span>Ligar</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
