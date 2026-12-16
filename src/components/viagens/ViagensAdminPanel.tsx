import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Bus,
  CheckCircle2,
  CreditCard,
  History,
  MessageCircle,
  Settings,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toUserFriendlyError } from '../../firebase';
import {
  CarrierSubscriptionStatus,
  ViagensAdminConfig,
  ViagensAuditEntry,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensFinancialTransaction,
  ViagensReservation,
  ViagensTrip,
} from '../../types/viagens';
import { formatViagensMzn, getPaymentStatusLabel } from '../../utils/viagensLogic';
import {
  adminManageCarrierSubscription,
  adminSaveViagensConfig,
  adminSetCarrierApprovalAndPayout,
  adminVerifyStage1Fee,
  cancelReservationAndReleaseSeats,
} from '../../services/viagensService';

type AdminSubTab = 'carriers' | 'payments' | 'reports' | 'config';

interface ViagensAdminPanelProps {
  adminName: string;
  config: ViagensAdminConfig;
  carriers: ViagensCarrier[];
  trips: ViagensTrip[];
  reservations: ViagensReservation[];
  tickets: ViagensDigitalTicket[];
  transactions: ViagensFinancialTransaction[];
  auditLogs: ViagensAuditEntry[];
  onRefresh?: () => void;
}

