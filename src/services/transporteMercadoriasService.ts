import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, storage, ref, uploadBytes, getDownloadURL, deleteObject } from '../firebase';
import {
  CargoCompany,
  CargoVehicle,
  CargoVehicleCategory,
  CargoVehicleCategoryConfig,
  CargoVehicleSubscription,
  CargoRequest,
  CargoProposal,
  CargoNotification,
  CargoService,
  CargoReview,
  CargoOperationHistory,
  CargoAdminConfig,
  CARGO_VEHICLE_CATEGORY_DEFAULTS,
  MAX_PROPOSALS_PER_REQUEST,
  ACTIVE_PROPOSALS_LIMIT,
} from '../types/transporteMercadorias';

const COL = {
  companies: 'cargo_companies',
  vehicles: 'cargo_vehicles',
  subscriptions: 'cargo_subscriptions',
  requests: 'cargo_requests',
  proposals: 'cargo_proposals',
  notifications: 'cargo_notifications',
  services: 'cargo_services',
  reviews: 'cargo_reviews',
  history: 'cargo_history',
  config: 'cargo_admin_config',
};

function cleanId(raw: string, prefix = 'cargo'): string {
  const cleaned = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

// ---------- Companies ----------
export async function saveCargoCompany(company: CargoCompany): Promise<void> {
  const id = cleanId(company.id || company.mf, 'comp');
  try {
    await setDoc(doc(db, COL.companies, id), { ...company, id, updatedAt: nowIso(), serverUpdatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COL.companies}/${id}`);
  }
}

export function subscribeCargoCompanies(onData: (list: CargoCompany[]) => void): () => void {
  let cancelled = false;
  getDocs(query(collection(db, COL.companies), limit(40)))
    .then((snap) => {
      if (!cancelled) onData(snap.docs.map((d) => d.data() as CargoCompany));
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

// ---------- Vehicles ----------
export async function saveCargoVehicle(vehicle: CargoVehicle): Promise<void> {
  const id = cleanId(vehicle.id || `${vehicle.companyMf}_${Date.now()}`, 'veh');
  try {
    await setDoc(doc(db, COL.vehicles, id), { ...vehicle, id, updatedAt: nowIso(), serverUpdatedAt: serverTimestamp() }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COL.vehicles}/${id}`);
  }
}

export function subscribeCargoVehicles(companyMf: string | null, onData: (list: CargoVehicle[]) => void): () => void {
  let cancelled = false;
  const base = companyMf
    ? query(collection(db, COL.vehicles), where('companyMf', '==', companyMf), limit(30))
    : query(collection(db, COL.vehicles), limit(40));
  getDocs(base)
    .then((snap) => {
      if (!cancelled) onData(snap.docs.map((d) => d.data() as CargoVehicle));
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

// ---------- Subscriptions ----------
export async function saveCargoSubscription(sub: CargoVehicleSubscription): Promise<void> {
  const id = cleanId(sub.id || `${sub.vehicleId}_${Date.now()}`, 'sub');
  try {
    await setDoc(doc(db, COL.subscriptions, id), { ...sub, id }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COL.subscriptions}/${id}`);
  }
}

export function subscribeCargoSubscriptions(
  onData: (list: CargoVehicleSubscription[]) => void,
  options?: { companyMf?: string | null; isAdmin?: boolean }
): () => void {
  const isAdmin = Boolean(options?.isAdmin);
  const companyMf = options?.companyMf?.trim() || '';
  if (!isAdmin && !companyMf) {
    onData([]);
    return () => {};
  }
  const q = isAdmin
    ? query(collection(db, COL.subscriptions), limit(40))
    : query(collection(db, COL.subscriptions), where('companyMf', '==', companyMf), limit(30));
  let cancelled = false;
  getDocs(q)
    .then((snap) => {
      if (!cancelled) onData(snap.docs.map((d) => d.data() as CargoVehicleSubscription));
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

// ---------- Requests ----------
export async function createCargoRequest(req: Omit<CargoRequest, 'id' | 'status' | 'proposalsReceptionOpen' | 'receptionClosedAt' | 'createdAt' | 'updatedAt'>): Promise<CargoRequest> {
  const id = cleanId(`req_${Date.now()}`, 'req');
  const full: CargoRequest = {
    ...req,
    id,
    status: 'ABERTA',
    proposalsReceptionOpen: true,
    receptionClosedAt: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  try {
    await setDoc(doc(db, COL.requests, id), full);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL.requests}/${id}`);
  }
  return full;
}

export function subscribeCargoRequests(clientMf: string | null, onData: (list: CargoRequest[]) => void): () => void {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const base = clientMf
    ? query(collection(db, COL.requests), where('clientMf', '==', clientMf), limit(30))
    : query(collection(db, COL.requests), limit(30));
  return onSnapshot(base, (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoRequest).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, () => onData([]));
}

export function subscribeAllCargoRequests(onData: (list: CargoRequest[]) => void): () => void {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  return onSnapshot(query(collection(db, COL.requests), limit(30)), (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoRequest).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, () => onData([]));
}

// ---------- Proposals + dynamic queue ----------
export async function submitCargoProposal(params: {
  requestId: string;
  companyId: string;
  companyMf: string;
  companyName: string;
  vehicleId: string;
  vehicleLabel: string;
  vehicleCategory: CargoVehicleCategory;
  vehicleCapacityKg: number;
  price: number;
  estimatedDays: number;
  additionalConditions: string;
}): Promise<CargoProposal | null> {
  // count existing
  const snap = await getDocs(query(collection(db, COL.proposals), where('requestId', '==', params.requestId), limit(20)));
  if (snap.size >= MAX_PROPOSALS_PER_REQUEST) return null;

  const sequentialNumber = snap.size + 1;
  const id = cleanId(`prop_${params.requestId}_${sequentialNumber}`, 'prop');
  const proposal: CargoProposal = {
    id,
    requestId: params.requestId,
    companyId: params.companyId,
    companyMf: params.companyMf,
    companyName: params.companyName,
    vehicleId: params.vehicleId,
    vehicleLabel: params.vehicleLabel,
    vehicleCategory: params.vehicleCategory,
    vehicleCapacityKg: params.vehicleCapacityKg,
    sequentialNumber,
    price: params.price,
    estimatedDays: params.estimatedDays,
    additionalConditions: params.additionalConditions,
    submittedAt: nowIso(),
    state: sequentialNumber <= ACTIVE_PROPOSALS_LIMIT ? 'ATIVA' : 'PENDENTE',
    activatedAt: sequentialNumber <= ACTIVE_PROPOSALS_LIMIT ? nowIso() : null,
    cancelledAt: null,
    cancelReason: null,
    acceptedAt: null,
  };
  try {
    await setDoc(doc(db, COL.proposals, id), proposal);
    // notify client if active
    if (proposal.state === 'ATIVA') {
      // client notification handled by caller context; store notification generically later
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL.proposals}/${id}`);
  }
  return proposal;
}

export function subscribeCargoProposals(requestId: string, onData: (list: CargoProposal[]) => void): () => void {
  if (!requestId) { onData([]); return () => {}; }
  return onSnapshot(query(collection(db, COL.proposals), where('requestId', '==', requestId), limit(20)), (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoProposal).sort((a, b) => a.sequentialNumber - b.sequentialNumber));
  }, () => onData([]));
}

export function subscribeAllCargoProposals(
  onData: (list: CargoProposal[]) => void,
  options?: { companyMf?: string | null; isAdmin?: boolean }
): () => void {
  const isAdmin = Boolean(options?.isAdmin);
  const companyMf = options?.companyMf?.trim() || '';
  if (!auth.currentUser || (!isAdmin && !companyMf)) {
    onData([]);
    return () => {};
  }
  const q = isAdmin
    ? query(collection(db, COL.proposals), limit(40))
    : query(collection(db, COL.proposals), where('companyMf', '==', companyMf), limit(30));
  return onSnapshot(q, (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoProposal).sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt)));
  }, () => onData([]));
}

export async function cancelCargoProposal(params: { proposal: CargoProposal; by: 'transporter' | 'client'; reason?: string }): Promise<void> {
  const { proposal, by, reason } = params;
  const now = nowIso();
  try {
    await updateDoc(doc(db, COL.proposals, proposal.id), {
      state: 'CANCELADA',
      cancelledAt: now,
      cancelReason: reason || (by === 'transporter' ? 'Descartada pelo transportador' : 'Cancelada pelo cliente'),
    });
    // advance queue: activate next pending
    await advanceCargoQueue(proposal.requestId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.proposals}/${proposal.id}`);
  }
}

export async function advanceCargoQueue(requestId: string): Promise<void> {
  // count active
  const snap = await getDocs(query(collection(db, COL.proposals), where('requestId', '==', requestId), limit(20)));
  const all = snap.docs.map((d) => d.data() as CargoProposal);
  const activeCount = all.filter((p) => p.state === 'ATIVA' || p.state === 'NOTIFICADA').length;
  if (activeCount >= ACTIVE_PROPOSALS_LIMIT) return;
  const nextPending = all
    .filter((p) => p.state === 'PENDENTE')
    .sort((a, b) => a.sequentialNumber - b.sequentialNumber)[0];
  if (!nextPending) return;
  try {
    await updateDoc(doc(db, COL.proposals, nextPending.id), {
      state: 'ATIVA',
      activatedAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.proposals}/${nextPending.id}`);
  }
}

export async function acceptCargoProposal(proposal: CargoProposal): Promise<void> {
  const now = nowIso();
  try {
    const snap = await getDocs(query(collection(db, COL.proposals), where('requestId', '==', proposal.requestId), limit(20)));
    const batch = writeBatch(db);
    batch.update(doc(db, COL.proposals, proposal.id), { state: 'ACEITE', acceptedAt: now });
    for (const d of snap.docs) {
      const p = d.data() as CargoProposal;
      if (p.id === proposal.id) continue;
      if (p.state === 'PENDENTE' || p.state === 'ATIVA' || p.state === 'NOTIFICADA') {
        batch.update(doc(db, COL.proposals, p.id), { state: 'ENCERRADA', cancelledAt: now, cancelReason: 'Recepção encerrada' });
      }
    }
    batch.update(doc(db, COL.requests, proposal.requestId), {
      status: 'ACEITE',
      proposalsReceptionOpen: false,
      receptionClosedAt: now,
      updatedAt: now,
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.proposals}/${proposal.id}`);
  }
}

// ---------- Notifications ----------
export async function createCargoNotification(n: Omit<CargoNotification, 'id' | 'createdAt' | 'read' | 'actionState'>): Promise<void> {
  const id = cleanId(`notif_${Date.now()}`, 'notif');
  const full: CargoNotification = { ...n, id, createdAt: nowIso(), read: false, actionState: 'none' };
  try {
    await setDoc(doc(db, COL.notifications, id), full);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL.notifications}/${id}`);
  }
}

export function subscribeCargoNotifications(recipientMf: string, onData: (list: CargoNotification[]) => void): () => void {
  if (!recipientMf || !auth.currentUser) { onData([]); return () => {}; }
  return onSnapshot(query(collection(db, COL.notifications), where('recipientMf', '==', recipientMf), limit(30)), (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoNotification).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, () => onData([]));
}

export async function markCargoNotificationRead(id: string): Promise<void> {
  try {
    await updateDoc(doc(db, COL.notifications, id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.notifications}/${id}`);
  }
}

