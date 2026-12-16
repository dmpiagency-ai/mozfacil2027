import {
  collection,
  deleteDoc,
  doc,
  type DocumentSnapshot,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BookingStatus,
  DEFAULT_ADMIN_CATEGORIES,
  RentACarBooking,
  RentACarBookingMessage,
  RentACarCategoryConfig,
  RentACarPrivateDoc,
  RentACarReport,
  RentACarReview,
  RentACarVehicle,
  VehicleApprovalStatus,
  VehicleAvailabilityStatus,
  WeddingQuoteRequest,
} from '../types/rentACar';
import {
  hasBookingDateConflict,
  normalizeVehicleRecord,
} from '../utils/rentACarValidation';

function cleanId(raw: string, prefix = 'car'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

export const RENTACAR_PAGE_SIZE = 30;

export interface BookedAvailabilitySlot {
  id: string;
  vehicleId: string;
  bookingId: string;
  startDateTime: string;
  endDateTime: string;
  status: BookingStatus;
}

export function subscribeRentACarVehicles(
  onData: (vehicles: RentACarVehicle[]) => void,
  onError?: (err: unknown) => void,
  options?: {
    limitCount?: number;
    onMeta?: (meta: { hasMore: boolean; loadedCount: number }) => void;
  }
): () => void {
  const pageLimit = Math.max(12, options?.limitCount ?? RENTACAR_PAGE_SIZE);
  return onSnapshot(
    query(collection(db, 'rentacar_vehicles'), limit(pageLimit + 1)),
    (snap) => {
      const hasMore = snap.docs.length > pageLimit;
      const pageDocs = hasMore ? snap.docs.slice(0, pageLimit) : snap.docs;
      const list = pageDocs.map((d) =>
        normalizeVehicleRecord({
          ...(d.data() as Partial<RentACarVehicle>),
          id: d.id,
        })
      );
      options?.onMeta?.({ hasMore, loadedCount: list.length });
      onData(list);
    },
    (err) => {
      onError?.(err);
    }
  );
}

export async function fetchRentACarVehiclesPage(options?: {
  pageSize?: number;
  cursorDoc?: DocumentSnapshot | null;
}): Promise<{
  items: RentACarVehicle[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  const pageSize = Math.max(1, Math.min(50, options?.pageSize ?? RENTACAR_PAGE_SIZE));
  const constraints = [
    orderBy('createdAt', 'desc'),
    ...(options?.cursorDoc ? [startAfter(options.cursorDoc)] : []),
    limit(pageSize + 1),
  ];
  const snap = await getDocs(query(collection(db, 'rentacar_vehicles'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const items = pageDocs.map((d) =>
    normalizeVehicleRecord({
      ...(d.data() as Partial<RentACarVehicle>),
      id: d.id,
    })
  );
  return {
    items,
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
}

export function subscribeRentACarAvailabilitySlots(
  onData: (slots: BookedAvailabilitySlot[]) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'rentacar_availability'), limit(50)),
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          vehicleId: String(data.vehicleId || ''),
          bookingId: String(data.bookingId || ''),
          startDateTime: String(data.startDateTime || ''),
          endDateTime: String(data.endDateTime || ''),
          status: (data.status as BookingStatus) || 'PENDENTE',
        };
      });
      onData(list);
    },
    () => {}
  );
}

export function subscribeUserRentACarBookings(
  userId: string,
  onData: (bookings: RentACarBooking[]) => void
): () => void {
  if (!userId) {
    onData([]);
    return () => {};
  }
  let clientList: RentACarBooking[] = [];
  let ownerList: RentACarBooking[] = [];

  const emitMerged = () => {
    const map = new Map<string, RentACarBooking>();
    [...clientList, ...ownerList].forEach((b) => map.set(b.id, b));
    const sorted = Array.from(map.values()).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
    onData(sorted);
  };

  const unsubRequester = onSnapshot(
    query(
      collection(db, 'rentacar_bookings'),
      where('requesterId', '==', userId),
      limit(30)
    ),
    (snap) => {
      clientList = snap.docs.map((d) => d.data() as RentACarBooking);
      emitMerged();
    },
    () => {}
  );

  const unsubOwner = onSnapshot(
    query(
      collection(db, 'rentacar_bookings'),
      where('ownerId', '==', userId),
      limit(30)
    ),
    (snap) => {
      ownerList = snap.docs.map((d) => d.data() as RentACarBooking);
      emitMerged();
    },
    () => {}
  );

  return () => {
    unsubRequester();
    unsubOwner();
  };
}

