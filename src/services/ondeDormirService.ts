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
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
  type OndeDormirAuditLog,
  type OndeDormirCatalogConfig,
  type OndeDormirDocValidationStatus,
  type OndeDormirEstablishment,
  type OndeDormirFavoriteRecord,
  type OndeDormirInquiry,
  type OndeDormirOwnerDocument,
  type OndeDormirPhotoItem,
  type OndeDormirPlanRequest,
  type OndeDormirPlanTier,
  type OndeDormirPublicationStatus,
  type OndeDormirReport,
  type OndeDormirReview,
  type OndeDormirRoomItem,
} from '../types/ondeDormir';
import { computeEstablishmentMinPriceMt, isValidGeoPoint } from '../utils/ondeDormirLogic';

export const ONDE_DORMIR_PAGE_SIZE = 24;

function sanitizeId(raw: string, prefix = 'od'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function hydrateRoom(raw: unknown, idx: number): OndeDormirRoomItem {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    id: String(r.id || `room_${idx}`),
    name: String(r.name || 'Quarto Standard'),
    categoryType: String(r.categoryType || 'Standard'),
    description: String(r.description || ''),
    maxGuests: typeof r.maxGuests === 'number' && r.maxGuests > 0 ? r.maxGuests : 2,
    pricePerNightMt: typeof r.pricePerNightMt === 'number' ? r.pricePerNightMt : null,
    priceSingleGuestMt:
      typeof r.priceSingleGuestMt === 'number' ? r.priceSingleGuestMt : null,
    priceTwoGuestsMt:
      typeof r.priceTwoGuestsMt === 'number' ? r.priceTwoGuestsMt : null,
    extraGuestFeeMt: typeof r.extraGuestFeeMt === 'number' ? r.extraGuestFeeMt : null,
    promoPriceMt: typeof r.promoPriceMt === 'number' ? r.promoPriceMt : null,
    breakfastIncluded: Boolean(r.breakfastIncluded),
    includedServices: Array.isArray(r.includedServices)
      ? r.includedServices.filter((s): s is string => typeof s === 'string')
      : [],
    photos: Array.isArray(r.photos)
      ? r.photos.filter((p): p is string => typeof p === 'string')
      : [],
    available: r.available !== false,
  };
}

function hydratePhoto(raw: unknown, idx: number): OndeDormirPhotoItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.url !== 'string' || !p.url) return null;
  return {
    id: String(p.id || `photo_${idx}`),
    url: p.url,
    caption: typeof p.caption === 'string' ? p.caption : undefined,
    category:
      p.category === 'fachada' ||
      p.category === 'quartos' ||
      p.category === 'recepcao' ||
      p.category === 'area_comum' ||
      p.category === 'outros'
        ? p.category
        : 'outros',
    isMain: Boolean(p.isMain),
    order: typeof p.order === 'number' ? p.order : idx,
    moderatedHidden: Boolean(p.moderatedHidden),
  };
}