// ---------- Services (PIN) ----------
export async function generateCargoService(params: {
  proposal: CargoProposal;
  request: CargoRequest;
  preferredTime: string;
  agreedPrice: number;
}): Promise<CargoService> {
  const id = cleanId(`svc_${Date.now()}`, 'svc');
  // Generate cryptographically secure 4-digit PIN
  const pin = String(Math.floor(1000 + crypto.getRandomValues(new Uint32Array(1))[0] / 0xFFFFFFFF * 9000));
  const full: CargoService = {
    id,
    proposalId: params.proposal.id,
    requestId: params.request.id,
    clientMf: params.request.clientMf,
    clientName: params.request.clientName,
    clientPhone: params.request.clientPhone,
    companyMf: params.proposal.companyMf,
    companyName: params.proposal.companyName,
    vehicleId: params.proposal.vehicleId,
    vehicleLabel: params.proposal.vehicleLabel,
    cargoDescription: params.request.description,
    pickupLocation: params.request.pickupLocation,
    destination: params.request.destination,
    agreedPrice: params.agreedPrice,
    preferredDate: params.request.preferredDate,
    preferredTime: params.preferredTime,
    pin,
    pinValidated: false,
    pinValidatedAt: null,
    status: 'GERADO',
    deliveryRegisteredAt: null,
    deliveryPhotos: [],
    clientConfirmedAt: null,
    transporterConfirmedAt: null,
    completedAt: null,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, COL.services, id), full);
    batch.update(doc(db, COL.requests, params.request.id), { status: 'EM_SERVICO', updatedAt: nowIso() });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL.services}/${id}`);
  }
  return full;
}

export async function validateCargoPin(serviceId: string, pin: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, COL.services, serviceId));
    if (!snap.exists()) return false;
    const svc = snap.data() as CargoService;
    if (svc.pin !== pin || svc.pinValidated) return false;
    await updateDoc(doc(db, COL.services, serviceId), {
      pinValidated: true,
      pinValidatedAt: nowIso(),
      status: 'PIN_VALIDADO',
      updatedAt: nowIso(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function registerCargoDelivery(serviceId: string, photos: string[]): Promise<void> {
  try {
    await updateDoc(doc(db, COL.services, serviceId), {
      deliveryRegisteredAt: nowIso(),
      deliveryPhotos: photos,
      status: 'ENTREGUE_PENDENTE_CONFIRMACAO',
      updatedAt: nowIso(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.services}/${serviceId}`);
  }
}

