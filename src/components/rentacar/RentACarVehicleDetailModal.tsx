import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Heart,
  MapPin,
  Maximize2,
  MessageCircle,
  Navigation,
  Phone,
  Share2,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  RENTAL_PURPOSE_LIST,
  RentACarReview,
  RentACarVehicle,
  RentalMode,
  RentalPurposeId,
  VehiclePricingConfig,
} from '../../types/rentACar';
import {
  BookedAvailabilitySlot,
  createRentACarBookingInDb,
  incrementVehicleViewsInDb,
  subscribeRentACarReviews,
  submitRentACarReportInDb,
  submitRentACarReviewInDb,
} from '../../services/rentACarService';
import {
  buildRentACarCallUrl,
  buildRentACarWhatsAppUrl,
  formatPriceMzn,
  getAvailablePricingRows,
  getModalityLabel,
  getPrimaryDisplayPrice,
  getRentalClassLabel,
  getVehicleAvailabilityBadge,
  maskPlateIfHidden,
} from '../../utils/rentACarValidation';
import { buildSafetyShareUrl } from '../../utils/moduleSecurityVerification';
import {
  buildDirectionsUrl,
  formatDistanceFromResearcher,
  haversineKm,
} from '../../utils/geoDistance';
import { RentACarFullScreenViewer } from './RentACarFullScreenViewer';

interface RentACarVehicleDetailModalProps {
  vehicle: RentACarVehicle;
  initialPhotoIndex?: number;
  existingSlots: BookedAvailabilitySlot[];
  isSaved: boolean;
  onToggleSave: (vehicleId: string) => void;
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  isRegisteredUser: boolean;
  onRequireAuth?: () => void;
  researcherOrigin: { lat: number; lng: number; isLiveGps: boolean; shortLabel: string };
  onBookingCreated: () => void;
  onClose: () => void;
}