export function hydrateEstablishment(
  id: string,
  d: Record<string, unknown>
): OndeDormirEstablishment {
  const rooms: OndeDormirRoomItem[] = Array.isArray(d.rooms)
    ? d.rooms.map(hydrateRoom)
    : [];
  const computed = computeEstablishmentMinPriceMt(rooms);
  const photos = Array.isArray(d.photos)
    ? d.photos
        .map(hydratePhoto)
        .filter((p): p is OndeDormirPhotoItem => p !== null)
    : [];
  const mainPhoto =
    photos.find((p) => p.isMain && !p.moderatedHidden)?.url ||
    photos.find((p) => !p.moderatedHidden)?.url ||
    (typeof d.mainPhotoUrl === 'string' ? d.mainPhotoUrl : '');

  const rawGps =
    d.gps &&
    typeof d.gps === 'object' &&
    typeof (d.gps as { lat?: unknown }).lat === 'number' &&
    typeof (d.gps as { lng?: unknown }).lng === 'number'
      ? {
          lat: Number((d.gps as { lat: number }).lat),
          lng: Number((d.gps as { lng: number }).lng),
        }
      : null;
  const gps = isValidGeoPoint(rawGps) ? rawGps : null;

  const rawSuggestedGps =
    d.suggestedGps &&
    typeof d.suggestedGps === 'object' &&
    typeof (d.suggestedGps as { lat?: unknown }).lat === 'number' &&
    typeof (d.suggestedGps as { lng?: unknown }).lng === 'number'
      ? {
          lat: Number((d.suggestedGps as { lat: number }).lat),
          lng: Number((d.suggestedGps as { lng: number }).lng),
        }
      : null;
  const suggestedGps = isValidGeoPoint(rawSuggestedGps) ? rawSuggestedGps : null;

  const gpsVerificationStatus =
    d.gpsVerificationStatus === 'confirmed' ||
    d.gpsVerificationStatus === 'owner_confirmed' ||
    d.gpsVerificationStatus === 'suggested_pending' ||
    d.gpsVerificationStatus === 'unverified'
      ? d.gpsVerificationStatus
      : gps
        ? d.verifiedBadge
          ? 'confirmed'
          : 'owner_confirmed'
        : suggestedGps
          ? 'suggested_pending'
          : 'unverified';

  const gpsSource =
    d.gpsSource === 'device_gps' ||
    d.gpsSource === 'map_pin' ||
    d.gpsSource === 'geocoded_confirmed' ||
    d.gpsSource === 'legacy'
      ? d.gpsSource
      : gps
        ? 'legacy'
        : undefined;

  return {
    id,
    referenceCode: String(d.referenceCode || id.slice(0, 10).toUpperCase()),
    ownerId: String(d.ownerId || ''),
    ownerMfCode: String(d.ownerMfCode || ''),
    ownerName: String(d.ownerName || 'Proprietário'),
    name: String(d.name || 'Estabelecimento'),
    categoryId: String(d.categoryId || 'hotel'),
    categoryLabel: String(d.categoryLabel || 'Hotéis'),
    shortDescription: String(d.shortDescription || ''),
    fullDescription: String(d.fullDescription || ''),
    province: String(d.province || 'Maputo Cidade'),
    district: String(d.district || ''),
    city: String(d.city || ''),
    municipality: String(d.municipality || ''),
    neighborhood: String(d.neighborhood || ''),
    fullAddress: String(d.fullAddress || ''),
    referencePoint: String(d.referencePoint || ''),
    gps,
    gpsVerificationStatus,
    gpsSource,
    suggestedGps,
    phone: String(d.phone || ''),
    whatsapp: String(d.whatsapp || ''),
    email: String(d.email || ''),
    websiteOrSocial: String(d.websiteOrSocial || ''),
    amenities: Array.isArray(d.amenities)
      ? d.amenities.filter((a): a is string => typeof a === 'string')
      : [],
    customAmenities: Array.isArray(d.customAmenities)
      ? d.customAmenities.filter((a): a is string => typeof a === 'string')
      : [],
    rooms,
    minPriceMt:
      computed.minPriceMt !== null
        ? computed.minPriceMt
        : typeof d.minPriceMt === 'number' && d.minPriceMt > 0
          ? d.minPriceMt
          : null,
    hasPromo: computed.hasPromo || Boolean(d.hasPromo),
    photos,
    mainPhotoUrl: mainPhoto,
    phoneOtpVerified: Boolean(d.phoneOtpVerified),
    docValidationStatus:
      d.docValidationStatus === 'under_review' ||
      d.docValidationStatus === 'approved' ||
      d.docValidationStatus === 'rejected'
        ? d.docValidationStatus
        : 'pending',
    docRejectionReason:
      typeof d.docRejectionReason === 'string' ? d.docRejectionReason : undefined,
    presencialVerificationStatus:
      d.presencialVerificationStatus === 'requested' ||
      d.presencialVerificationStatus === 'verified' ||
      d.presencialVerificationStatus === 'rejected'
        ? d.presencialVerificationStatus
        : 'none',
    verifiedBadge: Boolean(d.verifiedBadge),
    planTier:
      d.planTier === 'destaque' || d.planTier === 'premium'
        ? d.planTier
        : 'gratuito',
    planPaymentStatus:
      d.planPaymentStatus === 'pending_validation' ||
      d.planPaymentStatus === 'active' ||
      d.planPaymentStatus === 'expired' ||
      d.planPaymentStatus === 'rejected'
        ? d.planPaymentStatus
        : 'none',
    isFeatured: Boolean(d.isFeatured),
    publicationStatus:
      d.publicationStatus === 'published' ||
      d.publicationStatus === 'suspended' ||
      d.publicationStatus === 'closed' ||
      d.publicationStatus === 'rejected'
        ? d.publicationStatus
        : 'pending_review',
    statusNote: typeof d.statusNote === 'string' ? d.statusNote : undefined,
    viewsCount: typeof d.viewsCount === 'number' ? d.viewsCount : 0,
    inquiriesCount: typeof d.inquiriesCount === 'number' ? d.inquiriesCount : 0,
    favoritesCount: typeof d.favoritesCount === 'number' ? d.favoritesCount : 0,
    reviewsCount: typeof d.reviewsCount === 'number' ? d.reviewsCount : 0,
    averageRating:
      typeof d.averageRating === 'number' && d.averageRating > 0
        ? d.averageRating
        : null,
    createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
    updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now(),
  };
}