export async function confirmCargoDelivery(serviceId: string, by: 'client' | 'transporter'): Promise<void> {
  try {
    const snap = await getDoc(doc(db, COL.services, serviceId));
    if (!snap.exists()) return;
    const svc = snap.data() as CargoService;
    const now = nowIso();
    const patch: Record<string, unknown> = { updatedAt: now };
    if (by === 'client') patch.clientConfirmedAt = now;
    else patch.transporterConfirmedAt = now;
    const clientOk = by === 'client' ? true : !!svc.clientConfirmedAt;
    const transpOk = by === 'transporter' ? true : !!svc.transporterConfirmedAt;
    if (clientOk && transpOk) {
      patch.status = 'CONCLUIDO';
      patch.completedAt = now;
    }
    const batch = writeBatch(db);
    batch.update(doc(db, COL.services, serviceId), patch);
    if (patch.status === 'CONCLUIDO') {
      const compSnap = await getDocs(query(collection(db, COL.companies), where('mf', '==', svc.companyMf), limit(1)));
      for (const d of compSnap.docs) {
        batch.update(doc(db, COL.companies, d.id), { totalTrips: (d.data() as CargoCompany).totalTrips + 1 });
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${COL.services}/${serviceId}`);
  }
}

// ---------- Reviews ----------
export async function submitCargoReview(review: Omit<CargoReview, 'id' | 'createdAt'>): Promise<void> {
  const id = cleanId(`rev_${review.serviceId}`, 'rev');
  try {
    const compSnap = await getDocs(query(collection(db, COL.companies), where('mf', '==', review.companyMf), limit(1)));
    const batch = writeBatch(db);
    batch.set(doc(db, COL.reviews, id), { ...review, id, createdAt: nowIso() });
    for (const d of compSnap.docs) {
      const c = d.data() as CargoCompany;
      const newCount = c.reviewsCount + 1;
      const newRating = (c.rating * c.reviewsCount + review.rating) / newCount;
      batch.update(doc(db, COL.companies, d.id), {
        rating: newRating,
        reviewsCount: newCount,
        ...(review.recommendation ? { totalRecommendations: c.totalRecommendations + 1 } : {}),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${COL.reviews}/${id}`);
  }
}

export function subscribeCargoReviews(companyMf: string, onData: (list: CargoReview[]) => void): () => void {
  if (!companyMf) { onData([]); return () => {}; }
  let cancelled = false;
  getDocs(query(collection(db, COL.reviews), where('companyMf', '==', companyMf), limit(25)))
    .then((snap) => {
      if (!cancelled) onData(snap.docs.map((d) => d.data() as CargoReview));
    })
    .catch(() => {
      if (!cancelled) onData([]);
    });
  return () => {
    cancelled = true;
  };
}

// ---------- History ----------
export async function logCargoHistory(entry: Omit<CargoOperationHistory, 'id' | 'createdAt'>): Promise<void> {
  const id = cleanId(`hist_${Date.now()}`, 'hist');
  try {
    await setDoc(doc(db, COL.history, id), { ...entry, id, createdAt: nowIso() });
  } catch {
    // non-fatal
  }
}

// ---------- Admin config ----------
export async function saveCargoAdminConfig(config: CargoAdminConfig): Promise<void> {
  try {
    await setDoc(doc(db, COL.config, 'official_settings'), { ...config, id: 'official_settings' }, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${COL.config}/official_settings`);
  }
}

export function subscribeCargoAdminConfig(onData: (cfg: CargoAdminConfig | null) => void): () => void {
  let cancelled = false;
  getDoc(doc(db, COL.config, 'official_settings'))
    .then((snap) => {
      if (!cancelled) onData(snap.exists() ? (snap.data() as CargoAdminConfig) : null);
    })
    .catch(() => {
      if (!cancelled) onData(null);
    });
  return () => {
    cancelled = true;
  };
}

// ---------- Client MF lookup ----------
export async function lookupCargoClientByMf(mf: string): Promise<{ name: string; phone: string } | null> {
  try {
    const snap = await getDoc(doc(db, 'users', mf));
    if (!snap.exists()) return null;
    const data = snap.data() as { name?: string; phone?: string; fullName?: string };
    return { name: data.fullName || data.name || '', phone: data.phone || '' };
  } catch {
    return null;
  }
}

// ---------- Vehicle eligibility ----------
export function isCargoVehicleEligible(v: CargoVehicle, sub?: CargoVehicleSubscription): boolean {
  if (v.operationalStatus !== 'disponivel') return false;
  if (!sub || !sub.active) return false;
  if (new Date(sub.endDate).getTime() < Date.now()) return false;
  return true;
}

// ---------- Service subscriptions ----------
export function subscribeCargoServices(companyMf: string | null, onData: (list: CargoService[]) => void): () => void {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const base = companyMf
    ? query(collection(db, COL.services), where('companyMf', '==', companyMf), limit(30))
    : query(collection(db, COL.services), limit(30));
  return onSnapshot(base, (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoService).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, () => onData([]));
}

export function subscribeCargoServicesByClient(clientMf: string, onData: (list: CargoService[]) => void): () => void {
  if (!clientMf || !auth.currentUser) { onData([]); return () => {}; }
  return onSnapshot(query(collection(db, COL.services), where('clientMf', '==', clientMf), limit(30)), (snap) => {
    onData(snap.docs.map((d) => d.data() as CargoService).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  }, () => onData([]));
}

// ---------- Image Upload Helpers ----------
export async function uploadCargoRequestPhotos(requestId: string, files: File[]): Promise<{ url: string; name: string }[]> {
  const uploaded: { url: string; name: string }[] = [];
  for (const file of files) {
    const storageRef = ref(storage, `cargo_requests/${requestId}/${Date.now()}_${file.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, file);
    const url = await getDownloadURL(storageRef);
    uploaded.push({ url, name: file.name });
  }
  return uploaded;
}

export async function uploadCargoVehiclePhotos(vehicleId: string, photos: {
  frontal?: File;
  lateral?: File;
  interior?: File;
  pneus?: File;
  video?: File;
}): Promise<{ photoFrontal?: string; photoLateral?: string; photoInterior?: string; photoPneus?: string; videoUrl?: string }> {
  const result: { photoFrontal?: string; photoLateral?: string; photoInterior?: string; photoPneus?: string; videoUrl?: string } = {};
  
  if (photos.frontal) {
    const storageRef = ref(storage, `cargo_vehicles/${vehicleId}/frontal_${Date.now()}_${photos.frontal.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, photos.frontal);
    result.photoFrontal = await getDownloadURL(storageRef);
  }
  if (photos.lateral) {
    const storageRef = ref(storage, `cargo_vehicles/${vehicleId}/lateral_${Date.now()}_${photos.lateral.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, photos.lateral);
    result.photoLateral = await getDownloadURL(storageRef);
  }
  if (photos.interior) {
    const storageRef = ref(storage, `cargo_vehicles/${vehicleId}/interior_${Date.now()}_${photos.interior.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, photos.interior);
    result.photoInterior = await getDownloadURL(storageRef);
  }
  if (photos.pneus) {
    const storageRef = ref(storage, `cargo_vehicles/${vehicleId}/pneus_${Date.now()}_${photos.pneus.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, photos.pneus);
    result.photoPneus = await getDownloadURL(storageRef);
  }
  if (photos.video) {
    const storageRef = ref(storage, `cargo_vehicles/${vehicleId}/video_${Date.now()}_${photos.video.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, photos.video);
    result.videoUrl = await getDownloadURL(storageRef);
  }
  return result;
}

export async function uploadCargoDeliveryPhotos(serviceId: string, files: File[]): Promise<string[]> {
  const uploaded: string[] = [];
  for (const file of files) {
    const storageRef = ref(storage, `cargo_deliveries/${serviceId}/${Date.now()}_${file.name.replace(/\s+/g, '_')}`);
    await uploadBytes(storageRef, file);
    uploaded.push(await getDownloadURL(storageRef));
  }
  return uploaded;
}

export async function deleteCargoPhoto(url: string): Promise<void> {
  try {
    const storageRef = ref(storage, url);
    await deleteObject(storageRef);
  } catch {
    // Ignore delete errors
  }
}

// ---------- Map/Location Helpers ----------
export function buildGoogleMapsUrl(query: string): string {
  const encoded = encodeURIComponent(query);
  return `https://www.google.com/maps/search/?api=1&query=${encoded}`;
}

export function buildGoogleMapsDirectionsUrl(origin: string, destination: string): string {
  const encodedOrigin = encodeURIComponent(origin);
  const encodedDest = encodeURIComponent(destination);
  return `https://www.google.com/maps/dir/?api=1&origin=${encodedOrigin}&destination=${encodedDest}&travelmode=driving`;
}
