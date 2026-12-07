import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Coins,
  CreditCard,
  Lock,
  ShieldCheck,
  Smartphone,
  Ticket,
  X,
} from 'lucide-react';
import { toUserFriendlyError } from '../../firebase';
import {
  PayoutAccountType,
  ViagensAdminConfig,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensPaymentMethod,
  ViagensReservation,
  ViagensTrip,
} from '../../types/viagens';
import {
  calculateReservationPricing,
  formatViagensMzn,
  getActiveLockedSeatNumbers,
  getPaymentStatusLabel,
  getReservationStageLabel,
} from '../../utils/viagensLogic';
import {
  cancelReservationAndReleaseSeats,
  createReservationWithSeatLock,
  submitStage1MozfacilPayment,
  submitStage2CarrierPayment,
} from '../../services/viagensService';
import { ViagensSeatMap } from './ViagensSeatMap';
import { ViagensDigitalPassCard } from './ViagensDigitalPassCard';

interface ViagensReservationFlowModalProps {
  trip: ViagensTrip | null;
  carrier: ViagensCarrier | null;
  existingReservation?: ViagensReservation | null;
  issuedTicket?: ViagensDigitalTicket | null;
  adminConfig: ViagensAdminConfig;
  initialPassengerCount: number;
  passengerUserId: string;
  passengerMzfId: string;
  passengerName: string;
  passengerPhone: string;
  userCreditsBalance: number;
  onRequireAuth: () => void;
  onClose: () => void;
}