export const ViagensAdminPanel: React.FC<ViagensAdminPanelProps> = ({
  adminName,
  config,
  carriers,
  trips,
  reservations,
  tickets,
  transactions,
  auditLogs,
  onRefresh,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('carriers');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Config form state
  const [whatsappNum, setWhatsappNum] = useState(config.officialWhatsappNumber);
  const [whatsappLabel, setWhatsappLabel] = useState(config.officialWhatsappLabel);
  const [creditsPerSeat, setCreditsPerSeat] = useState(config.creditsPerSeat);
  const [mpesaOfficial, setMpesaOfficial] = useState(config.mozfacilOfficialMpesa);
  const [emolaOfficial, setEmolaOfficial] = useState(config.mozfacilOfficialEmola);
  const [bankOfficial, setBankOfficial] = useState(config.mozfacilOfficialBankInfo);
  const [monthlyFeeDefault, setMonthlyFeeDefault] = useState(config.defaultMonthlyFeeMzn);
  const [holdMinutes, setHoldMinutes] = useState(config.reservationHoldMinutes);

  // Subscription modal/inline helper
  const [subCarrierId, setSubCarrierId] = useState('');
  const [subFee, setSubFee] = useState(config.defaultMonthlyFeeMzn);
  const [subStatus, setSubStatus] = useState<CarrierSubscriptionStatus>('active');
  const [subStart, setSubStart] = useState(new Date().toISOString().slice(0, 10));
  const [subEnd, setSubEnd] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [subPayRef, setSubPayRef] = useState('');

  const metrics = useMemo(() => {
    const mozfacilCreditsCollected = transactions
      .filter((t) => t.kind === 'mozfacil_credit_fee' && t.status === 'confirmed')
      .reduce((acc, t) => acc + t.creditsAmount, 0);
    const carrierTicketsMzn = transactions
      .filter((t) => t.kind === 'carrier_ticket_payment' && t.status === 'confirmed')
      .reduce((acc, t) => acc + t.amountMzn, 0);
    const subscriptionsMzn = transactions
      .filter((t) => t.kind === 'carrier_monthly_subscription' && t.status === 'confirmed')
      .reduce((acc, t) => acc + t.amountMzn, 0);
    const refundsCredits = transactions
      .filter((t) => t.kind === 'mozfacil_fee_refund')
      .reduce((acc, t) => acc + t.creditsAmount, 0);

    return {
      mozfacilCreditsCollected,
      carrierTicketsMzn,
      subscriptionsMzn,
      refundsCredits,
      usedTicketsCount: tickets.filter((t) => t.status === 'used').length,
      validTicketsCount: tickets.filter((t) => t.status === 'valid').length,
      activeTripsCount: trips.filter((t) => t.status === 'active').length,
    };
  }, [transactions, tickets, trips]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await adminSaveViagensConfig({
        config: {
          ...config,
          officialWhatsappNumber: whatsappNum.trim(),
          officialWhatsappLabel: whatsappLabel.trim(),
          creditsPerSeat: Number(creditsPerSeat) || 50,
          mozfacilOfficialMpesa: mpesaOfficial.trim(),
          mozfacilOfficialEmola: emolaOfficial.trim(),
          mozfacilOfficialBankInfo: bankOfficial.trim(),
          defaultMonthlyFeeMzn: Number(monthlyFeeDefault) || 1500,
          reservationHoldMinutes: Number(holdMinutes) || 15,
        },
        adminName,
      });
      setFeedback({
        type: 'ok',
        text: 'Configurações oficiais (WhatsApp MF e contas de recebimento) guardadas com sucesso.',
      });
      onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao guardar configurações.') });
    } finally {
      setBusy(false);
    }
  };

  const handleCarrierApproval = async (
    carrier: ViagensCarrier,
    approvalStatus: ViagensCarrier['approvalStatus'],
    payoutVerified: boolean
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminSetCarrierApprovalAndPayout({
        carrier,
        approvalStatus,
        payoutVerified,
        adminName,
      });
      setFeedback({
        type: 'ok',
        text: `Transportadora ${carrier.companyName} atualizada (${approvalStatus} / contas verificadas=${payoutVerified ? 'sim' : 'não'}).`,
      });
      onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao atualizar transportadora.') });
    } finally {
      setBusy(false);
    }
  };

  const handleApplySubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = carriers.find((c) => c.id === subCarrierId);
    if (!target) return;
    setBusy(true);
    setFeedback(null);
    try {
      await adminManageCarrierSubscription({
        carrier: target,
        status: subStatus,
        monthlyFeeMzn: Number(subFee),
        startAtIso: `${subStart}T00:00:00.000Z`,
        endAtIso: `${subEnd}T23:59:59.999Z`,
        recordPayment: subPayRef.trim()
          ? {
              amountMzn: Number(subFee),
              method: 'admin_verified',
              reference: subPayRef.trim(),
            }
          : undefined,
        adminName,
      });
      setSubPayRef('');
      setFeedback({
        type: 'ok',
        text: `Mensalidade da transportadora ${target.companyName} atualizada para ${subStatus}.`,
      });
      onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao atualizar mensalidade.') });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyStage1 = async (resId: string, approved: boolean) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminVerifyStage1Fee({
        reservationId: resId,
        approved,
        adminName,
      });
      setFeedback({
        type: 'ok',
        text: approved
          ? 'Taxa MOZFÁCIL confirmada! A Etapa 3 (Transportadora) foi desbloqueada para o passageiro.'
          : 'Referência da Taxa MOZFÁCIL recusada.',
      });
      onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao validar taxa MOZFÁCIL.') });
    } finally {
      setBusy(false);
    }
  };

  const handleRefundStage1 = async (resId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await cancelReservationAndReleaseSeats({
        reservationId: resId,
        reason: 'Estorno administrativo da taxa de reserva por falha na Etapa 3.',
        actorName: adminName,
        refundStage1Credits: true,
      });
      setFeedback({ type: 'ok', text: 'Taxa de reserva reembolsada e lugares libertados.' });
      onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'err', text: toUserFriendlyError(err, 'Erro ao reembolsar taxa de reserva.') });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-black text-[#0A2F5A] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#FF6B00]" />
            <span>Administração MOZFÁCIL — Viagens Moçambique</span>
          </h3>
          <p className="text-xs text-slate-500">
            Gestão de transportadoras, verificação de contas, mensalidades, taxas e suporte oficial.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'carriers' as const, label: 'Transportadoras & Mensalidades', icon: Bus },
            { id: 'payments' as const, label: 'Taxas MF & Reservas', icon: CreditCard },
            { id: 'reports' as const, label: 'Relatórios & Auditoria', icon: BarChart3 },
            { id: 'config' as const, label: 'WhatsApp MF & Contas Oficiais', icon: Settings },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-[#0A2F5A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl p-3 text-xs border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* SUBTAB 1: CARRIERS & SUBSCRIPTIONS */}
      {subTab === 'carriers' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Transportadoras Registadas ({carriers.length})
            </h4>
            <div className="space-y-2.5 text-xs">
              {carriers.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <strong className="text-sm text-[#0A2F5A]">{c.companyName}</strong>
                    <p className="text-slate-600">
                      NUIT: {c.nuit} · Licença: {c.licenseNumber} · {c.province} · Tel: {c.phone}
                    </p>
                    <p className="text-slate-500">
                      M-Pesa: {c.payoutAccounts.mpesa.number || '—'} · e-Mola:{' '}
                      {c.payoutAccounts.emola.number || '—'} · Banco:{' '}
                      {c.payoutAccounts.bankAccount.bankName || '—'} ({c.payoutAccounts.bankAccount.accountNumber || '—'})
                    </p>
                    <p className="font-bold text-[#0A2F5A]">
                      Aprovação: {c.approvalStatus} · Contas verificadas:{' '}
                      {c.payoutVerified ? 'Sim' : 'Não'} · Mensalidade: {c.subscription.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCarrierApproval(c, 'approved', true)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      Aprovar & Verificar Contas
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCarrierApproval(c, 'suspended', false)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-red-300 text-red-700 font-bold hover:bg-red-50 cursor-pointer"
                    >
                      Suspender
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubCarrierId(c.id);
                        setSubFee(c.subscription.monthlyFeeMzn || config.defaultMonthlyFeeMzn);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0A2F5A] text-white font-bold cursor-pointer"
                    >
                      Gerir Mensalidade
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Subscription Management Form */}
          <form
            onSubmit={handleApplySubscription}
            className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs"
          >
            <h4 className="text-sm font-black text-[#0A2F5A]">
              Configurar / Renovar Mensalidade de Transportadora
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <select
                value={subCarrierId}
                onChange={(e) => setSubCarrierId(e.target.value)}
                required
                className="lg:col-span-2 min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="">Selecionar transportadora...</option>
                {carriers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName} ({c.subscription.status})
                  </option>
                ))}
              </select>
              <select
                value={subStatus}
                onChange={(e) => setSubStatus(e.target.value as CarrierSubscriptionStatus)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white"
              >
                <option value="active">Activa</option>
                <option value="expired">Vencida</option>
                <option value="suspended">Suspensa</option>
              </select>
              <input
                type="number"
                value={subFee}
                onChange={(e) => setSubFee(Number(e.target.value))}
                placeholder="Valor MT"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
              <input
                type="date"
                value={subStart}
                onChange={(e) => setSubStart(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
              <input
                type="date"
                value={subEnd}
                onChange={(e) => setSubEnd(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={subPayRef}
                onChange={(e) => setSubPayRef(e.target.value)}
                placeholder="Referência de pagamento recebido (opcional, regista no histórico)"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white font-black cursor-pointer"
              >
                Aplicar Mensalidade
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUBTAB 2: STAGE 1 PAYMENTS & RESERVATIONS */}
      {subTab === 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h4 className="text-sm font-black text-[#0A2F5A]">
            Reservas & Verificação da Taxa MOZFÁCIL ({reservations.length})
          </h4>
          <div className="space-y-2 text-xs">
            {reservations.map((r) => (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 p-3 flex flex-col md:flex-row md:items-center justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <strong className="text-[#0A2F5A]">
                    {r.passengerName} ({r.passengerMzfId}) — {r.carrierName}
                  </strong>
                  <p className="text-slate-600">
                    {r.originProvince} → {r.destinationProvince} ({r.departureDate}) · {r.seatCount} lugar(es) · Taxa MF:{' '}
                    <strong className="text-[#FF6B00]">{r.mozfacilFeeCredits} créditos</strong>
                  </p>
                  <p className="text-slate-500">
                    Etapa 2 (Taxa MF): <strong>{getPaymentStatusLabel(r.stage1Status)}</strong>{' '}
                    {r.stage1OperationRef ? `(Ref: ${r.stage1OperationRef})` : ''} · Etapa 3 (Transportadora):{' '}
                    <strong>{getPaymentStatusLabel(r.stage2Status)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 shrink-0">
                  {r.stage1Status === 'pending_verification' && (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyStage1(r.id, true)}
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-600 text-white font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Confirmar Taxa MF
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleVerifyStage1(r.id, false)}
                        className="min-h-[36px] px-3 rounded-lg border border-red-300 text-red-700 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Recusar
                      </button>
                    </>
                  )}
                  {r.stage1Status === 'confirmed' && r.stage !== 'confirmed_ticket_issued' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRefundStage1(r.id)}
                      className="min-h-[36px] px-3 rounded-lg border border-amber-300 text-amber-800 font-bold cursor-pointer"
                    >
                      Estornar Créditos (Etapa 2)
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 3: REPORTS & AUDIT */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Taxas de Reserva MOZFÁCIL
              </span>
              <p className="text-xl font-black text-[#FF6B00] tabular-nums mt-1">
                {metrics.mozfacilCreditsCollected} créditos
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Mensalidades Transportadoras
              </span>
              <p className="text-xl font-black text-[#0A2F5A] tabular-nums mt-1">
                {formatViagensMzn(metrics.subscriptionsMzn)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Volume Directo Bilhetes
              </span>
              <p className="text-xl font-black text-emerald-700 tabular-nums mt-1">
                {formatViagensMzn(metrics.carrierTicketsMzn)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-500 uppercase">
                Bilhetes Emitidos / Usados
              </span>
              <p className="text-xl font-black text-[#0A2F5A] tabular-nums mt-1">
                {metrics.validTicketsCount + metrics.usedTicketsCount} / {metrics.usedTicketsCount}
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
              <History className="w-4 h-4 text-[#FF6B00]" />
              <span>Registo Imutável de Auditoria ({auditLogs.length})</span>
            </h4>
            <div className="space-y-1.5 max-h-80 overflow-y-auto text-xs">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="bg-slate-50 rounded-xl px-3 py-2 border border-slate-200/70 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-bold text-[#0A2F5A]">{log.action}</span> ·{' '}
                    <span className="text-slate-600">{log.actorName}</span>
                    <p className="text-slate-700">{log.details}</p>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">
                    {log.createdAtIso.slice(0, 19).replace('T', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 4: OFFICIAL WHATSAPP MF & MOZFÁCIL ACCOUNTS */}
      {subTab === 'config' && (
        <form
          onSubmit={handleSaveConfig}
          className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-xs"
        >
          <div className="border-b border-slate-100 pb-2">
            <h4 className="text-sm font-black text-[#0A2F5A] flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-600" />
              <span>Configuração Oficial MOZFÁCIL — WhatsApp MF & Contas</span>
            </h4>
            <p className="text-slate-500">
              O botão flutuante WhatsApp MF lê exclusivamente este número configurado pela administração.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Número Oficial WhatsApp Apoio ao Cliente (+258...)
              </label>
              <input
                type="tel"
                value={whatsappNum}
                onChange={(e) => setWhatsappNum(e.target.value)}
                placeholder="Ex.: +258 84 ... (configurado pela administração)"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Título de Atendimento WhatsApp MF
              </label>
              <input
                type="text"
                value={whatsappLabel}
                onChange={(e) => setWhatsappLabel(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Taxa de Reserva MOZFÁCIL (Créditos por lugar)
              </label>
              <input
                type="number"
                min={1}
                value={creditsPerSeat}
                onChange={(e) => setCreditsPerSeat(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Mensalidade Padrão Transportadoras (MT)
              </label>
              <input
                type="number"
                min={0}
                value={monthlyFeeDefault}
                onChange={(e) => setMonthlyFeeDefault(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Conta Oficial MOZFÁCIL — M-Pesa
              </label>
              <input
                type="text"
                value={mpesaOfficial}
                onChange={(e) => setMpesaOfficial(e.target.value)}
                placeholder="Número e Titular oficial M-Pesa MOZFÁCIL"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Conta Oficial MOZFÁCIL — e-Mola
              </label>
              <input
                type="text"
                value={emolaOfficial}
                onChange={(e) => setEmolaOfficial(e.target.value)}
                placeholder="Número e Titular oficial e-Mola MOZFÁCIL"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">
                Conta Bancária / NIB Oficial MOZFÁCIL
              </label>
              <input
                type="text"
                value={bankOfficial}
                onChange={(e) => setBankOfficial(e.target.value)}
                placeholder="Banco, Conta e NIB oficial MOZFÁCIL"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Tempo de bloqueio temporário de lugar (min)
              </label>
              <input
                type="number"
                min={5}
                max={60}
                value={holdMinutes}
                onChange={(e) => setHoldMinutes(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#0A2F5A] hover:bg-[#082446] text-white font-black text-xs cursor-pointer"
          >
            {busy ? 'A guardar...' : 'Guardar Configurações Oficiais'}
          </button>
        </form>
      )}
    </div>
  );
};
