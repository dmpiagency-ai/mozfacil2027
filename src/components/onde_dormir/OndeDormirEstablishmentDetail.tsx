import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BedDouble,
  CheckCircle2,
  ExternalLink,
  Flag,
  Heart,
  Info,
  Mail,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  Phone,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import {
  ONDE_DORMIR_NON_INTERMEDIATION_NOTICE,
  type OndeDormirEstablishment,
  type OndeDormirGeoPoint,
  type OndeDormirPhotoCategory,
  type OndeDormirReport,
  type OndeDormirReview,
} from '../../types/ondeDormir';
import {
  buildEstablishmentCallHref,
  buildEstablishmentWhatsAppUrl,
  buildGoogleMapsViewUrl,
  calculateEstablishmentDistanceKm,
  formatEstablishmentDistanceLabel,
  formatNightPriceMt,
  formatPriceBadgeMt,
  getAmenityLabel,
  getEstablishmentGalleryPhotos,
  isVerifiedVsSponsoredDistinct,
} from '../../utils/ondeDormirLogic';
import {
  createOndeDormirInquiryInDb,
  incrementEstablishmentViewCount,
  subscribeOndeDormirReviews,
  submitOndeDormirReportInDb,
  submitOndeDormirReviewInDb,
} from '../../services/ondeDormirService';
import { OndeDormirFullScreenViewer } from './OndeDormirFullScreenViewer';

interface OndeDormirEstablishmentDetailProps {
  establishment: OndeDormirEstablishment;
  userGps: OndeDormirGeoPoint | null;
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  currentUserMfCode: string;
  isRegisteredUser: boolean;
  isFavorite: boolean;
  onToggleFavorite: (estId: string) => void;
  onRequireAuth: () => void;
  onBack: () => void;
}

const PHOTO_CAT_TABS: Array<{ id: 'all' | OndeDormirPhotoCategory; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'fachada', label: 'Fachada' },
  { id: 'quartos', label: 'Quartos' },
  { id: 'recepcao', label: 'Recepção' },
  { id: 'area_comum', label: 'Áreas comuns' },
];

export const OndeDormirEstablishmentDetail: React.FC<
  OndeDormirEstablishmentDetailProps
