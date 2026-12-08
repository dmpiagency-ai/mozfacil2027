import { haversineKm } from '../utils/geoDistance';
import {
  AVAILABILITY_STATUS_LABELS,
  BOOKING_ALLOWED_TRANSITIONS,
  BookingStatus,
  LegacyVehicleCategory,
  PHOTO_SLOT_TEMPLATES,
  RENTAL_CLASS_LIST,
  RENTAL_PURPOSE_LIST,
  RentACarBooking,
  RentACarFiltersState,
  RentACarVehicle,
  RentalClassId,
  RentalModalityOption,
  RentalPurposeId,
  VEHICLE_BODY_TYPE_LIST,
  VehicleAvailabilityStatus,
  VehicleBodyType,
  VehiclePhotoSlot,
  VehiclePricingConfig,
} from '../types/rentACar';

export const DEFAULT_RENTACAR_FILTERS: RentACarFiltersState = {
  searchQuery: '',
  province: 'all',
  district: 'all',
  municipality: 'all',
  neighborhood: 'all',
  vehicleType: 'all',
  rentalClass: 'all',
  purpose: 'all',
  modality: 'all',
  fuel: 'all',
  transmission: 'all',
  traction: 'all',
  seatsFilter: 'all',
  minPrice: '',
  maxPrice: '',
  startDate: '',
  endDate: '',
  onlyAvailable: false,
  sortBy: 'recent',
  maxRadiusKm: 'all',
  nearMeOnly: false,
};

export function normalizeText(value: string | undefined | null): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function getBodyTypeLabel(type: VehicleBodyType | string): string {
  return VEHICLE_BODY_TYPE_LIST.find((t) => t.id === type)?.label || 'Viatura';
}

export function getRentalClassLabel(id: RentalClassId | string): string {
  return RENTAL_CLASS_LIST.find((c) => c.id === id)?.label || id;
}

export function getRentalPurposeLabel(id: RentalPurposeId | string): string {
  return RENTAL_PURPOSE_LIST.find((p) => p.id === id)?.label || id;
}

export function getModalityLabel(modality: RentalModalityOption): string {
  switch (modality) {
    case 'com_motorista':
      return 'Com motorista';
    case 'sem_motorista':
      return 'Sem motorista';
    case 'ambos':
    default:
      return 'Com ou sem motorista';
  }
}

export function mapLegacyCategoryToBodyType(
  cat: LegacyVehicleCategory | string | undefined
): VehicleBodyType {
  switch (cat) {
    case '4x4':
      return 'pickups';
    case 'suv':
      return 'suvs';
    case 'carrinha':
      return 'carrinhas';
    case 'economico':
    default:
      return 'carros_ligeiros';
  }
}

export function mapBodyTypeToLegacyCategory(
  bodyType: VehicleBodyType
): LegacyVehicleCategory {
  return (
    VEHICLE_BODY_TYPE_LIST.find((item) => item.id === bodyType)?.legacyCategory ||
    'economico'
  );
}

export function buildPhotoSlotsFromArray(photos: string[]): VehiclePhotoSlot[] {
  const limited = (photos || []).filter(Boolean).slice(0, 5);
  return PHOTO_SLOT_TEMPLATES.map((tpl, idx) => ({
    slotKey: tpl.slotKey,
    label: tpl.label,
    url: limited[idx] || '',
  }));
}

export function extractValidPhotosFromSlots(
  slots: VehiclePhotoSlot[],
  mainPhotoIndex = 0
): { photo: string; photos: string[]; normalizedMainIndex: number } {
  const valid = slots.map((s) => s.url.trim()).filter(Boolean).slice(0, 5);
  if (valid.length === 0) {
    return { photo: '', photos: [], normalizedMainIndex: 0 };
  }
  const safeIdx =
    mainPhotoIndex >= 0 && mainPhotoIndex < valid.length ? mainPhotoIndex : 0;
  return {
    photo: valid[safeIdx],
    photos: valid,
    normalizedMainIndex: safeIdx,
  };
}

