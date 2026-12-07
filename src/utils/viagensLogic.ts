import QRCode from 'qrcode';
import { MozUser } from '../types/mozfacil';
import {
  BoardingValidationColor,
  CarrierPayoutAccounts,
  CarrierSubscription,
  ReservationStage,
  StagePaymentStatus,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensReservation,
  ViagensSearchFilters,
  ViagensTrip,
} from '../types/viagens';

export const VIAGENS_CREDITS_PER_SEAT = 50;
export const VIAGENS_MIN_RESERVATION_HOLD_MINUTES = 15;

export interface ReservationPricingSummary {
  seatCount: number;
  creditsPerSeat: number;
  mozfacilFeeCredits: number;
  pricePerSeatMzn: number;
  ticketTotalMzn: number;
}

/**
 * Taxa de Reserva MOZFÁCIL: estritamente 50 créditos por lugar reservado,
 * independentemente do preço do bilhete da transportadora.
 */
export function calculateReservationPricing(
  seatCount: number,
  pricePerSeatMzn: number,
  creditsPerSeat = VIAGENS_CREDITS_PER_SEAT
): ReservationPricingSummary {
  const safeSeats = Math.max(1, Math.min(20, Math.floor(Number(seatCount) || 1)));
  const safePrice = Math.max(0, Math.round(Number(pricePerSeatMzn) || 0));
  const safeFeePerSeat = Math.max(1, Math.round(Number(creditsPerSeat) || VIAGENS_CREDITS_PER_SEAT));

  return {
    seatCount: safeSeats,
    creditsPerSeat: safeFeePerSeat,
    mozfacilFeeCredits: safeSeats * safeFeePerSeat,
    pricePerSeatMzn: safePrice,
    ticketTotalMzn: safeSeats * safePrice,
  };
}

/**
 * Reutiliza o Cadastro Geral e a Identidade Digital MZF existente sem duplicar utilizadores.
 */
export function buildMzfPassengerDigitalId(
  user: Pick<MozUser, 'id' | 'phone' | 'displayName' | 'mfCode'> | null | undefined,
  fallbackUid = ''
): string {
  const centralMf = (user?.mfCode || '').trim().toUpperCase();
  if (/^MF-[1-9]\d*$/.test(centralMf)) {
    return centralMf;
  }
  const uid = (user?.id || fallbackUid || '').trim();
  if (!uid) return '';
  const compactUid = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8) || 'USER';
  return `MZF-${compactUid}`;
}

/**
 * Gera Código MF único para cada bilhete emitido (ex.: MF-VM-2026-8F4K2A).
 */