export function subscribeAllRentACarBookingsAdmin(
  onData: (bookings: RentACarBooking[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'rentacar_bookings'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => d.data() as RentACarBooking)
        .sort(
          (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
        );
      onData(list);
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeRentACarCategories(
  onData: (cats: RentACarCategoryConfig[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'rentacar_categories'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      if (snap.empty) {
        onData(DEFAULT_ADMIN_CATEGORIES);
        return;
      }
      const list = snap.docs
        .map((d) => d.data() as RentACarCategoryConfig)
        .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
      onData(list);
    })
    .catch(() => {
      if (!cancelled) onData(DEFAULT_ADMIN_CATEGORIES);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeRentACarReviews(
  vehicleId: string,
  onData: (reviews: RentACarReview[]) => void
): () => void {
  if (!vehicleId) {
    onData([]);
    return () => {};
  }
  let cancelled = false;
  getDocs(
    query(
      collection(db, 'rentacar_reviews'),
      where('vehicleId', '==', vehicleId),
      limit(20)
    )
  )
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => d.data() as RentACarReview)
        .filter((r) => r.status !== 'hidden')
        .sort(
          (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
        );
      onData(list);
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeRentACarReportsAdmin(
  onData: (reports: RentACarReport[]) => void
): () => void {
  let cancelled = false;
  getDocs(query(collection(db, 'rentacar_reports'), limit(40)))
    .then((snap) => {
      if (cancelled) return;
      const list = snap.docs
        .map((d) => d.data() as RentACarReport)
        .sort(
          (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
        );
      onData(list);
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeUserWeddingQuotes(
  userId: string,
  isAdmin: boolean,
  onData: (quotes: WeddingQuoteRequest[]) => void
): () => void {
  if (!userId && !isAdmin) {
    onData([]);
    return () => {};
  }
  if (isAdmin) {
    let cancelled = false;
    getDocs(query(collection(db, 'rentacar_wedding_quotes'), limit(40)))
      .then((snap) => {
        if (!cancelled) onData(snap.docs.map((d) => d.data() as WeddingQuoteRequest));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }
  let mine: WeddingQuoteRequest[] = [];
  let forOwner: WeddingQuoteRequest[] = [];
  const emit = () => {
    const map = new Map<string, WeddingQuoteRequest>();
    [...mine, ...forOwner].forEach((q) => map.set(q.id, q));
    onData(
      Array.from(map.values()).sort(
        (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
      )
    );
  };
  const unsub1 = onSnapshot(
    query(
      collection(db, 'rentacar_wedding_quotes'),
      where('requesterId', '==', userId),
      limit(25)
    ),
    (snap) => {
      mine = snap.docs.map((d) => d.data() as WeddingQuoteRequest);
      emit();
    },
    () => {}
  );
  const unsub2 = onSnapshot(
    query(
      collection(db, 'rentacar_wedding_quotes'),
      where('ownerId', '==', userId),
      limit(25)
    ),
    (snap) => {
      forOwner = snap.docs.map((d) => d.data() as WeddingQuoteRequest);
      emit();
    },
    () => {}
  );
  return () => {
    unsub1();
    unsub2();
  };
}

export async function saveRentACarVehicleInDb(params: {
  vehicle: RentACarVehicle;
  ownerBiFileName?: string;
  livreteFileName?: string;
  isEdit?: boolean;
}): Promise<void> {
  const { vehicle, ownerBiFileName, livreteFileName, isEdit } = params;
  const safeId = cleanId(vehicle.id, 'car');
  const currentUid = auth.currentUser?.uid || vehicle.ownerId;
  const nowIso = new Date().toISOString();

  const publicPayload: Record<string, unknown> = {
    ...vehicle,
    id: safeId,
    ownerId: currentUid || vehicle.ownerId,
    securityVerified: true,
    ownerBiUploaded: true,
    livreteUploaded: true,
    vehiclePhotoUploaded: vehicle.photos.length > 0,
    updatedAt: nowIso,
    createdAt: vehicle.createdAt || nowIso,
    serverUpdatedAt: serverTimestamp(),
  };

  if (!isEdit) {
    publicPayload.serverCreatedAt = serverTimestamp();
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rentacar_vehicles', safeId), publicPayload, {
      merge: true,
    });

    if ((ownerBiFileName || livreteFileName) && currentUid) {
      batch.set(
        doc(db, 'rentacar_vehicles', safeId, 'private_docs', 'owner_docs'),
        {
          vehicleId: safeId,
          ownerId: currentUid,
          ownerBiFileName: ownerBiFileName || 'documento_bi_verificado',
          livreteFileName: livreteFileName || 'livrete_verificado',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rentacar_vehicles/${safeId}`);
  }
}

export async function fetchVehiclePrivateDocAdmin(
  vehicleId: string
): Promise<RentACarPrivateDoc | null> {
  try {
    const snap = await getDoc(
      doc(db, 'rentacar_vehicles', vehicleId, 'private_docs', 'owner_docs')
    );
    if (!snap.exists()) return null;
    return snap.data() as RentACarPrivateDoc;
  } catch {
    return null;
  }
}

export async function incrementVehicleViewsInDb(vehicleId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'rentacar_vehicles', cleanId(vehicleId)), {
      viewsCount: increment(1),
    });
  } catch {
    // non-fatal for showcase analytics
  }
}

export async function updateVehicleAvailabilityInDb(params: {
  vehicleId: string;
  availabilityStatus: VehicleAvailabilityStatus;
}): Promise<void> {
  const safeId = cleanId(params.vehicleId);
  try {
    await updateDoc(doc(db, 'rentacar_vehicles', safeId), {
      availabilityStatus: params.availabilityStatus,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rentacar_vehicles/${safeId}`);
  }
}

export async function adminModerateVehicleInDb(params: {
  vehicleId: string;
  approvalStatus: VehicleApprovalStatus;
  availabilityStatus?: VehicleAvailabilityStatus;
  verified?: boolean;
}): Promise<void> {
  const safeId = cleanId(params.vehicleId);
  try {
    const patch: Record<string, unknown> = {
      approvalStatus: params.approvalStatus,
      updatedAt: new Date().toISOString(),
    };
    if (params.availabilityStatus) {
      patch.availabilityStatus = params.availabilityStatus;
    }
    if (typeof params.verified === 'boolean') {
      patch.verified = params.verified;
    }
    await updateDoc(doc(db, 'rentacar_vehicles', safeId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `rentacar_vehicles/${safeId}`);
  }
}

export async function createRentACarBookingInDb(params: {
  booking: Omit<RentACarBooking, 'id' | 'status' | 'createdAt' | 'updatedAt'>;
  existingSlots: BookedAvailabilitySlot[];
}): Promise<RentACarBooking> {
  const { booking, existingSlots } = params;

  const conflictInSlots = hasBookingDateConflict(
    existingSlots.map((s) => ({
      id: s.bookingId,
      vehicleId: s.vehicleId,
      vehicleModel: '',
      ownerId: '',
      ownerName: '',
      requesterId: '',
      clientName: '',
      clientPhone: '',
      modality: 'with_driver',
      startDateTime: s.startDateTime,
      endDateTime: s.endDateTime,
      pickupLocation: '',
      returnLocation: '',
      purpose: 'uso_pessoal',
      status: s.status,
      createdAt: '',
      updatedAt: '',
    })),
    booking.vehicleId,
    booking.startDateTime,
    booking.endDateTime
  );

  if (conflictInSlots) {
    throw new Error(
      'Esta viatura já possui reserva ativa ou pendente para o período selecionado. Escolha outras datas.'
    );
  }

  // Fresh Firestore overlap verification
  try {
    const snap = await getDocs(
      query(
        collection(db, 'rentacar_availability'),
        where('vehicleId', '==', booking.vehicleId),
        limit(80)
      )
    );
    const liveAsBookings: RentACarBooking[] = snap.docs.map((d) => {
      const data = d.data() as BookedAvailabilitySlot;
      return {
        id: data.bookingId || d.id,
        vehicleId: data.vehicleId,
        vehicleModel: '',
        ownerId: '',
        ownerName: '',
        requesterId: '',
        clientName: '',
        clientPhone: '',
        modality: 'with_driver',
        startDateTime: data.startDateTime,
        endDateTime: data.endDateTime,
        pickupLocation: '',
        returnLocation: '',
        purpose: 'uso_pessoal',
        status: data.status,
        createdAt: '',
        updatedAt: '',
      };
    });

    if (
      hasBookingDateConflict(
        liveAsBookings,
        booking.vehicleId,
        booking.startDateTime,
        booking.endDateTime
      )
    ) {
      throw new Error(
        'Conflito de agenda detectado: a viatura acabou de ser reservada para este intervalo.'
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('Conflito')) {
      throw err;
    }
  }

  const bookingId = cleanId(`res_${booking.vehicleId}_${Date.now()}`, 'res');
  const nowIso = new Date().toISOString();
  const fullBooking: RentACarBooking = {
    ...booking,
    id: bookingId,
    status: 'PENDENTE',
    messages: booking.notes
      ? [
          {
            id: `msg_${Date.now()}`,
            senderRole: 'client',
            senderName: booking.clientName,
            text: booking.notes,
            createdAt: nowIso,
          },
        ]
      : [],
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'rentacar_bookings', bookingId), fullBooking);
    batch.set(doc(db, 'rentacar_availability', bookingId), {
      id: bookingId,
      vehicleId: booking.vehicleId,
      bookingId,
      startDateTime: booking.startDateTime,
      endDateTime: booking.endDateTime,
      status: 'PENDENTE',
    });
    await batch.commit();
    await updateDoc(doc(db, 'rentacar_vehicles', cleanId(booking.vehicleId)), {
      bookingsCount: increment(1),
    }).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rentacar_bookings/${bookingId}`);
  }

  return fullBooking;
}

export async function updateBookingStatusInDb(params: {
  booking: RentACarBooking;
  nextStatus: BookingStatus;
  ownerDecisionNote?: string;
}): Promise<void> {
  const { booking, nextStatus, ownerDecisionNote } = params;
  const nowIso = new Date().toISOString();
  try {
    const patch: Record<string, unknown> = {
      status: nextStatus,
      updatedAt: nowIso,
    };
    if (ownerDecisionNote !== undefined) {
      patch.ownerDecisionNote = ownerDecisionNote;
    }
    const availSnap = await getDoc(doc(db, 'rentacar_availability', booking.id)).catch(
      () => null
    );
    const batch = writeBatch(db);
    batch.update(doc(db, 'rentacar_bookings', booking.id), patch);
    if (availSnap?.exists()) {
      batch.update(doc(db, 'rentacar_availability', booking.id), {
        status: nextStatus,
      });
    }
    await batch.commit();

    if (nextStatus === 'CONFIRMADA' || nextStatus === 'EM_UTILIZACAO') {
      await updateVehicleAvailabilityInDb({
        vehicleId: booking.vehicleId,
        availabilityStatus: 'reservada',
      }).catch(() => {});
    } else if (
      nextStatus === 'CONCLUIDA' ||
      nextStatus === 'CANCELADA' ||
      nextStatus === 'REJEITADA'
    ) {
      await updateVehicleAvailabilityInDb({
        vehicleId: booking.vehicleId,
        availabilityStatus: 'disponivel',
      }).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `rentacar_bookings/${booking.id}`
    );
  }
}

export async function appendBookingMessageInDb(params: {
  booking: RentACarBooking;
  senderRole: 'client' | 'owner';
  senderName: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim();
  if (!cleanText) return;
  const nextMsg: RentACarBookingMessage = {
    id: `msg_${Date.now()}`,
    senderRole: params.senderRole,
    senderName: params.senderName,
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
  const updatedMessages = [...(params.booking.messages || []), nextMsg];
  try {
    await updateDoc(doc(db, 'rentacar_bookings', params.booking.id), {
      messages: updatedMessages,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `rentacar_bookings/${params.booking.id}`
    );
  }
}

export async function submitWeddingQuoteInDb(
  quote: Omit<WeddingQuoteRequest, 'id' | 'status' | 'createdAt'>
): Promise<WeddingQuoteRequest> {
  const id = cleanId(`wed_${Date.now()}`, 'wed');
  const full: WeddingQuoteRequest = {
    ...quote,
    id,
    status: 'PENDENTE',
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'rentacar_wedding_quotes', id), full);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rentacar_wedding_quotes/${id}`);
  }
  return full;
}

export async function respondWeddingQuoteInDb(params: {
  quoteId: string;
  status: WeddingQuoteRequest['status'];
  ownerResponse: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'rentacar_wedding_quotes', params.quoteId), {
      status: params.status,
      ownerResponse: params.ownerResponse.trim(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `rentacar_wedding_quotes/${params.quoteId}`
    );
  }
}

export async function submitRentACarReviewInDb(params: {
  vehicleId: string;
  ownerId: string;
  reviewerUserId: string;
  reviewerName: string;
  rating: number;
  comment: string;
}): Promise<void> {
  if (params.ownerId === params.reviewerUserId) {
    throw new Error('O proprietário não pode avaliar a própria viatura.');
  }
  const reviewId = cleanId(`${params.reviewerUserId}_${params.vehicleId}`, 'rev');
  const payload: RentACarReview = {
    id: reviewId,
    vehicleId: params.vehicleId,
    ownerId: params.ownerId,
    reviewerUserId: params.reviewerUserId,
    reviewerName: params.reviewerName,
    rating: Math.max(1, Math.min(5, Math.round(params.rating))),
    comment: params.comment.trim(),
    status: 'approved',
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'rentacar_reviews', reviewId), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rentacar_reviews/${reviewId}`);
  }
}

export async function submitRentACarReportInDb(params: {
  vehicleId: string;
  vehicleModel: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
}): Promise<void> {
  const id = cleanId(`rep_${params.vehicleId}_${Date.now()}`, 'rep');
  const payload: RentACarReport = {
    id,
    vehicleId: params.vehicleId,
    vehicleModel: params.vehicleModel,
    reporterId: params.reporterId,
    reporterName: params.reporterName,
    reason: params.reason.trim(),
    details: params.details.trim(),
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'rentacar_reports', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `rentacar_reports/${id}`);
  }
}

export async function adminModerateRentACarReportInDb(params: {
  reportId: string;
  status: RentACarReport['status'];
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'rentacar_reports', params.reportId), {
      status: params.status,
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `rentacar_reports/${params.reportId}`
    );
  }
}

export async function adminSaveRentACarCategoryInDb(
  category: RentACarCategoryConfig
): Promise<void> {
  const id = cleanId(category.id, 'cat');
  try {
    await setDoc(doc(db, 'rentacar_categories', id), { ...category, id }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `rentacar_categories/${id}`);
  }
}

export async function adminDeleteRentACarCategoryInDb(
  categoryId: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'rentacar_categories', cleanId(categoryId)));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `rentacar_categories/${categoryId}`
    );
  }
}