export function getPrimaryDisplayPrice(vehicle: RentACarVehicle): {
  amount: number | null;
  unitLabel: string;
} {
  const p = vehicle.pricing || {};
  if (typeof p.perDay === 'number' && p.perDay > 0) {
    return { amount: p.perDay, unitLabel: '/ dia' };
  }
  if (typeof vehicle.ratePerDay === 'number' && vehicle.ratePerDay > 0) {
    return { amount: vehicle.ratePerDay, unitLabel: '/ dia' };
  }
  if (typeof p.perHour === 'number' && p.perHour > 0) {
    return { amount: p.perHour, unitLabel: '/ hora' };
  }
  if (typeof p.wedding === 'number' && p.wedding > 0) {
    return { amount: p.wedding, unitLabel: '/ casamento' };
  }
  if (typeof p.event === 'number' && p.event > 0) {
    return { amount: p.event, unitLabel: '/ evento' };
  }
  if (typeof p.perWeek === 'number' && p.perWeek > 0) {
    return { amount: p.perWeek, unitLabel: '/ semana' };
  }
  if (typeof p.perMonth === 'number' && p.perMonth > 0) {
    return { amount: p.perMonth, unitLabel: '/ mês' };
  }
  return { amount: null, unitLabel: 'Sob confirmação' };
}

export function formatPriceMzn(amount?: number | null): string {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return 'Sob confirmação do proprietário';
  }
  return `${Math.round(amount).toLocaleString('pt-MZ')} MT`;
}

export function getAvailablePricingRows(pricing: VehiclePricingConfig | undefined): Array<{
  key: keyof VehiclePricingConfig;
  label: string;
  valueLabel: string;
  amount: number | null;
}> {
  const p = pricing || {};
  const candidates: Array<{ key: keyof VehiclePricingConfig; label: string }> = [
    { key: 'perHour', label: 'Por hora' },
    { key: 'perDay', label: 'Por dia' },
    { key: 'perWeek', label: 'Por semana' },
    { key: 'perMonth', label: 'Por mês' },
    { key: 'interprovincial', label: 'Viagens interprovinciais' },
    { key: 'wedding', label: 'Casamentos' },
    { key: 'event', label: 'Eventos especiais' },
    { key: 'driverFeePerDay', label: 'Taxa de motorista / dia' },
    { key: 'extraKmFee', label: 'Taxa por km adicional' },
    { key: 'securityDeposit', label: 'Caução / depósito' },
  ];

  const rows: Array<{
    key: keyof VehiclePricingConfig;
    label: string;
    valueLabel: string;
    amount: number | null;
  }> = [];

  for (const item of candidates) {
    const val = p[item.key];
    if (typeof val === 'number' && val > 0) {
      rows.push({
        key: item.key,
        label: item.label,
        valueLabel: formatPriceMzn(val),
        amount: val,
      });
    }
  }
  return rows;
}

const BLOCKING_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'PENDENTE',
  'ACEITE',
  'AGUARDANDO_PAGAMENTO',
  'CONFIRMADA',
  'EM_UTILIZACAO',
]);

export function hasBookingDateConflict(
  bookings: RentACarBooking[],
  vehicleId: string,
  startIso: string,
  endIso: string,
  excludeBookingId?: string
): boolean {
  if (!startIso || !endIso) return false;
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return false;
  }
  return bookings.some((b) => {
    if (b.vehicleId !== vehicleId) return false;
    if (excludeBookingId && b.id === excludeBookingId) return false;
    if (!BLOCKING_BOOKING_STATUSES.has(b.status)) return false;
    const bStart = Date.parse(b.startDateTime);
    const bEnd = Date.parse(b.endDateTime);
    if (!Number.isFinite(bStart) || !Number.isFinite(bEnd)) return false;
    return startMs < bEnd && endMs > bStart;
  });
}