export async function recordOndeDormirAuditLog(
  entry: Omit<OndeDormirAuditLog, 'id' | 'createdAtMs'>
): Promise<void> {
  if (!entry.actorId) return;
  const logId = sanitizeId(
    `odaud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  try {
    await setDoc(doc(db, 'onde_dormir_audit_logs', logId), {
      ...entry,
      id: logId,
      action: entry.action.slice(0, 120),
      summary: entry.summary.slice(0, 500),
      createdAtMs: Date.now(),
    });
  } catch {
    // Non-blocking audit telemetry
  }
}

export function subscribePublishedOndeDormirEstablishments(
  onUpdate: (items: OndeDormirEstablishment[]) => void,
  onError?: (err: unknown) => void,
  options?: {
    limitCount?: number;
    onMeta?: (meta: { hasMore: boolean; loadedCount: number }) => void;
  }
): () => void {
  const path = 'onde_dormir_establishments';
  const pageLimit = Math.max(12, options?.limitCount ?? ONDE_DORMIR_PAGE_SIZE);
  const q = query(
    collection(db, path),
    where('publicationStatus', '==', 'published'),
    orderBy('createdAtMs', 'desc'),
    limit(pageLimit + 1)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OndeDormirEstablishment[] = [];
      snap.forEach((docSnap) => {
        const est = hydrateEstablishment(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        if (est.publicationStatus === 'published') {
          list.push(est);
        }
      });
      const hasMore = list.length > pageLimit;
      const sliced = hasMore ? list.slice(0, pageLimit) : list;
      options?.onMeta?.({ hasMore, loadedCount: sliced.length });
      onUpdate(sliced);
    },
    (err) => {
      if (onError) onError(err);
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function fetchPublishedOndeDormirPage(options?: {
  pageSize?: number;
  cursorDoc?: DocumentSnapshot | null;
}): Promise<{
  items: OndeDormirEstablishment[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  const path = 'onde_dormir_establishments';
  const pageSize = Math.max(1, Math.min(50, options?.pageSize ?? ONDE_DORMIR_PAGE_SIZE));
  const constraints = [
    where('publicationStatus', '==', 'published'),
    orderBy('createdAtMs', 'desc'),
    ...(options?.cursorDoc ? [startAfter(options.cursorDoc)] : []),
    limit(pageSize + 1),
  ];
  const snap = await getDocs(query(collection(db, path), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const items = pageDocs.map((docSnap) =>
    hydrateEstablishment(docSnap.id, docSnap.data() as Record<string, unknown>)
  );
  return {
    items,
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
}

export function subscribeOwnerOndeDormirEstablishments(
  ownerId: string,
  onUpdate: (items: OndeDormirEstablishment[]) => void
): () => void {
  if (!ownerId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_establishments'),
    where('ownerId', '==', ownerId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OndeDormirEstablishment[] = [];
      snap.forEach((docSnap) => {
        list.push(hydrateEstablishment(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(list);
    },
    () => {}
  );
}

export function subscribeAdminOndeDormirEstablishments(
  onUpdate: (items: OndeDormirEstablishment[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'onde_dormir_establishments'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const list: OndeDormirEstablishment[] = [];
      snap.forEach((docSnap) => {
        list.push(hydrateEstablishment(docSnap.id, docSnap.data() as Record<string, unknown>));
      });
      onUpdate(list);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeOndeDormirCatalogConfig(
  onUpdate: (config: OndeDormirCatalogConfig) => void
): () => void {
  let cancelled = false;
  getDoc(doc(db, 'onde_dormir_config', 'catalog'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        onUpdate(DEFAULT_ONDE_DORMIR_CATALOG_CONFIG);
        return;
      }
      const d = snap.data() as Partial<OndeDormirCatalogConfig>;
      onUpdate({
        id: 'catalog',
        categories:
          Array.isArray(d.categories) && d.categories.length > 0
            ? d.categories
            : DEFAULT_ONDE_DORMIR_CATALOG_CONFIG.categories,
        customLocations: Array.isArray(d.customLocations) ? d.customLocations : [],
        plans: {
          gratuito:
            d.plans?.gratuito || DEFAULT_ONDE_DORMIR_CATALOG_CONFIG.plans.gratuito,
          destaque:
            d.plans?.destaque || DEFAULT_ONDE_DORMIR_CATALOG_CONFIG.plans.destaque,
          premium:
            d.plans?.premium || DEFAULT_ONDE_DORMIR_CATALOG_CONFIG.plans.premium,
        },
        presencialVerification:
          d.presencialVerification ||
          DEFAULT_ONDE_DORMIR_CATALOG_CONFIG.presencialVerification,
        updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : 0,
      });
    })
    .catch(() => {
      if (!cancelled) onUpdate(DEFAULT_ONDE_DORMIR_CATALOG_CONFIG);
    });
  return () => {
    cancelled = true;
  };
}

export async function saveOndeDormirEstablishmentInDb(params: {
  establishment: OndeDormirEstablishment;
  alvaraDoc?: {
    documentType: 'alvara' | 'licenca_exercicio';
    documentNumber: string;
    issuingAuthority: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number;
    fileDataUrl: string;
  } | null;
  actorName: string;
}): Promise<OndeDormirEstablishment> {
  const est = params.establishment;
  const safeId = sanitizeId(est.id, 'od_est');
  const nowMs = Date.now();
  const path = `onde_dormir_establishments/${safeId}`;

  const existingSnap = await getDoc(doc(db, 'onde_dormir_establishments', safeId)).catch(
    () => null
  );
  const existingData = existingSnap?.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  const { minPriceMt, hasPromo } = computeEstablishmentMinPriceMt(est.rooms || []);

  // Verified badge & featured state can never be self-granted on client creation
  const verifiedBadge = existingData ? Boolean(existingData.verifiedBadge) : false;
  const isFeatured = existingData ? Boolean(existingData.isFeatured) : false;
  const presencialVerificationStatus = existingData
    ? ((existingData.presencialVerificationStatus as OndeDormirEstablishment['presencialVerificationStatus']) ||
      'none')
    : est.presencialVerificationStatus === 'requested'
      ? 'requested'
      : 'none';

  let docValidationStatus: OndeDormirDocValidationStatus = existingData
    ? ((existingData.docValidationStatus as OndeDormirDocValidationStatus) || 'pending')
    : 'pending';
  if (params.alvaraDoc && docValidationStatus === 'rejected') {
    docValidationStatus = 'under_review';
  }

  let publicationStatus: OndeDormirPublicationStatus = existingData
    ? ((existingData.publicationStatus as OndeDormirPublicationStatus) ||
      'pending_review')
    : 'pending_review';
  if (
    existingData &&
    (est.publicationStatus === 'suspended' ||
      est.publicationStatus === 'closed' ||
      est.publicationStatus === 'pending_review')
  ) {
    publicationStatus = est.publicationStatus;
  } else if (
    existingData &&
    existingData.docValidationStatus === 'approved' &&
    est.publicationStatus === 'published'
  ) {
    publicationStatus = 'published';
  }

  const orderedPhotos = (est.photos || []).map((p, idx) => ({
    ...p,
    order: idx,
  }));
  const mainPhotoUrl =
    orderedPhotos.find((p) => p.isMain && !p.moderatedHidden)?.url ||
    orderedPhotos.find((p) => !p.moderatedHidden)?.url ||
    '';

  const payload: Record<string, unknown> = {
    id: safeId,
    referenceCode: est.referenceCode || safeId.slice(0, 10).toUpperCase(),
    ownerId: est.ownerId,
    ownerMfCode: est.ownerMfCode || '',
    ownerName: est.ownerName.slice(0, 120),
    name: est.name.trim().slice(0, 160),
    categoryId: est.categoryId.slice(0, 64),
    categoryLabel: est.categoryLabel.slice(0, 80),
    shortDescription: est.shortDescription.trim().slice(0, 400),
    fullDescription: est.fullDescription.trim().slice(0, 4000),
    province: est.province.slice(0, 80),
    district: est.district.slice(0, 80),
    city: est.city.slice(0, 80),
    municipality: est.municipality.slice(0, 80),
    neighborhood: est.neighborhood.slice(0, 100),
    fullAddress: est.fullAddress.trim().slice(0, 260),
    referencePoint: est.referencePoint.trim().slice(0, 220),
    gps: isValidGeoPoint(est.gps) ? est.gps : null,
    gpsVerificationStatus: isValidGeoPoint(est.gps)
      ? est.gpsVerificationStatus === 'confirmed'
        ? 'confirmed'
        : 'owner_confirmed'
      : isValidGeoPoint(est.suggestedGps)
        ? 'suggested_pending'
        : 'unverified',
    gpsSource: isValidGeoPoint(est.gps) ? est.gpsSource || 'map_pin' : null,
    suggestedGps: isValidGeoPoint(est.suggestedGps) ? est.suggestedGps : null,
    phone: est.phone.trim().slice(0, 40),
    whatsapp: est.whatsapp.trim().slice(0, 40),
    email: est.email.trim().slice(0, 120),
    websiteOrSocial: est.websiteOrSocial.trim().slice(0, 180),
    amenities: est.amenities.slice(0, 30),
    customAmenities: est.customAmenities.slice(0, 20),
    rooms: (est.rooms || []).slice(0, 30),
    minPriceMt,
    hasPromo,
    photos: orderedPhotos.slice(0, 25),
    mainPhotoUrl,
    phoneOtpVerified: Boolean(est.phoneOtpVerified),
    docValidationStatus,
    docRejectionReason: existingData?.docRejectionReason || '',
    presencialVerificationStatus,
    verifiedBadge,
    planTier: est.planTier || 'gratuito',
    planPaymentStatus: existingData
      ? (existingData.planPaymentStatus || 'none')
      : 'none',
    isFeatured,
    publicationStatus,
    viewsCount: existingData ? Number(existingData.viewsCount || 0) : 0,
    inquiriesCount: existingData ? Number(existingData.inquiriesCount || 0) : 0,
    favoritesCount: existingData ? Number(existingData.favoritesCount || 0) : 0,
    reviewsCount: existingData ? Number(existingData.reviewsCount || 0) : 0,
    averageRating: existingData?.averageRating ?? null,
    createdAtMs: existingData ? Number(existingData.createdAtMs || nowMs) : nowMs,
    updatedAtMs: nowMs,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'onde_dormir_establishments', safeId), payload, { merge: true });

    if (params.alvaraDoc && params.alvaraDoc.fileDataUrl) {
      const docPayload: OndeDormirOwnerDocument = {
        id: safeId,
        establishmentId: safeId,
        ownerId: est.ownerId,
        ownerMfCode: est.ownerMfCode || '',
        documentType: params.alvaraDoc.documentType,
        documentNumber: params.alvaraDoc.documentNumber.trim().slice(0, 80),
        issuingAuthority: params.alvaraDoc.issuingAuthority.trim().slice(0, 120),
        fileName: params.alvaraDoc.fileName.slice(0, 180),
        mimeType: params.alvaraDoc.mimeType.slice(0, 80),
        fileSizeBytes: params.alvaraDoc.fileSizeBytes,
        fileDataUrl: params.alvaraDoc.fileDataUrl.slice(0, 840000),
        status: 'under_review',
        adminNotes: '',
        rejectionReason: '',
        submittedAtMs: nowMs,
        updatedAtMs: nowMs,
      };
      batch.set(doc(db, 'onde_dormir_owner_docs', safeId), docPayload);
    }

    if (est.ownerId) {
      const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
      batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
        id: logId,
        actorId: est.ownerId,
        actorName: (params.actorName || est.ownerName).slice(0, 120),
        actorRole: 'owner',
        action: existingData ? 'establishment_updated' : 'establishment_created',
        targetType: 'establishment',
        targetId: safeId,
        summary: `${existingData ? 'Atualizou' : 'Registou'} estabelecimento "${est.name}" em ${est.province}.`.slice(0, 500),
        createdAtMs: nowMs,
      });
    }

    await batch.commit();
    return hydrateEstablishment(safeId, payload);
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      throw err;
    }
    return hydrateEstablishment(safeId, payload);
  }
}

export async function fetchOwnerAlvaraDoc(
  estId: string
): Promise<OndeDormirOwnerDocument | null> {
  const safeId = sanitizeId(estId, 'od_est');
  try {
    const snap = await getDoc(doc(db, 'onde_dormir_owner_docs', safeId));
    if (!snap.exists()) return null;
    return snap.data() as OndeDormirOwnerDocument;
  } catch {
    return null;
  }
}

export async function setEstablishmentPublicationStatusOwner(params: {
  estId: string;
  ownerId: string;
  ownerName: string;
  nextStatus: OndeDormirPublicationStatus;
  reason?: string;
}): Promise<void> {
  const safeId = sanitizeId(params.estId, 'od_est');
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_establishments', safeId), {
    publicationStatus: params.nextStatus,
    statusNote: (params.reason || '').slice(0, 240),
    updatedAtMs: nowMs,
  });
  if (params.ownerId) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.ownerId,
      actorName: params.ownerName.slice(0, 120),
      actorRole: 'owner',
      action: `owner_status_${params.nextStatus}`,
      targetType: 'establishment',
      targetId: safeId,
      summary: `Proprietário alterou estado do estabelecimento para ${params.nextStatus}.`,
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}

export async function incrementEstablishmentViewCount(estId: string): Promise<void> {
  const safeId = sanitizeId(estId, 'od_est');
  try {
    await updateDoc(doc(db, 'onde_dormir_establishments', safeId), {
      viewsCount: increment(1),
    });
  } catch {
    // Non-fatal
  }
}

export function subscribeUserOndeDormirFavorites(
  userId: string,
  onUpdate: (favorites: OndeDormirFavoriteRecord[]) => void
): () => void {
  if (!userId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_favorites'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: OndeDormirFavoriteRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        items.push({
          id: docSnap.id,
          userId: String(d.userId || userId),
          establishmentId: String(d.establishmentId || ''),
          createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : 0,
        });
      });
      onUpdate(items);
    },
    () => {}
  );
}

export async function toggleOndeDormirFavoriteInDb(
  userId: string,
  establishmentId: string,
  currentlyFavorited: boolean
): Promise<void> {
  const safeFavId = sanitizeId(`${userId}_${establishmentId}`, 'od_fav');
  if (currentlyFavorited) {
    await deleteDoc(doc(db, 'onde_dormir_favorites', safeFavId));
    await updateDoc(doc(db, 'onde_dormir_establishments', establishmentId), {
      favoritesCount: increment(-1),
    }).catch(() => {});
  } else {
    await setDoc(doc(db, 'onde_dormir_favorites', safeFavId), {
      id: safeFavId,
      userId,
      establishmentId,
      createdAtMs: Date.now(),
    });
    await updateDoc(doc(db, 'onde_dormir_establishments', establishmentId), {
      favoritesCount: increment(1),
    }).catch(() => {});
  }
}

export function subscribeUserOndeDormirInquiries(
  requesterId: string,
  onUpdate: (inquiries: OndeDormirInquiry[]) => void
): () => void {
  if (!requesterId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_inquiries'),
    where('requesterId', '==', requesterId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: OndeDormirInquiry[] = [];
      snap.forEach((d) => rows.push({ ...(d.data() as OndeDormirInquiry), id: d.id }));
      onUpdate(rows);
    },
    () => {}
  );
}

export function subscribeOwnerOndeDormirInquiries(
  ownerId: string,
  onUpdate: (inquiries: OndeDormirInquiry[]) => void
): () => void {
  if (!ownerId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_inquiries'),
    where('ownerId', '==', ownerId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: OndeDormirInquiry[] = [];
      snap.forEach((d) => rows.push({ ...(d.data() as OndeDormirInquiry), id: d.id }));
      onUpdate(rows);
    },
    () => {}
  );
}

export function subscribeAdminOndeDormirInquiries(
  onUpdate: (inquiries: OndeDormirInquiry[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'onde_dormir_inquiries'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const rows: OndeDormirInquiry[] = [];
      snap.forEach((d) => rows.push({ ...(d.data() as OndeDormirInquiry), id: d.id }));
      onUpdate(rows);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export async function createOndeDormirInquiryInDb(
  inquiry: Omit<OndeDormirInquiry, 'id' | 'status' | 'createdAtMs' | 'updatedAtMs' | 'isNonBindingInfoRequest'>
): Promise<OndeDormirInquiry> {
  const safeId = sanitizeId(
    `odinq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const nowMs = Date.now();
  const payload: OndeDormirInquiry = {
    ...inquiry,
    id: safeId,
    isNonBindingInfoRequest: true,
    status: 'pendente',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'onde_dormir_inquiries', safeId), payload);
  if (inquiry.requesterId) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: inquiry.requesterId,
      actorName: inquiry.requesterName.slice(0, 120),
      actorRole: 'visitor',
      action: 'inquiry_created',
      targetType: 'inquiry',
      targetId: safeId,
      summary: `Pedido de informação enviado para "${inquiry.establishmentName}".`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
  await updateDoc(doc(db, 'onde_dormir_establishments', inquiry.establishmentId), {
    inquiriesCount: increment(1),
  }).catch(() => {});
  return payload;
}