export const ViagensReservationFlowModal: React.FC<ViagensReservationFlowModalProps> = ({
  trip,
  carrier,
  existingReservation = null,
  issuedTicket = null,
  adminConfig,
  initialPassengerCount,
  passengerUserId,
  passengerMzfId,
  passengerName,
  passengerPhone,
  userCreditsBalance,
  onRequireAuth,
  onClose,
}) => {
  const [reservation, setReservation] = useState<ViagensReservation | null>(
    existingReservation
  );
  const [selectedSeats, setSelectedSeats] = useState<number[]>(
    existingReservation?.seatNumbers || []
  );
  const [contactName, setContactName] = useState(
    existingReservation?.passengerName || passengerName || ''
  );
  const [contactPhone, setContactPhone] = useState(
    existingReservation?.passengerPhone || passengerPhone || ''
  );

  // Stage 1 state
  const [stage1Method, setStage1Method] = useState<ViagensPaymentMethod>(
    userCreditsBalance >=
      (existingReservation?.mozfacilFeeCredits ||
        initialPassengerCount * adminConfig.creditsPerSeat)
      ? 'credits_balance'
      : 'mpesa'
  );
  const [stage1Ref, setStage1Ref] = useState(existingReservation?.stage1OperationRef || '');

  // Stage 2 state
  const [stage2AccountType, setStage2AccountType] = useState<PayoutAccountType>('mpesa');
  const [stage2Method, setStage2Method] = useState<'mpesa' | 'emola' | 'bank_transfer'>('mpesa');
  const [stage2Ref, setStage2Ref] = useState(existingReservation?.stage2OperationRef || '');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (existingReservation) {
      setReservation(existingReservation);
      setSelectedSeats(existingReservation.seatNumbers);
    }
  }, [existingReservation]);

  const effectiveSeatCount = reservation
    ? reservation.seatCount
    : Math.max(1, selectedSeats.length || initialPassengerCount);

  const pricing = useMemo(
    () =>
      calculateReservationPricing(
        effectiveSeatCount,
        reservation?.pricePerSeatMzn ?? trip?.pricePerSeatMzn ?? 0,
        adminConfig.creditsPerSeat
      ),
    [effectiveSeatCount, reservation?.pricePerSeatMzn, trip?.pricePerSeatMzn, adminConfig.creditsPerSeat]
  );

  const currentStep: 1 | 2 | 3 | 4 = useMemo(() => {
    if (issuedTicket || reservation?.stage === 'confirmed_ticket_issued') return 4;
    if (reservation?.stage1Status === 'confirmed') return 3;
    if (reservation) return 2;
    return 1;
  }, [issuedTicket, reservation]);

  const lockedSeats = useMemo(() => {
    if (!trip) return [];
    return getActiveLockedSeatNumbers(trip, reservation?.id);
  }, [trip, reservation?.id]);

  const handleToggleSeat = (seatNum: number) => {
    setErrorMsg(null);
    setSelectedSeats((prev) => {
      if (prev.includes(seatNum)) {
        return prev.filter((s) => s !== seatNum);
      }
      if (prev.length >= Math.max(1, initialPassengerCount)) {
        return prev;
      }
      return [...prev, seatNum].sort((a, b) => a - b);
    });
  };

  const handleLockSeatsAndStartStage1 = async () => {
    setErrorMsg(null);
    if (!passengerUserId) {
      onRequireAuth();
      return;
    }
    if (!trip) return;
    if (selectedSeats.length !== Math.max(1, initialPassengerCount)) {
      setErrorMsg(
        `Selecione exatamente ${Math.max(1, initialPassengerCount)} lugar(es) no mapa do autocarro.`
      );
      return;
    }
    if (contactName.trim().length < 2 || contactPhone.trim().length < 6) {
      setErrorMsg('Confirme o nome e o telefone do passageiro para a reserva.');
      return;
    }

    setBusy(true);
    try {
      const created = await createReservationWithSeatLock({
        tripId: trip.id,
        seatNumbers: selectedSeats,
        passengerMzfId,
        passengerName: contactName.trim(),
        passengerPhone: contactPhone.trim(),
        creditsPerSeat: adminConfig.creditsPerSeat,
        holdMinutes: adminConfig.reservationHoldMinutes,
      });
      setReservation(created);
      setInfoMsg(
        `Lugar(es) ${created.seatNumbers.join(', ')} bloqueado(s) por ${adminConfig.reservationHoldMinutes} min. Conclua agora a Taxa MOZFÁCIL.`
      );
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao bloquear lugar selecionado.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitStage1 = async () => {
    if (!reservation) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (stage1Method !== 'credits_balance' && stage1Ref.trim().length < 5) {
      setErrorMsg('Informe o código/referência oficial da transação paga ao MOZFÁCIL.');
      return;
    }

    setBusy(true);
    try {
      const res = await submitStage1MozfacilPayment({
        reservationId: reservation.id,
        paymentMethod: stage1Method,
        operationRef: stage1Ref.trim() || `CR-${reservation.id.slice(-6).toUpperCase()}`,
        actorName: contactName || passengerName || 'Passageiro',
      });
      setReservation(res.reservation);
      setInfoMsg(
        res.confirmedImmediately
          ? 'Taxa MOZFÁCIL confirmada! Os dados da transportadora foram desbloqueados abaixo.'
          : 'Referência da Taxa MOZFÁCIL registada. Assim que confirmada pela Administração, o pagamento do bilhete à transportadora será desbloqueado.'
      );
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao submeter taxa de reserva MOZFÁCIL.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitStage2 = async () => {
    if (!reservation) return;
    setErrorMsg(null);
    setInfoMsg(null);
    if (reservation.stage1Status !== 'confirmed') {
      setErrorMsg('Aguarde a confirmação da Taxa MOZFÁCIL antes de pagar à transportadora.');
      return;
    }
    if (stage2Ref.trim().length < 5) {
      setErrorMsg('Informe o código/referência da transferência feita directamente à transportadora.');
      return;
    }

    setBusy(true);
    try {
      await submitStage2CarrierPayment({
        reservationId: reservation.id,
        paymentMethod: stage2Method,
        targetAccountType: stage2AccountType,
        operationRef: stage2Ref.trim(),
        actorName: contactName || passengerName || 'Passageiro',
      });
      setReservation((prev) =>
        prev
          ? {
              ...prev,
              stage: 'stage2_carrier_pending',
              stage2Status: 'pending_verification',
              stage2PaymentMethod: stage2Method,
              stage2TargetAccountType: stage2AccountType,
              stage2OperationRef: stage2Ref.trim(),
            }
          : prev
      );
      setInfoMsg(
        'Pagamento directo à transportadora registado. O seu Código MF e QR Code serão emitidos assim que a transportadora confirmar a recepção.'
      );
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao registar pagamento à transportadora.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCancelReservation = async () => {
    if (!reservation) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await cancelReservationAndReleaseSeats({
        reservationId: reservation.id,
        reason: 'Cancelado pelo passageiro antes da emissão do bilhete.',
        actorName: contactName || passengerName || 'Passageiro',
        refundStage1Credits:
          reservation.stage1Status === 'confirmed' &&
          reservation.stage1PaymentMethod === 'credits_balance',
      });
      onClose();
    } catch (err) {
      setErrorMsg(toUserFriendlyError(err, 'Erro ao cancelar reserva.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fluxo de Reserva Viagens Moçambique"
      className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Top Header */}
        <div className="bg-[#0A2F5A] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B00]">
              {carrier?.companyName || reservation?.carrierName || trip?.carrierName}
            </p>
            <h3 className="text-base sm:text-lg font-black leading-tight">
              {(trip?.originProvince || reservation?.originProvince) ?? ''} →{' '}
              {(trip?.destinationProvince || reservation?.destinationProvince) ?? ''}
            </h3>
            <p className="text-xs text-blue-100 mt-0.5 tabular-nums">
              {trip?.departureDate || reservation?.departureDate} · Partida{' '}
              {trip?.departureTime || reservation?.departureTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de reserva"
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 4-Stage Stepper */}
        <div className="bg-slate-50 border-b border-slate-200 px-4 py-3 grid grid-cols-4 gap-2 text-[11px] font-bold shrink-0">
          {[
            { num: 1, label: '1. Lugar' },
            { num: 2, label: '2. Taxa MF' },
            { num: 3, label: '3. Transportadora' },
            { num: 4, label: '4. Bilhete MF' },
          ].map((step) => {
            const active = currentStep === step.num;
            const completed = currentStep > step.num;
            return (
              <div
                key={step.num}
                className={`rounded-xl px-2 py-2 text-center border ${
                  completed
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : active
                      ? 'bg-[#0A2F5A] border-[#0A2F5A] text-white'
                      : 'bg-white border-slate-200 text-slate-400'
                }`}
              >
                {step.label}
              </div>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          {/* ETAPA 1: SELECÇÃO DE LUGAR & DADOS MZF */}
          {currentStep === 1 && trip && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-orange-50 border border-orange-200 rounded-xl p-3">
                <span className="text-xs font-bold text-[#0A2F5A]">
                  Selecione {Math.max(1, initialPassengerCount)} lugar(es) no autocarro:
                </span>
                <span className="text-xs font-black text-[#FF6B00] tabular-nums">
                  {selectedSeats.length} / {Math.max(1, initialPassengerCount)} selecionado(s)
                  {selectedSeats.length > 0 ? ` (Nº ${selectedSeats.join(', ')})` : ''}
                </span>
              </div>

              <ViagensSeatMap
                totalSeats={trip.totalSeats}
                seatLayout={trip.seatLayout}
                occupiedSeats={trip.occupiedSeats || []}
                lockedSeats={lockedSeats}
                selectedSeats={selectedSeats}
                maxSelectable={Math.max(1, initialPassengerCount)}
                onToggleSeat={handleToggleSeat}
              />

              {/* Reused MZF Identity Fields */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-[#0A2F5A]">
                    Identidade Digital MZF ({passengerMzfId || 'Conta MozFácil'})
                  </h4>
                  <span className="text-[11px] text-slate-500">Cadastro Geral</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Nome do passageiro
                    </label>
                    <input
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Nome completo"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#FF6B00]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Telefone / WhatsApp (+258)
                    </label>
                    <input
                      type="tel"
                      value={contactPhone}
                      onChange={(e) => setContactPhone(e.target.value)}
                      placeholder="+258 84 ..."
                      className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#FF6B00]"
                    />
                  </div>
                </div>
              </div>

              {/* Financial breakdown */}
              <div className="rounded-2xl border-2 border-[#0A2F5A]/15 bg-white p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-700">
                  <span>
                    1º Pagamento — Taxa de Reserva MOZFÁCIL ({pricing.seatCount} x {pricing.creditsPerSeat} créditos):
                  </span>
                  <strong className="text-[#FF6B00] text-sm tabular-nums">
                    {pricing.mozfacilFeeCredits} créditos
                  </strong>
                </div>
                <div className="flex items-center justify-between text-slate-700">
                  <span>
                    2º Pagamento — Bilhete Directo à Transportadora ({pricing.seatCount} x {formatViagensMzn(pricing.pricePerSeatMzn)}):
                  </span>
                  <strong className="text-[#0A2F5A] text-sm tabular-nums">
                    {formatViagensMzn(pricing.ticketTotalMzn)}
                  </strong>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleLockSeatsAndStartStage1}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] disabled:opacity-60 text-white font-black text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>
                  {busy ? 'A bloquear lugares...' : 'Continuar para Pagamento da Taxa MOZFÁCIL'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ETAPA 2: PRIMEIRO PAGAMENTO OBRIGATÓRIO AO MOZFÁCIL */}
          {currentStep === 2 && reservation && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#0A2F5A] text-white p-4 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#FF6B00]">
                    Primeiro Pagamento Obrigatório — MOZFÁCIL
                  </span>
                  <span className="text-xs font-mono bg-white/10 px-2 py-0.5 rounded">
                    {reservation.id.slice(-8).toUpperCase()}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="bg-white/10 rounded-xl p-2">
                    <span className="block text-[10px] text-blue-200">Lugares</span>
                    <strong className="text-base tabular-nums">{reservation.seatCount}</strong>
                  </div>
                  <div className="bg-white/10 rounded-xl p-2">
                    <span className="block text-[10px] text-blue-200">Taxa / lugar</span>
                    <strong className="text-base tabular-nums">{reservation.creditsPerSeat} cr.</strong>
                  </div>
                  <div className="bg-[#FF6B00] rounded-xl p-2">
                    <span className="block text-[10px] text-orange-100">Total MOZFÁCIL</span>
                    <strong className="text-base tabular-nums">{reservation.mozfacilFeeCredits} cr.</strong>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs flex items-center justify-between">
                <span className="font-bold text-slate-700">Estado da Etapa 2:</span>
                <span className="font-extrabold text-[#FF6B00]">
                  {getPaymentStatusLabel(reservation.stage1Status)}
                </span>
              </div>

              {/* Official MozFácil Account Details */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                <h4 className="font-black text-[#0A2F5A] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#FF6B00]" />
                  <span>Conta Oficial MOZFÁCIL (Recebimento da Taxa de Reserva)</span>
                </h4>
                {adminConfig.mozfacilOfficialMpesa ||
                adminConfig.mozfacilOfficialEmola ||
                adminConfig.mozfacilOfficialBankInfo ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    {adminConfig.mozfacilOfficialMpesa && (
                      <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                        <span className="text-slate-500 block">M-Pesa Oficial</span>
                        <strong className="text-[#0A2F5A]">{adminConfig.mozfacilOfficialMpesa}</strong>
                      </div>
                    )}
                    {adminConfig.mozfacilOfficialEmola && (
                      <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                        <span className="text-slate-500 block">e-Mola Oficial</span>
                        <strong className="text-[#0A2F5A]">{adminConfig.mozfacilOfficialEmola}</strong>
                      </div>
                    )}
                    {adminConfig.mozfacilOfficialBankInfo && (
                      <div className="sm:col-span-2 bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                        <span className="text-slate-500 block">Conta Bancária / NIB Oficial</span>
                        <strong className="text-[#0A2F5A]">{adminConfig.mozfacilOfficialBankInfo}</strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    As contas M-Pesa/e-Mola/Bancárias oficiais do MOZFÁCIL podem ser pagas com o seu saldo de créditos ou configuradas no Painel Administrativo.
                  </p>
                )}
              </div>

              {reservation.stage1Status !== 'pending_verification' ? (
                <div className="space-y-3">
                  <label className="block text-xs font-bold text-[#0A2F5A]">
                    Escolha o método de pagamento da Taxa MOZFÁCIL ({reservation.mozfacilFeeCredits} créditos):
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      {
                        id: 'credits_balance' as const,
                        label: `Saldo (${userCreditsBalance} cr.)`,
                        icon: Coins,
                      },
                      { id: 'mpesa' as const, label: 'M-Pesa', icon: Smartphone },
                      { id: 'emola' as const, label: 'e-Mola', icon: Smartphone },
                      { id: 'bank_transfer' as const, label: 'Banco / NIB', icon: Building2 },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const selected = stage1Method === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStage1Method(opt.id)}
                          className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-all ${
                            selected
                              ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                              : 'bg-white text-slate-700 border-slate-300 hover:border-[#FF6B00]'
                          }`}
                        >
                          <Icon className="w-4 h-4 text-[#FF6B00]" />
                          <span className="text-center leading-tight">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {stage1Method !== 'credits_balance' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Código / Referência oficial da operação (sem capturas de ecrã):
                      </label>
                      <input
                        type="text"
                        value={stage1Ref}
                        onChange={(e) => setStage1Ref(e.target.value)}
                        placeholder="Ex.: MP261206.1422.A9182"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#FF6B00]"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Por segurança, capturas de ecrã ou imagens enviadas não confirmam o pagamento automaticamente.
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSubmitStage1}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] disabled:opacity-60 text-white font-black text-xs sm:text-sm cursor-pointer"
                    >
                      {busy
                        ? 'A processar...'
                        : stage1Method === 'credits_balance'
                          ? `Pagar ${reservation.mozfacilFeeCredits} Créditos Agora`
                          : 'Submeter Referência ao MOZFÁCIL'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCancelReservation}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar Reserva
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs text-amber-900">
                  <p className="font-extrabold">
                    Referência submetida: <span className="font-mono">{reservation.stage1OperationRef}</span>
                  </p>
                  <p>
                    A administração do MOZFÁCIL irá confirmar a recepção da taxa de{' '}
                    <strong>{reservation.mozfacilFeeCredits} créditos</strong>. Assim que confirmada, os dados da conta da transportadora serão desbloqueados aqui e em <strong>Minhas Viagens</strong>.
                  </p>
                </div>
              )}

              {/* Locked Preview of Stage 3 */}
              <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3.5 text-xs text-slate-500 flex items-center gap-2.5">
                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  Etapa 3 (Pagamento directo do bilhete à transportadora) bloqueada até confirmação da Taxa de Reserva MOZFÁCIL.
                </span>
              </div>
            </div>
          )}

          {/* ETAPA 3: SEGUNDO PAGAMENTO DIRECTO À TRANSPORTADORA */}
          {currentStep === 3 && reservation && (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center justify-between">
                <span className="font-bold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  1º Pagamento (Taxa MOZFÁCIL: {reservation.mozfacilFeeCredits} cr.) Confirmado
                </span>
                <span className="font-mono text-[11px]">{reservation.stage1OperationRef}</span>
              </div>

              <div className="rounded-2xl bg-[#0A2F5A] text-white p-4 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF6B00]">
                  Segundo Pagamento — Directo à Transportadora
                </span>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-blue-100">
                    Valor total do(s) bilhete(s) ({reservation.seatCount} lugar(es)):
                  </span>
                  <strong className="text-xl font-black text-white tabular-nums">
                    {formatViagensMzn(reservation.ticketTotalMzn)}
                  </strong>
                </div>
                <p className="text-[11px] text-blue-200">
                  Pago directamente à {carrier?.companyName || reservation.carrierName}. O MOZFÁCIL não retém este valor.
                </p>
              </div>

              {/* Carrier Verified Payout Accounts */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs">
                <h4 className="font-black text-[#0A2F5A] flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#FF6B00]" />
                    <span>Contas Verificadas da Transportadora</span>
                  </span>
                  {carrier?.payoutVerified ? (
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Verificada
                    </span>
                  ) : (
                    <span className="text-amber-700 font-bold">Em verificação</span>
                  )}
                </h4>

                {carrier ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {carrier.payoutAccounts.mpesa?.number && (
                      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                        <span className="text-[11px] text-slate-500 block">M-Pesa Transportadora</span>
                        <strong className="text-sm text-[#0A2F5A] block">
                          {carrier.payoutAccounts.mpesa.number}
                        </strong>
                        <span className="text-[11px] text-slate-600">
                          {carrier.payoutAccounts.mpesa.holderName}
                        </span>
                      </div>
                    )}
                    {carrier.payoutAccounts.emola?.number && (
                      <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                        <span className="text-[11px] text-slate-500 block">e-Mola Transportadora</span>
                        <strong className="text-sm text-[#0A2F5A] block">
                          {carrier.payoutAccounts.emola.number}
                        </strong>
                        <span className="text-[11px] text-slate-600">
                          {carrier.payoutAccounts.emola.holderName}
                        </span>
                      </div>
                    )}
                    {carrier.payoutAccounts.bankAccount?.accountNumber && (
                      <div className="sm:col-span-2 bg-slate-50 rounded-xl p-3 border border-slate-200">
                        <span className="text-[11px] text-slate-500 block">
                          Conta Bancária ({carrier.payoutAccounts.bankAccount.bankName})
                        </span>
                        <strong className="text-sm text-[#0A2F5A] block">
                          Conta: {carrier.payoutAccounts.bankAccount.accountNumber} · NIB:{' '}
                          {carrier.payoutAccounts.bankAccount.nib}
                        </strong>
                        <span className="text-[11px] text-slate-600">
                          Titular: {carrier.payoutAccounts.bankAccount.accountHolder}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-slate-600">
                    A carregar contas de recebimento da transportadora...
                  </p>
                )}
              </div>

              {reservation.stage2Status !== 'pending_verification' ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Conta utilizada
                      </label>
                      <select
                        value={stage2AccountType}
                        onChange={(e) => {
                          const val = e.target.value as PayoutAccountType;
                          setStage2AccountType(val);
                          setStage2Method(
                            val === 'emola'
                              ? 'emola'
                              : val === 'bank_account'
                                ? 'bank_transfer'
                                : 'mpesa'
                          );
                        }}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="mpesa">M-Pesa da Transportadora</option>
                        <option value="emola">e-Mola da Transportadora</option>
                        <option value="bank_account">Conta Bancária / NIB</option>
                        <option value="other">Outra Carteira Móvel</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Código / Referência do Pagamento
                      </label>
                      <input
                        type="text"
                        value={stage2Ref}
                        onChange={(e) => setStage2Ref(e.target.value)}
                        placeholder="Ex.: TRF261206.8891"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSubmitStage2}
                      className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] disabled:opacity-60 text-white font-black text-xs sm:text-sm cursor-pointer"
                    >
                      {busy
                        ? 'A enviar referência...'
                        : 'Confirmar Envio do Pagamento à Transportadora'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCancelReservation}
                      className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-xs text-amber-900">
                  <p className="font-extrabold">
                    Estado: {getReservationStageLabel(reservation.stage)}
                  </p>
                  <p>
                    Referência enviada à transportadora:{' '}
                    <span className="font-mono font-bold">{reservation.stage2OperationRef}</span>.
                    Assim que a transportadora confirmar o recebimento de{' '}
                    <strong>{formatViagensMzn(reservation.ticketTotalMzn)}</strong>, o seu Bilhete Digital (Código MF + QR Code) será emitido automaticamente.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ETAPA 4: BILHETE DIGITAL EMITIDO (CÓDIGO MF + QR CODE) */}
          {currentStep === 4 && (
            <div className="space-y-3">
              {issuedTicket ? (
                <ViagensDigitalPassCard ticket={issuedTicket} />
              ) : (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-5 text-center space-y-2">
                  <Ticket className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="text-base font-black text-[#0A2F5A]">
                    Bilhete emitido: {reservation?.mfCode}
                  </h4>
                  <p className="text-xs text-slate-600">
                    Consulte o QR Code completo no separador <strong>Minhas Viagens</strong>.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