export const RentACarVehicleDetailModal: React.FC<RentACarVehicleDetailModalProps> = ({
  vehicle,
  initialPhotoIndex = 0,
  existingSlots,
  isSaved,
  onToggleSave,
  currentUserId,
  currentUserName,
  currentUserPhone,
  isRegisteredUser,
  onRequireAuth,
  researcherOrigin,
  onBookingCreated,
  onClose,
}) => {
  const photos = useMemo(
    () =>
      vehicle.photos && vehicle.photos.length > 0
        ? vehicle.photos.slice(0, 5)
        : [vehicle.photo].filter(Boolean),
    [vehicle.photo, vehicle.photos]
  );
  const [photoIdx, setPhotoIdx] = useState(
    Math.min(Math.max(0, initialPhotoIndex), Math.max(0, photos.length - 1))
  );
  const [showFullScreen, setShowFullScreen] = useState(false);

  // Condições comerciais selecionáveis
  const pricingRows = useMemo(
    () => getAvailablePricingRows(vehicle.pricing),
    [vehicle.pricing]
  );
  const [selectedPricingKey, setSelectedPricingKey] = useState<
    keyof VehiclePricingConfig
  >(pricingRows[0]?.key || 'perDay');

  const selectedPricingItem = pricingRows.find(
    (r) => r.key === selectedPricingKey
  );
  const primaryPrice = getPrimaryDisplayPrice(vehicle);

  // Booking modal
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [clientName, setClientName] = useState(currentUserName || '');
  const [clientPhone, setClientPhone] = useState(currentUserPhone || '');
  const [modality, setModality] = useState<RentalMode>(
    vehicle.rentalModality === 'com_motorista' ? 'with_driver' : 'self_drive'
  );
  const [startDateTime, setStartDateTime] = useState('');
  const [endDateTime, setEndDateTime] = useState('');
  const [pickupLocation, setPickupLocation] = useState(
    `${vehicle.neighborhood}, ${vehicle.municipality || vehicle.city}`
  );
  const [returnLocation, setReturnLocation] = useState(
    `${vehicle.neighborhood}, ${vehicle.municipality || vehicle.city}`
  );
  const [purpose, setPurpose] = useState<RentalPurposeId>(
    vehicle.purposes[0] || 'uso_pessoal'
  );
  const [destination, setDestination] = useState('');
  const [notes, setNotes] = useState('');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<string | null>(null);

  // Reviews & Report
  const [reviews, setReviews] = useState<RentACarReview[]>([]);
  const [ratingDraft, setRatingDraft] = useState(5);
  const [commentDraft, setCommentDraft] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<string | null>(null);

  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Anúncio enganoso ou preço falso');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSent, setReportSent] = useState(false);

  useEffect(() => {
    incrementVehicleViewsInDb(vehicle.id);
    const unsub = subscribeRentACarReviews(vehicle.id, setReviews);
    return () => unsub();
  }, [vehicle.id]);

  const availabilityBadge = getVehicleAvailabilityBadge(vehicle.availabilityStatus);

  const distanceKm = haversineKm(
    researcherOrigin.lat,
    researcherOrigin.lng,
    vehicle.lat ?? -25.9685,
    vehicle.lng ?? 32.5832
  );
  const distanceLabel = formatDistanceFromResearcher(
    distanceKm,
    researcherOrigin.isLiveGps,
    researcherOrigin.shortLabel
  );

  const gpsUrl = buildDirectionsUrl(researcherOrigin, {
    lat: vehicle.lat ?? -25.9685,
    lng: vehicle.lng ?? 32.5832,
  });

  const whatsAppUrl = buildRentACarWhatsAppUrl({
    whatsapp: vehicle.whatsapp || vehicle.phone,
    vehicleLabel: `${vehicle.brand} ${vehicle.model}`,
    periodLabel:
      startDateTime && endDateTime
        ? `${startDateTime.replace('T', ' ')} até ${endDateTime.replace('T', ' ')}`
        : 'datas a confirmar',
  });
  const callUrl = buildRentACarCallUrl(vehicle.phone || vehicle.whatsapp);

  const sosUrl = buildSafetyShareUrl({
    moduleName: 'MOZFÁCIL Rent a Car',
    subjectName: `${vehicle.ownerName} (${vehicle.model})`,
    details: [
      `Matrícula: ${maskPlateIfHidden(vehicle)}`,
      `Marca/Modelo: ${vehicle.brand} / ${vehicle.model}`,
      vehicle.phone ? `Contacto: ${vehicle.phone}` : 'Contacto via plataforma MozFácil',
    ],
    location: `${vehicle.neighborhood}, ${vehicle.municipality || vehicle.city}, ${vehicle.province}`,
  });

  const handleOpenBooking = () => {
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    setClientName(currentUserName || '');
    setClientPhone(currentUserPhone || '');
    setBookingError(null);
    setBookingSuccess(null);
    setShowBookingModal(true);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    if (!clientName.trim() || !clientPhone.trim() || !startDateTime || !endDateTime) {
      setBookingError('Preencha nome, contacto e datas/horas de início e devolução.');
      return;
    }
    if (Date.parse(endDateTime) <= Date.parse(startDateTime)) {
      setBookingError('A data/hora de devolução deve ser posterior ao início.');
      return;
    }

    setBookingBusy(true);
    setBookingError(null);
    try {
      await createRentACarBookingInDb({
        booking: {
          vehicleId: vehicle.id,
          vehicleModel: vehicle.model,
          vehiclePlate: vehicle.plateNumber,
          ownerId: vehicle.ownerId,
          ownerName: vehicle.ownerName,
          requesterId: currentUserId,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          modality,
          startDateTime,
          endDateTime,
          pickupLocation: pickupLocation.trim(),
          returnLocation: returnLocation.trim(),
          purpose,
          destination: destination.trim(),
          notes: notes.trim(),
          estimatedRateLabel: selectedPricingItem
            ? `${selectedPricingItem.label}: ${selectedPricingItem.valueLabel}`
            : formatPriceMzn(primaryPrice.amount),
        },
        existingSlots,
      });
      setBookingSuccess(
        'Pedido de reserva registado como PENDENTE. Pode acompanhar a resposta do proprietário no painel ou contactar directamente.'
      );
      setShowBookingModal(false);
      onBookingCreated();
    } catch (err) {
      setBookingError(
        err instanceof Error ? err.message : 'Não foi possível concluir o pedido de reserva.'
      );
    } finally {
      setBookingBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    if (!commentDraft.trim()) return;
    setReviewFeedback(null);
    try {
      await submitRentACarReviewInDb({
        vehicleId: vehicle.id,
        ownerId: vehicle.ownerId,
        reviewerUserId: currentUserId,
        reviewerName: currentUserName || 'Cliente MozFácil',
        rating: ratingDraft,
        comment: commentDraft,
      });
      setCommentDraft('');
      setReviewFeedback('Avaliação publicada com sucesso.');
    } catch (err) {
      setReviewFeedback(
        err instanceof Error ? err.message : 'Não foi possível enviar avaliação.'
      );
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    await submitRentACarReportInDb({
      vehicleId: vehicle.id,
      vehicleModel: vehicle.model,
      reporterId: currentUserId,
      reporterName: currentUserName || 'Utilizador MozFácil',
      reason: reportReason,
      details: reportDetails,
    });
    setReportSent(true);
    setShowReportModal(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[120] bg-neutral-100 overflow-y-auto"
    >
      {/* Top Bar Corporativa */}
      <header className="sticky top-0 z-30 bg-[#0A2F5A] text-white border-b border-white/15 px-3 sm:px-6 h-14 flex items-center justify-between gap-3 shadow-sm">
        <button
          type="button"
          onClick={onClose}
          className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <span className="font-extrabold text-xs sm:text-sm truncate">
          {vehicle.model}
        </span>

        <button
          type="button"
          onClick={() => onToggleSave(vehicle.id)}
          aria-label="Guardar viatura"
          className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${
              isSaved ? 'fill-rose-500 text-rose-500' : 'text-white'
            }`}
          />
        </button>
      </header>

      <main className="max-w-5xl mx-auto p-3 sm:p-6 space-y-5 pb-20">
        {bookingSuccess && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{bookingSuccess}</span>
          </div>
        )}
        {reportSent && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
            Denúncia registada para análise administrativa da equipa MOZFÁCIL.
          </div>
        )}

        {/* SECÇÃO A — GALERIA VISUAL DA VIATURA */}
        <section className="bg-white rounded-3xl border border-neutral-200 overflow-hidden shadow-xs">
          <div className="relative h-72 sm:h-[430px] bg-neutral-900 flex items-center justify-center overflow-hidden">
            <img
              src={photos[photoIdx] || vehicle.photo}
              alt={`${vehicle.model} - Fotografia ${photoIdx + 1}`}
              onClick={() => setShowFullScreen(true)}
              className="w-full h-full object-cover cursor-pointer"
            />

            <div className="absolute top-3 right-3 h-8 px-3 rounded-full bg-black/65 text-white text-xs font-bold flex items-center border border-white/20 tabular-nums">
              {photoIdx + 1} / {photos.length}
            </div>

            <button
              type="button"
              onClick={() => setShowFullScreen(true)}
              aria-label="Expandir fotografias em tela cheia"
              className="absolute bottom-3 right-3 h-9 px-3 rounded-xl bg-black/65 hover:bg-black/85 text-white text-xs font-bold inline-flex items-center gap-1.5 border border-white/20 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Tela cheia</span>
            </button>

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPhotoIdx((p) => (p - 1 + photos.length) % photos.length)
                  }
                  aria-label="Foto anterior"
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((p) => (p + 1) % photos.length)}
                  aria-label="Próxima foto"
                  className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>

          {photos.length > 1 && (
            <div className="grid grid-cols-5 gap-2 p-3 bg-neutral-50 border-t border-neutral-100">
              {photos.map((url, idx) => (
                <button
                  key={`${vehicle.id}-gal-${idx}`}
                  type="button"
                  onClick={() => setPhotoIdx(idx)}
                  className={`h-14 sm:h-18 rounded-xl overflow-hidden border-2 cursor-pointer transition ${
                    idx === photoIdx
                      ? 'border-[#FF6B00] ring-1 ring-[#FF6B00]'
                      : 'border-transparent opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={url}
                    alt={`${vehicle.model} miniatura ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* SECÇÃO B + ACÇÕES PRINCIPAIS */}
        <section className="bg-white rounded-3xl border border-neutral-200 p-4 sm:p-6 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${availabilityBadge.bgClass}`}
                >
                  <span className={`w-2 h-2 rounded-full ${availabilityBadge.dotClass}`} />
                  {availabilityBadge.label}
                </span>
                {vehicle.verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0A2F5A] bg-blue-50 px-2 py-0.5 rounded-md">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#FF6B00]" />
                    Verificada
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-black text-[#0A2F5A]">
                {vehicle.model} · {vehicle.year}
              </h1>

              <p className="text-xs text-neutral-600 flex flex-wrap items-center gap-2">
                <span>Marca: <strong>{vehicle.brand}</strong></span>
                <span>·</span>
                <span>Cor: <strong>{vehicle.color}</strong></span>
                <span>·</span>
                <span>Categoria: <strong>{vehicle.categoryLabel}</strong></span>
                <span>·</span>
                <span>Matrícula: <strong className="font-mono">{maskPlateIfHidden(vehicle)}</strong></span>
              </p>
            </div>

            <div className="sm:text-right shrink-0">
              <span className="block text-[11px] text-neutral-500 font-semibold">
                {selectedPricingItem?.label || 'Tarifa base'}
              </span>
              <span className="text-2xl font-black text-[#FF6B00] tabular-nums">
                {selectedPricingItem
                  ? selectedPricingItem.valueLabel
                  : formatPriceMzn(primaryPrice.amount)}
              </span>
            </div>
          </div>

          {/* Botão Primário RESERVAR VIATURA + Contactos condicionais */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleOpenBooking}
              className="sm:col-span-5 h-12 rounded-2xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>RESERVAR VIATURA</span>
            </button>

            {whatsAppUrl && (
              <a
                href={whatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="sm:col-span-3 h-12 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>WhatsApp</span>
              </a>
            )}

            {callUrl && (
              <a
                href={callUrl}
                className="sm:col-span-2 h-12 rounded-2xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                <span>Ligar</span>
              </a>
            )}

            <a
              href={sosUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="sm:col-span-2 h-12 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4 text-[#FF6B00]" />
              <span>Partilhar SOS</span>
            </a>
          </div>
        </section>

        {/* SECÇÃO C + D + E EM GRELHA LIMPA */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Características Técnicas */}
          <section className="bg-white rounded-3xl border border-neutral-200 p-5 space-y-3">
            <h2 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
              Características Técnicas
            </h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-neutral-50">
                <span className="text-neutral-500 block">Combustível</span>
                <strong className="text-neutral-900">{vehicle.fuel}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50">
                <span className="text-neutral-500 block">Transmissão</span>
                <strong className="text-neutral-900">{vehicle.transmission}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50">
                <span className="text-neutral-500 block">Tracção</span>
                <strong className="text-neutral-900">{vehicle.traction}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-neutral-50">
                <span className="text-neutral-500 block">Capacidade</span>
                <strong className="text-neutral-900">
                  {vehicle.seats} lugares · {vehicle.doors} portas
                </strong>
              </div>
              {vehicle.engineCc && (
                <div className="p-2.5 rounded-xl bg-neutral-50">
                  <span className="text-neutral-500 block">Cilindrada</span>
                  <strong className="text-neutral-900">{vehicle.engineCc}</strong>
                </div>
              )}
              {vehicle.trunkCapacity && (
                <div className="p-2.5 rounded-xl bg-neutral-50">
                  <span className="text-neutral-500 block">Bagageira</span>
                  <strong className="text-neutral-900">{vehicle.trunkCapacity}</strong>
                </div>
              )}
            </div>

            {vehicle.equipments.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {vehicle.equipments.map((eq) => (
                  <span
                    key={eq}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-700"
                  >
                    {eq}
                  </span>
                ))}
              </div>
            )}

            {vehicle.description && (
              <p className="text-xs text-neutral-600 leading-relaxed pt-1">
                {vehicle.description}
              </p>
            )}
          </section>

          {/* Condições Comerciais, Modalidades & Localização */}
          <section className="bg-white rounded-3xl border border-neutral-200 p-5 space-y-4">
            <div>
              <h2 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide mb-2">
                Modalidade, Classes e Tarifas
              </h2>
              <p className="text-xs font-bold text-neutral-800 mb-2">
                Modalidade: <span className="text-[#FF6B00]">{getModalityLabel(vehicle.rentalModality)}</span>
                {vehicle.pricing?.driverIncluded ? ' (motorista incluído)' : ''}
              </p>

              <div className="flex flex-wrap gap-1.5 mb-3">
                {vehicle.rentalClasses.map((cl) => (
                  <span
                    key={cl}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-blue-50 text-[#0A2F5A]"
                  >
                    {getRentalClassLabel(cl)}
                  </span>
                ))}
              </div>

              {pricingRows.length > 0 ? (
                <div className="space-y-1.5">
                  {pricingRows.map((row) => (
                    <button
                      key={row.key}
                      type="button"
                      onClick={() => setSelectedPricingKey(row.key)}
                      className={`w-full px-3 py-2 rounded-xl border text-xs flex items-center justify-between cursor-pointer transition ${
                        selectedPricingKey === row.key
                          ? 'bg-orange-50 border-[#FF6B00] text-[#0A2F5A] font-extrabold'
                          : 'bg-neutral-50 border-neutral-200 text-neutral-700 font-semibold'
                      }`}
                    >
                      <span>{row.label}</span>
                      <span className="tabular-nums">{row.valueLabel}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
                  O valor final depende de confirmação do proprietário consoante o tipo de serviço ou percurso.
                </div>
              )}
            </div>

            {/* Localização Física & GPS */}
            <div className="pt-3 border-t border-neutral-100 space-y-2">
              <h3 className="text-xs font-black text-[#0A2F5A] uppercase tracking-wide">
                Localização e Levantamento
              </h3>
              <p className="text-xs text-neutral-700 flex items-start gap-1.5">
                <MapPin className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" />
                <span>
                  {vehicle.neighborhood}, {vehicle.municipality || vehicle.city}, {vehicle.province}
                  {vehicle.referencePoint ? ` (${vehicle.referencePoint})` : ''}
                </span>
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-neutral-600">{distanceLabel}</span>
                <a
                  href={gpsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3.5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-bold inline-flex items-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Abrir localização no GPS</span>
                </a>
              </div>
              {vehicle.deliveryAvailable && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  Entrega disponível noutro local mediante acordo com o proprietário.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* AVALIAÇÕES & DENÚNCIA */}
        <section className="bg-white rounded-3xl border border-neutral-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
              Avaliações de Clientes ({reviews.length + vehicle.reviewsCount})
            </h2>
            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="text-xs font-bold text-neutral-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Reportar anúncio</span>
            </button>
          </div>

          {reviews.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200/80 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <strong className="text-[#0A2F5A]">{rev.reviewerName}</strong>
                    <span className="font-bold text-[#FF6B00] inline-flex items-center gap-0.5">
                      <Star className="w-3.5 h-3.5 fill-[#FF6B00]" /> {rev.rating}
                    </span>
                  </div>
                  <p className="text-neutral-600">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}

          {currentUserId !== vehicle.ownerId && (
            <form onSubmit={handleSubmitReview} className="flex flex-col sm:flex-row gap-2 pt-1">
              <select
                value={ratingDraft}
                onChange={(e) => setRatingDraft(Number(e.target.value))}
                className="h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} ★
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={commentDraft}
                onChange={(e) => setCommentDraft(e.target.value)}
                placeholder="Deixe uma breve avaliação sobre a sua experiência..."
                className="flex-1 h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
              />
              <button
                type="submit"
                className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-bold cursor-pointer"
              >
                Avaliar
              </button>
            </form>
          )}
          {reviewFeedback && (
            <p className="text-xs font-bold text-[#0A2F5A]">{reviewFeedback}</p>
          )}
        </section>
      </main>

      {/* MODAL RESERVAR VIATURA */}
      {showBookingModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[140] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-neutral-200 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#0A2F5A]">
                  RESERVAR VIATURA
                </h3>
                <p className="text-xs text-neutral-500">{vehicle.model}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitBooking} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Nome do cliente *</label>
                  <input
                    required
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Contacto telefónico *</label>
                  <input
                    required
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="+258 84 ..."
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {vehicle.rentalModality !== 'sem_motorista' && (
                  <button
                    type="button"
                    onClick={() => setModality('with_driver')}
                    className={`h-10 rounded-xl font-bold border cursor-pointer ${
                      modality === 'with_driver'
                        ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                    }`}
                  >
                    Com motorista
                  </button>
                )}
                {vehicle.rentalModality !== 'com_motorista' && (
                  <button
                    type="button"
                    onClick={() => setModality('self_drive')}
                    className={`h-10 rounded-xl font-bold border cursor-pointer ${
                      modality === 'self_drive'
                        ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                        : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                    }`}
                  >
                    Sem motorista
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Início (Data e Hora) *</label>
                  <input
                    required
                    type="datetime-local"
                    value={startDateTime}
                    onChange={(e) => setStartDateTime(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Devolução (Data e Hora) *</label>
                  <input
                    required
                    type="datetime-local"
                    value={endDateTime}
                    onChange={(e) => setEndDateTime(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Local de levantamento *</label>
                  <input
                    required
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => setPickupLocation(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Local de entrega *</label>
                  <input
                    required
                    type="text"
                    value={returnLocation}
                    onChange={(e) => setReturnLocation(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Finalidade do aluguer</label>
                  <select
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as RentalPurposeId)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold"
                  >
                    {RENTAL_PURPOSE_LIST.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">Destino (se aplicável)</label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Ex: Ponta do Ouro / Beira"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-neutral-700 block mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Detalhes adicionais sobre horário, motorista ou entrega..."
                  className="w-full p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold resize-none"
                />
              </div>

              {bookingError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                  {bookingError}
                </div>
              )}

              <button
                type="submit"
                disabled={bookingBusy}
                className="w-full h-11 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] disabled:opacity-60 text-white font-black text-xs sm:text-sm cursor-pointer"
              >
                {bookingBusy ? 'A verificar disponibilidade...' : 'Confirmar Pedido de Reserva'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DENÚNCIA */}
      {showReportModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[145] bg-black/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-[#0A2F5A]">Reportar Anúncio</h3>
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="text-neutral-500 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmitReport} className="space-y-3 text-xs">
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold"
              >
                <option value="Anúncio enganoso ou preço falso">Anúncio enganoso ou preço falso</option>
                <option value="Viatura indisponível / já vendida">Viatura indisponível / já vendida</option>
                <option value="Suspeita de fraude ou burla">Suspeita de fraude ou burla</option>
                <option value="Outro problema">Outro problema</option>
              </select>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Descreva brevemente o ocorrido..."
                className="w-full p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
              />
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-rose-600 text-white font-bold cursor-pointer"
              >
                Enviar Denúncia
              </button>
            </form>
          </div>
        </div>
      )}

      {/* VISUALIZADOR EM TELA CHEIA ESTRITAMENTE LIMPO */}
      {showFullScreen && (
        <RentACarFullScreenViewer
          photos={photos}
          activeIndex={photoIdx}
          vehicleTitle={vehicle.model}
          onIndexChange={setPhotoIdx}
          onClose={() => setShowFullScreen(false)}
        />
      )}
    </div>
  );
};