export function generateUniqueMfTicketCode(
  departureDate: string,
  uniqueSeed?: string
): string {
  const yearMatch = /^(\d{4})/.exec((departureDate || '').trim());
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const randomPart = (
    uniqueSeed ||
    `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  )
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(-6)
    .padStart(6, '0');
  return `MF-VM-${year}-${randomPart}`;
}

/**
 * Calcula hash determinístico leve de integridade para o payload do QR Code.
 * Não inclui dados pessoais sensíveis (telefone, BI, email).
 */
export function computeTicketVerificationHash(params: {
  ticketId: string;
  mfCode: string;
  tripId: string;
  carrierId: string;
  seatNumbers: number[];
  departureDate: string;
}): string {
  const raw = [
    params.ticketId,
    params.mfCode,
    params.tripId,
    params.carrierId,
    [...params.seatNumbers].sort((a, b) => a - b).join(','),
    params.departureDate,
  ].join('|');

  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `${part1}${part2}`;
}

export interface ParsedTicketQrPayload {
  validFormat: boolean;
  version: string;
  ticketId: string;
  mfCode: string;
  tripId: string;
  carrierId: string;
  seatNumbers: number[];
  departureDate: string;
  verificationHash: string;
}

/**
 * Payload seguro do QR Code: apenas identificadores da viagem, lugar e código MF.
 * Nunca incorpora telefone, email ou número de BI.
 */
export function buildTicketQrPayload(params: {
  ticketId: string;
  mfCode: string;
  tripId: string;
  carrierId: string;
  seatNumbers: number[];
  departureDate: string;
}): { qrPayload: string; verificationHash: string } {
  const sortedSeats = [...params.seatNumbers].sort((a, b) => a - b);
  const verificationHash = computeTicketVerificationHash({
    ...params,
    seatNumbers: sortedSeats,
  });
  const qrPayload = [
    'MZFVM',
    '1',
    params.ticketId,
    params.mfCode,
    params.tripId,
    params.carrierId,
    sortedSeats.join(','),
    params.departureDate,
    verificationHash,
  ].join('|');

  return { qrPayload, verificationHash };
}

export function parseTicketQrPayload(rawInput: string): ParsedTicketQrPayload | null {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return null;

  // Support either full QR payload (MZFVM|1|...) or direct MF Code (MF-VM-...)
  if (trimmed.startsWith('MZFVM|')) {
    const parts = trimmed.split('|');
    if (parts.length !== 9) return null;
    const [, version, ticketId, mfCode, tripId, carrierId, seatsStr, departureDate, verificationHash] =
      parts;
    const seatNumbers = seatsStr
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0);

    const expectedHash = computeTicketVerificationHash({
      ticketId,
      mfCode,
      tripId,
      carrierId,
      seatNumbers,
      departureDate,
    });
    if (verificationHash !== expectedHash) {
      return {
        validFormat: false,
        version,
        ticketId,
        mfCode,
        tripId,
        carrierId,
        seatNumbers,
        departureDate,
        verificationHash,
      };
    }

    return {
      validFormat: true,
      version,
      ticketId,
      mfCode,
      tripId,
      carrierId,
      seatNumbers,
      departureDate,
      verificationHash,
    };
  }

  return null;
}

export async function generateTicketQrSvg(qrPayload: string): Promise<string> {
  return QRCode.toString(qrPayload, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 220,
    color: {
      dark: '#0A2F5A',
      light: '#FFFFFF',
    },
  });
}

export function isSubscriptionActive(
  subscription: Pick<CarrierSubscription, 'status' | 'endAtIso'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!subscription) return false;
  if (subscription.status !== 'active') return false;
  if (!subscription.endAtIso) return false;
  const endMs = Date.parse(subscription.endAtIso);
  if (!Number.isFinite(endMs)) return false;
  return endMs > nowMs;
}

export interface CarrierPublishCheckResult {
  allowed: boolean;
  reason: string;
}

export function canCarrierPublishTrip(
  carrier:
    | Pick<
        ViagensCarrier,
        'approvalStatus' | 'payoutVerified' | 'payoutVerificationStatus' | 'subscription'
      >
    | null
    | undefined,
  nowMs = Date.now()
): CarrierPublishCheckResult {
  if (!carrier) {
    return {
      allowed: false,
      reason: 'A empresa transportadora ainda não está registada.',
    };
  }
  if (carrier.approvalStatus !== 'approved') {
    return {
      allowed: false,
      reason:
        carrier.approvalStatus === 'suspended'
          ? 'Transportadora suspensa pela administração do MOZFÁCIL.'
          : 'A transportadora aguarda aprovação da administração do MOZFÁCIL.',
    };
  }
  if (!carrier.payoutVerified || carrier.payoutVerificationStatus !== 'verified') {
    return {
      allowed: false,
      reason:
        'As contas de recebimento (Banco / M-Pesa / e-Mola) aguardam verificação da administração.',
    };
  }
  if (!isSubscriptionActive(carrier.subscription, nowMs)) {
    return {
      allowed: false,
      reason:
        'Mensalidade vencida ou inativa. Regularize a mensalidade para publicar novas viagens; os bilhetes já emitidos continuam válidos para consulta e validação.',
    };
  }
  return { allowed: true, reason: '' };
}

/**
 * Compara alterações nas contas financeiras da transportadora.
 * Qualquer alteração exige nova verificação administrativa.
 */
export function havePayoutAccountsChanged(
  previous: CarrierPayoutAccounts,
  next: CarrierPayoutAccounts
): boolean {
  const norm = (val: string | undefined) => (val || '').trim();
  return (
    norm(previous.bankAccount?.bankName) !== norm(next.bankAccount?.bankName) ||
    norm(previous.bankAccount?.accountHolder) !== norm(next.bankAccount?.accountHolder) ||
    norm(previous.bankAccount?.accountNumber) !== norm(next.bankAccount?.accountNumber) ||
    norm(previous.bankAccount?.nib) !== norm(next.bankAccount?.nib) ||
    norm(previous.mpesa?.number) !== norm(next.mpesa?.number) ||
    norm(previous.mpesa?.holderName) !== norm(next.mpesa?.holderName) ||
    norm(previous.emola?.number) !== norm(next.emola?.number) ||
    norm(previous.emola?.holderName) !== norm(next.emola?.holderName) ||
    norm(previous.otherWallets) !== norm(next.otherWallets)
  );
}

/**
 * Calcula lugares indisponíveis (ocupados + bloqueios temporários ativos) para uma viagem.
 */
export function getActiveLockedSeatNumbers(
  trip: Pick<ViagensTrip, 'seatLocks'>,
  excludeReservationId?: string,
  nowMs = Date.now()
): number[] {
  const locks = Array.isArray(trip.seatLocks) ? trip.seatLocks : [];
  const active = new Set<number>();
  for (const lock of locks) {
    if (
      lock.expiresAtMs > nowMs &&
      (!excludeReservationId || lock.reservationId !== excludeReservationId)
    ) {
      active.add(lock.seatNumber);
    }
  }
  return Array.from(active).sort((a, b) => a - b);
}

export function computeTripAvailableSeats(
  trip: Pick<ViagensTrip, 'totalSeats' | 'occupiedSeats' | 'seatLocks'>,
  excludeReservationId?: string,
  nowMs = Date.now()
): number {
  const occupied = new Set(Array.isArray(trip.occupiedSeats) ? trip.occupiedSeats : []);
  const locked = getActiveLockedSeatNumbers(trip, excludeReservationId, nowMs);
  for (const s of locked) occupied.add(s);
  return Math.max(0, trip.totalSeats - occupied.size);
}

export function hasSeatConflict(
  trip: Pick<ViagensTrip, 'totalSeats' | 'occupiedSeats' | 'seatLocks'>,
  requestedSeats: number[],
  excludeReservationId?: string,
  nowMs = Date.now()
): boolean {
  if (!requestedSeats.length) return true;
  const unique = new Set(requestedSeats);
  if (unique.size !== requestedSeats.length) return true;

  const occupied = new Set(Array.isArray(trip.occupiedSeats) ? trip.occupiedSeats : []);
  const locked = new Set(getActiveLockedSeatNumbers(trip, excludeReservationId, nowMs));

  for (const seat of requestedSeats) {
    if (!Number.isInteger(seat) || seat < 1 || seat > trip.totalSeats) return true;
    if (occupied.has(seat) || locked.has(seat)) return true;
  }
  return false;
}

export function filterAvailableTrips(
  trips: ViagensTrip[],
  filters: ViagensSearchFilters,
  carriersById: Record<string, ViagensCarrier>,
  nowMs = Date.now()
): ViagensTrip[] {
  return trips
    .filter((trip) => {
      if (trip.status !== 'active') return false;
      const carrier = carriersById[trip.carrierId];
      if (!carrier || carrier.approvalStatus !== 'approved') return false;

      if (
        filters.originProvince &&
        trip.originProvince.toLowerCase() !== filters.originProvince.toLowerCase()
      ) {
        return false;
      }
      if (
        filters.destinationProvince &&
        trip.destinationProvince.toLowerCase() !== filters.destinationProvince.toLowerCase()
      ) {
        return false;
      }
      if (filters.departureDate && trip.departureDate !== filters.departureDate) {
        return false;
      }
      const avail = computeTripAvailableSeats(trip, undefined, nowMs);
      return avail >= Math.max(1, filters.passengerCount || 1);
    })
    .sort((a, b) => {
      const da = `${a.departureDate}T${a.departureTime}`;
      const db = `${b.departureDate}T${b.departureTime}`;
      return da.localeCompare(db);
    });
}

export interface TwoStepTransitionCheck {
  allowed: boolean;
  reason: string;
}

/**
 * Regras estritas da máquina de estados dos dois pagamentos independentes:
 * - Etapa 2 (Taxa MOZFÁCIL) é obrigatória ANTES da Etapa 3 (Transportadora).
 * - Capturas de ecrã ou imagens nunca confirmam pagamento automaticamente.
 * - Emissão do bilhete exige ambos os pagamentos confirmados.
 */
export function evaluateTwoStepPaymentTransition(params: {
  reservation: Pick<
    ViagensReservation,
    'stage' | 'stage1Status' | 'stage2Status' | 'lockExpiresAtMs' | 'ticketId'
  >;
  action:
    | 'submit_stage1'
    | 'confirm_stage1'
    | 'submit_stage2'
    | 'confirm_stage2'
    | 'issue_ticket'
    | 'cancel_or_refund_stage1';
  operationRef?: string;
  hasOnlyScreenshotEvidence?: boolean;
  nowMs?: number;
}): TwoStepTransitionCheck {
  const { reservation, action, operationRef, hasOnlyScreenshotEvidence } = params;
  const nowMs = params.nowMs ?? Date.now();

  if (hasOnlyScreenshotEvidence) {
    return {
      allowed: false,
      reason:
        'Capturas de ecrã ou imagens enviadas não confirmam o pagamento automaticamente. Utilize uma referência de transação válida verificada pelo sistema ou administração.',
    };
  }

  if (reservation.stage === 'cancelled' || reservation.stage === 'refunded_stage1') {
    return {
      allowed: false,
      reason: 'Esta reserva foi cancelada.',
    };
  }

  if (action === 'submit_stage1') {
    if (reservation.stage1Status === 'confirmed') {
      return { allowed: false, reason: 'A taxa MOZFÁCIL já se encontra confirmada.' };
    }
    if (reservation.lockExpiresAtMs > 0 && nowMs > reservation.lockExpiresAtMs) {
      return {
        allowed: false,
        reason: 'O tempo de bloqueio do lugar expirou. Selecione os lugares novamente.',
      };
    }
    if (!operationRef || operationRef.trim().length < 5) {
      return {
        allowed: false,
        reason: 'Informe um código ou referência válida da operação de pagamento MOZFÁCIL.',
      };
    }
    return { allowed: true, reason: '' };
  }

  if (action === 'confirm_stage1') {
    if (reservation.stage1Status === 'confirmed') {
      return { allowed: false, reason: 'Pagamento da taxa MOZFÁCIL já confirmado.' };
    }
    return { allowed: true, reason: '' };
  }

  if (action === 'submit_stage2') {
    if (reservation.stage1Status !== 'confirmed') {
      return {
        allowed: false,
        reason:
          'Deve concluir e confirmar primeiro o pagamento da Taxa de Reserva MOZFÁCIL (Etapa 2) antes de pagar o bilhete à transportadora.',
      };
    }
    if (reservation.stage2Status === 'confirmed') {
      return { allowed: false, reason: 'O pagamento do bilhete à transportadora já foi confirmado.' };
    }
    if (!operationRef || operationRef.trim().length < 5) {
      return {
        allowed: false,
        reason: 'Informe a referência oficial da transferência enviada à transportadora.',
      };
    }
    return { allowed: true, reason: '' };
  }

  if (action === 'confirm_stage2') {
    if (reservation.stage1Status !== 'confirmed') {
      return {
        allowed: false,
        reason:
          'Bloqueado: o pagamento do bilhete à transportadora só pode ser confirmado após confirmação da taxa MOZFÁCIL.',
      };
    }
    if (reservation.stage2Status === 'confirmed') {
      return { allowed: false, reason: 'Pagamento à transportadora já confirmado.' };
    }
    return { allowed: true, reason: '' };
  }

  if (action === 'issue_ticket') {
    if (reservation.stage1Status !== 'confirmed' || reservation.stage2Status !== 'confirmed') {
      return {
        allowed: false,
        reason:
          'O bilhete digital só é emitido quando os dois pagamentos (Taxa MOZFÁCIL e Transportadora) estão confirmados.',
      };
    }
    if (reservation.ticketId) {
      return { allowed: false, reason: 'O bilhete digital desta reserva já foi emitido.' };
    }
    return { allowed: true, reason: '' };
  }

  if (action === 'cancel_or_refund_stage1') {
    if (reservation.stage === 'confirmed_ticket_issued') {
      return {
        allowed: false,
        reason: 'Bilhetes já emitidos seguem a política de cancelamento de bilhetes.',
      };
    }
    return { allowed: true, reason: '' };
  }

  return { allowed: false, reason: 'Ação inválida.' };
}

export interface BoardingValidationEvaluation {
  color: BoardingValidationColor;
  statusLabel: string;
  reason: string;
  canConsumeTicket: boolean;
}

/**
 * Avaliação determinística do bilhete no embarque:
 * - VERDE: Bilhete válido e autorizado para embarque
 * - VERMELHO: Bilhete inválido, cancelado, de outra viagem ou já utilizado
 * - LARANJA: Bilhete pendente ou ainda não confirmado
 */
export function evaluateBoardingValidation(params: {
  ticket: ViagensDigitalTicket | null | undefined;
  reservation?: ViagensReservation | null | undefined;
  targetTripId: string;
  carrierId: string;
  scannedQrPayload?: ParsedTicketQrPayload | null;
}): BoardingValidationEvaluation {
  const { ticket, reservation, targetTripId, carrierId, scannedQrPayload } = params;

  if (scannedQrPayload && !scannedQrPayload.validFormat) {
    return {
      color: 'red',
      statusLabel: 'VERMELHO — QR Code Inválido ou Adulterado',
      reason: 'A assinatura de integridade do QR Code não confere com os registos do MOZFÁCIL.',
      canConsumeTicket: false,
    };
  }

  if (!ticket) {
    if (
      reservation &&
      (reservation.stage1Status !== 'confirmed' || reservation.stage2Status !== 'confirmed') &&
      reservation.stage !== 'cancelled' &&
      reservation.stage !== 'expired' &&
      reservation.stage !== 'refunded_stage1'
    ) {
      return {
        color: 'orange',
        statusLabel: 'LARANJA — Pagamento Pendente',
        reason:
          reservation.stage1Status !== 'confirmed'
            ? 'Taxa de reserva MOZFÁCIL ainda pendente de confirmação.'
            : 'Pagamento do bilhete à transportadora ainda pendente de confirmação.',
        canConsumeTicket: false,
      };
    }

    return {
      color: 'red',
      statusLabel: 'VERMELHO — Bilhete Inválido',
      reason: 'Nenhum bilhete confirmado encontrado na base de dados para este Código MF.',
      canConsumeTicket: false,
    };
  }

  if (ticket.carrierId !== carrierId) {
    return {
      color: 'red',
      statusLabel: 'VERMELHO — Outra Transportadora',
      reason: 'Este bilhete pertence a outra empresa transportadora.',
      canConsumeTicket: false,
    };
  }

  if (targetTripId && ticket.tripId !== targetTripId) {
    return {
      color: 'red',
      statusLabel: 'VERMELHO — Outra Viagem',
      reason: `Bilhete emitido para outra viagem (${ticket.originProvince} → ${ticket.destinationProvince} em ${ticket.departureDate} às ${ticket.departureTime}).`,
      canConsumeTicket: false,
    };
  }

  if (ticket.status === 'cancelled') {
    return {
      color: 'red',
      statusLabel: 'VERMELHO — Bilhete Cancelado',
      reason: 'Este bilhete foi cancelado e não autoriza embarque.',
      canConsumeTicket: false,
    };
  }

  if (ticket.status === 'used') {
    return {
      color: 'red',
      statusLabel: 'VERMELHO — Bilhete Já Utilizado',
      reason: ticket.validatedAtIso
        ? `Bilhete já validado no embarque em ${new Date(ticket.validatedAtIso).toLocaleString('pt-PT')}. Reutilização bloqueada.`
        : 'Este bilhete já foi utilizado no embarque. Reutilização bloqueada.',
      canConsumeTicket: false,
    };
  }

  if (ticket.stage1Status !== 'confirmed' || ticket.stage2Status !== 'confirmed') {
    return {
      color: 'orange',
      statusLabel: 'LARANJA — Confirmação Pendente',
      reason: 'Os pagamentos obrigatórios ainda não foram totalmente confirmados.',
      canConsumeTicket: false,
    };
  }

  return {
    color: 'green',
    statusLabel: 'VERDE — Embarque Autorizado',
    reason: `Bilhete válido para ${ticket.seatCount} lugar(es): assento(s) ${ticket.seatNumbers.join(', ')}.`,
    canConsumeTicket: true,
  };
}

/**
 * Constrói o link oficial de apoio ao cliente via WhatsApp exclusivamente a partir
 * do número configurado pela administração no Firestore (nunca inventa número fixo).
 */
export function buildOfficialSupportWhatsAppUrl(params: {
  officialWhatsappNumber: string | null | undefined;
  includeActiveMfCode?: boolean;
  activeMfCode?: string | null;
}): string | null {
  const digits = String(params.officialWhatsappNumber || '').replace(/\D+/g, '');
  if (digits.length < 8) return null;
  const normalizedDigits = digits.startsWith('258')
    ? digits
    : digits.length === 9 && /^8[2-7]/.test(digits)
      ? `258${digits}`
      : digits;

  let text = 'Olá, estou a utilizar o módulo Viagens Moçambique do MOZFÁCIL e necessito de assistência.';
  if (params.includeActiveMfCode && params.activeMfCode && params.activeMfCode.trim()) {
    text += ` Código MF da minha reserva: ${params.activeMfCode.trim()}.`;
  }

  return `https://wa.me/${normalizedDigits}?text=${encodeURIComponent(text)}`;
}

export function formatViagensMzn(amount: number): string {
  const val = Math.round(Number(amount) || 0);
  return `${val.toLocaleString('pt-PT')} MT`;
}

export function getReservationStageLabel(stage: ReservationStage): string {
  switch (stage) {
    case 'seat_locked':
      return 'Lugar selecionado (bloqueio temporário)';
    case 'stage1_mozfacil_pending':
      return 'Etapa 2 — Aguardando confirmação da Taxa MOZFÁCIL';
    case 'stage1_mozfacil_confirmed':
      return 'Etapa 2 confirmada — Pagar bilhete à Transportadora';
    case 'stage2_carrier_pending':
      return 'Etapa 3 — Aguardando confirmação da Transportadora';
    case 'confirmed_ticket_issued':
      return 'Confirmado — Bilhete Digital Emitido';
    case 'cancelled':
      return 'Cancelado';
    case 'expired':
      return 'Tempo de bloqueio expirado';
    case 'refunded_stage1':
      return 'Cancelado (Taxa MOZFÁCIL reembolsada)';
    default:
      return stage;
  }
}

export function getPaymentStatusLabel(status: StagePaymentStatus): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmado';
    case 'pending_verification':
      return 'Aguardando confirmação';
    case 'rejected':
      return 'Recusado';
    case 'refunded':
      return 'Reembolsado';
    default:
      return 'Por pagar';
  }
}
