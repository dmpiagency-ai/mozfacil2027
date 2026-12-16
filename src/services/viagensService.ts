import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BoardingValidationColor,
  CarrierPayoutAccounts,
  CarrierSubscriptionStatus,
  PayoutAccountType,
  SeatLayoutType,
  VIAGENS_DEFAULT_ADMIN_CONFIG,
  ViagensAdminConfig,
  ViagensAuditEntry,
  ViagensBoardingValidationLog,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensFinancialTransaction,
  ViagensPaymentMethod,
  ViagensReservation,
  ViagensTrip,
  ViagensVehicle,
} from '../types/viagens';
import {
  buildTicketQrPayload,
  calculateReservationPricing,
  canCarrierPublishTrip,
  evaluateBoardingValidation,
  evaluateTwoStepPaymentTransition,
  generateUniqueMfTicketCode,
  hasSeatConflict,
  havePayoutAccountsChanged,
  parseTicketQrPayload,
  VIAGENS_CREDITS_PER_SEAT,
} from '../utils/viagensLogic';

function cleanId(raw: string, prefix = 'vz'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

async function logViagensAudit(params: {
  actorId: string;
  actorName: string;
  category: ViagensAuditEntry['category'];
  action: string;
  targetId: string;
  details: string;
}): Promise<void> {
  const id = cleanId(`vaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const nowIso = new Date().toISOString();
  try {
    await setDoc(doc(db, 'viagens_audit_logs', id), {
      id,
      actorId: cleanId(params.actorId, 'system'),
      actorName: (params.actorName || 'Utilizador').slice(0, 120),
      category: params.category,
      action: params.action.slice(0, 100),
      targetId: cleanId(params.targetId, 'target'),
      details: params.details.slice(0, 1000),
      createdAtIso: nowIso,
    });
  } catch (err) {
    console.warn('Falha ao registar auditoria Viagens:', err);
  }
}

// =========================================================================
// REAL-TIME SUBSCRIPTIONS
// =========================================================================

export function subscribeViagensAdminConfig(
  onData: (config: ViagensAdminConfig) => void
): () => void {
  let cancelled = false;
  getDoc(doc(db, 'viagens_config', 'official_settings'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        onData(VIAGENS_DEFAULT_ADMIN_CONFIG);
        return;
      }
      onData({
        ...VIAGENS_DEFAULT_ADMIN_CONFIG,
        ...(snap.data() as Partial<ViagensAdminConfig>),
        id: 'official_settings',
      });
    })
    .catch(() => {
      if (!cancelled) onData(VIAGENS_DEFAULT_ADMIN_CONFIG);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeApprovedCarriers(
  onData: (carriers: ViagensCarrier[]) => void
): () => void {
  let cancelled = false;
  getDocs(
    query(
      collection(db, 'viagens_carriers'),
      where('approvalStatus', '==', 'approved'),
      limit(40)
    )
  )
    .then((snap) => {
      if (!cancelled) {
        onData(snap.docs.map((d) => ({ ...(d.data() as ViagensCarrier), id: d.id })));
      }
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeOwnerCarriers(
  ownerId: string,
  onData: (carriers: ViagensCarrier[]) => void
): () => void {
  if (!ownerId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_carriers'),
      where('ownerId', '==', ownerId),
      limit(20)
    ),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ViagensCarrier), id: d.id })));
    },
    () => {}
  );
}

export function subscribeAllCarriersAdmin(
  onData: (carriers: ViagensCarrier[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_carriers'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensCarrier), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeActiveTrips(
  onData: (trips: ViagensTrip[]) => void
): () => void {
  return onSnapshot(
    query(
      collection(db, 'viagens_trips'),
      where('status', '==', 'active'),
      limit(30)
    ),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ViagensTrip), id: d.id })));
    },
    () => {}
  );
}

export function subscribeCarrierTrips(
  carrierOwnerId: string,
  onData: (trips: ViagensTrip[]) => void
): () => void {
  if (!carrierOwnerId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_trips'),
      where('carrierOwnerId', '==', carrierOwnerId),
      limit(30)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensTrip), id: d.id }))
        .sort((a, b) =>
          `${b.departureDate}T${b.departureTime}`.localeCompare(
            `${a.departureDate}T${a.departureTime}`
          )
        );
      onData(list);
    },
    () => {}
  );
}

export function subscribeCarrierVehicles(
  carrierOwnerId: string,
  onData: (vehicles: ViagensVehicle[]) => void
): () => void {
  if (!carrierOwnerId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_vehicles'),
      where('ownerId', '==', carrierOwnerId),
      limit(30)
    ),
    (snap) => {
      onData(snap.docs.map((d) => ({ ...(d.data() as ViagensVehicle), id: d.id })));
    },
    () => {}
  );
}

export function subscribePassengerReservations(
  userId: string,
  onData: (list: ViagensReservation[]) => void
): () => void {
  if (!userId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_reservations'),
      where('passengerUserId', '==', userId),
      limit(30)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensReservation), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    },
    () => {}
  );
}

export function subscribeCarrierReservations(
  carrierOwnerId: string,
  onData: (list: ViagensReservation[]) => void
): () => void {
  if (!carrierOwnerId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_reservations'),
      where('carrierOwnerId', '==', carrierOwnerId),
      limit(30)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensReservation), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    },
    () => {}
  );
}

export function subscribeAllReservationsAdmin(
  onData: (list: ViagensReservation[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_reservations'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensReservation), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribePassengerTickets(
  userId: string,
  onData: (list: ViagensDigitalTicket[]) => void
): () => void {
  if (!userId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_tickets'),
      where('passengerUserId', '==', userId),
      limit(30)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensDigitalTicket), id: d.id }))
        .sort((a, b) => Date.parse(b.issuedAtIso || '') - Date.parse(a.issuedAtIso || ''));
      onData(list);
    },
    () => {}
  );
}

export function subscribeCarrierTickets(
  carrierOwnerId: string,
  onData: (list: ViagensDigitalTicket[]) => void
): () => void {
  if (!carrierOwnerId) {
    onData([]);
    return () => {};
  }
  return onSnapshot(
    query(
      collection(db, 'viagens_tickets'),
      where('carrierOwnerId', '==', carrierOwnerId),
      limit(30)
    ),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensDigitalTicket), id: d.id }))
        .sort((a, b) => Date.parse(b.issuedAtIso || '') - Date.parse(a.issuedAtIso || ''));
      onData(list);
    },
    () => {}
  );
}

export function subscribeCarrierBoardingLogs(
  carrierOwnerId: string,
  onData: (logs: ViagensBoardingValidationLog[]) => void
): () => void {
  if (!carrierOwnerId) {
    onData([]);
    return () => {};
  }
  let cancelled = false;
  getDocs(
    query(
      collection(db, 'viagens_boarding_logs'),
      where('carrierOwnerId', '==', carrierOwnerId),
      limit(30)
    )
  )
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensBoardingValidationLog), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeAllTransactionsAdmin(
  onData: (txs: ViagensFinancialTransaction[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_transactions'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensFinancialTransaction), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeAllTripsAdmin(
  onData: (trips: ViagensTrip[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_trips'), limit(40)))
    .then((snap) => {
      if (!cancelled) {
        onData(snap.docs.map((d) => ({ ...(d.data() as ViagensTrip), id: d.id })));
      }
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeAllTicketsAdmin(
  onData: (tickets: ViagensDigitalTicket[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_tickets'), limit(40)))
    .then((snap) => {
      if (!cancelled) {
        onData(snap.docs.map((d) => ({ ...(d.data() as ViagensDigitalTicket), id: d.id })));
      }
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

export function subscribeViagensAuditLogsAdmin(
  onData: (logs: ViagensAuditEntry[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'viagens_audit_logs'), limit(50)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => ({ ...(d.data() as ViagensAuditEntry), id: d.id }))
        .sort((a, b) => Date.parse(b.createdAtIso || '') - Date.parse(a.createdAtIso || ''));
      onData(list);
    })
    .catch(() => {});
  return () => {
    cancelled = true;
  };
}

// =========================================================================
// CARRIER REGISTRATION, PAYOUT RE-VERIFICATION & VEHICLES/TRIPS
// =========================================================================

export async function saveCarrierProfile(params: {
  existingCarrier?: ViagensCarrier | null;
  companyName: string;
  nuit: string;
  licenseNumber: string;
  address: string;
  province: string;
  district: string;
  phone: string;
  whatsapp: string;
  email: string;
  logoUrl: string;
  responsibleName: string;
  responsibleRole: string;
  payoutAccounts: CarrierPayoutAccounts;
  actorName: string;
  defaultMonthlyFeeMzn: number;
}): Promise<ViagensCarrier> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para registar ou gerir uma transportadora.');

  const nowIso = new Date().toISOString();
  const id = params.existingCarrier?.id || cleanId(`carrier_${uid}_${Date.now()}`);
  const path = `viagens_carriers/${id}`;

  const payoutChanged = params.existingCarrier
    ? havePayoutAccountsChanged(params.existingCarrier.payoutAccounts, params.payoutAccounts)
    : true;

  const carrierPayload: ViagensCarrier = {
    id,
    ownerId: params.existingCarrier?.ownerId || uid,
    companyName: params.companyName.trim().slice(0, 140),
    nuit: params.nuit.trim().slice(0, 30),
    licenseNumber: params.licenseNumber.trim().slice(0, 60),
    address: params.address.trim().slice(0, 240),
    province: params.province.trim().slice(0, 80),
    district: params.district.trim().slice(0, 80),
    phone: params.phone.trim().slice(0, 40),
    whatsapp: params.whatsapp.trim().slice(0, 40),
    email: params.email.trim().slice(0, 120),
    logoUrl: (params.logoUrl || '').trim().slice(0, 250000),
    responsibleName: params.responsibleName.trim().slice(0, 120),
    responsibleRole: params.responsibleRole.trim().slice(0, 80),
    approvalStatus: params.existingCarrier?.approvalStatus || 'pending',
    rejectionReason: params.existingCarrier?.rejectionReason || '',
    payoutAccounts: params.payoutAccounts,
    payoutVerified: payoutChanged ? false : Boolean(params.existingCarrier?.payoutVerified),
    payoutVerificationStatus: payoutChanged
      ? 'pending'
      : params.existingCarrier?.payoutVerificationStatus || 'pending',
    payoutRejectionReason: payoutChanged
      ? ''
      : params.existingCarrier?.payoutRejectionReason || '',
    subscription: params.existingCarrier?.subscription || {
      status: 'pending',
      monthlyFeeMzn: params.defaultMonthlyFeeMzn,
      startAtIso: '',
      endAtIso: '',
      lastPaymentId: '',
      paymentHistory: [],
    },
    createdAtIso: params.existingCarrier?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'viagens_carriers', id), carrierPayload, { merge: true });
    const auditId = cleanId(`vaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'viagens_audit_logs', auditId), {
      id: auditId,
      actorId: cleanId(uid, 'system'),
      actorName: (params.actorName || 'Utilizador').slice(0, 120),
      category: 'carrier',
      action: params.existingCarrier
        ? payoutChanged
          ? 'carrier_payout_updated_reverification_required'
          : 'carrier_profile_updated'
        : 'carrier_registered',
      targetId: cleanId(id, 'target'),
      details: (payoutChanged
        ? `Dados financeiros da transportadora "${carrierPayload.companyName}" alterados — verificação redefinida para pendente.`
        : `Perfil da transportadora "${carrierPayload.companyName}" guardado.`).slice(0, 1000),
      createdAtIso: nowIso,
    });
    await batch.commit();
    return carrierPayload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCarrierVehicle(params: {
  carrier: ViagensCarrier;
  name: string;
  brandModel: string;
  plateNumber: string;
  vehicleType: string;
  totalSeats: number;
  seatLayout: SeatLayoutType;
  amenities: string[];
}): Promise<ViagensVehicle> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para registar viaturas.');
  const id = cleanId(`vveh_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const vehicle: ViagensVehicle = {
    id,
    carrierId: params.carrier.id,
    ownerId: params.carrier.ownerId,
    name: params.name.trim().slice(0, 120),
    brandModel: params.brandModel.trim().slice(0, 120),
    plateNumber: params.plateNumber.trim().toUpperCase().slice(0, 30),
    vehicleType: params.vehicleType.trim().slice(0, 60),
    totalSeats: Math.max(4, Math.min(80, Math.round(params.totalSeats))),
    seatLayout: params.seatLayout,
    amenities: params.amenities.slice(0, 10),
    active: true,
  };
  try {
    await setDoc(doc(db, 'viagens_vehicles', id), vehicle);
    return vehicle;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `viagens_vehicles/${id}`);
  }
}

export async function publishCarrierTrip(params: {
  carrier: ViagensCarrier;
  vehicle: ViagensVehicle;
  originProvince: string;
  originTerminal: string;
  destinationProvince: string;
  destinationTerminal: string;
  departureDate: string;
  departureTime: string;
  estimatedArrivalTime: string;
  pricePerSeatMzn: number;
  notes: string;
}): Promise<ViagensTrip> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para publicar viagens.');

  const check = canCarrierPublishTrip(params.carrier);
  if (!check.allowed) {
    throw new Error(check.reason);
  }

  const nowIso = new Date().toISOString();
  const id = cleanId(`vtrip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const trip: ViagensTrip = {
    id,
    carrierId: params.carrier.id,
    carrierOwnerId: params.carrier.ownerId,
    carrierName: params.carrier.companyName,
    carrierLogoUrl: params.carrier.logoUrl || '',
    vehicleId: params.vehicle.id,
    vehicleLabel: `${params.vehicle.name} (${params.vehicle.plateNumber})`,
    originProvince: params.originProvince.trim(),
    originTerminal: params.originTerminal.trim(),
    destinationProvince: params.destinationProvince.trim(),
    destinationTerminal: params.destinationTerminal.trim(),
    departureDate: params.departureDate.trim(),
    departureTime: params.departureTime.trim(),
    estimatedArrivalTime: params.estimatedArrivalTime.trim(),
    pricePerSeatMzn: Math.max(1, Math.round(params.pricePerSeatMzn)),
    totalSeats: params.vehicle.totalSeats,
    seatLayout: params.vehicle.seatLayout,
    amenities: params.vehicle.amenities,
    occupiedSeats: [],
    seatLocks: [],
    status: 'active',
    notes: params.notes.trim().slice(0, 500),
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  try {
    await setDoc(doc(db, 'viagens_trips', id), trip);
    await logViagensAudit({
      actorId: uid,
      actorName: params.carrier.companyName,
      category: 'carrier',
      action: 'trip_published',
      targetId: id,
      details: `Viagem ${trip.originProvince} → ${trip.destinationProvince} em ${trip.departureDate} (${trip.departureTime}) publicada por ${trip.carrierName}.`,
    });
    return trip;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `viagens_trips/${id}`);
  }
}

// =========================================================================
// TWO-STEP RESERVATION & ATOMIC SEAT LOCK -> PAYMENT -> DIGITAL TICKET
// =========================================================================

export async function createReservationWithSeatLock(params: {
  tripId: string;
  seatNumbers: number[];
  passengerMzfId: string;
  passengerName: string;
  passengerPhone: string;
  creditsPerSeat?: number;
  holdMinutes?: number;
}): Promise<ViagensReservation> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para reservar lugares.');

  const sortedSeats = [...params.seatNumbers].sort((a, b) => a - b);
  const creditsPerSeat = params.creditsPerSeat || VIAGENS_CREDITS_PER_SEAT;
  const holdMs = Math.max(5, params.holdMinutes || 15) * 60 * 1000;
  const reservationId = cleanId(`vres_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const tripRef = doc(db, 'viagens_trips', params.tripId);
  const reservationRef = doc(db, 'viagens_reservations', reservationId);

  try {
    const created = await runTransaction(db, async (tx) => {
      const tripSnap = await tx.get(tripRef);
      if (!tripSnap.exists()) {
        throw new Error('Viagem não encontrada.');
      }
      const trip = tripSnap.data() as ViagensTrip;
      if (trip.status !== 'active') {
        throw new Error('Esta viagem já não está disponível para reservas.');
      }

      const nowMs = Date.now();
      if (hasSeatConflict(trip, sortedSeats, undefined, nowMs)) {
        throw new Error('Um ou mais lugares selecionados já estão ocupados ou temporariamente reservados.');
      }

      const lockExpiresAtMs = nowMs + holdMs;
      const cleanedLocks = (trip.seatLocks || []).filter((l) => l.expiresAtMs > nowMs);
      const addedLocks = sortedSeats.map((seatNumber) => ({
        seatNumber,
        reservationId,
        userId: uid,
        expiresAtMs: lockExpiresAtMs,
      }));

      const pricing = calculateReservationPricing(
        sortedSeats.length,
        trip.pricePerSeatMzn,
        creditsPerSeat
      );
      const nowIso = new Date(nowMs).toISOString();

      const reservation: ViagensReservation = {
        id: reservationId,
        tripId: trip.id,
        carrierId: trip.carrierId,
        carrierOwnerId: trip.carrierOwnerId,
        carrierName: trip.carrierName,
        passengerUserId: uid,
        passengerMzfId: params.passengerMzfId || `MZF-${uid.slice(0, 6).toUpperCase()}`,
        passengerName: params.passengerName.trim().slice(0, 120) || 'Passageiro MozFácil',
        passengerPhone: params.passengerPhone.trim().slice(0, 40),
        originProvince: trip.originProvince,
        originTerminal: trip.originTerminal,
        destinationProvince: trip.destinationProvince,
        destinationTerminal: trip.destinationTerminal,
        departureDate: trip.departureDate,
        departureTime: trip.departureTime,
        estimatedArrivalTime: trip.estimatedArrivalTime,
        seatNumbers: sortedSeats,
        seatCount: pricing.seatCount,
        pricePerSeatMzn: pricing.pricePerSeatMzn,
        ticketTotalMzn: pricing.ticketTotalMzn,
        creditsPerSeat: pricing.creditsPerSeat,
        mozfacilFeeCredits: pricing.mozfacilFeeCredits,
        stage: 'seat_locked',
        stage1Status: 'unpaid',
        stage1PaymentMethod: '',
        stage1OperationRef: '',
        stage1ConfirmedBy: '',
        stage1ConfirmedAtIso: '',
        stage2Status: 'unpaid',
        stage2PaymentMethod: '',
        stage2TargetAccountType: '',
        stage2OperationRef: '',
        stage2ConfirmedBy: '',
        stage2ConfirmedAtIso: '',
        ticketId: '',
        mfCode: '',
        lockExpiresAtMs,
        cancellationReason: '',
        refundReference: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      tx.update(tripRef, {
        seatLocks: [...cleanedLocks, ...addedLocks],
        updatedAtIso: nowIso,
      });
      tx.set(reservationRef, reservation);

      return reservation;
    });

    await logViagensAudit({
      actorId: uid,
      actorName: params.passengerName,
      category: 'reservation',
      action: 'seat_locked',
      targetId: created.id,
      details: `Bloqueio temporário dos assentos ${created.seatNumbers.join(', ')} na viagem ${created.originProvince} → ${created.destinationProvince}. Taxa MOZFÁCIL: ${created.mozfacilFeeCredits} créditos.`,
    });

    return created;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `viagens_reservations/${reservationId}`);
  }
}

/**
 * ETAPA 2 — Primeiro Pagamento Obrigatório (Taxa de Reserva MOZFÁCIL: 50 créditos/lugar).
 * - Se método == 'credits_balance' e o saldo no Firestore for suficiente: debita atomicamente e confirma Etapa 2 na hora.
 * - Se método == M-Pesa / e-Mola / Transferência Bancária: regista a referência válida e aguarda verificação oficial (nunca aceita captura de ecrã).
 */
export async function submitStage1MozfacilPayment(params: {
  reservationId: string;
  paymentMethod: ViagensPaymentMethod;
  operationRef: string;
  actorName: string;
}): Promise<{ confirmedImmediately: boolean; reservation: ViagensReservation }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para continuar.');

  const resRef = doc(db, 'viagens_reservations', params.reservationId);
  const userRef = doc(db, 'users', uid);
  const txDocId = cleanId(`vtx_s1_${params.reservationId}`);
  const txDocRef = doc(db, 'viagens_transactions', txDocId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) throw new Error('Reserva não encontrada.');
      const resData = resSnap.data() as ViagensReservation;

      if (params.paymentMethod === 'credits_balance') {
        const userSnap = await tx.get(userRef);
        if (!userSnap.exists()) throw new Error('Conta de utilizador não encontrada.');
        const currentCredits = Number(userSnap.data().creditsBalance ?? 0);
        if (currentCredits < resData.mozfacilFeeCredits) {
          throw new Error(
            `Saldo insuficiente (${currentCredits} créditos). São necessários ${resData.mozfacilFeeCredits} créditos ou utilize M-Pesa / e-Mola / Transferência.`
          );
        }

        const autoRef =
          params.operationRef.trim() || `CR-${resData.id.slice(-8).toUpperCase()}`;
        const nowIso = new Date().toISOString();

        const updatedRes: ViagensReservation = {
          ...resData,
          stage: 'stage1_mozfacil_confirmed',
          stage1Status: 'confirmed',
          stage1PaymentMethod: 'credits_balance',
          stage1OperationRef: autoRef,
          stage1ConfirmedBy: 'credits_balance_atomic',
          stage1ConfirmedAtIso: nowIso,
          updatedAtIso: nowIso,
        };

        tx.update(userRef, {
          creditsBalance: currentCredits - resData.mozfacilFeeCredits,
          updatedAt: serverTimestamp(),
        });
        tx.update(resRef, {
          stage: updatedRes.stage,
          stage1Status: updatedRes.stage1Status,
          stage1PaymentMethod: updatedRes.stage1PaymentMethod,
          stage1OperationRef: updatedRes.stage1OperationRef,
          stage1ConfirmedBy: updatedRes.stage1ConfirmedBy,
          stage1ConfirmedAtIso: updatedRes.stage1ConfirmedAtIso,
          updatedAtIso: nowIso,
        });
        tx.set(txDocRef, {
          id: txDocId,
          reservationId: resData.id,
          tripId: resData.tripId,
          carrierId: resData.carrierId,
          carrierOwnerId: resData.carrierOwnerId,
          payerUserId: uid,
          recipientType: 'mozfacil',
          kind: 'mozfacil_credit_fee',
          amountMzn: resData.mozfacilFeeCredits,
          creditsAmount: resData.mozfacilFeeCredits,
          paymentMethod: 'credits_balance',
          operationReference: autoRef,
          status: 'confirmed',
          verifiedByActorId: uid,
          notes: `Débito atómico de ${resData.mozfacilFeeCredits} créditos (${resData.seatCount} lugar(es) x ${resData.creditsPerSeat} créditos).`,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        } satisfies ViagensFinancialTransaction);

        return { confirmedImmediately: true, reservation: updatedRes };
      }

      const check = evaluateTwoStepPaymentTransition({
        reservation: resData,
        action: 'submit_stage1',
        operationRef: params.operationRef,
      });
      if (!check.allowed) throw new Error(check.reason);

      const nowIso = new Date().toISOString();
      const updatedRes: ViagensReservation = {
        ...resData,
        stage: 'stage1_mozfacil_pending',
        stage1Status: 'pending_verification',
        stage1PaymentMethod: params.paymentMethod,
        stage1OperationRef: params.operationRef.trim(),
        updatedAtIso: nowIso,
      };

      tx.update(resRef, {
        stage: updatedRes.stage,
        stage1Status: updatedRes.stage1Status,
        stage1PaymentMethod: updatedRes.stage1PaymentMethod,
        stage1OperationRef: updatedRes.stage1OperationRef,
        updatedAtIso: nowIso,
      });
      tx.set(txDocRef, {
        id: txDocId,
        reservationId: resData.id,
        tripId: resData.tripId,
        carrierId: resData.carrierId,
        carrierOwnerId: resData.carrierOwnerId,
        payerUserId: uid,
        recipientType: 'mozfacil',
        kind: 'mozfacil_credit_fee',
        amountMzn: resData.mozfacilFeeCredits,
        creditsAmount: resData.mozfacilFeeCredits,
        paymentMethod: params.paymentMethod,
        operationReference: params.operationRef.trim(),
        status: 'pending',
        verifiedByActorId: '',
        notes: `Taxa de reserva MOZFÁCIL submetida para verificação (${resData.seatCount} lugar(es) x ${resData.creditsPerSeat} créditos).`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      } satisfies ViagensFinancialTransaction);

      return { confirmedImmediately: false, reservation: updatedRes };
    });

    await logViagensAudit({
      actorId: uid,
      actorName: params.actorName,
      category: 'financial',
      action: result.confirmedImmediately ? 'stage1_fee_confirmed' : 'stage1_fee_submitted',
      targetId: params.reservationId,
      details: `Taxa MOZFÁCIL (${result.reservation.mozfacilFeeCredits} créditos) via ${params.paymentMethod} — ref: ${result.reservation.stage1OperationRef}.`,
    });

    return result;
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `viagens_reservations/${params.reservationId}`
    );
  }
}

/**
 * Administração confirma ou rejeita pagamento da Taxa MOZFÁCIL (Etapa 2).
 * Só após confirmação o sistema desbloqueia os dados bancários/M-Pesa/e-Mola da transportadora.
 */
export async function adminVerifyStage1Fee(params: {
  reservationId: string;
  approved: boolean;
  adminName: string;
  reason?: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Inicie sessão como administrador.');

  const resRef = doc(db, 'viagens_reservations', params.reservationId);
  const txDocRef = doc(db, 'viagens_transactions', cleanId(`vtx_s1_${params.reservationId}`));
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(resRef);
      if (!snap.exists()) throw new Error('Reserva não encontrada.');
      const resData = snap.data() as ViagensReservation;

      if (params.approved) {
        const check = evaluateTwoStepPaymentTransition({
          reservation: resData,
          action: 'confirm_stage1',
        });
        if (!check.allowed) throw new Error(check.reason);
      }

      tx.update(resRef, {
        stage: params.approved ? 'stage1_mozfacil_confirmed' : 'seat_locked',
        stage1Status: params.approved ? 'confirmed' : 'rejected',
        stage1ConfirmedBy: params.approved ? adminUid : '',
        stage1ConfirmedAtIso: params.approved ? nowIso : '',
        lockExpiresAtMs: params.approved ? Date.now() + 60 * 60 * 1000 : resData.lockExpiresAtMs,
        updatedAtIso: nowIso,
      });

      const txSnap = await tx.get(txDocRef);
      if (txSnap.exists()) {
        tx.update(txDocRef, {
          status: params.approved ? 'confirmed' : 'rejected',
          verifiedByActorId: adminUid,
          notes: params.approved
            ? 'Taxa de reserva MOZFÁCIL confirmada pela Administração.'
            : params.reason || 'Referência de taxa MOZFÁCIL rejeitada.',
          updatedAtIso: nowIso,
        });
      }
    });

    await logViagensAudit({
      actorId: adminUid,
      actorName: params.adminName,
      category: 'financial',
      action: params.approved ? 'stage1_admin_confirmed' : 'stage1_admin_rejected',
      targetId: params.reservationId,
      details: params.approved
        ? 'Administração confirmou Taxa MOZFÁCIL e desbloqueou Etapa 3 (Transportadora).'
        : `Administração recusou Taxa MOZFÁCIL: ${params.reason || 'referência inválida'}.`,
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `viagens_reservations/${params.reservationId}`
    );
  }
}

/**
 * ETAPA 3 — Passageiro submete referência do Segundo Pagamento (Directo à Transportadora).
 * Bloqueado estritamente se Etapa 2 não estiver confirmada.
 */
export async function submitStage2CarrierPayment(params: {
  reservationId: string;
  paymentMethod: 'mpesa' | 'emola' | 'bank_transfer';
  targetAccountType: PayoutAccountType;
  operationRef: string;
  actorName: string;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Inicie sessão para continuar.');

  const resRef = doc(db, 'viagens_reservations', params.reservationId);
  const txDocId = cleanId(`vtx_s2_${params.reservationId}`);
  const txDocRef = doc(db, 'viagens_transactions', txDocId);
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(resRef);
      if (!snap.exists()) throw new Error('Reserva não encontrada.');
      const resData = snap.data() as ViagensReservation;

      const check = evaluateTwoStepPaymentTransition({
        reservation: resData,
        action: 'submit_stage2',
        operationRef: params.operationRef,
      });
      if (!check.allowed) throw new Error(check.reason);

      tx.update(resRef, {
        stage: 'stage2_carrier_pending',
        stage2Status: 'pending_verification',
        stage2PaymentMethod: params.paymentMethod,
        stage2TargetAccountType: params.targetAccountType,
        stage2OperationRef: params.operationRef.trim(),
        updatedAtIso: nowIso,
      });

      tx.set(txDocRef, {
        id: txDocId,
        reservationId: resData.id,
        tripId: resData.tripId,
        carrierId: resData.carrierId,
        carrierOwnerId: resData.carrierOwnerId,
        payerUserId: uid,
        recipientType: 'carrier',
        kind: 'carrier_ticket_payment',
        amountMzn: resData.ticketTotalMzn,
        creditsAmount: 0,
        paymentMethod: params.paymentMethod,
        operationReference: params.operationRef.trim(),
        status: 'pending',
        verifiedByActorId: '',
        notes: `Pagamento directo de bilhete à transportadora (${resData.seatCount} lugar(es)).`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      } satisfies ViagensFinancialTransaction);
    });

    await logViagensAudit({
      actorId: uid,
      actorName: params.actorName,
      category: 'financial',
      action: 'stage2_carrier_submitted',
      targetId: params.reservationId,
      details: `Pagamento do bilhete à transportadora submetido via ${params.paymentMethod} (${params.targetAccountType}) — ref: ${params.operationRef.trim()}.`,
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `viagens_reservations/${params.reservationId}`
    );
  }
}

/**
 * ETAPA 4 — Transportadora ou Administração confirma o recebimento do bilhete e emite
 * atomicamente o Bilhete Digital (Código MF + QR Code) e ocupa os assentos na viagem.
 */
export async function confirmStage2AndIssueTicket(params: {
  reservationId: string;
  approved: boolean;
  actorName: string;
  rejectionReason?: string;
}): Promise<{ ticket: ViagensDigitalTicket | null }> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Inicie sessão para confirmar pagamentos.');

  const resRef = doc(db, 'viagens_reservations', params.reservationId);
  const txDocRef = doc(db, 'viagens_transactions', cleanId(`vtx_s2_${params.reservationId}`));
  const nowIso = new Date().toISOString();

  try {
    const issuedTicket = await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) throw new Error('Reserva não encontrada.');
      const resData = resSnap.data() as ViagensReservation;

      if (!params.approved) {
        tx.update(resRef, {
          stage: 'stage1_mozfacil_confirmed',
          stage2Status: 'rejected',
          updatedAtIso: nowIso,
        });
        const txSnap = await tx.get(txDocRef);
        if (txSnap.exists()) {
          tx.update(txDocRef, {
            status: 'rejected',
            verifiedByActorId: actorUid,
            notes: params.rejectionReason || 'Pagamento de bilhete não confirmado pela transportadora.',
            updatedAtIso: nowIso,
          });
        }
        return null;
      }

      const check = evaluateTwoStepPaymentTransition({
        reservation: resData,
        action: 'confirm_stage2',
      });
      if (!check.allowed) throw new Error(check.reason);

      const tripRef = doc(db, 'viagens_trips', resData.tripId);
      const tripSnap = await tx.get(tripRef);
      if (!tripSnap.exists()) throw new Error('Viagem associada não encontrada.');
      const trip = tripSnap.data() as ViagensTrip;

      if (hasSeatConflict(trip, resData.seatNumbers, resData.id, Date.now())) {
        throw new Error('Os assentos selecionados já foram atribuídos a outro passageiro.');
      }

      const ticketId = cleanId(`vtkt_${resData.id}`);
      const mfCode = generateUniqueMfTicketCode(resData.departureDate, resData.id);
      const { qrPayload, verificationHash } = buildTicketQrPayload({
        ticketId,
        mfCode,
        tripId: resData.tripId,
        carrierId: resData.carrierId,
        seatNumbers: resData.seatNumbers,
        departureDate: resData.departureDate,
      });

      const ticket: ViagensDigitalTicket = {
        id: ticketId,
        reservationId: resData.id,
        tripId: resData.tripId,
        carrierId: resData.carrierId,
        carrierOwnerId: resData.carrierOwnerId,
        carrierName: resData.carrierName,
        passengerUserId: resData.passengerUserId,
        passengerMzfId: resData.passengerMzfId,
        passengerName: resData.passengerName,
        mfCode,
        qrPayload,
        verificationHash,
        originProvince: resData.originProvince,
        originTerminal: resData.originTerminal,
        destinationProvince: resData.destinationProvince,
        destinationTerminal: resData.destinationTerminal,
        departureDate: resData.departureDate,
        departureTime: resData.departureTime,
        estimatedArrivalTime: resData.estimatedArrivalTime,
        seatNumbers: resData.seatNumbers,
        seatCount: resData.seatCount,
        pricePerSeatMzn: resData.pricePerSeatMzn,
        ticketTotalMzn: resData.ticketTotalMzn,
        mozfacilFeeCredits: resData.mozfacilFeeCredits,
        stage1Status: 'confirmed',
        stage2Status: 'confirmed',
        status: 'valid',
        issuedAtIso: nowIso,
        validatedAtIso: '',
        validatedByActorId: '',
        validatedByActorName: '',
        updatedAtIso: nowIso,
      };

      const nextOccupied = Array.from(
        new Set([...(trip.occupiedSeats || []), ...resData.seatNumbers])
      ).sort((a, b) => a - b);
      const remainingLocks = (trip.seatLocks || []).filter(
        (l) => l.reservationId !== resData.id && l.expiresAtMs > Date.now()
      );

      tx.update(tripRef, {
        occupiedSeats: nextOccupied,
        seatLocks: remainingLocks,
        updatedAtIso: nowIso,
      });

      tx.update(resRef, {
        stage: 'confirmed_ticket_issued',
        stage2Status: 'confirmed',
        stage2ConfirmedBy: actorUid,
        stage2ConfirmedAtIso: nowIso,
        ticketId,
        mfCode,
        updatedAtIso: nowIso,
      });

      tx.set(doc(db, 'viagens_tickets', ticketId), ticket);

      const txSnap = await tx.get(txDocRef);
      if (txSnap.exists()) {
        tx.update(txDocRef, {
          status: 'confirmed',
          verifiedByActorId: actorUid,
          notes: `Pagamento directo confirmado e bilhete ${mfCode} emitido.`,
          updatedAtIso: nowIso,
        });
      } else {
        tx.set(txDocRef, {
          id: cleanId(`vtx_s2_${resData.id}`),
          reservationId: resData.id,
          tripId: resData.tripId,
          carrierId: resData.carrierId,
          carrierOwnerId: resData.carrierOwnerId,
          payerUserId: resData.passengerUserId,
          recipientType: 'carrier',
          kind: 'carrier_ticket_payment',
          amountMzn: resData.ticketTotalMzn,
          creditsAmount: 0,
          paymentMethod: resData.stage2PaymentMethod || 'mpesa',
          operationReference: resData.stage2OperationRef || mfCode,
          status: 'confirmed',
          verifiedByActorId: actorUid,
          notes: `Pagamento directo confirmado e bilhete ${mfCode} emitido.`,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        } satisfies ViagensFinancialTransaction);
      }

      return ticket;
    });

    await logViagensAudit({
      actorId: actorUid,
      actorName: params.actorName,
      category: 'financial',
      action: issuedTicket ? 'stage2_confirmed_ticket_issued' : 'stage2_rejected',
      targetId: issuedTicket ? issuedTicket.id : params.reservationId,
      details: issuedTicket
        ? `Bilhete digital ${issuedTicket.mfCode} emitido para ${issuedTicket.passengerName} (assentos ${issuedTicket.seatNumbers.join(', ')}).`
        : `Pagamento à transportadora recusado na reserva ${params.reservationId}.`,
    });

    return { ticket: issuedTicket };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `viagens_reservations/${params.reservationId}`
    );
  }
}

export async function cancelReservationAndReleaseSeats(params: {
  reservationId: string;
  reason: string;
  actorName: string;
  refundStage1Credits?: boolean;
}): Promise<void> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Inicie sessão para cancelar.');

  const resRef = doc(db, 'viagens_reservations', params.reservationId);
  const nowIso = new Date().toISOString();

  try {
    await runTransaction(db, async (tx) => {
      const resSnap = await tx.get(resRef);
      if (!resSnap.exists()) throw new Error('Reserva não encontrada.');
      const resData = resSnap.data() as ViagensReservation;

      if (resData.stage === 'confirmed_ticket_issued' && !params.refundStage1Credits) {
        throw new Error('Bilhetes já emitidos só podem ser cancelados pela administração.');
      }

      const tripRef = doc(db, 'viagens_trips', resData.tripId);
      const tripSnap = await tx.get(tripRef);
      if (tripSnap.exists()) {
        const trip = tripSnap.data() as ViagensTrip;
        const remainingLocks = (trip.seatLocks || []).filter(
          (l) => l.reservationId !== resData.id && l.expiresAtMs > Date.now()
        );
        const remainingOccupied = (trip.occupiedSeats || []).filter(
          (seat) => !resData.seatNumbers.includes(seat)
        );
        tx.update(tripRef, {
          seatLocks: remainingLocks,
          occupiedSeats: remainingOccupied,
          updatedAtIso: nowIso,
        });
      }

      if (params.refundStage1Credits && resData.stage1Status === 'confirmed') {
        const userRef = doc(db, 'users', resData.passengerUserId);
        const userSnap = await tx.get(userRef);
        if (userSnap.exists()) {
          const bal = Number(userSnap.data().creditsBalance ?? 0);
          tx.update(userRef, {
            creditsBalance: bal + resData.mozfacilFeeCredits,
            updatedAt: serverTimestamp(),
          });
        }
        const refundTxId = cleanId(`vrefund_${resData.id}`);
        tx.set(doc(db, 'viagens_transactions', refundTxId), {
          id: refundTxId,
          reservationId: resData.id,
          tripId: resData.tripId,
          carrierId: resData.carrierId,
          carrierOwnerId: resData.carrierOwnerId,
          payerUserId: resData.passengerUserId,
          recipientType: 'mozfacil',
          kind: 'mozfacil_fee_refund',
          amountMzn: resData.mozfacilFeeCredits,
          creditsAmount: resData.mozfacilFeeCredits,
          paymentMethod: 'credits_balance',
          operationReference: `REF-${resData.id.slice(-6).toUpperCase()}`,
          status: 'refunded',
          verifiedByActorId: actorUid,
          notes: params.reason || 'Reembolso de créditos por falha/expiração na Etapa 3.',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        } satisfies ViagensFinancialTransaction);

        tx.update(resRef, {
          stage: 'refunded_stage1',
          stage1Status: 'refunded',
          cancellationReason: params.reason.slice(0, 300),
          refundReference: `REF-${resData.id.slice(-6).toUpperCase()}`,
          updatedAtIso: nowIso,
        });
      } else {
        tx.update(resRef, {
          stage: 'cancelled',
          cancellationReason: params.reason.slice(0, 300),
          updatedAtIso: nowIso,
        });
      }
    });

    await logViagensAudit({
      actorId: actorUid,
      actorName: params.actorName,
      category: 'reservation',
      action: params.refundStage1Credits ? 'reservation_refunded_stage1' : 'reservation_cancelled',
      targetId: params.reservationId,
      details: params.reason || 'Reserva cancelada e lugares libertados.',
    });
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `viagens_reservations/${params.reservationId}`
    );
  }
}

// =========================================================================
// BOARDING VALIDATION (QR CODE / CÓDIGO MF -> VERDE / VERMELHO / LARANJA)
// =========================================================================

export async function validateTicketAtBoarding(params: {
  rawInput: string;
  targetTripId: string;
  carrier: ViagensCarrier;
  carrierTickets: ViagensDigitalTicket[];
  carrierReservations: ViagensReservation[];
  validatorName: string;
}): Promise<{
  color: BoardingValidationColor;
  statusLabel: string;
  reason: string;
  ticket: ViagensDigitalTicket | null;
}> {
  const actorUid = auth.currentUser?.uid;
  if (!actorUid) throw new Error('Inicie sessão para validar bilhetes.');

  const input = (params.rawInput || '').trim();
  if (!input) {
    throw new Error('Leia o QR Code ou insira o Código MF do bilhete.');
  }

  const parsedQr = parseTicketQrPayload(input);
  let matchedTicket: ViagensDigitalTicket | null = null;

  if (parsedQr) {
    matchedTicket =
      params.carrierTickets.find((t) => t.id === parsedQr.ticketId) ||
      params.carrierTickets.find((t) => t.mfCode.toUpperCase() === parsedQr.mfCode.toUpperCase()) ||
      null;
    if (!matchedTicket && parsedQr.ticketId) {
      try {
        const directSnap = await getDoc(doc(db, 'viagens_tickets', parsedQr.ticketId));
        if (directSnap.exists()) {
          matchedTicket = directSnap.data() as ViagensDigitalTicket;
        }
      } catch {
        // Cross-carrier reads denied by Firestore rules -> handled below as red/invalid
      }
    }
  } else {
    const normalizedCode = input.toUpperCase();
    matchedTicket =
      params.carrierTickets.find((t) => t.mfCode.toUpperCase() === normalizedCode) || null;
  }

  const matchedReservation = matchedTicket
    ? params.carrierReservations.find((r) => r.id === matchedTicket?.reservationId) || null
    : params.carrierReservations.find(
        (r) =>
          r.mfCode.toUpperCase() === input.toUpperCase() ||
          r.id.toUpperCase() === input.toUpperCase()
      ) || null;

  const evaluation = evaluateBoardingValidation({
    ticket: matchedTicket,
    reservation: matchedReservation,
    targetTripId: params.targetTripId,
    carrierId: params.carrier.id,
    scannedQrPayload: parsedQr,
  });

  const nowIso = new Date().toISOString();
  const logId = cleanId(`vblog_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);

  try {
    if (evaluation.canConsumeTicket && matchedTicket) {
      const ticketRef = doc(db, 'viagens_tickets', matchedTicket.id);
      await runTransaction(db, async (tx) => {
        const freshSnap = await tx.get(ticketRef);
        if (!freshSnap.exists()) {
          throw new Error('Bilhete não encontrado no servidor.');
        }
        const freshTicket = freshSnap.data() as ViagensDigitalTicket;
        if (freshTicket.status !== 'valid') {
          throw new Error('Bilhete já foi utilizado ou cancelado entretanto.');
        }
        tx.update(ticketRef, {
          status: 'used',
          validatedAtIso: nowIso,
          validatedByActorId: actorUid,
          validatedByActorName: params.validatorName,
          updatedAtIso: nowIso,
        });
      });

      matchedTicket = {
        ...matchedTicket,
        status: 'used',
        validatedAtIso: nowIso,
        validatedByActorId: actorUid,
        validatedByActorName: params.validatorName,
        updatedAtIso: nowIso,
      };
    }

    const logEntry: ViagensBoardingValidationLog = {
      id: logId,
      ticketId: matchedTicket?.id || parsedQr?.ticketId || '',
      mfCode: matchedTicket?.mfCode || parsedQr?.mfCode || input.slice(0, 40),
      tripId: params.targetTripId || matchedTicket?.tripId || '',
      carrierId: params.carrier.id,
      carrierOwnerId: params.carrier.ownerId,
      validatorActorId: actorUid,
      validatorActorName: params.validatorName,
      resultColor: evaluation.color,
      statusLabel: evaluation.statusLabel,
      reason: evaluation.reason,
      scannedInput: input.slice(0, 200),
      createdAtIso: nowIso,
    };
    await setDoc(doc(db, 'viagens_boarding_logs', logId), logEntry);

    await logViagensAudit({
      actorId: actorUid,
      actorName: params.validatorName,
      category: 'boarding',
      action: `boarding_scan_${evaluation.color}`,
      targetId: matchedTicket?.id || logId,
      details: `${evaluation.statusLabel} — ${logEntry.mfCode}: ${evaluation.reason}`,
    });

    return {
      color: evaluation.color,
      statusLabel: evaluation.statusLabel,
      reason: evaluation.reason,
      ticket: matchedTicket,
    };
  } catch (error) {
    if (error instanceof Error && !error.message.includes('permission')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `viagens_boarding_logs/${logId}`);
  }
}