export async function replyToOndeDormirInquiryInDb(
  inquiryId: string,
  replyText: string,
  status: 'respondido' | 'arquivado' = 'respondido'
): Promise<void> {
  const safeId = sanitizeId(inquiryId, 'odinq');
  await updateDoc(doc(db, 'onde_dormir_inquiries', safeId), {
    status,
    ownerReply: replyText.trim().slice(0, 1200),
    updatedAtMs: Date.now(),
  });
}

export async function cancelOndeDormirInquiryInDb(inquiryId: string): Promise<void> {
  const safeId = sanitizeId(inquiryId, 'odinq');
  await updateDoc(doc(db, 'onde_dormir_inquiries', safeId), {
    status: 'cancelado',
    updatedAtMs: Date.now(),
  });
}

export function subscribeOndeDormirReviews(
  establishmentId: string,
  onUpdate: (reviews: OndeDormirReview[]) => void
): () => void {
  if (!establishmentId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_reviews'),
    where('establishmentId', '==', establishmentId),
    where('moderationStatus', '==', 'clean'),
    orderBy('createdAtMs', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OndeDormirReview[] = [];
      snap.forEach((docSnap) => {
        list.push({ ...(docSnap.data() as OndeDormirReview), id: docSnap.id });
      });
      onUpdate(list);
    },
    () => {}
  );
}