export function canTransitionBookingStatus(
  fromStatus: BookingStatus,
  toStatus: BookingStatus
): boolean {
  return (BOOKING_ALLOWED_TRANSITIONS[fromStatus] || []).includes(toStatus);
}

export function sanitizeWhatsappNumber(raw: string | undefined | null): string | null {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length < 9) return null;
  if (digits.startsWith('258') && digits.length >= 12) return digits;
  if (digits.length === 9 && /^8[2-7]\d{7}$/.test(digits)) return `258${digits}`;
  return digits.length >= 9 ? digits : null;
}

export function sanitizeTelNumber(raw: string | undefined | null): string | null {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length < 9) return null;
  if (digits.startsWith('258')) return `+${digits}`;
  if (digits.length === 9 && /^8[2-7]\d{7}$/.test(digits)) return `+258${digits}`;
  return `+${digits}`;
}

export function buildRentACarWhatsAppUrl(params: {
  whatsapp?: string | null;
  vehicleLabel: string;
  periodLabel?: string;
}): string | null {
  const clean = sanitizeWhatsappNumber(params.whatsapp);
  if (!clean) return null;
  const periodText = params.periodLabel?.trim() || 'data a combinar';
  const text = `Olá, encontrei a viatura ${params.vehicleLabel} no MOZFÁCIL RENT A CAR. Tenho interesse no aluguer para ${periodText}. Gostaria de obter mais informações.`;
  return `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
}

export function buildRentACarCallUrl(phone?: string | null): string | null {
  const clean = sanitizeTelNumber(phone);
  return clean ? `tel:${clean}` : null;
}

export function maskPlateIfHidden(vehicle: RentACarVehicle): string {
  if (!vehicle.hidePlatePublicly) return vehicle.plateNumber;
  const raw = vehicle.plateNumber || '';
  if (raw.length <= 4) return 'Sob reserva';
  return `${raw.slice(0, 3)}-${'•••'}-${raw.slice(-2)}`;
}

export function getVehicleAvailabilityBadge(status: VehicleAvailabilityStatus): {
  label: string;
  dotClass: string;
  bgClass: string;
} {
  switch (status) {
    case 'disponivel':
      return {
        label: AVAILABILITY_STATUS_LABELS.disponivel,
        dotClass: 'bg-emerald-500',
        bgClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      };
    case 'reservada':
      return {
        label: AVAILABILITY_STATUS_LABELS.reservada,
        dotClass: 'bg-amber-500',
        bgClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    case 'suspensa':
      return {
        label: AVAILABILITY_STATUS_LABELS.suspensa,
        dotClass: 'bg-rose-500',
        bgClass: 'bg-rose-50 text-rose-800 border-rose-200',
      };
    case 'indisponivel':
    default:
      return {
        label: AVAILABILITY_STATUS_LABELS.indisponivel,
        dotClass: 'bg-neutral-400',
        bgClass: 'bg-neutral-100 text-neutral-700 border-neutral-200',
      };
  }
}

export function normalizeVehicleRecord(
  raw: Partial<RentACarVehicle> & { id: string }
): RentACarVehicle {
  const bodyType: VehicleBodyType =
    raw.vehicleType || mapLegacyCategoryToBodyType(raw.category);
  const photos = Array.isArray(raw.photos)
    ? raw.photos.filter(Boolean).slice(0, 5)
    : raw.photo
    ? [raw.photo]
    : [];
  const mainPhotoIndex =
    typeof raw.mainPhotoIndex === 'number' &&
    raw.mainPhotoIndex >= 0 &&
    raw.mainPhotoIndex < photos.length
      ? raw.mainPhotoIndex
      : 0;
  const photo = photos[mainPhotoIndex] || raw.photo || photos[0] || '';
  const photoSlots =
    Array.isArray(raw.photoSlots) && raw.photoSlots.length === 5
      ? raw.photoSlots
      : buildPhotoSlotsFromArray(photos);

  const transmission =
    raw.transmission === 'Manual' || (raw.transmission as string) === 'Manual'
      ? 'Manual'
      : 'Automática';

  const rentalModality: RentalModalityOption =
    raw.rentalModality ||
    (raw.withDriverAvailable ? 'ambos' : 'sem_motorista');

  const ratePerDay = typeof raw.ratePerDay === 'number' ? raw.ratePerDay : 0;
  const pricing: VehiclePricingConfig = {
    perDay: ratePerDay > 0 ? ratePerDay : null,
    ...(raw.pricing || {}),
  };

  const traction =
    raw.traction === '4x4' || raw.category === '4x4' || bodyType === 'jeeps'
      ? '4x4'
      : 'Simples';

  const rentalClasses: RentalClassId[] =
    Array.isArray(raw.rentalClasses) && raw.rentalClasses.length > 0
      ? raw.rentalClasses
      : bodyType === 'viaturas_luxo'
      ? ['luxo', 'casamentos_cerimonias']
      : bodyType === 'suvs'
      ? ['executiva', 'turismo_viagens']
      : bodyType === 'pickups' || traction === '4x4'
      ? ['turismo_viagens']
      : ['economica'];

  const purposes: RentalPurposeId[] =
    Array.isArray(raw.purposes) && raw.purposes.length > 0
      ? raw.purposes
      : ['uso_pessoal', 'viagens', 'negocios'];

  return {
    id: raw.id,
    brand: raw.brand || (raw.model ? raw.model.split(' ')[0] : 'Viatura'),
    model: raw.model || 'Viatura sem modelo',
    year: typeof raw.year === 'number' && raw.year >= 1980 ? raw.year : 2022,
    plateNumber: raw.plateNumber || '',
    hidePlatePublicly: Boolean(raw.hidePlatePublicly),
    color: raw.color || 'Preto / Cinza',
    vehicleType: bodyType,
    category: raw.category || mapBodyTypeToLegacyCategory(bodyType),
    categoryLabel: raw.categoryLabel || getBodyTypeLabel(bodyType),
    rentalClasses,
    purposes,
    seats: typeof raw.seats === 'number' && raw.seats > 0 ? raw.seats : 5,
    doors: typeof raw.doors === 'number' && raw.doors > 0 ? raw.doors : 4,
    fuel: raw.fuel || 'Gasóleo',
    transmission,
    traction,
    engineCc: raw.engineCc || '',
    trunkCapacity: raw.trunkCapacity || '',
    hasAc: raw.hasAc !== undefined ? raw.hasAc : true,
    equipments: Array.isArray(raw.equipments) ? raw.equipments : ['Ar Condicionado'],
    rentalModality,
    withDriverAvailable:
      rentalModality === 'com_motorista' || rentalModality === 'ambos',
    selfDriveRequirements: raw.selfDriveRequirements,
    pricing,
    ratePerDay: pricing.perDay || ratePerDay,
    province: raw.province || 'Maputo Cidade',
    district: raw.district || raw.city || 'KaMpfumo',
    municipality: raw.municipality || raw.city || 'Maputo',
    city: raw.city || raw.municipality || 'Maputo',
    neighborhood: raw.neighborhood || '',
    address: raw.address || '',
    referencePoint: raw.referencePoint || '',
    lat: raw.lat,
    lng: raw.lng,
    deliveryAvailable: Boolean(raw.deliveryAvailable),
    description: raw.description || '',
    photo,
    photos,
    photoSlots,
    mainPhotoIndex,
    availabilityStatus: raw.availabilityStatus || 'disponivel',
    approvalStatus: raw.approvalStatus || 'aprovada',
    verified: raw.verified !== undefined ? raw.verified : true,
    isPremium: Boolean(raw.isPremium),
    weddingFeatures: raw.weddingFeatures,
    ownerId: raw.ownerId || 'fleet-verified',
    ownerName: raw.ownerName || 'Frota Verificada MozFácil',
    ownerRating: typeof raw.ownerRating === 'number' ? raw.ownerRating : 4.8,
    vehicleRating: typeof raw.vehicleRating === 'number' ? raw.vehicleRating : 4.8,
    reviewsCount: typeof raw.reviewsCount === 'number' ? raw.reviewsCount : 0,
    viewsCount: typeof raw.viewsCount === 'number' ? raw.viewsCount : 0,
    bookingsCount: typeof raw.bookingsCount === 'number' ? raw.bookingsCount : 0,
    tenure: raw.tenure || 'Membro verificado',
    phone: raw.phone || '',
    whatsapp: raw.whatsapp || '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export interface FilteredVehicleItem {
  vehicle: RentACarVehicle;
  distanceKm: number;
}

export function filterAndSortRentACarVehicles(params: {
  vehicles: RentACarVehicle[];
  filters: RentACarFiltersState;
  bookings?: RentACarBooking[];
  originLat: number;
  originLng: number;
  includeUnapproved?: boolean;
}): FilteredVehicleItem[] {
  const {
    vehicles,
    filters,
    bookings = [],
    originLat,
    originLng,
    includeUnapproved = false,
  } = params;

  const q = normalizeText(filters.searchQuery);
  const minP = filters.minPrice.trim() ? Number(filters.minPrice) : null;
  const maxP = filters.maxPrice.trim() ? Number(filters.maxPrice) : null;

  const items: FilteredVehicleItem[] = [];

  for (const vehicle of vehicles) {
    if (!includeUnapproved) {
      if (
        vehicle.approvalStatus === 'rejeitada' ||
        vehicle.approvalStatus === 'suspensa' ||
        vehicle.approvalStatus === 'pendente' ||
        vehicle.availabilityStatus === 'suspensa'
      ) {
        continue;
      }
    }

    if (filters.onlyAvailable && vehicle.availabilityStatus !== 'disponivel') {
      continue;
    }

    if (
      filters.province !== 'all' &&
      normalizeText(vehicle.province) !== normalizeText(filters.province)
    ) {
      continue;
    }

    if (
      filters.district !== 'all' &&
      normalizeText(vehicle.district) !== normalizeText(filters.district)
    ) {
      continue;
    }

    if (
      filters.municipality !== 'all' &&
      normalizeText(vehicle.municipality || vehicle.city) !==
        normalizeText(filters.municipality)
    ) {
      continue;
    }

    if (
      filters.neighborhood !== 'all' &&
      normalizeText(vehicle.neighborhood) !== normalizeText(filters.neighborhood)
    ) {
      continue;
    }

    if (filters.vehicleType !== 'all' && vehicle.vehicleType !== filters.vehicleType) {
      continue;
    }

    if (
      filters.rentalClass !== 'all' &&
      !vehicle.rentalClasses.includes(filters.rentalClass)
    ) {
      continue;
    }

    if (filters.purpose !== 'all' && !vehicle.purposes.includes(filters.purpose)) {
      continue;
    }

    if (filters.modality !== 'all') {
      if (filters.modality === 'com_motorista') {
        if (
          vehicle.rentalModality !== 'com_motorista' &&
          vehicle.rentalModality !== 'ambos'
        ) {
          continue;
        }
      } else if (filters.modality === 'sem_motorista') {
        if (
          vehicle.rentalModality !== 'sem_motorista' &&
          vehicle.rentalModality !== 'ambos'
        ) {
          continue;
        }
      } else if (vehicle.rentalModality !== filters.modality) {
        continue;
      }
    }

    if (filters.fuel !== 'all' && vehicle.fuel !== filters.fuel) {
      continue;
    }

    if (
      filters.transmission !== 'all' &&
      vehicle.transmission !== filters.transmission
    ) {
      continue;
    }

    if (filters.traction !== 'all' && vehicle.traction !== filters.traction) {
      continue;
    }

    if (filters.seatsFilter !== 'all') {
      if (filters.seatsFilter === 'gt7') {
        if (vehicle.seats <= 7) continue;
      } else if (vehicle.seats !== Number(filters.seatsFilter)) {
        continue;
      }
    }

    const effectivePrice = getPrimaryDisplayPrice(vehicle).amount ?? 0;
    if (minP !== null && Number.isFinite(minP) && effectivePrice < minP) {
      continue;
    }
    if (maxP !== null && Number.isFinite(maxP) && effectivePrice > maxP) {
      continue;
    }

    if (filters.startDate && filters.endDate) {
      const startIso = `${filters.startDate}T08:00:00`;
      const endIso = `${filters.endDate}T18:00:00`;
      if (hasBookingDateConflict(bookings, vehicle.id, startIso, endIso)) {
        continue;
      }
    }

    if (q) {
      const searchable = normalizeText(
        [
          vehicle.brand,
          vehicle.model,
          vehicle.year,
          vehicle.categoryLabel,
          vehicle.province,
          vehicle.district,
          vehicle.municipality,
          vehicle.city,
          vehicle.neighborhood,
          vehicle.ownerName,
          vehicle.description,
          ...vehicle.rentalClasses.map(getRentalClassLabel),
          ...vehicle.purposes.map(getRentalPurposeLabel),
        ].join(' ')
      );
      if (!searchable.includes(q)) continue;
    }

    const distanceKm = haversineKm(
      originLat,
      originLng,
      vehicle.lat ?? -25.9685,
      vehicle.lng ?? 32.5832
    );

    if (filters.maxRadiusKm !== 'all' && distanceKm > filters.maxRadiusKm) {
      continue;
    }

    items.push({ vehicle, distanceKm });
  }

  items.sort((a, b) => {
    switch (filters.sortBy) {
      case 'price_asc': {
        const pa = getPrimaryDisplayPrice(a.vehicle).amount ?? Number.MAX_SAFE_INTEGER;
        const pb = getPrimaryDisplayPrice(b.vehicle).amount ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      case 'price_desc': {
        const pa = getPrimaryDisplayPrice(a.vehicle).amount ?? 0;
        const pb = getPrimaryDisplayPrice(b.vehicle).amount ?? 0;
        return pb - pa;
      }
      case 'nearest':
        return a.distanceKm - b.distanceKm;
      case 'popular':
        return (
          b.vehicle.bookingsCount * 3 +
          b.vehicle.viewsCount -
          (a.vehicle.bookingsCount * 3 + a.vehicle.viewsCount)
        );
      case 'recent':
      default: {
        const ta = a.vehicle.createdAt ? Date.parse(a.vehicle.createdAt) : 0;
        const tb = b.vehicle.createdAt ? Date.parse(b.vehicle.createdAt) : 0;
        if (tb !== ta) return tb - ta;
        return Number(b.vehicle.isPremium || false) - Number(a.vehicle.isPremium || false);
      }
    }
  });

  return items;
}

export function computeOwnerKpis(
  ownerVehicles: RentACarVehicle[],
  ownerBookings: RentACarBooking[]
): {
  totalVehicles: number;
  availableVehicles: number;
  reservedVehicles: number;
  pendingRequests: number;
  confirmedBookings: number;
  completedBookings: number;
} {
  return {
    totalVehicles: ownerVehicles.length,
    availableVehicles: ownerVehicles.filter(
      (v) => v.availabilityStatus === 'disponivel'
    ).length,
    reservedVehicles: ownerVehicles.filter(
      (v) => v.availabilityStatus === 'reservada'
    ).length,
    pendingRequests: ownerBookings.filter((b) => b.status === 'PENDENTE').length,
    confirmedBookings: ownerBookings.filter(
      (b) => b.status === 'CONFIRMADA' || b.status === 'EM_UTILIZACAO'
    ).length,
    completedBookings: ownerBookings.filter((b) => b.status === 'CONCLUIDA').length,
  };
}