// =========================================================================
// ADMIN ACTIONS (CARRIERS, PAYOUT VERIFICATION, SUBSCRIPTIONS, CONFIG)
// =========================================================================

export async function adminSaveViagensConfig(params: {
  config: ViagensAdminConfig;
  adminName: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Acesso restrito à administração.');
  const nowIso = new Date().toISOString();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'viagens_config', 'official_settings'), {
      ...params.config,
      id: 'official_settings',
      creditsPerSeat: Math.max(1, Math.round(params.config.creditsPerSeat || 50)),
      defaultMonthlyFeeMzn: Math.max(0, Math.round(params.config.defaultMonthlyFeeMzn || 1500)),
      reservationHoldMinutes: Math.max(5, Math.round(params.config.reservationHoldMinutes || 15)),
      updatedAtIso: nowIso,
      updatedByAdminId: adminUid,
    });
    const auditId = cleanId(`vaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'viagens_audit_logs', auditId), {
      id: auditId,
      actorId: cleanId(adminUid, 'system'),
      actorName: (params.adminName || 'Utilizador').slice(0, 120),
      category: 'config',
      action: 'admin_config_updated',
      targetId: 'official_settings',
      details: `Configuração Viagens Moçambique atualizada (WhatsApp oficial: ${params.config.officialWhatsappNumber ? 'definido' : 'não definido'}).`,
      createdAtIso: nowIso,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'viagens_config/official_settings');
  }
}

export async function adminSetCarrierApprovalAndPayout(params: {
  carrier: ViagensCarrier;
  approvalStatus: ViagensCarrier['approvalStatus'];
  payoutVerified: boolean;
  rejectionReason?: string;
  adminName: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Acesso restrito à administração.');
  const nowIso = new Date().toISOString();
  const path = `viagens_carriers/${params.carrier.id}`;

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'viagens_carriers', params.carrier.id),
      {
        approvalStatus: params.approvalStatus,
        payoutVerified: params.payoutVerified,
        payoutVerificationStatus: params.payoutVerified ? 'verified' : 'pending',
        rejectionReason: params.rejectionReason || '',
        updatedAtIso: nowIso,
      },
      { merge: true }
    );
    const auditId = cleanId(`vaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'viagens_audit_logs', auditId), {
      id: auditId,
      actorId: cleanId(adminUid, 'system'),
      actorName: (params.adminName || 'Utilizador').slice(0, 120),
      category: 'carrier',
      action: 'admin_carrier_verified',
      targetId: cleanId(params.carrier.id, 'target'),
      details: `Transportadora "${params.carrier.companyName}": estado=${params.approvalStatus}, conta verificada=${params.payoutVerified}.`.slice(0, 1000),
      createdAtIso: nowIso,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminManageCarrierSubscription(params: {
  carrier: ViagensCarrier;
  status: CarrierSubscriptionStatus;
  monthlyFeeMzn: number;
  startAtIso: string;
  endAtIso: string;
  recordPayment?: {
    amountMzn: number;
    method: string;
    reference: string;
  };
  adminName: string;
}): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) throw new Error('Acesso restrito à administração.');
  const nowIso = new Date().toISOString();

  const existingHistory = Array.isArray(params.carrier.subscription?.paymentHistory)
    ? params.carrier.subscription.paymentHistory
    : [];

  let nextHistory = existingHistory;
  let lastPaymentId = params.carrier.subscription?.lastPaymentId || '';
  const batch = writeBatch(db);

  if (params.recordPayment) {
    const payId = cleanId(`vsub_${Date.now()}`);
    lastPaymentId = payId;
    nextHistory = [
      {
        id: payId,
        amountMzn: params.recordPayment.amountMzn,
        periodStartIso: params.startAtIso,
        periodEndIso: params.endAtIso,
        method: params.recordPayment.method,
        reference: params.recordPayment.reference,
        paidAtIso: nowIso,
        recordedByAdminId: adminUid,
      },
      ...existingHistory,
    ].slice(0, 36);

    batch.set(doc(db, 'viagens_transactions', payId), {
      id: payId,
      reservationId: '',
      tripId: '',
      carrierId: params.carrier.id,
      carrierOwnerId: params.carrier.ownerId,
      payerUserId: params.carrier.ownerId,
      recipientType: 'mozfacil',
      kind: 'carrier_monthly_subscription',
      amountMzn: params.recordPayment.amountMzn,
      creditsAmount: 0,
      paymentMethod: params.recordPayment.method,
      operationReference: params.recordPayment.reference,
      status: 'confirmed',
      verifiedByActorId: adminUid,
      notes: `Mensalidade da transportadora ${params.carrier.companyName} (${params.startAtIso} a ${params.endAtIso}).`,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    } satisfies ViagensFinancialTransaction);
  }

  try {
    batch.set(
      doc(db, 'viagens_carriers', params.carrier.id),
      {
        subscription: {
          status: params.status,
          monthlyFeeMzn: Math.max(0, Math.round(params.monthlyFeeMzn)),
          startAtIso: params.startAtIso,
          endAtIso: params.endAtIso,
          lastPaymentId,
          paymentHistory: nextHistory,
        },
        updatedAtIso: nowIso,
      },
      { merge: true }
    );

    const auditId = cleanId(`vaud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    batch.set(doc(db, 'viagens_audit_logs', auditId), {
      id: auditId,
      actorId: cleanId(adminUid, 'system'),
      actorName: (params.adminName || 'Utilizador').slice(0, 120),
      category: 'carrier',
      action: 'admin_subscription_updated',
      targetId: cleanId(params.carrier.id, 'target'),
      details: `Mensalidade de "${params.carrier.companyName}": estado=${params.status}, validade=${params.startAtIso} até ${params.endAtIso}, valor=${params.monthlyFeeMzn} MT.`.slice(0, 1000),
      createdAtIso: nowIso,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `viagens_carriers/${params.carrier.id}`);
  }
}