export async function submitOndeDormirReviewInDb(params: {
  establishmentId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerMfCode: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const safeRevId = sanitizeId(
    `${params.reviewerId}_${params.establishmentId}`,
    'odrev'
  );
  const clampedRating = Math.max(1, Math.min(5, Math.round(params.rating)));
  await setDoc(doc(db, 'onde_dormir_reviews', safeRevId), {
    id: safeRevId,
    establishmentId: params.establishmentId,
    reviewerId: params.reviewerId,
    reviewerName: params.reviewerName.slice(0, 120),
    reviewerMfCode: params.reviewerMfCode || '',
    rating: clampedRating,
    comment: params.comment.trim().slice(0, 1000),
    moderationStatus: 'clean',
    createdAtMs: Date.now(),
  });

  // Recalculate authentic aggregate from real clean reviews
  const revSnap = await getDocs(
    query(
      collection(db, 'onde_dormir_reviews'),
      where('establishmentId', '==', params.establishmentId),
      where('moderationStatus', '==', 'clean'),
      orderBy('createdAtMs', 'desc'),
      limit(50)
    )
  ).catch(() => null);
  if (revSnap) {
    let sum = 0;
    let count = 0;
    revSnap.forEach((d) => {
      const r = d.data() as OndeDormirReview;
      if (r.moderationStatus === 'clean' && typeof r.rating === 'number') {
        sum += r.rating;
        count += 1;
      }
    });
    const avg = count > 0 ? Number((sum / count).toFixed(1)) : null;
    await updateDoc(doc(db, 'onde_dormir_establishments', params.establishmentId), {
      reviewsCount: count,
      averageRating: avg,
    }).catch(() => {});
  }
}

export async function submitOndeDormirReportInDb(
  report: Omit<OndeDormirReport, 'id' | 'status' | 'adminNotes' | 'createdAtMs' | 'updatedAtMs'>
): Promise<void> {
  const safeId = sanitizeId(
    `odrep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const nowMs = Date.now();
  await setDoc(doc(db, 'onde_dormir_reports', safeId), {
    ...report,
    id: safeId,
    status: 'aberto',
    adminNotes: '',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  });
}

export async function submitOndeDormirPlanOrVerificationRequestInDb(params: {
  establishmentId: string;
  establishmentName: string;
  ownerId: string;
  ownerName: string;
  requestKind: 'commercial_plan' | 'presencial_verification';
  requestedPlanTier?: OndeDormirPlanTier;
  amountMt: number;
  paymentMethod: OndeDormirPlanRequest['paymentMethod'];
  paymentReference: string;
  paymentProofNote: string;
}): Promise<void> {
  const safeId = sanitizeId(
    `odplan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, 'onde_dormir_plan_requests', safeId), {
    ...params,
    id: safeId,
    status: 'pending_payment_review',
    adminNotes: '',
    createdAtMs: nowMs,
    updatedAtMs: nowMs,
  });

  if (params.ownerId) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.ownerId,
      actorName: params.ownerName.slice(0, 120),
      actorRole: 'owner',
      action:
        params.requestKind === 'presencial_verification'
          ? 'presencial_verification_requested'
          : 'commercial_plan_requested',
      targetType: 'plan_request',
      targetId: safeId,
      summary: `Solicitação de ${
        params.requestKind === 'presencial_verification'
          ? 'Verificação Presencial'
          : `Plano ${params.requestedPlanTier}`
      } (${params.amountMt} MT).`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }

  await batch.commit();

  if (params.requestKind === 'presencial_verification') {
    await updateDoc(doc(db, 'onde_dormir_establishments', params.establishmentId), {
      presencialVerificationStatus: 'requested',
      updatedAtMs: nowMs,
    }).catch(() => {});
  } else if (params.requestedPlanTier) {
    await updateDoc(doc(db, 'onde_dormir_establishments', params.establishmentId), {
      planPaymentStatus: 'pending_validation',
      updatedAtMs: nowMs,
    }).catch(() => {});
  }
}

