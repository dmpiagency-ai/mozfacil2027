import React, { useMemo, useState } from 'react';
import { ArrowRight, Calendar, Clock, CreditCard, Ticket } from 'lucide-react';
import { ViagensDigitalTicket, ViagensReservation } from '../../types/viagens';
import { formatViagensMzn, getReservationStageLabel } from '../../utils/viagensLogic';
import { ViagensDigitalPassCard } from './ViagensDigitalPassCard';

type MyTripsFilter = 'upcoming' | 'confirmed' | 'history' | 'cancelled';

interface ViagensMyTicketsProps {
  isAuthenticated: boolean;
  passengerMzfId: string;
  reservations: ViagensReservation[];
  tickets: ViagensDigitalTicket[];
  onResumeReservation: (reservation: ViagensReservation) => void;
  onRequireAuth: () => void;
}

export const ViagensMyTickets: React.FC<ViagensMyTicketsProps> = ({
  isAuthenticated,
  passengerMzfId,
  reservations,
  tickets,
  onResumeReservation,
  onRequireAuth,
}) => {
  const [filter, setFilter] = useState<MyTripsFilter>('upcoming');

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredTickets = useMemo(() => {
    switch (filter) {
      case 'upcoming':
        return tickets.filter(
          (t) => t.status === 'valid' && t.departureDate >= todayIso
        );
      case 'confirmed':
        return tickets.filter((t) => t.status === 'valid');
      case 'history':
        return tickets.filter(
          (t) => t.status === 'used' || (t.status === 'valid' && t.departureDate < todayIso)
        );
      case 'cancelled':
        return tickets.filter((t) => t.status === 'cancelled');
      default:
        return tickets;
    }
  }, [tickets, filter, todayIso]);

  const pendingReservations = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.stage !== 'confirmed_ticket_issued' &&
          r.stage !== 'cancelled' &&
          r.stage !== 'expired' &&
          r.stage !== 'refunded_stage1'
      ),
    [reservations]
  );

  const cancelledReservations = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.stage === 'cancelled' ||
          r.stage === 'expired' ||
          r.stage === 'refunded_stage1'
      ),
    [reservations]
  );

  if (!isAuthenticated) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
        <Ticket className="w-10 h-10 text-[#FF6B00] mx-auto" />
        <h3 className="text-base font-black text-[#0A2F5A]">
          Aceda aos seus Bilhetes Digitais
        </h3>
        <p className="text-xs text-slate-600 max-w-md mx-auto">
          Inicie sessão com o seu Cadastro Geral MOZFÁCIL para consultar os seus bilhetes, QR Codes e histórico de viagens.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A2F5A] hover:bg-[#082446] text-white text-xs font-extrabold cursor-pointer"
        >
          Entrar / Criar Conta MOZFÁCIL
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header + MZF ID */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-[#0A2F5A]">Minhas Viagens</h3>
          <p className="text-xs text-slate-500">
            Identidade Digital MZF associada:{' '}
            <strong className="font-mono text-[#0A2F5A]">{passengerMzfId}</strong>
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'upcoming' as const, label: 'Próximas viagens' },
            { id: 'confirmed' as const, label: 'Bilhetes confirmados' },
            { id: 'history' as const, label: 'Histórico de viagens' },
            { id: 'cancelled' as const, label: 'Bilhetes cancelados' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#0A2F5A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Reservations in Progress (2-step payment) */}
      {filter === 'upcoming' && pendingReservations.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-black uppercase tracking-wider text-[#FF6B00] px-1">
            Reservas em Curso (Pagamentos Pendentes)
          </h4>
          <div className="grid grid-cols-1 gap-3">
            {pendingReservations.map((res) => (
              <div
                key={res.id}
                className="bg-white rounded-2xl border-2 border-[#FF6B00]/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-[#FF6B00]">
                      {res.carrierName}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400">
                      #{res.id.slice(-6).toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm font-black text-[#0A2F5A]">
                    {res.originProvince} → {res.destinationProvince}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#FF6B00]" />
                      {res.departureDate}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#FF6B00]" />
                      {res.departureTime}
                    </span>
                    <span>
                      Lugar(es): <strong>{res.seatNumbers.join(', ')}</strong>
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#0A2F5A] pt-0.5">
                    {getReservationStageLabel(res.stage)} · Taxa MF: {res.mozfacilFeeCredits} cr. · Bilhete:{' '}
                    {formatViagensMzn(res.ticketTotalMzn)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onResumeReservation(res)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Continuar Pagamento</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Digital Tickets List */}
      {filteredTickets.length > 0 ? (
        <div className="space-y-4">
          {filteredTickets.map((ticket) => (
            <ViagensDigitalPassCard key={ticket.id} ticket={ticket} />
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <Ticket className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-700">
            Nenhum bilhete encontrado nesta categoria.
          </p>
          <p className="text-xs text-slate-500">
            Pesquise uma viagem interprovincial no separador Pesquisar para reservar o seu lugar.
          </p>
        </div>
      )}

      {/* Cancelled reservations summary when viewing cancelled */}
      {filter === 'cancelled' && cancelledReservations.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-500 px-1">
            Reservas Canceladas / Expiradas
          </h4>
          {cancelledReservations.map((res) => (
            <div
              key={res.id}
              className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap items-center justify-between gap-2"
            >
              <div>
                <strong className="text-[#0A2F5A]">
                  {res.originProvince} → {res.destinationProvince} ({res.departureDate})
                </strong>
                <p className="text-slate-600">{getReservationStageLabel(res.stage)}</p>
                {res.refundReference && (
                  <p className="text-emerald-700 font-semibold">
                    Reembolso Taxa MF: {res.refundReference}
                  </p>
                )}
              </div>
              <span className="font-mono text-slate-500">#{res.id.slice(-6).toUpperCase()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
