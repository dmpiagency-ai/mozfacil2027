import React, { useMemo, useState } from 'react';
import {
  CalendarCheck,
  Car,
  CheckCircle2,
  Edit3,
  Eye,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  Send,
  Star,
} from 'lucide-react';
import {
  BOOKING_STATUS_LABELS,
  BookingStatus,
  RentACarBooking,
  RentACarVehicle,
  WeddingQuoteRequest,
} from '../../types/rentACar';
import {
  computeOwnerKpis,
  formatPriceMzn,
  getPrimaryDisplayPrice,
  getVehicleAvailabilityBadge,
} from '../../utils/rentACarValidation';
import {
  appendBookingMessageInDb,
  respondWeddingQuoteInDb,
  updateBookingStatusInDb,
  updateVehicleAvailabilityInDb,
} from '../../services/rentACarService';

interface RentACarOwnerDashboardProps {
  currentUserId: string;
  currentUserName: string;
  vehicles: RentACarVehicle[];
  bookings: RentACarBooking[];
  weddingQuotes: WeddingQuoteRequest[];
  onCreateVehicle: () => void;
  onEditVehicle: (vehicle: RentACarVehicle) => void;
  onOpenVehicle: (vehicle: RentACarVehicle) => void;
}

export const RentACarOwnerDashboard: React.FC<RentACarOwnerDashboardProps> = ({
  currentUserId,
  currentUserName,
  vehicles,
  bookings,
  weddingQuotes,
  onCreateVehicle,
  onEditVehicle,
  onOpenVehicle,
}) => {
  const [subTab, setSubTab] = useState<'frota' | 'reservas' | 'eventos'>('frota');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [quoteReplyDrafts, setQuoteReplyDrafts] = useState<Record<string, string>>({});

  const ownerVehicles = useMemo(
    () => vehicles.filter((v) => v.ownerId === currentUserId),
    [vehicles, currentUserId]
  );

  const ownerBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.ownerId === currentUserId || b.requesterId === currentUserId
      ),
    [bookings, currentUserId]
  );

  const kpis = useMemo(
    () =>
      computeOwnerKpis(
        ownerVehicles,
        bookings.filter((b) => b.ownerId === currentUserId)
      ),
    [ownerVehicles, bookings, currentUserId]
  );

  const handleToggleAvailability = async (car: RentACarVehicle) => {
    setBusyId(car.id);
    const next =
      car.availabilityStatus === 'disponivel' ? 'indisponivel' : 'disponivel';
    try {
      await updateVehicleAvailabilityInDb({
        vehicleId: car.id,
        availabilityStatus: next,
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceBooking = async (
    booking: RentACarBooking,
    nextStatus: BookingStatus
  ) => {
    setBusyId(booking.id);
    try {
      await updateBookingStatusInDb({ booking, nextStatus });
    } finally {
      setBusyId(null);
    }
  };

  const handleSendBookingMessage = async (booking: RentACarBooking) => {
    const text = messageDrafts[booking.id] || '';
    if (!text.trim()) return;
    setBusyId(booking.id);
    try {
      const role = booking.ownerId === currentUserId ? 'owner' : 'client';
      await appendBookingMessageInDb({
        booking,
        senderRole: role,
        senderName: currentUserName || 'Utilizador MozFácil',
        text,
      });
      setMessageDrafts((prev) => ({ ...prev, [booking.id]: '' }));
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondQuote = async (
    quote: WeddingQuoteRequest,
    status: WeddingQuoteRequest['status']
  ) => {
    const reply = quoteReplyDrafts[quote.id] || 'Orçamento em análise.';
    setBusyId(quote.id);
    try {
      await respondWeddingQuoteInDb({
        quoteId: quote.id,
        status,
        ownerResponse: reply,
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho e KPIs */}
      <section className="bg-white rounded-3xl border border-neutral-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-[#0A2F5A]">
              Painel do Proprietário &amp; Minhas Reservas
            </h2>
            <p className="text-xs text-neutral-500">
              Faça a gestão das suas viaturas, disponibilidade, 5 fotografias e pedidos de reserva.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateVehicle}
            className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Cadastrar Viatura</span>
          </button>
        </div>

        {/* 6 Indicadores Oficiais */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
          {[
            { label: 'Total viaturas', value: kpis.totalVehicles, color: 'text-[#0A2F5A]' },
            { label: 'Disponíveis', value: kpis.availableVehicles, color: 'text-emerald-700' },
            { label: 'Reservadas', value: kpis.reservedVehicles, color: 'text-amber-600' },
            { label: 'Pedidos pendentes', value: kpis.pendingRequests, color: 'text-[#FF6B00]' },
            { label: 'Confirmadas', value: kpis.confirmedBookings, color: 'text-blue-700' },
            { label: 'Concluídas', value: kpis.completedBookings, color: 'text-neutral-700' },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200/80"
            >
              <span className="text-[11px] font-semibold text-neutral-500 block">
                {kpi.label}
              </span>
              <span className={`text-xl font-black tabular-nums ${kpi.color}`}>
                {kpi.value}
              </span>
            </div>
          ))}
        </div>

        {/* Separadores internos */}
        <div className="flex flex-wrap gap-2 pt-1 border-t border-neutral-100">
          {[
            { id: 'frota', label: `Minhas Viaturas (${ownerVehicles.length})` },
            { id: 'reservas', label: `Reservas (${ownerBookings.length})` },
            { id: 'eventos', label: `Orçamentos Eventos (${weddingQuotes.length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as typeof subTab)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                subTab === t.id
                  ? 'bg-[#0A2F5A] text-white'
                  : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </section>

      {/* ABA 1: MINHAS VIATURAS */}
      {subTab === 'frota' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ownerVehicles.length === 0 ? (
            <div className="col-span-full bg-white rounded-3xl border border-neutral-200 p-8 text-center space-y-2">
              <Car className="w-8 h-8 text-[#FF6B00] mx-auto" />
              <p className="font-bold text-neutral-800 text-sm">
                Ainda não cadastrou nenhuma viatura nesta conta.
              </p>
              <button
                type="button"
                onClick={onCreateVehicle}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-black cursor-pointer"
              >
                Cadastrar Primeira Viatura
              </button>
            </div>
          ) : (
            ownerVehicles.map((car) => {
              const badge = getVehicleAvailabilityBadge(car.availabilityStatus);
              const primaryPrice = getPrimaryDisplayPrice(car);
              return (
                <div
                  key={car.id}
                  className="bg-white rounded-3xl border border-neutral-200 p-4 flex flex-col sm:flex-row gap-4 shadow-xs"
                >
                  <img
                    src={car.photo}
                    alt={car.model}
                    onClick={() => onOpenVehicle(car)}
                    className="w-full sm:w-36 h-32 rounded-2xl object-cover cursor-pointer shrink-0 bg-neutral-100"
                  />
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2 text-xs">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border ${badge.bgClass}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11px] font-semibold text-neutral-500 inline-flex items-center gap-2">
                          <span className="inline-flex items-center gap-0.5">
                            <Eye className="w-3 h-3" /> {car.viewsCount}
                          </span>
                          <span className="inline-flex items-center gap-0.5">
                            <Star className="w-3 h-3 text-[#FF6B00]" /> {car.vehicleRating.toFixed(1)}
                          </span>
                        </span>
                      </div>

                      <h3 className="font-black text-sm text-[#0A2F5A] truncate mt-1">
                        {car.model} ({car.year})
                      </h3>
                      <p className="text-neutral-500">
                        {car.plateNumber} · {car.photos.length}/5 fotos ·{' '}
                        <strong className="text-[#FF6B00]">
                          {formatPriceMzn(primaryPrice.amount)}
                        </strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => onEditVehicle(car)}
                        className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Editar / Fotos</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId === car.id}
                        onClick={() => handleToggleAvailability(car)}
                        className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {car.availabilityStatus === 'disponivel' ? (
                          <>
                            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                            <span>Marcar Indisponível</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Reativar</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ABA 2: RESERVAS E ESTADOS */}
      {subTab === 'reservas' && (
        <div className="space-y-3">
          {ownerBookings.length === 0 ? (
            <div className="bg-white rounded-3xl border border-neutral-200 p-8 text-center text-xs text-neutral-500 font-semibold">
              Sem pedidos de reserva registados no momento.
            </div>
          ) : (
            ownerBookings.map((booking) => {
              const isOwner = booking.ownerId === currentUserId;
              return (
                <div
                  key={booking.id}
                  className="bg-white rounded-3xl border border-neutral-200 p-4 space-y-3 text-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black uppercase px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0A2F5A]">
                        {BOOKING_STATUS_LABELS[booking.status]}
                      </span>
                      <h3 className="font-black text-sm text-[#0A2F5A] mt-1">
                        {booking.vehicleModel}
                      </h3>
                      <p className="text-neutral-600">
                        Cliente: <strong>{booking.clientName}</strong> ({booking.clientPhone})
                      </p>
                      <p className="text-neutral-500">
                        <CalendarCheck className="w-3.5 h-3.5 inline mr-1 text-[#FF6B00]" />
                        {booking.startDateTime.replace('T', ' ')} →{' '}
                        {booking.endDateTime.replace('T', ' ')}
                      </p>
                      <p className="text-neutral-500">
                        Levantamento: {booking.pickupLocation} · Entrega: {booking.returnLocation}
                      </p>
                    </div>

                    {/* Ações do Proprietário / Cliente */}
                    <div className="flex flex-wrap gap-1.5">
                      {isOwner && booking.status === 'PENDENTE' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleAdvanceBooking(booking, 'ACEITE')}
                            className="h-8 px-3 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                          >
                            Aceitar
                          </button>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleAdvanceBooking(booking, 'REJEITADA')}
                            className="h-8 px-3 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            Rejeitar
                          </button>
                        </>
                      )}
                      {isOwner && booking.status === 'ACEITE' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleAdvanceBooking(booking, 'AGUARDANDO_PAGAMENTO')
                            }
                            className="h-8 px-3 rounded-lg bg-amber-500 text-white font-bold cursor-pointer"
                          >
                            Aguardando Pagamento
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdvanceBooking(booking, 'CONFIRMADA')}
                            className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-bold cursor-pointer"
                          >
                            Confirmar Reserva
                          </button>
                        </>
                      )}
                      {isOwner && booking.status === 'AGUARDANDO_PAGAMENTO' && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceBooking(booking, 'CONFIRMADA')}
                          className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-bold cursor-pointer"
                        >
                          Confirmar Pagamento
                        </button>
                      )}
                      {isOwner && booking.status === 'CONFIRMADA' && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceBooking(booking, 'EM_UTILIZACAO')}
                          className="h-8 px-3 rounded-lg bg-[#FF6B00] text-white font-bold cursor-pointer"
                        >
                          Iniciar Utilização
                        </button>
                      )}
                      {isOwner && booking.status === 'EM_UTILIZACAO' && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceBooking(booking, 'CONCLUIDA')}
                          className="h-8 px-3 rounded-lg bg-emerald-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Concluir Devolução</span>
                        </button>
                      )}
                      {(booking.status === 'PENDENTE' ||
                        booking.status === 'ACEITE' ||
                        booking.status === 'AGUARDANDO_PAGAMENTO' ||
                        booking.status === 'CONFIRMADA') && (
                        <button
                          type="button"
                          onClick={() => handleAdvanceBooking(booking, 'CANCELADA')}
                          className="h-8 px-3 rounded-lg bg-neutral-100 text-neutral-700 font-bold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Notas e comunicação direta dentro da reserva */}
                  <div className="pt-2 border-t border-neutral-100 space-y-2">
                    {booking.messages && booking.messages.length > 0 && (
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        {booking.messages.map((m) => (
                          <div
                            key={m.id}
                            className="px-2.5 py-1.5 rounded-lg bg-neutral-50 border border-neutral-200/70"
                          >
                            <strong className="text-[#0A2F5A]">{m.senderName}: </strong>
                            <span>{m.text}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={messageDrafts[booking.id] || ''}
                        onChange={(e) =>
                          setMessageDrafts((prev) => ({
                            ...prev,
                            [booking.id]: e.target.value,
                          }))
                        }
                        placeholder="Enviar nota ou instrução de entrega..."
                        className="flex-1 h-9 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => handleSendBookingMessage(booking)}
                        className="h-9 px-3.5 rounded-xl bg-[#0A2F5A] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>Enviar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ABA 3: ORÇAMENTOS DE CASAMENTOS & EVENTOS */}
      {subTab === 'eventos' && (
        <div className="space-y-3">
          {weddingQuotes.length === 0 ? (
            <div className="bg-white rounded-3xl border border-neutral-200 p-8 text-center text-xs text-neutral-500 font-semibold">
              Nenhum pedido de orçamento de eventos associado.
            </div>
          ) : (
            weddingQuotes.map((q) => (
              <div
                key={q.id}
                className="bg-white rounded-3xl border border-neutral-200 p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-[#0A2F5A]">
                    {q.eventType.toUpperCase()} — {q.eventDate} ({q.vehiclesCount} viatura(s))
                  </strong>
                  <span className="px-2 py-0.5 rounded-md bg-orange-50 text-[#FF6B00] font-bold">
                    {q.status}
                  </span>
                </div>
                <p className="text-neutral-700">
                  Cliente: <strong>{q.clientName}</strong> ({q.clientPhone}) · Local: {q.eventLocation}
                </p>
                <p className="text-neutral-500">
                  Duração: {q.durationLabel} · Serviços: {q.extraServices}
                </p>
                {q.ownerResponse && (
                  <p className="p-2 rounded-lg bg-emerald-50 text-emerald-900 font-semibold">
                    Resposta: {q.ownerResponse}
                  </p>
                )}

                {q.ownerId === currentUserId && q.status === 'PENDENTE' && (
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={quoteReplyDrafts[q.id] || ''}
                      onChange={(e) =>
                        setQuoteReplyDrafts((prev) => ({
                          ...prev,
                          [q.id]: e.target.value,
                        }))
                      }
                      placeholder="Proposta de valor em MT e condições..."
                      className="flex-1 h-9 px-3 rounded-xl bg-neutral-50 border border-neutral-200"
                    />
                    <button
                      type="button"
                      onClick={() => handleRespondQuote(q, 'RESPONDIDO')}
                      className="h-9 px-3.5 rounded-xl bg-[#FF6B00] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Responder</span>
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