export function subscribeOwnerOndeDormirPlanRequests(
  ownerId: string,
  onUpdate: (items: OndeDormirPlanRequest[]) => void
): () => void {
  if (!ownerId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'onde_dormir_plan_requests'),
    where('ownerId', '==', ownerId),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: OndeDormirPlanRequest[] = [];
      snap.forEach((d) =>
        list.push({ ...(d.data() as OndeDormirPlanRequest), id: d.id })
      );
      list.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    () => {}
  );
}

export function subscribeAdminOndeDormirReports(
  onUpdate: (items: OndeDormirReport[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'onde_dormir_reports'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const list: OndeDormirReport[] = [];
      snap.forEach((d) => list.push({ ...(d.data() as OndeDormirReport), id: d.id }));
      onUpdate(list);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeAdminOndeDormirPlanRequests(
  onUpdate: (items: OndeDormirPlanRequest[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'onde_dormir_plan_requests'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const list: OndeDormirPlanRequest[] = [];
      snap.forEach((d) =>
        list.push({ ...(d.data() as OndeDormirPlanRequest), id: d.id })
      );
      onUpdate(list);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export function subscribeAdminOndeDormirAuditLogs(
  onUpdate: (items: OndeDormirAuditLog[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'onde_dormir_audit_logs'),
    orderBy('createdAtMs', 'desc'),
    limit(50)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const list: OndeDormirAuditLog[] = [];
      snap.forEach((d) => list.push({ ...(d.data() as OndeDormirAuditLog), id: d.id }));
      onUpdate(list);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

// ======================= ADMIN MUTATIONS =======================

export async function adminReviewEstablishmentStatus(params: {
  estId: string;
  publicationStatus: OndeDormirPublicationStatus;
  adminUid: string;
  adminName: string;
  note?: string;
}): Promise<void> {
  const safeId = sanitizeId(params.estId, 'od_est');
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_establishments', safeId), {
    publicationStatus: params.publicationStatus,
    statusNote: (params.note || '').slice(0, 300),
    updatedAtMs: nowMs,
  });
  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: `admin_publication_${params.publicationStatus}`,
      targetType: 'establishment',
      targetId: safeId,
      summary: `Admin definiu publicação como ${params.publicationStatus}. ${params.note || ''}`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}

export async function adminReviewOwnerAlvaraDoc(params: {
  estId: string;
  status: OndeDormirDocValidationStatus;
  adminUid: string;
  adminName: string;
  reason?: string;
}): Promise<void> {
  const safeId = sanitizeId(params.estId, 'od_est');
  const nowMs = Date.now();
  const docSnap = await getDoc(doc(db, 'onde_dormir_owner_docs', safeId)).catch(() => null);
  const batch = writeBatch(db);

  if (docSnap?.exists()) {
    batch.update(doc(db, 'onde_dormir_owner_docs', safeId), {
      status: params.status,
      rejectionReason: params.status === 'rejected' ? (params.reason || '').slice(0, 400) : '',
      adminNotes: (params.reason || '').slice(0, 400),
      reviewedByUid: params.adminUid,
      updatedAtMs: nowMs,
    });
  }

  batch.update(doc(db, 'onde_dormir_establishments', safeId), {
    docValidationStatus: params.status,
    docRejectionReason: params.status === 'rejected' ? (params.reason || '').slice(0, 400) : '',
    updatedAtMs: nowMs,
  });

  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: `admin_doc_${params.status}`,
      targetType: 'owner_doc',
      targetId: safeId,
      summary: `Alvará/Licença marcado como ${params.status}. ${params.reason || ''}`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }

  await batch.commit();
}

export async function adminTogglePresencialVerificationBadge(params: {
  estId: string;
  verified: boolean;
  adminUid: string;
  adminName: string;
  note?: string;
}): Promise<void> {
  const safeId = sanitizeId(params.estId, 'od_est');
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_establishments', safeId), {
    verifiedBadge: params.verified,
    presencialVerificationStatus: params.verified ? 'verified' : 'rejected',
    updatedAtMs: nowMs,
  });
  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: params.verified ? 'admin_verified_presencial' : 'admin_revoked_verified',
      targetType: 'establishment',
      targetId: safeId,
      summary: `Selo de Verificação Presencial ${params.verified ? 'atribuído' : 'removido'}. ${params.note || ''}`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}

export async function adminReviewPlanOrVerificationRequest(params: {
  request: OndeDormirPlanRequest;
  decision: 'approved' | 'rejected';
  adminUid: string;
  adminName: string;
  adminNotes: string;
}): Promise<void> {
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_plan_requests', params.request.id), {
    status: params.decision,
    adminNotes: params.adminNotes.slice(0, 500),
    updatedAtMs: nowMs,
  });

  if (params.request.requestKind === 'presencial_verification') {
    batch.update(
      doc(db, 'onde_dormir_establishments', params.request.establishmentId),
      {
        presencialVerificationStatus:
          params.decision === 'approved' ? 'verified' : 'rejected',
        verifiedBadge: params.decision === 'approved',
        updatedAtMs: nowMs,
      }
    );
  } else if (params.request.requestedPlanTier) {
    const isApproved = params.decision === 'approved';
    batch.update(
      doc(db, 'onde_dormir_establishments', params.request.establishmentId),
      {
        planTier: isApproved ? params.request.requestedPlanTier : 'gratuito',
        planPaymentStatus: isApproved ? 'active' : 'rejected',
        isFeatured:
          isApproved && params.request.requestedPlanTier !== 'gratuito',
        updatedAtMs: nowMs,
      }
    );
  }

  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: `admin_plan_req_${params.decision}`,
      targetType: 'plan_request',
      targetId: params.request.id,
      summary: `Pedido de ${params.request.requestKind} (${params.request.establishmentName}) ${params.decision}.`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }

  await batch.commit();
}

