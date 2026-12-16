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
  DEFAULT_PROPERTY_PLANS,
  type PropertyAvailabilityStatus,
  type PropertyFavoriteRecord,
  type PropertyInquiry,
  type PropertyListing,
  type PropertyPlanConfig,
  type PropertyPlanTier,
  type PropertyPrivateDocument,
  type PropertyReport,
  type PropertyVerificationStatus,
} from '../types/imoveis';

export const IMOVEIS_PAGE_SIZE = 24;

function sanitizeId(raw: string, prefix = 'prop'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
  return cleaned || `${prefix}_${Date.now()}`;
}

function hydrateListing(id: string, d: Record<string, unknown>): PropertyListing {
  return {
    id,
    referenceCode: String(d.referenceCode || id.slice(0, 10).toUpperCase()),
    ownerId: String(d.ownerId || ''),
    ownerName: String(d.ownerName || 'Anunciante'),
    ownerRole:
      d.ownerRole === 'agente' || d.ownerRole === 'agencia'
        ? d.ownerRole
        : 'proprietario',
    purpose:
      d.purpose === 'rent_house' || d.purpose === 'buy_house' || d.purpose === 'buy_land'
        ? d.purpose
        : 'rent_house',
    title: String(d.title || 'Imóvel MozFácil'),
    description: String(d.description || ''),
    houseType: typeof d.houseType === 'string' ? (d.houseType as PropertyListing['houseType']) : undefined,
    landCategory:
      typeof d.landCategory === 'string'
        ? (d.landCategory as PropertyListing['landCategory'])
        : undefined,
    province: String(d.province || 'Maputo Cidade'),
    district: String(d.district || ''),
    municipality: String(d.municipality || d.district || ''),
    neighborhood: String(d.neighborhood || ''),
    locality: String(d.locality || ''),
    zone: typeof d.zone === 'string' ? d.zone : undefined,
    streetAddress: typeof d.streetAddress === 'string' ? d.streetAddress : undefined,
    hideExactAddress: Boolean(d.hideExactAddress),
    gps:
      d.gps &&
      typeof d.gps === 'object' &&
      typeof (d.gps as { lat?: unknown }).lat === 'number' &&
      typeof (d.gps as { lng?: unknown }).lng === 'number'
        ? {
            lat: Number((d.gps as { lat: number }).lat),
            lng: Number((d.gps as { lng: number }).lng),
          }
        : null,
    priceMzn: typeof d.priceMzn === 'number' ? d.priceMzn : null,
    consultPrice: Boolean(d.consultPrice),
    negotiable: Boolean(d.negotiable),
    depositMzn: typeof d.depositMzn === 'number' ? d.depositMzn : null,
    advanceMonths: typeof d.advanceMonths === 'number' ? d.advanceMonths : null,
    entryAmountMzn: typeof d.entryAmountMzn === 'number' ? d.entryAmountMzn : null,
    bedrooms: typeof d.bedrooms === 'number' ? d.bedrooms : null,
    bathrooms: typeof d.bathrooms === 'number' ? d.bathrooms : null,
    builtAreaM2: typeof d.builtAreaM2 === 'number' ? d.builtAreaM2 : null,
    landAreaM2: typeof d.landAreaM2 === 'number' ? d.landAreaM2 : null,
    floors: typeof d.floors === 'number' ? d.floors : null,
    conservationState:
      typeof d.conservationState === 'string'
        ? (d.conservationState as PropertyListing['conservationState'])
        : undefined,
    furnished: typeof d.furnished === 'boolean' ? d.furnished : null,
    hasYard: Boolean(d.hasYard),
    hasGarage: Boolean(d.hasGarage),
    hasParking: Boolean(d.hasParking),
    hasPool: Boolean(d.hasPool),
    hasSecurity: Boolean(d.hasSecurity),
    hasPipedWater: Boolean(d.hasPipedWater),
    hasElectricity: Boolean(d.hasElectricity),
    hasAirConditioning: Boolean(d.hasAirConditioning),
    hasEquippedKitchen: Boolean(d.hasEquippedKitchen),
    hasInternet: Boolean(d.hasInternet),
    petsAllowed: typeof d.petsAllowed === 'boolean' ? d.petsAllowed : null,
    hasRoadAccess: Boolean(d.hasRoadAccess),
    landDimensionsText:
      typeof d.landDimensionsText === 'string' ? d.landDimensionsText : undefined,
    landWidthM: typeof d.landWidthM === 'number' ? d.landWidthM : null,
    landLengthM: typeof d.landLengthM === 'number' ? d.landLengthM : null,
    isUrbanLand: typeof d.isUrbanLand === 'boolean' ? d.isUrbanLand : null,
    isFenced: typeof d.isFenced === 'boolean' ? d.isFenced : null,
    declaredDocumentStatus:
      typeof d.declaredDocumentStatus === 'string'
        ? (d.declaredDocumentStatus as PropertyListing['declaredDocumentStatus'])
        : undefined,
    photos: Array.isArray(d.photos)
      ? d.photos
          .filter(
            (p): p is { id: string; url: string; caption?: string } =>
              Boolean(p && typeof (p as { url?: unknown }).url === 'string')
          )
          .map((p, idx) => ({
            id: String(p.id || `img_${idx}`),
            url: String(p.url),
            caption: typeof p.caption === 'string' ? p.caption : undefined,
          }))
      : [],
    mainPhotoIndex: typeof d.mainPhotoIndex === 'number' ? d.mainPhotoIndex : 0,
    videoUrl: typeof d.videoUrl === 'string' ? d.videoUrl : undefined,
    contactPhone: typeof d.contactPhone === 'string' ? d.contactPhone : undefined,
    contactWhatsapp:
      typeof d.contactWhatsapp === 'string' ? d.contactWhatsapp : undefined,
    contactEmail: typeof d.contactEmail === 'string' ? d.contactEmail : undefined,
    allowInquiryForm: d.allowInquiryForm !== false,
    planTier:
      d.planTier === 'basico' ||
      d.planTier === 'premium' ||
      d.planTier === 'patrocinado'
        ? d.planTier
        : 'gratuito',
    isFeatured: Boolean(d.isFeatured),
    verificationStatus:
      (d.verificationStatus as PropertyVerificationStatus) || 'pendente_analise',
    status: (d.status as PropertyAvailabilityStatus) || 'available',
    viewsCount: typeof d.viewsCount === 'number' ? d.viewsCount : 0,
    inquiriesCount: typeof d.inquiriesCount === 'number' ? d.inquiriesCount : 0,
    createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : Date.now(),
    updatedAtMs: typeof d.updatedAtMs === 'number' ? d.updatedAtMs : Date.now(),
  };
}

