import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Crown,
  MapPin,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { RentACarVehicle, WeddingQuoteRequest } from '../../types/rentACar';
import {
  formatPriceMzn,
  getPrimaryDisplayPrice,
} from '../../utils/rentACarValidation';
import { submitWeddingQuoteInDb } from '../../services/rentACarService';

interface RentACarWeddingsViewProps {
  vehicles: RentACarVehicle[];
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  isRegisteredUser: boolean;
  onRequireAuth?: () => void;
  onOpenVehicle: (vehicle: RentACarVehicle) => void;
}

type EventRoleFilter =
  | 'all'
  | 'noivos'
  | 'cortejo'
  | 'convidados'
  | 'luxo'
  | 'executivas';

export const RentACarWeddingsView: React.FC<RentACarWeddingsViewProps> = ({
  vehicles,
  currentUserId,
  currentUserName,
  currentUserPhone,
  isRegisteredUser,
  onRequireAuth,
  onOpenVehicle,
}) => {
  const [roleFilter, setRoleFilter] = useState<EventRoleFilter>('all');
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [selectedQuoteVehicle, setSelectedQuoteVehicle] =
    useState<RentACarVehicle | null>(null);

  const [clientName, setClientName] = useState(currentUserName || '');
  const [clientPhone, setClientPhone] = useState(currentUserPhone || '');
  const [eventType, setEventType] =
    useState<WeddingQuoteRequest['eventType']>('casamento');
  const [eventDate, setEventDate] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [durationLabel, setDurationLabel] = useState('6 horas');
  const [vehiclesCount, setVehiclesCount] = useState('1');
  const [needsDriver, setNeedsDriver] = useState(true);
  const [extraServices, setExtraServices] = useState(
    'Decoração floral discreta e motorista uniformizado'
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [quoteSuccess, setQuoteSuccess] = useState<string | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  const eventVehicles = useMemo(() => {
    return vehicles.filter((v) => {
      if (
        v.approvalStatus === 'rejeitada' ||
        v.approvalStatus === 'suspensa' ||
        v.availabilityStatus === 'suspensa'
      ) {
        return false;
      }
      const isEventCar =
        v.rentalClasses.includes('casamentos_cerimonias') ||
        v.rentalClasses.includes('luxo') ||
        v.rentalClasses.includes('executiva') ||
        v.purposes.includes('casamentos') ||
        v.purposes.includes('cerimonias_oficiais') ||
        v.purposes.includes('eventos_empresariais') ||
        Boolean(v.weddingFeatures?.especialCasamentos);

      if (!isEventCar) return false;

      if (roleFilter === 'noivos') {
        return (
          Boolean(v.weddingFeatures?.transporteNoivos) ||
          v.rentalClasses.includes('luxo')
        );
      }
      if (roleFilter === 'cortejo') {
        return (
          Boolean(v.weddingFeatures?.servicoCortejo) ||
          v.rentalClasses.includes('casamentos_cerimonias')
        );
      }
      if (roleFilter === 'convidados') {
        return (
          Boolean(v.weddingFeatures?.transporteConvidados) || v.seats >= 7
        );
      }
      if (roleFilter === 'luxo') {
        return (
          v.rentalClasses.includes('luxo') || v.rentalClasses.includes('premium')
        );
      }
      if (roleFilter === 'executivas') {
        return v.rentalClasses.includes('executiva');
      }
      return true;
    });
  }, [vehicles, roleFilter]);

  const openQuoteModal = (vehicle: RentACarVehicle | null) => {
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    setSelectedQuoteVehicle(vehicle);
    setClientName(currentUserName || '');
    setClientPhone(currentUserPhone || '');
    setQuoteError(null);
    setQuoteSuccess(null);
    setShowQuoteForm(true);
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    if (!clientName.trim() || !clientPhone.trim() || !eventDate || !eventLocation.trim()) {
      setQuoteError('Preencha nome, contacto, data e local do evento.');
      return;
    }

    setSubmitting(true);
    setQuoteError(null);
    try {
      await submitWeddingQuoteInDb({
        vehicleId: selectedQuoteVehicle?.id,
        vehicleModel: selectedQuoteVehicle?.model,
        ownerId: selectedQuoteVehicle?.ownerId || 'fleet-cerimonial-moz',
        requesterId: currentUserId,
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        eventType,
        eventDate,
        eventLocation: eventLocation.trim(),
        durationLabel: durationLabel.trim() || 'A combinar',
        vehiclesCount: Math.max(1, Number(vehiclesCount) || 1),
        needsDriver,
        extraServices: extraServices.trim(),
        notes: notes.trim(),
      });
      setQuoteSuccess(
        'Pedido de orçamento enviado com sucesso. O proprietário irá responder com os detalhes e valores confirmados.'
      );
      setShowQuoteForm(false);
    } catch (err) {
      setQuoteError(
        err instanceof Error ? err.message : 'Erro ao enviar pedido de orçamento.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Banner Dedicado Casamentos & Eventos */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0A2F5A] via-[#0d3b70] to-[#0A2F5A] text-white p-5 sm:p-7 border border-[#0A2F5A] shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FF6B00] bg-white/10 px-3 py-1 rounded-full">
              <Crown className="w-3.5 h-3.5" />
              <span>Casamentos, Cerimónias &amp; Eventos</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              Frota distinta para o dia mais importante
            </h2>
            <p className="text-xs sm:text-sm text-blue-100 leading-relaxed">
              Transporte de noivos, cortejo nupcial, carrinhas executivas para convidados,
              cerimónias oficiais e eventos empresariais com motorista uniformizado e
              pacotes sob medida.
            </p>
          </div>

          <button
            type="button"
            onClick={() => openQuoteModal(null)}
            className="h-11 px-5 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer shrink-0"
          >
            <Sparkles className="w-4 h-4" />
            <span>Pedir Orçamento para Evento</span>
          </button>
        </div>

        {/* Filtros por finalidade cerimonial */}
        <div className="mt-5 flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Todas para Eventos' },
              { id: 'noivos', label: 'Viaturas de Noivos' },
              { id: 'cortejo', label: 'Cortejo Nupcial' },
              { id: 'convidados', label: 'Transporte de Convidados' },
              { id: 'luxo', label: 'Viaturas de Luxo' },
              { id: 'executivas', label: 'Executivas & Protocolo' },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setRoleFilter(chip.id)}
              className={`h-8 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
                roleFilter === chip.id
                  ? 'bg-[#FF6B00] text-white'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>
      </section>

      {quoteSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{quoteSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setQuoteSuccess(null)}
            className="font-bold text-emerald-800 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Grid visual de viaturas para eventos */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {eventVehicles.length === 0 ? (
          <div className="col-span-full bg-white rounded-3xl border border-neutral-200 p-8 text-center space-y-2">
            <p className="font-bold text-neutral-800">
              Nenhuma viatura encontrada nesta categoria de evento.
            </p>
            <button
              type="button"
              onClick={() => setRoleFilter('all')}
              className="px-4 py-2 rounded-xl bg-[#0A2F5A] text-white text-xs font-bold cursor-pointer"
            >
              Mostrar todas as viaturas de eventos
            </button>
          </div>
        ) : (
          eventVehicles.map((car) => {
            const weddingPrice =
              car.pricing?.wedding || car.pricing?.event || getPrimaryDisplayPrice(car).amount;
            const hasSpecialDecor = Boolean(car.weddingFeatures?.decoracaoEspecial);
            const hasUniformDriver = Boolean(car.weddingFeatures?.motoristaUniformizado);

            return (
              <article
                key={car.id}
                className="bg-white rounded-3xl border border-neutral-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
              >
                <div
                  onClick={() => onOpenVehicle(car)}
                  className="relative h-60 bg-neutral-900 overflow-hidden cursor-pointer"
                >
                  <img
                    src={car.photo}
                    alt={car.model}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-500"
                  />
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-extrabold text-[#0A2F5A] text-base leading-snug">
                        {car.model}
                      </h3>
                      {car.verified && (
                        <ShieldCheck
                          className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5"
                          aria-label="Viatura verificada"
                        />
                      )}
                    </div>

                    <p className="text-xs text-neutral-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                      <span>
                        {car.municipality || car.city}, {car.province}
                      </span>
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] font-semibold text-neutral-700">
                      <span className="px-2 py-0.5 rounded-md bg-neutral-100 inline-flex items-center gap-1">
                        <Users className="w-3 h-3" /> {car.seats} lugares
                      </span>
                      {hasUniformDriver && (
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 text-[#0A2F5A]">
                          Motorista uniformizado
                        </span>
                      )}
                      {hasSpecialDecor && (
                        <span className="px-2 py-0.5 rounded-md bg-orange-50 text-[#FF6B00]">
                          Decoração especial
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[10px] text-neutral-400 font-semibold">
                        Tarifa evento / dia
                      </span>
                      <span className="font-black text-sm text-[#0A2F5A] tabular-nums">
                        {weddingPrice ? formatPriceMzn(weddingPrice) : 'Sob orçamento'}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openQuoteModal(car)}
                        className="h-9 px-3 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-[#FF6B00] text-xs font-extrabold cursor-pointer"
                      >
                        Orçamento
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenVehicle(car)}
                        className="h-9 px-3 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-bold cursor-pointer"
                      >
                        Ver
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Modal Pedido de Orçamento para Eventos */}
      {showQuoteForm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-neutral-200 space-y-4 my-auto">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
              <div>
                <h3 className="text-base sm:text-lg font-black text-[#0A2F5A]">
                  Pedido de Orçamento — Evento
                </h3>
                <p className="text-xs text-neutral-500">
                  {selectedQuoteVehicle
                    ? `Viatura selecionada: ${selectedQuoteVehicle.model}`
                    : 'Solicite uma proposta personalizada para o seu evento.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuoteForm(false)}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitQuote} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Nome completo *
                  </label>
                  <input
                    required
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Contacto telefónico *
                  </label>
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Tipo de evento *
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) =>
                      setEventType(
                        e.target.value as WeddingQuoteRequest['eventType']
                      )
                    }
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  >
                    <option value="casamento">Casamento</option>
                    <option value="cerimonia_oficial">Cerimónia oficial</option>
                    <option value="evento_empresarial">Evento empresarial</option>
                    <option value="aniversario">Aniversário / Gala</option>
                    <option value="outro">Outro evento</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Data do evento *
                  </label>
                  <input
                    required
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-neutral-700 block mb-1">
                  Local do evento / Igreja / Salão *
                </label>
                <input
                  required
                  type="text"
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder="Ex: Polana Cimento -> Costa do Sol, Maputo"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Duração estimada
                  </label>
                  <input
                    type="text"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="Ex: 8 horas ou 1 dia"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Nº de viaturas
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={vehiclesCount}
                    onChange={(e) => setVehiclesCount(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-neutral-50 border border-neutral-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needsDriver}
                  onChange={(e) => setNeedsDriver(e.target.checked)}
                  className="w-4 h-4 accent-[#FF6B00]"
                />
                <span className="font-bold text-neutral-800">
                  Necessita motorista profissional uniformizado
                </span>
              </label>

              <div>
                <label className="font-bold text-neutral-700 block mb-1">
                  Serviços adicionais desejados
                </label>
                <input
                  type="text"
                  value={extraServices}
                  onChange={(e) => setExtraServices(e.target.value)}
                  placeholder="Decoração, cortejo, transfer de convidados..."
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-neutral-700 block mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Horário de chegada, percurso ou exigências..."
                  className="w-full p-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold resize-none"
                />
              </div>

              {quoteError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                  {quoteError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] disabled:opacity-60 text-white font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'A enviar pedido...' : 'Enviar Pedido de Orçamento'}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
