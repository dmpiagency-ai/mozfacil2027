import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Printer,
  QrCode,
  ShieldCheck,
  Ticket,
  User,
} from 'lucide-react';
import { ViagensDigitalTicket } from '../../types/viagens';
import { formatViagensMzn, generateTicketQrSvg } from '../../utils/viagensLogic';

interface ViagensDigitalPassCardProps {
  ticket: ViagensDigitalTicket;
  compact?: boolean;
}

export const ViagensDigitalPassCard: React.FC<ViagensDigitalPassCardProps> = ({
  ticket,
  compact = false,
}) => {
  const [qrSvg, setQrSvg] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    let active = true;
    generateTicketQrSvg(ticket.qrPayload)
      .then((svg) => {
        if (active) setQrSvg(svg);
      })
      .catch(() => {
        if (active) setQrSvg('');
      });
    return () => {
      active = false;
    };
  }, [ticket.qrPayload]);

  const statusMeta =
    ticket.status === 'valid'
      ? {
          label: 'Válido para Embarque',
          badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          barClass: 'bg-emerald-600',
        }
      : ticket.status === 'used'
        ? {
            label: 'Utilizado',
            badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
            barClass: 'bg-slate-500',
          }
        : {
            label: 'Cancelado',
            badgeClass: 'bg-red-50 text-red-700 border-red-200',
            barClass: 'bg-red-600',
          };

  const handleCopyMf = async () => {
    try {
      await navigator.clipboard.writeText(ticket.mfCode);
      setCopiedCode(true);
    } catch {
      setCopiedCode(false);
    }
  };

  return (
    <article className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <div className={`h-1.5 w-full ${statusMeta.barClass}`} />

      <div className="p-4 sm:p-5 space-y-4">
        {/* Top Row: Carrier + MF Code + Status */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {ticket.carrierName}
            </p>
            <div className="flex items-center gap-2 mt-0.5">
              <Ticket className="w-4 h-4 text-[#FF6B00] shrink-0" />
              <span className="font-mono font-black text-base text-[#0A2F5A] tracking-tight">
                {ticket.mfCode}
              </span>
              <button
                type="button"
                onClick={handleCopyMf}
                className="text-[11px] font-bold text-[#0A2F5A] underline hover:text-[#FF6B00] cursor-pointer"
              >
                {copiedCode ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </div>

          <span
            className={`text-xs font-extrabold px-2.5 py-1 rounded-lg border ${statusMeta.badgeClass}`}
          >
            {statusMeta.label}
          </span>
        </div>

        {/* Route & Schedule */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-slate-50 rounded-xl p-3 border border-slate-200/80">
          <div>
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Origem</p>
            <p className="text-sm font-black text-[#0A2F5A]">{ticket.originProvince}</p>
            <p className="text-xs text-slate-600 flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#FF6B00] shrink-0" />
              <span>{ticket.originTerminal}</span>
            </p>
          </div>

          <div className="flex sm:flex-col items-center justify-between sm:justify-center gap-1 text-center border-y sm:border-y-0 sm:border-x border-slate-200 py-2 sm:py-0 sm:px-3">
            <span className="text-xs font-bold text-[#0A2F5A] flex items-center gap-1 tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-[#FF6B00]" />
              {ticket.departureDate}
            </span>
            <span className="text-sm font-black text-[#FF6B00] flex items-center gap-1 tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {ticket.departureTime} → {ticket.estimatedArrivalTime}
            </span>
          </div>

          <div className="sm:text-right">
            <p className="text-[11px] font-semibold text-slate-500 uppercase">Destino</p>
            <p className="text-sm font-black text-[#0A2F5A]">{ticket.destinationProvince}</p>
            <p className="text-xs text-slate-600">{ticket.destinationTerminal}</p>
          </div>
        </div>

        {/* Body: QR Code SVG + Details */}
        <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
          {!compact && (
            <div className="bg-white border-2 border-[#0A2F5A]/15 rounded-2xl p-3 flex flex-col items-center justify-center shrink-0">
              {qrSvg ? (
                <div
                  className="w-40 h-40 [&>svg]:w-full [&>svg]:h-full"
                  aria-label={`QR Code do bilhete ${ticket.mfCode}`}
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <div className="w-40 h-40 flex items-center justify-center bg-slate-50 text-slate-400">
                  <QrCode className="w-12 h-12" />
                </div>
              )}
              <span className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                Apresentar no embarque
              </span>
            </div>
          )}

          <div className="flex-1 w-full flex flex-col justify-between space-y-3">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-slate-500 block">Passageiro</span>
                <span className="font-bold text-[#0A2F5A] flex items-center gap-1 mt-0.5">
                  <User className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                  <span className="truncate">{ticket.passengerName}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                  ID: {ticket.passengerMzfId}
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-slate-500 block">Lugar(es)</span>
                <span className="font-black text-base text-[#FF6B00] tabular-nums block mt-0.5">
                  {ticket.seatNumbers.join(', ')}
                </span>
                <span className="text-[11px] text-slate-500">
                  {ticket.seatCount} lugar(es)
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-slate-500 block">Bilhete (Transportadora)</span>
                <span className="font-black text-[#0A2F5A] tabular-nums block mt-0.5">
                  {formatViagensMzn(ticket.ticketTotalMzn)}
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Confirmado
                </span>
              </div>

              <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200/70">
                <span className="text-slate-500 block">Taxa MOZFÁCIL</span>
                <span className="font-black text-[#0A2F5A] tabular-nums block mt-0.5">
                  {ticket.mozfacilFeeCredits} créditos
                </span>
                <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Confirmado
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 flex items-center gap-1">
                <ShieldCheck className="w-4 h-4 text-[#0A2F5A]" />
                Validação digital única no embarque
              </span>
              {!compact && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A2F5A] text-white font-bold hover:bg-[#082446] transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Guardar / Imprimir</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
