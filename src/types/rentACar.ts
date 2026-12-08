export type LegacyVehicleCategory = '4x4' | 'suv' | 'carrinha' | 'economico';
export type RentalMode = 'self_drive' | 'with_driver';

export type VehicleBodyType =
  | 'carros_ligeiros'
  | 'sedans'
  | 'hatchbacks'
  | 'suvs'
  | 'jeeps'
  | 'pickups'
  | 'carrinhas'
  | 'minibus'
  | 'autocarros'
  | 'viaturas_luxo'
  | 'viaturas_comerciais'
  | 'camioes'
  | 'outras_viaturas';

export type RentalClassId =
  | 'economica'
  | 'executiva'
  | 'luxo'
  | 'premium'
  | 'casamentos_cerimonias'
  | 'turismo_viagens';

export type RentalPurposeId =
  | 'uso_pessoal'
  | 'viagens'
  | 'turismo'
  | 'negocios'
  | 'transporte_passageiros'
  | 'transporte_mercadorias'
  | 'casamentos'
  | 'aniversarios'
  | 'eventos_empresariais'
  | 'cerimonias_oficiais'
  | 'transfer_aeroporto'
  | 'outras_finalidades';

export type RentalModalityOption = 'com_motorista' | 'sem_motorista' | 'ambos';
export type VehicleFuelType = 'Gasolina' | 'Gasóleo' | 'Gás' | 'Eléctrico' | 'Outro';
export type VehicleTransmissionType = 'Manual' | 'Automática';
export type VehicleTractionType = 'Simples' | '4x4';

export type VehicleAvailabilityStatus =
  | 'disponivel'
  | 'reservada'
  | 'indisponivel'
  | 'suspensa';

export type VehicleApprovalStatus =
  | 'aprovada'
  | 'pendente'
  | 'rejeitada'
  | 'suspensa';

export type BookingStatus =
  | 'PENDENTE'
  | 'ACEITE'
  | 'REJEITADA'
  | 'AGUARDANDO_PAGAMENTO'
  | 'CONFIRMADA'
  | 'EM_UTILIZACAO'
  | 'CONCLUIDA'
  | 'CANCELADA';

export type PhotoSlotKey =
  | 'frontal'
  | 'traseira'
  | 'lateral'
  | 'interior'
  | 'adicional';

export interface VehiclePhotoSlot {
  slotKey: PhotoSlotKey;
  label: string;
  url: string;
}

export interface VehiclePricingConfig {
  perHour?: number | null;
  perDay?: number | null;
  perWeek?: number | null;
  perMonth?: number | null;
  interprovincial?: number | null;
  wedding?: number | null;
  event?: number | null;
  driverFeePerDay?: number | null;
  driverIncluded?: boolean;
  extraKmFee?: number | null;
  securityDeposit?: number | null;
}

export interface WeddingServiceFeatures {
  especialCasamentos: boolean;
  motoristaUniformizado: boolean;
  decoracaoEspecial: boolean;
  transporteNoivos: boolean;
  transporteConvidados: boolean;
  servicoCortejo: boolean;
  pacotesEventos: boolean;
}

export interface SelfDriveRequirements {
  minAge?: number | null;
  minLicenseYears?: number | null;
  requiresBiOrPassport?: boolean;
  requiresSecurityDeposit?: boolean;
  notes?: string;
}