export function subscribePublicPropertyListings(
  onUpdate: (items: PropertyListing[]) => void,
  onError?: (err: unknown) => void,
  options?: {
    limitCount?: number;
    onMeta?: (meta: { hasMore: boolean; loadedCount: number }) => void;
  }
): () => void {
  const path = 'imoveis_listings';
  const pageLimit = Math.max(12, options?.limitCount ?? IMOVEIS_PAGE_SIZE);
  const q = query(
    collection(db, path),
    where('status', 'in', ['available', 'reserved']),
    orderBy('createdAtMs', 'desc'),
    limit(pageLimit + 1)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: PropertyListing[] = [];
      snap.forEach((docSnap) => {
        rows.push(
          hydrateListing(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
      });
      const hasMore = rows.length > pageLimit;
      const sliced = hasMore ? rows.slice(0, pageLimit) : rows;
      options?.onMeta?.({ hasMore, loadedCount: sliced.length });
      onUpdate(sliced);
    },
    (error) => {
      if (onError) onError(error);
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch {
        // Logged
      }
    }
  );
}

export async function fetchPublicPropertyListingsPage(options?: {
  pageSize?: number;
  cursorDoc?: DocumentSnapshot | null;
}): Promise<{
  items: PropertyListing[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  const path = 'imoveis_listings';
  const pageSize = Math.max(1, Math.min(50, options?.pageSize ?? IMOVEIS_PAGE_SIZE));
  const constraints = [
    where('status', 'in', ['available', 'reserved']),
    orderBy('createdAtMs', 'desc'),
    ...(options?.cursorDoc ? [startAfter(options.cursorDoc)] : []),
    limit(pageSize + 1),
  ];
  const snap = await getDocs(query(collection(db, path), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const pageDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  const items = pageDocs.map((docSnap) =>
    hydrateListing(docSnap.id, docSnap.data() as Record<string, unknown>)
  );
  return {
    items,
    lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
    hasMore,
  };
}

export function subscribeOwnerPropertyListings(
  ownerId: string,
  onUpdate: (items: PropertyListing[]) => void
): () => void {
  if (!ownerId) {
    onUpdate([]);
    return () => {};
  }
  const path = 'imoveis_listings';
  const q = query(
    collection(db, path),
    where('ownerId', '==', ownerId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows: PropertyListing[] = [];
      snap.forEach((docSnap) => {
        rows.push(
          hydrateListing(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
      });
      rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onUpdate(rows);
    },
    () => {}
  );
}

export function subscribeAllPropertyListingsAdmin(
  onUpdate: (items: PropertyListing[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'imoveis_listings'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const rows: PropertyListing[] = [];
      snap.forEach((docSnap) => {
        rows.push(
          hydrateListing(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
      });
      onUpdate(rows);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export async function createOrUpdatePropertyListingInDb(
  listing: PropertyListing,
  privateDoc?: Omit<PropertyPrivateDocument, 'id' | 'propertyId' | 'ownerId' | 'submittedAtMs'>
): Promise<PropertyListing> {
  const safeId = sanitizeId(listing.id, 'imovel');
  const path = `imoveis_listings/${safeId}`;
  const nowMs = Date.now();

  const existingSnap = await getDoc(doc(db, 'imoveis_listings', safeId)).catch(() => null);
  const existingData = existingSnap?.exists()
    ? (existingSnap.data() as Record<string, unknown>)
    : null;

  // Plan tier never grants automatic legal verification
  const preservedVerificationStatus: PropertyVerificationStatus = existingData
    ? ((existingData.verificationStatus as PropertyVerificationStatus) || 'pendente_analise')
    : 'pendente_analise';

  const cleanPayload: Record<string, unknown> = {
    id: safeId,
    referenceCode: listing.referenceCode,
    ownerId: listing.ownerId,
    ownerName: listing.ownerName.slice(0, 120),
    ownerRole: listing.ownerRole,
    purpose: listing.purpose,
    title: listing.title.slice(0, 180),
    description: listing.description.slice(0, 4000),
    province: listing.province,
    district: listing.district,
    municipality: listing.municipality,
    neighborhood: listing.neighborhood,
    locality: listing.locality,
    hideExactAddress: Boolean(listing.hideExactAddress),
    priceMzn: listing.consultPrice ? null : listing.priceMzn,
    consultPrice: Boolean(listing.consultPrice),
    negotiable: Boolean(listing.negotiable),
    photos: listing.photos.slice(0, 20),
    mainPhotoIndex: listing.mainPhotoIndex || 0,
    allowInquiryForm: listing.allowInquiryForm !== false,
    planTier: listing.planTier,
    isFeatured: listing.planTier === 'premium' || listing.planTier === 'patrocinado',
    verificationStatus: preservedVerificationStatus,
    status: listing.status || 'available',
    viewsCount: existingData ? Number(existingData.viewsCount || 0) : 0,
    inquiriesCount: existingData ? Number(existingData.inquiriesCount || 0) : 0,
    createdAtMs: existingData ? Number(existingData.createdAtMs || nowMs) : nowMs,
    updatedAtMs: nowMs,
  };

  if (listing.zone) cleanPayload.zone = listing.zone.slice(0, 120);
  if (!listing.hideExactAddress && listing.streetAddress) {
    cleanPayload.streetAddress = listing.streetAddress.slice(0, 240);
  }
  if (listing.gps) cleanPayload.gps = listing.gps;
  if (listing.houseType) cleanPayload.houseType = listing.houseType;
  if (listing.landCategory) cleanPayload.landCategory = listing.landCategory;
  if (typeof listing.depositMzn === 'number') cleanPayload.depositMzn = listing.depositMzn;
  if (typeof listing.advanceMonths === 'number') {
    cleanPayload.advanceMonths = listing.advanceMonths;
  }
  if (typeof listing.entryAmountMzn === 'number') {
    cleanPayload.entryAmountMzn = listing.entryAmountMzn;
  }
  if (typeof listing.bedrooms === 'number') cleanPayload.bedrooms = listing.bedrooms;
  if (typeof listing.bathrooms === 'number') cleanPayload.bathrooms = listing.bathrooms;
  if (typeof listing.builtAreaM2 === 'number') cleanPayload.builtAreaM2 = listing.builtAreaM2;
  if (typeof listing.landAreaM2 === 'number') cleanPayload.landAreaM2 = listing.landAreaM2;
  if (typeof listing.floors === 'number') cleanPayload.floors = listing.floors;
  if (listing.conservationState) cleanPayload.conservationState = listing.conservationState;
  if (typeof listing.furnished === 'boolean') cleanPayload.furnished = listing.furnished;
  cleanPayload.hasYard = Boolean(listing.hasYard);
  cleanPayload.hasGarage = Boolean(listing.hasGarage);
  cleanPayload.hasParking = Boolean(listing.hasParking);
  cleanPayload.hasPool = Boolean(listing.hasPool);
  cleanPayload.hasSecurity = Boolean(listing.hasSecurity);
  cleanPayload.hasPipedWater = Boolean(listing.hasPipedWater);
  cleanPayload.hasElectricity = Boolean(listing.hasElectricity);
  cleanPayload.hasAirConditioning = Boolean(listing.hasAirConditioning);
  cleanPayload.hasEquippedKitchen = Boolean(listing.hasEquippedKitchen);
  cleanPayload.hasInternet = Boolean(listing.hasInternet);
  if (typeof listing.petsAllowed === 'boolean') {
    cleanPayload.petsAllowed = listing.petsAllowed;
  }
  cleanPayload.hasRoadAccess = Boolean(listing.hasRoadAccess);
  if (listing.landDimensionsText) {
    cleanPayload.landDimensionsText = listing.landDimensionsText.slice(0, 80);
  }
  if (typeof listing.landWidthM === 'number') cleanPayload.landWidthM = listing.landWidthM;
  if (typeof listing.landLengthM === 'number') cleanPayload.landLengthM = listing.landLengthM;
  if (typeof listing.isUrbanLand === 'boolean') cleanPayload.isUrbanLand = listing.isUrbanLand;
  if (typeof listing.isFenced === 'boolean') cleanPayload.isFenced = listing.isFenced;
  if (listing.declaredDocumentStatus) {
    cleanPayload.declaredDocumentStatus = listing.declaredDocumentStatus;
  }
  if (listing.videoUrl) cleanPayload.videoUrl = listing.videoUrl.slice(0, 880000);
  if (listing.contactPhone) cleanPayload.contactPhone = listing.contactPhone.slice(0, 40);
  if (listing.contactWhatsapp) {
    cleanPayload.contactWhatsapp = listing.contactWhatsapp.slice(0, 40);
  }
  if (listing.contactEmail) cleanPayload.contactEmail = listing.contactEmail.slice(0, 120);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'imoveis_listings', safeId), cleanPayload, { merge: true });

    if (privateDoc && privateDoc.legitimacyDeclared) {
      const privId = 'owner_verification';
      batch.set(doc(db, 'imoveis_listings', safeId, 'private_docs', privId), {
        id: privId,
        propertyId: safeId,
        ownerId: listing.ownerId,
        biNumberMasked: (privateDoc.biNumberMasked || '').slice(0, 40),
        biFrontDataUrl: (privateDoc.biFrontDataUrl || '').slice(0, 700000),
        propertyDocNumber: (privateDoc.propertyDocNumber || '').slice(0, 60),
        propertyDocDataUrl: (privateDoc.propertyDocDataUrl || '').slice(0, 700000),
        legitimacyDeclared: true,
        submittedAtMs: nowMs,
      });
    }

    await batch.commit();
    return hydrateListing(safeId, cleanPayload);
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      throw error;
    }
    return hydrateListing(safeId, cleanPayload);
  }
}

export async function updatePropertyAvailabilityStatusInDb(
  propertyId: string,
  status: PropertyAvailabilityStatus
): Promise<void> {
  const safeId = sanitizeId(propertyId, 'imovel');
  const path = `imoveis_listings/${safeId}`;
  try {
    await updateDoc(doc(db, 'imoveis_listings', safeId), {
      status,
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export async function incrementPropertyViewCountInDb(propertyId: string): Promise<void> {
  if (propertyId.startsWith('curated_')) return;
  const safeId = sanitizeId(propertyId, 'imovel');
  try {
    await updateDoc(doc(db, 'imoveis_listings', safeId), {
      viewsCount: increment(1),
    });
  } catch {
    // Non-fatal view telemetry
  }
}

export function subscribeUserFavorites(
  userId: string,
  onUpdate: (favorites: PropertyFavoriteRecord[]) => void
): () => void {
  if (!userId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'imoveis_favorites'),
    where('userId', '==', userId),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PropertyFavoriteRecord[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        items.push({
          id: docSnap.id,
          userId: String(d.userId || userId),
          propertyId: String(d.propertyId || ''),
          createdAtMs: typeof d.createdAtMs === 'number' ? d.createdAtMs : 0,
        });
      });
      onUpdate(items);
    },
    () => {}
  );
}

export async function togglePropertyFavoriteInDb(
  userId: string,
  propertyId: string,
  currentlyFavorited: boolean
): Promise<void> {
  const safeFavId = sanitizeId(`${userId}_${propertyId}`, 'fav');
  const path = `imoveis_favorites/${safeFavId}`;
  try {
    if (currentlyFavorited) {
      await deleteDoc(doc(db, 'imoveis_favorites', safeFavId));
    } else {
      await setDoc(doc(db, 'imoveis_favorites', safeFavId), {
        id: safeFavId,
        userId,
        propertyId,
        createdAtMs: Date.now(),
      });
    }
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      throw error;
    }
  }
}

export function subscribeUserInquiries(
  requesterId: string,
  onUpdate: (inquiries: PropertyInquiry[]) => void
): () => void {
  if (!requesterId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'imoveis_inquiries'),
    where('requesterId', '==', requesterId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PropertyInquiry[] = [];
      snap.forEach((docSnap) => {
        items.push({
          ...(docSnap.data() as PropertyInquiry),
          id: docSnap.id,
        });
      });
      onUpdate(items);
    },
    () => {}
  );
}

export function subscribeOwnerInquiries(
  ownerId: string,
  onUpdate: (inquiries: PropertyInquiry[]) => void
): () => void {
  if (!ownerId) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'imoveis_inquiries'),
    where('ownerId', '==', ownerId),
    orderBy('createdAtMs', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: PropertyInquiry[] = [];
      snap.forEach((docSnap) => {
        items.push({
          ...(docSnap.data() as PropertyInquiry),
          id: docSnap.id,
        });
      });
      onUpdate(items);
    },
    () => {}
  );
}

export async function createPropertyInquiryInDb(
  inquiry: Omit<PropertyInquiry, 'id' | 'status' | 'createdAtMs'>
): Promise<PropertyInquiry> {
  const safeId = sanitizeId(`inq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `imoveis_inquiries/${safeId}`;
  const payload: PropertyInquiry = {
    ...inquiry,
    id: safeId,
    status: 'pendente',
    createdAtMs: Date.now(),
  };
  try {
    await setDoc(doc(db, 'imoveis_inquiries', safeId), payload);
    if (!inquiry.propertyId.startsWith('curated_')) {
      await updateDoc(doc(db, 'imoveis_listings', inquiry.propertyId), {
        inquiriesCount: increment(1),
      }).catch(() => {});
    }
    return payload;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      throw error;
    }
    return payload;
  }
}

export async function replyToPropertyInquiryInDb(
  inquiryId: string,
  replyText: string
): Promise<void> {
  const safeId = sanitizeId(inquiryId, 'inq');
  const path = `imoveis_inquiries/${safeId}`;
  try {
    await updateDoc(doc(db, 'imoveis_inquiries', safeId), {
      ownerReply: replyText.trim().slice(0, 2000),
      status: 'respondido',
      repliedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export async function submitPropertyReportInDb(
  report: Omit<PropertyReport, 'id' | 'status' | 'createdAtMs' | 'updatedAtMs'>
): Promise<void> {
  const safeId = sanitizeId(`rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `imoveis_reports/${safeId}`;
  const nowMs = Date.now();
  try {
    await setDoc(doc(db, 'imoveis_reports', safeId), {
      ...report,
      id: safeId,
      status: 'aberto',
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.CREATE, path);
    } catch {
      throw error;
    }
  }
}

export function subscribePropertyReportsAdmin(
  onUpdate: (reports: PropertyReport[]) => void
): () => void {
  let cancelled = false;
  const q = query(
    collection(db, 'imoveis_reports'),
    orderBy('createdAtMs', 'desc'),
    limit(40)
  );
  getDocs(q)
    .then((snap) => {
      if (cancelled) return;
      const rows: PropertyReport[] = [];
      snap.forEach((docSnap) => {
        rows.push({
          ...(docSnap.data() as PropertyReport),
          id: docSnap.id,
        });
      });
      onUpdate(rows);
    })
    .catch(() => {
      if (!cancelled) onUpdate([]);
    });
  return () => {
    cancelled = true;
  };
}

export async function fetchPropertyPrivateDocAdmin(
  propertyId: string
): Promise<PropertyPrivateDocument | null> {
  const safeId = sanitizeId(propertyId, 'imovel');
  const path = `imoveis_listings/${safeId}/private_docs/owner_verification`;
  try {
    const snap = await getDoc(
      doc(db, 'imoveis_listings', safeId, 'private_docs', 'owner_verification')
    );
    if (!snap.exists()) return null;
    return snap.data() as PropertyPrivateDocument;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, path);
    } catch {
      throw error;
    }
    return null;
  }
}

export async function adminModeratePropertyInDb(
  propertyId: string,
  updates: {
    verificationStatus?: PropertyVerificationStatus;
    status?: PropertyAvailabilityStatus;
    isFeatured?: boolean;
  }
): Promise<void> {
  const safeId = sanitizeId(propertyId, 'imovel');
  const path = `imoveis_listings/${safeId}`;
  try {
    await updateDoc(doc(db, 'imoveis_listings', safeId), {
      ...updates,
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export async function adminModerateReportInDb(
  reportId: string,
  status: PropertyReport['status'],
  adminNotes: string
): Promise<void> {
  const safeId = sanitizeId(reportId, 'rep');
  const path = `imoveis_reports/${safeId}`;
  try {
    await updateDoc(doc(db, 'imoveis_reports', safeId), {
      status,
      adminNotes: adminNotes.slice(0, 500),
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } catch {
      throw error;
    }
  }
}

export function subscribeImoveisPlansConfig(
  onUpdate: (plans: Record<PropertyPlanTier, PropertyPlanConfig>) => void
): () => void {
  let cancelled = false;
  getDoc(doc(db, 'imoveis_config', 'plans'))
    .then((snap) => {
      if (cancelled) return;
      if (!snap.exists()) {
        onUpdate(DEFAULT_PROPERTY_PLANS);
        return;
      }
      const raw = snap.data() as Partial<Record<PropertyPlanTier, PropertyPlanConfig>>;
      onUpdate({
        gratuito: raw.gratuito || DEFAULT_PROPERTY_PLANS.gratuito,
        basico: raw.basico || DEFAULT_PROPERTY_PLANS.basico,
        premium: raw.premium || DEFAULT_PROPERTY_PLANS.premium,
        patrocinado: raw.patrocinado || DEFAULT_PROPERTY_PLANS.patrocinado,
      });
    })
    .catch(() => {
      if (!cancelled) onUpdate(DEFAULT_PROPERTY_PLANS);
    });
  return () => {
    cancelled = true;
  };
}

export async function adminUpdatePlansConfigInDb(
  plans: Record<PropertyPlanTier, PropertyPlanConfig>
): Promise<void> {
  const path = 'imoveis_config/plans';
  try {
    await setDoc(doc(db, 'imoveis_config', 'plans'), {
      ...plans,
      updatedAtMs: Date.now(),
    });
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, path);
    } catch {
      throw error;
    }
  }
}