> = ({
  establishment,
  userGps,
  currentUserId,
  currentUserName,
  currentUserPhone,
  currentUserMfCode,
  isRegisteredUser,
  isFavorite,
  onToggleFavorite,
  onRequireAuth,
  onBack,
}) => {
  const [photoCatFilter, setPhotoCatFilter] = useState<'all' | OndeDormirPhotoCategory>(
    'all'
  );
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);

  const [reviews, setReviews] = useState<OndeDormirReview[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewMsg, setReviewMsg] = useState<string | null>(null);

  // Contact / Inquiry modal
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [reqName, setReqName] = useState(currentUserName);
  const [reqPhone, setReqPhone] = useState(currentUserPhone);
  const [reqDateStart, setReqDateStart] = useState('');
  const [reqDateEnd, setReqDateEnd] = useState('');
  const [reqGuests, setReqGuests] = useState(1);
  const [reqMessage, setReqMessage] = useState('');
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState<string | null>(null);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  // Report modal
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] =
    useState<OndeDormirReport['reason']>('informacao_incorrecta');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportSentMsg, setReportSentMsg] = useState<string | null>(null);

  useEffect(() => {
    incrementEstablishmentViewCount(establishment.id);
    const unsub = subscribeOndeDormirReviews(establishment.id, setReviews);
    return () => unsub();
  }, [establishment.id]);

  useEffect(() => {
    setReqName(currentUserName);
    setReqPhone(currentUserPhone);
  }, [currentUserName, currentUserPhone]);

  const allPhotos = useMemo(
    () => getEstablishmentGalleryPhotos(establishment),
    [establishment]
  );

  const visiblePhotos = useMemo(() => {
    if (photoCatFilter === 'all') return allPhotos;
    const filtered = allPhotos.filter((p) => p.category === photoCatFilter);
    return filtered.length > 0 ? filtered : allPhotos;
  }, [allPhotos, photoCatFilter]);

  const activePhoto = visiblePhotos[selectedIndex] || visiblePhotos[0] || null;
  const distKm = calculateEstablishmentDistanceKm(userGps, establishment.gps);
  const badges = isVerifiedVsSponsoredDistinct(establishment);

  const selectedRoom =
    establishment.rooms.find((r) => r.id === selectedRoomId) || null;
  const whatsappUrl = buildEstablishmentWhatsAppUrl({
    whatsapp: establishment.whatsapp || establishment.phone,
    establishmentName: establishment.name,
    roomName: selectedRoom?.name,
  });
  const callHref = buildEstablishmentCallHref(
    establishment.phone || establishment.whatsapp
  );
  const mapsUrl = buildGoogleMapsViewUrl(establishment);

  const handleOpenInquiry = (roomId = '') => {
    setSelectedRoomId(roomId);
    setInquiryError(null);
    setInquirySuccess(null);
    setContactModalOpen(true);
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    if (reqName.trim().length < 2 || reqPhone.trim().length < 6) {
      setInquiryError('Indique o seu nome e número de telefone.');
      return;
    }
    if (reqMessage.trim().length < 3) {
      setInquiryError('Escreva a sua dúvida ou informação desejada.');
      return;
    }
    setInquiryBusy(true);
    setInquiryError(null);
    try {
      await createOndeDormirInquiryInDb({
        establishmentId: establishment.id,
        establishmentName: establishment.name,
        establishmentProvince: establishment.province,
        establishmentCity: establishment.city || establishment.district,
        establishmentPhotoUrl: establishment.mainPhotoUrl,
        ownerId: establishment.ownerId,
        requesterId: currentUserId,
        requesterMfCode: currentUserMfCode,
        requesterName: reqName.trim(),
        requesterPhone: reqPhone.trim(),
        roomId: selectedRoom?.id,
        roomName: selectedRoom?.name,
        preferredDateStart: reqDateStart || undefined,
        preferredDateEnd: reqDateEnd || undefined,
        guestsCount: Math.max(1, reqGuests),
        message: reqMessage.trim(),
      });
      setInquirySuccess(
        'Pedido de informação enviado diretamente ao estabelecimento. Pode acompanhar em Conta > Meus Pedidos.'
      );
      setReqMessage('');
    } catch (err: unknown) {
      setInquiryError(
        err instanceof Error ? err.message : 'Não foi possível enviar o pedido.'
      );
    } finally {
      setInquiryBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    if (currentUserId === establishment.ownerId) {
      setReviewMsg('O proprietário não pode avaliar o seu próprio estabelecimento.');
      return;
    }
    if (reviewComment.trim().length < 3) {
      setReviewMsg('Escreva um comentário com pelo menos 3 caracteres.');
      return;
    }
    setReviewBusy(true);
    setReviewMsg(null);
    try {
      await submitOndeDormirReviewInDb({
        establishmentId: establishment.id,
        reviewerId: currentUserId,
        reviewerName: currentUserName || 'Cliente MOZFÁCIL',
        reviewerMfCode: currentUserMfCode,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewComment('');
      setReviewMsg('Avaliação publicada com sucesso.');
    } catch (err: unknown) {
      setReviewMsg(
        err instanceof Error ? err.message : 'Não foi possível submeter a avaliação.'
      );
    } finally {
      setReviewBusy(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    if (reportDetails.trim().length < 4) return;
    setReportBusy(true);
    try {
      await submitOndeDormirReportInDb({
        establishmentId: establishment.id,
        establishmentName: establishment.name,
        reporterId: currentUserId,
        reporterName: currentUserName || 'Utilizador',
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportSentMsg('Denúncia registada para análise da equipa MOZFÁCIL.');
      setReportDetails('');
    } finally {
      setReportBusy(false);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      {/* Top Action Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="h-10 px-3.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#0A2F5A] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(establishment.id)}
            aria-label={isFavorite ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
            className={`h-10 px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
              isFavorite
                ? 'bg-rose-50 border-rose-200 text-rose-600'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
            <span>{isFavorite ? 'Guardado' : 'Favorito'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReportSentMsg(null);
              setReportModalOpen(true);
            }}
            className="h-10 px-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reportar</span>
          </button>
        </div>
      </div>

      {/* Photo Gallery Hero */}
      <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm">
        {allPhotos.length > 0 && activePhoto ? (
          <div>
            <div
              onClick={() => setFullScreenOpen(true)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setFullScreenOpen(true);
                }
              }}
              className="relative h-64 sm:h-96 bg-slate-900 cursor-pointer group overflow-hidden"
            >
              <img
                src={activePhoto.url}
                alt={activePhoto.caption || establishment.name}
                className="w-full h-full object-cover group-hover:scale-[1.01] transition-transform duration-300"
              />
              <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/70 text-white text-xs font-extrabold inline-flex items-center gap-1.5 backdrop-blur-sm">
                <Maximize2 className="w-3.5 h-3.5" />
                <span>
                  Tela cheia ({selectedIndex + 1} / {visiblePhotos.length})
                </span>
              </div>
            </div>

            {/* Category filter + thumbnails */}
            <div className="p-3 border-t border-slate-100 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {PHOTO_CAT_TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setPhotoCatFilter(t.id);
                      setSelectedIndex(0);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition ${
                      photoCatFilter === t.id
                        ? 'bg-[#0A2F5A] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {visiblePhotos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {visiblePhotos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedIndex(idx)}
                      className={`w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 cursor-pointer transition ${
                        idx === selectedIndex
                          ? 'border-[#FF6B00] ring-2 ring-orange-200'
                          : 'border-slate-200 opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={p.url}
                        alt={p.caption || establishment.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="h-52 bg-slate-100 flex flex-col items-center justify-center text-slate-400">
            <BedDouble className="w-10 h-10 mb-2" />
            <span className="text-xs font-bold">Sem fotografias disponíveis</span>
          </div>
        )}

        {/* Header Information */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-[#0A2F5A] text-white text-[11px] font-black uppercase tracking-wide">
                  {establishment.categoryLabel}
                </span>
                {badges.isVerified && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-black inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {badges.verifiedLabel}
                  </span>
                )}
                {badges.isSponsored && (
                  <span className="px-2.5 py-1 rounded-lg bg-orange-100 text-[#FF6B00] text-[11px] font-black inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {badges.sponsoredLabel}
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-[#0A2F5A] leading-tight">
                {establishment.name}
              </h1>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-semibold">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6B00]" />
                  {establishment.neighborhood ? `${establishment.neighborhood}, ` : ''}
                  {establishment.district || establishment.city}, {establishment.province}
                </span>
                <span className="text-sky-700 font-bold">
                  {formatEstablishmentDistanceLabel(distKm)}
                </span>
                {establishment.reviewsCount > 0 && establishment.averageRating !== null && (
                  <span className="inline-flex items-center gap-1 text-amber-600 font-black">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {establishment.averageRating} ({establishment.reviewsCount})
                  </span>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-[11px] text-slate-500 font-bold uppercase block">
                Tarifa por noite
              </span>
              <div className="text-xl sm:text-2xl font-black text-[#FF6B00]">
                {formatPriceBadgeMt(establishment.minPriceMt)}
              </div>
            </div>
          </div>

          {establishment.shortDescription && (
            <p className="text-sm font-semibold text-slate-700 leading-relaxed">
              {establishment.shortDescription}
            </p>
          )}
          {establishment.fullDescription && (
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {establishment.fullDescription}
            </p>
          )}

          {/* Direct Contact CTA Block */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-black text-[#0A2F5A] uppercase tracking-wide">
                CONTACTAR ESTABELECIMENTO
              </span>
              <span className="text-[11px] text-slate-500 font-semibold">
                Contacto directo — sem intermediação de pagamento
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {whatsappUrl && (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center justify-center gap-2 transition"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Directo</span>
                </a>
              )}
              {callHref && (
                <a
                  href={callHref}
                  className="h-11 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black inline-flex items-center justify-center gap-2 transition"
                >
                  <Phone className="w-4 h-4" />
                  <span>Ligar Agora</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => handleOpenInquiry()}
                className="h-11 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <Send className="w-4 h-4" />
                <span>Pedir Informações</span>
              </button>
            </div>

            {(establishment.email || establishment.websiteOrSocial) && (
              <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
                {establishment.email && (
                  <a
                    href={`mailto:${establishment.email}`}
                    className="inline-flex items-center gap-1 hover:text-[#0A2F5A] font-semibold"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>{establishment.email}</span>
                  </a>
                )}
                {establishment.websiteOrSocial && (
                  <span className="font-semibold">{establishment.websiteOrSocial}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Quartos e Opções de Alojamento */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#0A2F5A]">
              Quartos e Opções de Alojamento ({establishment.rooms.length})
            </h2>
            <p className="text-xs text-slate-500">
              Preços transparentes em Meticais (MT). Consulte condições ou promoções por
              quarto.
            </p>
          </div>
        </div>

        {establishment.rooms.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-center space-y-2">
            <p className="text-xs font-bold text-slate-700">
              Tipos de quarto sob consulta directa com o estabelecimento.
            </p>
            <button
              type="button"
              onClick={() => handleOpenInquiry()}
              className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold cursor-pointer"
            >
              CONSULTAR PREÇO E DISPONIBILIDADE
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {establishment.rooms.map((room) => {
              const roomWhatsApp = buildEstablishmentWhatsAppUrl({
                whatsapp: establishment.whatsapp || establishment.phone,
                establishmentName: establishment.name,
                roomName: room.name,
              });
              return (
                <div
                  key={room.id}
                  className="rounded-2xl border border-slate-200 p-4 flex flex-col justify-between gap-3 bg-slate-50/60"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-black uppercase text-[#0A2F5A] bg-blue-50 px-2 py-0.5 rounded">
                          {room.categoryType}
                        </span>
                        <h3 className="text-sm font-black text-slate-900 mt-1">
                          {room.name}
                        </h3>
                      </div>
                      <div className="text-right">
                        {room.promoPriceMt && room.promoPriceMt > 0 ? (
                          <div>
                            {room.pricePerNightMt && (
                              <span className="text-[11px] line-through text-slate-400 block">
                                {formatNightPriceMt(room.pricePerNightMt)}
                              </span>
                            )}
                            <span className="text-sm font-black text-[#FF6B00]">
                              {formatNightPriceMt(room.promoPriceMt)}
                            </span>
                            <span className="text-[10px] font-black text-emerald-700 block">
                              Promoção
                            </span>
                          </div>
                        ) : (
                          <span className="text-sm font-black text-[#FF6B00]">
                            {formatNightPriceMt(room.pricePerNightMt)}
                          </span>
                        )}
                      </div>
                    </div>

                    {room.description && (
                      <p className="text-xs text-slate-600">{room.description}</p>
                    )}

                    <div className="flex flex-wrap gap-2 text-[11px] text-slate-700 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#0A2F5A]" />
                        Máx. {room.maxGuests} hóspede(s)
                      </span>
                      {room.breakfastIncluded && (
                        <span className="text-emerald-700 font-bold">
                          · Pequeno-almoço incluído
                        </span>
                      )}
                      {room.priceSingleGuestMt && (
                        <span>
                          · 1 pessoa: {room.priceSingleGuestMt.toLocaleString('pt-PT')} MT
                        </span>
                      )}
                      {room.priceTwoGuestsMt && (
                        <span>
                          · 2 pessoas: {room.priceTwoGuestsMt.toLocaleString('pt-PT')} MT
                        </span>
                      )}
                      {room.extraGuestFeeMt && (
                        <span>
                          · Hóspede adicional: +{room.extraGuestFeeMt.toLocaleString('pt-PT')} MT
                        </span>
                      )}
                    </div>

                    {room.includedServices.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {room.includedServices.map((srv, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10.5px] font-semibold text-slate-600"
                          >
                            {srv}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => handleOpenInquiry(room.id)}
                      className="flex-1 h-9 px-3 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Pedir Info deste Quarto
                    </button>
                    {roomWhatsApp && (
                      <a
                        href={roomWhatsApp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Comodidades & Localização */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <h2 className="text-base font-black text-[#0A2F5A]">
            Comodidades e Serviços Disponíveis
          </h2>
          {establishment.amenities.length === 0 &&
          establishment.customAmenities.length === 0 ? (
            <p className="text-xs text-slate-500">
              Serviços e comodidades não especificados. Confirme diretamente com o
              estabelecimento.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 text-xs">
              {[...establishment.amenities, ...establishment.customAmenities].map(
                (item, idx) => (
                  <div
                    key={`${item}_${idx}`}
                    className="flex items-center gap-2 p-2 rounded-xl bg-slate-50 border border-slate-100 font-semibold text-slate-700"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{getAmenityLabel(item)}</span>
                  </div>
                )
              )}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-[#0A2F5A]">Localização Física</h2>
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>VER NO MAPA</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="space-y-1.5 text-xs text-slate-700">
            <p>
              <strong>Província:</strong> {establishment.province}
            </p>
            <p>
              <strong>Distrito / Cidade / Município:</strong>{' '}
              {[establishment.district, establishment.city, establishment.municipality]
                .filter(Boolean)
                .join(' · ') || '—'}
            </p>
            {establishment.neighborhood && (
              <p>
                <strong>Bairro:</strong> {establishment.neighborhood}
              </p>
            )}
            {establishment.fullAddress && (
              <p>
                <strong>Endereço:</strong> {establishment.fullAddress}
              </p>
            )}
            {establishment.referencePoint && (
              <p>
                <strong>Ponto de referência:</strong> {establishment.referencePoint}
              </p>
            )}
            <p>
              <strong>Distância aproximada:</strong>{' '}
              <span className="text-sky-700 font-bold">
                {formatEstablishmentDistanceLabel(distKm)}
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* Avaliações e Recomendações Reais */}
      <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#FF6B00]" />
              <span>Avaliações e Recomendações Reais ({reviews.length})</span>
            </h2>
            <p className="text-xs text-slate-500">
              Apenas experiências reais submetidas por utilizadores verificados.
            </p>
          </div>
        </div>

        {reviews.length === 0 ? (
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-500">
            Ainda sem avaliações registadas. Se já se hospedou neste local, partilhe a sua
            experiência abaixo.
          </div>
        ) : (
          <div className="space-y-2.5">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-2xl border border-slate-200 p-3.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <strong className="text-[#0A2F5A]">{rev.reviewerName}</strong>
                    {rev.reviewerMfCode && (
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#0A2F5A] font-bold text-[10px]">
                        {rev.reviewerMfCode}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 font-black text-amber-600">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    {rev.rating}/5
                  </span>
                </div>
                <p className="text-slate-700">{rev.comment}</p>
              </div>
            ))}
          </div>
        )}

        {currentUserId !== establishment.ownerId && (
          <form
            onSubmit={handleSubmitReview}
            className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
          >
            <h3 className="text-xs font-black text-[#0A2F5A]">
              Partilhar experiência neste alojamento
            </h3>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setReviewRating(num)}
                  className="p-1 cursor-pointer"
                  aria-label={`${num} estrelas`}
                >
                  <Star
                    className={`w-5 h-5 ${
                      num <= reviewRating
                        ? 'fill-amber-400 text-amber-500'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Descreva a limpeza, atendimento, localização..."
              className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs"
            />
            {reviewMsg && (
              <p className="text-xs font-bold text-[#0A2F5A]">{reviewMsg}</p>
            )}
            <button
              type="submit"
              disabled={reviewBusy}
              className="h-9 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
            >
              {reviewBusy ? 'A publicar...' : 'Publicar Avaliação'}
            </button>
          </form>
        )}
      </div>

      {/* Nota institucional de não intermediação */}
      <div className="rounded-2xl bg-blue-50/70 border border-blue-200 p-3.5 flex items-start gap-2.5 text-xs text-[#0A2F5A]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="font-semibold">{ONDE_DORMIR_NON_INTERMEDIATION_NOTICE}</p>
      </div>

      {/* Fullscreen Viewer */}
      <OndeDormirFullScreenViewer
        isOpen={fullScreenOpen}
        photos={visiblePhotos}
        initialIndex={selectedIndex}
        title={establishment.name}
        onClose={(lastIdx) => {
          setFullScreenOpen(false);
          setSelectedIndex(lastIdx);
        }}
      />

      {/* Modal: Pedido de Informação Direta (Não vinculativo) */}
      {contactModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#0A2F5A]">
                  Enviar Pedido de Informação
                </h3>
                <p className="text-xs text-slate-500">{establishment.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-900 font-semibold">
              Este pedido é encaminhado diretamente para o estabelecimento. O MOZFÁCIL não
              processa pagamentos nem emite confirmações automáticas de reserva.
            </div>

            <form onSubmit={handleSendInquiry} className="space-y-3 text-xs">
              {establishment.rooms.length > 0 && (
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">
                    Quarto / Opção de interesse (opcional)
                  </span>
                  <select
                    value={selectedRoomId}
                    onChange={(e) => setSelectedRoomId(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">Consulta geral ao estabelecimento</option>
                    {establishment.rooms.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} — {formatNightPriceMt(r.pricePerNightMt)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Seu Nome *</span>
                  <input
                    type="text"
                    required
                    value={reqName}
                    onChange={(e) => setReqName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">
                    Telefone / WhatsApp *
                  </span>
                  <input
                    type="text"
                    required
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}
                    placeholder="+258 84..."
                    className="w-full h-10 px-3 rounded-xl border border-slate-300"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Entrada</span>
                  <input
                    type="date"
                    value={reqDateStart}
                    onChange={(e) => setReqDateStart(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl border border-slate-300"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Saída</span>
                  <input
                    type="date"
                    value={reqDateEnd}
                    onChange={(e) => setReqDateEnd(e.target.value)}
                    className="w-full h-10 px-2 rounded-xl border border-slate-300"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Hóspedes</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={reqGuests}
                    onChange={(e) => setReqGuests(Number(e.target.value || 1))}
                    className="w-full h-10 px-2 rounded-xl border border-slate-300"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">
                  Mensagem / Questões *
                </span>
                <textarea
                  rows={3}
                  required
                  value={reqMessage}
                  onChange={(e) => setReqMessage(e.target.value)}
                  placeholder="Gostaria de confirmar disponibilidade, horário de check-in e condições de estadia..."
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
              </label>

              {inquiryError && (
                <p className="text-rose-600 font-bold">{inquiryError}</p>
              )}
              {inquirySuccess && (
                <p className="text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl">
                  {inquirySuccess}
                </p>
              )}

              <button
                type="submit"
                disabled={inquiryBusy}
                className="w-full h-11 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white font-black cursor-pointer disabled:opacity-60"
              >
                {inquiryBusy ? 'A enviar...' : 'Enviar Pedido de Informação'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Reportar Estabelecimento */}
      {reportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#0A2F5A]">
                Reportar Estabelecimento
              </h3>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="space-y-3 text-xs">
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Motivo</span>
                <select
                  value={reportReason}
                  onChange={(e) =>
                    setReportReason(e.target.value as OndeDormirReport['reason'])
                  }
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="informacao_incorrecta">
                    Informação ou preço incorrecto
                  </option>
                  <option value="estabelecimento_suspeito">
                    Estabelecimento suspeito ou inexistente
                  </option>
                  <option value="fotos_inadequadas">
                    Fotografias impróprias ou enganosas
                  </option>
                  <option value="fora_do_escopo">
                    Não é um alojamento (fora do escopo)
                  </option>
                  <option value="outro">Outro motivo</option>
                </select>
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Detalhes *</span>
                <textarea
                  rows={3}
                  required
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Descreva o problema encontrado..."
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
              </label>

              {reportSentMsg && (
                <p className="text-emerald-700 font-bold bg-emerald-50 p-2.5 rounded-xl">
                  {reportSentMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={reportBusy}
                className="w-full h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black cursor-pointer"
              >
                {reportBusy ? 'A submeter...' : 'Submeter Denúncia'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