export interface RentACarVehicle {
  id: string;
  brand: string;
  model: string;
  year: number;
  plateNumber: string;
  hidePlatePublicly?: boolean;
  color: string;
  vehicleType: VehicleBodyType;
  category: LegacyVehicleCategory;
  categoryLabel: string;
  rentalClasses: RentalClassId[];
  purposes: RentalPurposeId[];
  seats: number;
  doors: number;
  fuel: VehicleFuelType;
  transmission: VehicleTransmissionType;
  traction: VehicleTractionType;
  engineCc?: string;
  trunkCapacity?: string;
  hasAc: boolean;
  equipments: string[];
  rentalModality: RentalModalityOption;
  withDriverAvailable: boolean;
  selfDriveRequirements?: SelfDriveRequirements;
  pricing: VehiclePricingConfig;
  ratePerDay: number;
  province: string;
  district: string;
  municipality: string;
  city: string;
  neighborhood: string;
  address?: string;
  referencePoint?: string;
  lat?: number;
  lng?: number;
  deliveryAvailable?: boolean;
  description: string;
  photo: string;
  photos: string[];
  photoSlots: VehiclePhotoSlot[];
  mainPhotoIndex: number;
  availabilityStatus: VehicleAvailabilityStatus;
  approvalStatus: VehicleApprovalStatus;
  verified: boolean;
  isPremium?: boolean;
  weddingFeatures?: WeddingServiceFeatures;
  ownerId: string;
  ownerName: string;
  ownerRating: number;
  vehicleRating: number;
  reviewsCount: number;
  viewsCount: number;
  bookingsCount: number;
  tenure: string;
  phone: string;
  whatsapp: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RentACarBookingMessage {
  id: string;
  senderRole: 'client' | 'owner';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface RentACarBooking {
  id: string;
  vehicleId: string;
  vehicleModel: string;
  vehiclePlate?: string;
  ownerId: string;
  ownerName: string;
  requesterId: string;
  clientName: string;
  clientPhone: string;
  modality: RentalMode;
  startDateTime: string;
  endDateTime: string;
  pickupLocation: string;
  returnLocation: string;
  purpose: RentalPurposeId | string;
  destination?: string;
  notes?: string;
  status: BookingStatus;
  estimatedRateLabel?: string;
  ownerDecisionNote?: string;
  messages?: RentACarBookingMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface WeddingQuoteRequest {
  id: string;
  vehicleId?: string;
  vehicleModel?: string;
  ownerId?: string;
  requesterId: string;
  clientName: string;
  clientPhone: string;
  eventType: 'casamento' | 'cerimonia_oficial' | 'evento_empresarial' | 'aniversario' | 'outro';
  eventDate: string;
  eventLocation: string;
  durationLabel: string;
  vehiclesCount: number;
  needsDriver: boolean;
  extraServices: string;
  notes?: string;
  status: 'PENDENTE' | 'RESPONDIDO' | 'ACEITE' | 'CANCELADO';
  ownerResponse?: string;
  createdAt: string;
}

export interface RentACarCategoryConfig {
  id: string;
  name: string;
  vehicleTypeKey?: VehicleBodyType;
  active: boolean;
  sortOrder: number;
  isDefault?: boolean;
}

export interface RentACarPrivateDoc {
  vehicleId: string;
  ownerId: string;
  ownerBiFileName: string;
  livreteFileName: string;
  updatedAt?: string;
}

export interface RentACarReview {
  id: string;
  vehicleId: string;
  ownerId: string;
  reviewerUserId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  status: 'approved' | 'hidden';
  createdAt: string;
}

export interface RentACarReport {
  id: string;
  vehicleId: string;
  vehicleModel: string;
  reporterId: string;
  reporterName: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

export interface VerifiedRenterProfile {
  name: string;
  bi: string;
  phone: string;
  mode: RentalMode;
  license: string | null;
  code: string;
}

export interface RentACarFiltersState {
  searchQuery: string;
  province: string;
  district: string;
  municipality: string;
  neighborhood: string;
  vehicleType: 'all' | VehicleBodyType;
  rentalClass: 'all' | RentalClassId;
  purpose: 'all' | RentalPurposeId;
  modality: 'all' | RentalModalityOption;
  fuel: 'all' | VehicleFuelType;
  transmission: 'all' | VehicleTransmissionType;
  traction: 'all' | VehicleTractionType;
  seatsFilter: 'all' | '2' | '4' | '5' | '7' | 'gt7';
  minPrice: string;
  maxPrice: string;
  startDate: string;
  endDate: string;
  onlyAvailable: boolean;
  sortBy: 'recent' | 'price_asc' | 'price_desc' | 'nearest' | 'popular';
  maxRadiusKm: 'all' | 5 | 15 | 50;
  nearMeOnly: boolean;
}

export const PHOTO_SLOT_TEMPLATES: Array<{
  slotKey: PhotoSlotKey;
  label: string;
  hint: string;
}> = [
  { slotKey: 'frontal', label: '1. Fotografia frontal', hint: 'Frente da viatura e matrícula visível' },
  { slotKey: 'traseira', label: '2. Fotografia traseira', hint: 'Traseira e área da bagageira' },
  { slotKey: 'lateral', label: '3. Fotografia lateral', hint: 'Perfil completo da viatura' },
  { slotKey: 'interior', label: '4. Fotografia interior', hint: 'Bancos e painel principal' },
  { slotKey: 'adicional', label: '5. Fotografia adicional', hint: 'Painel, bagageira ou detalhe especial' },
];

export const VEHICLE_BODY_TYPE_LIST: Array<{
  id: VehicleBodyType;
  label: string;
  legacyCategory: LegacyVehicleCategory;
}> = [
  { id: 'carros_ligeiros', label: 'Carros ligeiros', legacyCategory: 'economico' },
  { id: 'sedans', label: 'Sedans', legacyCategory: 'economico' },
  { id: 'hatchbacks', label: 'Hatchbacks', legacyCategory: 'economico' },
  { id: 'suvs', label: 'SUVs', legacyCategory: 'suv' },
  { id: 'jeeps', label: 'Jeeps', legacyCategory: '4x4' },
  { id: 'pickups', label: 'Pick-ups', legacyCategory: '4x4' },
  { id: 'carrinhas', label: 'Carrinhas', legacyCategory: 'carrinha' },
  { id: 'minibus', label: 'Minibus', legacyCategory: 'carrinha' },
  { id: 'autocarros', label: 'Autocarros', legacyCategory: 'carrinha' },
  { id: 'viaturas_luxo', label: 'Viaturas de luxo', legacyCategory: 'suv' },
  { id: 'viaturas_comerciais', label: 'Viaturas comerciais', legacyCategory: 'carrinha' },
  { id: 'camioes', label: 'Camiões', legacyCategory: 'carrinha' },
  { id: 'outras_viaturas', label: 'Outras viaturas', legacyCategory: 'economico' },
];

export const RENTAL_CLASS_LIST: Array<{
  id: RentalClassId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'economica',
    label: 'Classe económica',
    shortLabel: 'Económica',
    description: 'Baixo consumo e tarifa acessível para o dia a dia.',
  },
  {
    id: 'executiva',
    label: 'Classe executiva',
    shortLabel: 'Executiva',
    description: 'Conforto corporativo para reuniões e viagens de negócios.',
  },
  {
    id: 'luxo',
    label: 'Classe luxo',
    shortLabel: 'Luxo',
    description: 'Acabamentos premium para ocasiões distintas.',
  },
  {
    id: 'premium',
    label: 'Classe premium',
    shortLabel: 'Premium',
    description: 'Frota topo de gama com assistência dedicada.',
  },
  {
    id: 'casamentos_cerimonias',
    label: 'Classe casamentos e cerimónias',
    shortLabel: 'Casamentos',
    description: 'Noivos, cortejo nupcial, convidados e eventos oficiais.',
  },
  {
    id: 'turismo_viagens',
    label: 'Classe turismo e viagens',
    shortLabel: 'Turismo',
    description: 'Viagens interprovinciais, estradas pavimentadas ou 4x4.',
  },
];

export const RENTAL_PURPOSE_LIST: Array<{
  id: RentalPurposeId;
  label: string;
}> = [
  { id: 'uso_pessoal', label: 'Uso pessoal' },
  { id: 'viagens', label: 'Viagens' },
  { id: 'turismo', label: 'Turismo' },
  { id: 'negocios', label: 'Negócios' },
  { id: 'transporte_passageiros', label: 'Transporte de passageiros' },
  { id: 'transporte_mercadorias', label: 'Transporte de mercadorias' },
  { id: 'casamentos', label: 'Casamentos' },
  { id: 'aniversarios', label: 'Aniversários' },
  { id: 'eventos_empresariais', label: 'Eventos empresariais' },
  { id: 'cerimonias_oficiais', label: 'Cerimónias oficiais' },
  { id: 'transfer_aeroporto', label: 'Transfer de aeroporto' },
  { id: 'outras_finalidades', label: 'Outras finalidades' },
];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  PENDENTE: 'Pendente',
  ACEITE: 'Aceite',
  REJEITADA: 'Rejeitada',
  AGUARDANDO_PAGAMENTO: 'Aguardando pagamento',
  CONFIRMADA: 'Confirmada',
  EM_UTILIZACAO: 'Em utilização',
  CONCLUIDA: 'Concluída',
  CANCELADA: 'Cancelada',
};

export const AVAILABILITY_STATUS_LABELS: Record<VehicleAvailabilityStatus, string> = {
  disponivel: 'Disponível',
  reservada: 'Reservada',
  indisponivel: 'Indisponível',
  suspensa: 'Suspensa',
};

export const BOOKING_ALLOWED_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  PENDENTE: ['ACEITE', 'REJEITADA', 'CANCELADA'],
  ACEITE: ['AGUARDANDO_PAGAMENTO', 'CONFIRMADA', 'CANCELADA'],
  AGUARDANDO_PAGAMENTO: ['CONFIRMADA', 'CANCELADA'],
  CONFIRMADA: ['EM_UTILIZACAO', 'CANCELADA'],
  EM_UTILIZACAO: ['CONCLUIDA'],
  REJEITADA: [],
  CONCLUIDA: [],
  CANCELADA: [],
};

export const DEFAULT_ADMIN_CATEGORIES: RentACarCategoryConfig[] = VEHICLE_BODY_TYPE_LIST.map(
  (item, idx) => ({
    id: `cat_${item.id}`,
    name: item.label,
    vehicleTypeKey: item.id,
    active: true,
    sortOrder: idx + 1,
    isDefault: true,
  })
);