export async function adminModeratePhotoInEstablishment(params: {
  est: OndeDormirEstablishment;
  photoId: string;
  hide: boolean;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  const nowMs = Date.now();
  const updatedPhotos = params.est.photos.map((p) =>
    p.id === params.photoId ? { ...p, moderatedHidden: params.hide } : p
  );
  const newMain =
    updatedPhotos.find((p) => p.isMain && !p.moderatedHidden)?.url ||
    updatedPhotos.find((p) => !p.moderatedHidden)?.url ||
    '';
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_establishments', params.est.id), {
    photos: updatedPhotos,
    mainPhotoUrl: newMain,
    updatedAtMs: nowMs,
  });
  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: params.hide ? 'admin_photo_hidden' : 'admin_photo_restored',
      targetType: 'establishment',
      targetId: params.est.id,
      summary: `${params.hide ? 'Ocultou' : 'Restaurou'} fotografia ${params.photoId} em "${params.est.name}".`.slice(0, 500),
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}

export async function adminSaveOndeDormirCatalogConfig(params: {
  config: OndeDormirCatalogConfig;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.set(doc(db, 'onde_dormir_config', 'catalog'), {
    ...params.config,
    id: 'catalog',
    updatedAtMs: nowMs,
  });
  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: 'admin_config_updated',
      targetType: 'config',
      targetId: 'catalog',
      summary: 'Admin atualizou categorias, localizações ou planos comerciais do módulo Onde Dormir.',
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}

export async function adminResolveOndeDormirReport(params: {
  reportId: string;
  status: OndeDormirReport['status'];
  adminNotes: string;
  adminUid: string;
  adminName: string;
}): Promise<void> {
  const nowMs = Date.now();
  const batch = writeBatch(db);
  batch.update(doc(db, 'onde_dormir_reports', params.reportId), {
    status: params.status,
    adminNotes: params.adminNotes.slice(0, 500),
    updatedAtMs: nowMs,
  });
  if (params.adminUid) {
    const logId = sanitizeId(`odaud_${nowMs}_${Math.random().toString(36).slice(2, 6)}`);
    batch.set(doc(db, 'onde_dormir_audit_logs', logId), {
      id: logId,
      actorId: params.adminUid,
      actorName: params.adminName.slice(0, 120),
      actorRole: 'admin',
      action: `admin_report_${params.status}`,
      targetType: 'report',
      targetId: params.reportId,
      summary: `Denúncia marcada como ${params.status}.`,
      createdAtMs: nowMs,
    });
  }
  await batch.commit();
}
