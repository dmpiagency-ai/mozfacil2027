export type OndeDormirTab = 'inicio' | 'explorar' | 'mapa' | 'favoritos' | 'conta';

export type OndeDormirAccountMode = 'visitante' | 'proprietario';

export type OndeDormirDocValidationStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'rejected';

export type OndeDormirPublicationStatus =
  | 'pending_review'
  | 'published'
  | 'suspended'
  | 'closed'
  | 'rejected';

export type OndeDormirPlanTier = 'gratuito' | 'destaque' | 'premium';

export type OndeDormirPresencialVerificationStatus =
  | 'none'
  | 'requested'
  | 'verified'
  | 'rejected';

export type OndeDormirPlanPaymentStatus =
  | 'none'
  | 'pending_validation'
  | 'active'
  | 'expired'
  | 'rejected';

export type OndeDormirPhotoCategory =
  | 'fachada'
  | 'quartos'
  | 'recepcao'
  | 'area_comum'
  | 'outros';

export type OndeDormirSortOption =
  | 'recentes'
  | 'menor_preco'
  | 'maior_preco'
  | 'mais_proximos'
  | 'mais_populares'
  | 'verificados_primeiro';

export interface OndeDormirCategoryConfig {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
  sortOrder: number;
}

export const DEFAULT_ONDE_DORMIR_CATEGORIES: OndeDormirCategoryConfig[] = [
  {
    id: 'hotel',
    label: 'Hotéis',
    description: 'Hotéis urbanos, executivos e de negócios.',
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'pensao',
    label: 'Pensões',
    description: 'Alojamento prático e acessível para estadias curtas ou médias.',
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'guest_house',
    label: 'Guest Houses',
    description: 'Hospedagem intimista com conforto residencial e atendimento próximo.',
    enabled: true,
    sortOrder: 3,
  },
  {
    id: 'lodge',
    label: 'Lodges',
    description: 'Alojamento integrado na natureza, praia ou reservas turísticas.',
    enabled: true,
    sortOrder: 4,
  },
  {
    id: 'resort',
    label: 'Resorts',
    description: 'Estâncias completas para lazer, férias e eventos.',
    enabled: true,
    sortOrder: 5,
  },
  {
    id: 'hostel',
    label: 'Hostels',
    description: 'Alojamento partilhado ou privado orientado a viajantes e mochileiros.',
    enabled: true,
    sortOrder: 6,
  },
  {
    id: 'apart_hotel',
    label: 'Apart-hotéis',
    description: 'Apartamentos equipados com serviços regulares de hotelaria.',
    enabled: true,
    sortOrder: 7,
  },
  {
    id: 'pousada',
    label: 'Pousadas',
    description: 'Estadias acolhedoras em centros locais e rotas de viagem.',
    enabled: true,
    sortOrder: 8,
  },
  {
    id: 'alojamento_turistico',
    label: 'Alojamentos turísticos',
    description: 'Residenciais e unidades turísticas licenciadas para hóspedes.',
    enabled: true,
    sortOrder: 9,
  },
  {
    id: 'outro_alojamento',
    label: 'Outros alojamentos',
    description: 'Outras unidades legais de hospedagem e descanso.',
    enabled: true,
    sortOrder: 10,
  },
];

export interface OndeDormirAmenityDefinition {
  id: string;
  label: string;
}

export const STANDARD_ONDE_DORMIR_AMENITIES: OndeDormirAmenityDefinition[] = [
  { id: 'wifi', label: 'Wi-Fi' },
  { id: 'ar_condicionado', label: 'Ar-condicionado' },
  { id: 'pequeno_almoco', label: 'Pequeno-almoço incluído' },
  { id: 'estacionamento', label: 'Estacionamento' },
  { id: 'casa_banho_privativa', label: 'Casa de banho privativa' },
  { id: 'piscina', label: 'Piscina' },
  { id: 'restaurante_interno', label: 'Restaurante interno' },
  { id: 'agua_quente', label: 'Água quente' },
  { id: 'gerador_electrico', label: 'Gerador eléctrico' },
  { id: 'seguranca_24h', label: 'Segurança 24h' },
  { id: 'recepcao_24h', label: 'Recepção 24h' },
  { id: 'televisao', label: 'Televisão' },
  { id: 'servico_quartos', label: 'Serviço de quartos' },
  { id: 'lavandaria', label: 'Lavandaria' },
  { id: 'espaco_eventos', label: 'Espaço para eventos' },
];

export interface OndeDormirGeoPoint {
  lat: number;
  lng: number;
}

export type OndeDormirGpsVerificationStatus =
  | 'confirmed'
  | 'owner_confirmed'
  | 'suggested_pending'
  | 'unverified';

export type OndeDormirGpsSource =
  | 'device_gps'
  | 'map_pin'
  | 'geocoded_confirmed'
  | 'legacy';

export type OndeDormirLocationTier =
  | 'gps_confirmed'
  | 'gps_owner_confirmed'
  | 'address_only'
  | 'insufficient';

export interface OndeDormirPhotoItem {
  id: string;
  url: string;
  caption?: string;
  category: OndeDormirPhotoCategory;
  isMain: boolean;
  order: number;
  moderatedHidden?: boolean;
}

export interface OndeDormirRoomItem {
  id: string;
  name: string;
  categoryType: string;
  description: string;
  maxGuests: number;
  pricePerNightMt: number | null;
  priceSingleGuestMt?: number | null;
  priceTwoGuestsMt?: number | null;
  extraGuestFeeMt?: number | null;
  promoPriceMt?: number | null;
  breakfastIncluded: boolean;
  includedServices: string[];
  photos: string[];
  available: boolean;
}

export interface OndeDormirPlanDefinition {
  id: OndeDormirPlanTier;
  name: string;
  priceMtPerMonth: number;
  maxPhotos: number;
  highlightWeight: number;
  benefits: string[];
  enabled: boolean;
}

export interface OndeDormirPresencialVerificationConfig {
  name: string;
  priceOneTimeMt: number;
  description: string;
  benefits: string[];
  enabled: boolean;
}

export interface OndeDormirCustomLocationEntry {
  id: string;
  province: string;
  district: string;
  city: string;
  municipality: string;
  neighborhood: string;
  enabled: boolean;
}

export interface OndeDormirCatalogConfig {
  id: string;
  categories: OndeDormirCategoryConfig[];
  customLocations: OndeDormirCustomLocationEntry[];
  plans: Record<OndeDormirPlanTier, OndeDormirPlanDefinition>;
  presencialVerification: OndeDormirPresencialVerificationConfig;
  updatedAtMs: number;
}

export const DEFAULT_ONDE_DORMIR_CATALOG_CONFIG: OndeDormirCatalogConfig = {
  id: 'catalog',
  categories: DEFAULT_ONDE_DORMIR_CATEGORIES,
  customLocations: [],
  plans: {
    gratuito: {
      id: 'gratuito',
      name: 'Cadastro gratuito',
      priceMtPerMonth: 0,
      maxPhotos: 5,
      highlightWeight: 0,
      benefits: [
        'Presença no guia nacional Onde Dormir',
        'Até 5 fotografias do estabelecimento',
        'Contacto directo por telefone e WhatsApp',
        'Recepção de pedidos de informação',
      ],
      enabled: true,
    },
    destaque: {
      id: 'destaque',
      name: 'Plano Destaque',
      priceMtPerMonth: 1000,
      maxPhotos: 12,
      highlightWeight: 1,
      benefits: [
        'Selo visual de Estabelecimento em Destaque',
        'Prioridade nas listagens da província e distrito',
        'Até 12 fotografias de alta definição',
        'Destaque na secção Em Destaque da página inicial',
      ],
      enabled: true,
    },
    premium: {
      id: 'premium',
      name: 'Plano Premium',
      priceMtPerMonth: 2500,
      maxPhotos: 25,
      highlightWeight: 2,
      benefits: [
        'Máxima visibilidade nacional no módulo Onde Dormir',
        'Até 25 fotografias com galeria completa por secção',
        'Gestão ilimitada de tipos de quartos e tarifas promocionais',
        'Posição prioritária nos resultados e mapa',
      ],
      enabled: true,
    },
  },
  presencialVerification: {
    name: 'Verificação presencial',
    priceOneTimeMt: 2000,
    description:
      'Inspecção física do estabelecimento pela equipa MOZFÁCIL com atribuição do selo Verificado (independente de planos pagos).',
    benefits: [
      'Visita física para confirmar morada, fachada e quartos',
      'Validação presencial dos contactos oficiais',
      'Atribuição do selo Estabelecimento Verificado MOZFÁCIL',
    ],
    enabled: true,
  },
  updatedAtMs: 0,
};

export interface OndeDormirEstablishment {
  id: string;
  referenceCode: string;
  ownerId: string;
  ownerMfCode: string;
  ownerName: string;
  name: string;
  categoryId: string;
  categoryLabel: string;
  shortDescription: string;
  fullDescription: string;
  province: string;
  district: string;
  city: string;
  municipality: string;
  neighborhood: string;
  fullAddress: string;
  referencePoint: string;
  gps: OndeDormirGeoPoint | null;
  gpsVerificationStatus?: OndeDormirGpsVerificationStatus;
  gpsSource?: OndeDormirGpsSource;
  suggestedGps?: OndeDormirGeoPoint | null;
  phone: string;
  whatsapp: string;
  email: string;
  websiteOrSocial: string;
  amenities: string[];
  customAmenities: string[];
  rooms: OndeDormirRoomItem[];
  minPriceMt: number | null;
  hasPromo: boolean;
  photos: OndeDormirPhotoItem[];
  mainPhotoUrl: string;
  // Verification & Compliance (separate from commercial plan)
  phoneOtpVerified: boolean;
  docValidationStatus: OndeDormirDocValidationStatus;
  docRejectionReason?: string;
  presencialVerificationStatus: OndeDormirPresencialVerificationStatus;
  verifiedBadge: boolean;
  // Commercial Plan
  planTier: OndeDormirPlanTier;
  planPaymentStatus: OndeDormirPlanPaymentStatus;
  isFeatured: boolean;
  // Publication Lifecycle
  publicationStatus: OndeDormirPublicationStatus;
  statusNote?: string;
  // Real Engagement Telemetry (never invented)
  viewsCount: number;
  inquiriesCount: number;
  favoritesCount: number;
  reviewsCount: number;
  averageRating: number | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OndeDormirOwnerDocument {
  id: string;
  establishmentId: string;
  ownerId: string;
  ownerMfCode: string;
  documentType: 'alvara' | 'licenca_exercicio';
  documentNumber: string;
  issuingAuthority: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDataUrl: string;
  status: OndeDormirDocValidationStatus;
  adminNotes: string;
  rejectionReason: string;
  reviewedByUid?: string;
  submittedAtMs: number;
  updatedAtMs: number;
}

export interface OndeDormirFavoriteRecord {
  id: string;
  userId: string;
  establishmentId: string;
  createdAtMs: number;
}

export type OndeDormirInquiryStatus =
  | 'pendente'
  | 'respondido'
  | 'arquivado'
  | 'cancelado';

export interface OndeDormirInquiry {
  id: string;
  establishmentId: string;
  establishmentName: string;
  establishmentProvince: string;
  establishmentCity: string;
  establishmentPhotoUrl: string;
  ownerId: string;
  requesterId: string;
  requesterMfCode: string;
  requesterName: string;
  requesterPhone: string;
  roomId?: string;
  roomName?: string;
  preferredDateStart?: string;
  preferredDateEnd?: string;
  guestsCount: number;
  message: string;
  isNonBindingInfoRequest: true;
  status: OndeDormirInquiryStatus;
  ownerReply?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OndeDormirReview {
  id: string;
  establishmentId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerMfCode: string;
  rating: number;
  comment: string;
  moderationStatus: 'clean' | 'reported' | 'removed';
  createdAtMs: number;
}

export interface OndeDormirReport {
  id: string;
  establishmentId: string;
  establishmentName: string;
  reporterId: string;
  reporterName: string;
  reason:
    | 'informacao_incorrecta'
    | 'estabelecimento_suspeito'
    | 'fotos_inadequadas'
    | 'fora_do_escopo'
    | 'outro';
  details: string;
  status: 'aberto' | 'em_analise' | 'resolvido' | 'descartado';
  adminNotes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OndeDormirPlanRequest {
  id: string;
  establishmentId: string;
  establishmentName: string;
  ownerId: string;
  ownerName: string;
  requestKind: 'commercial_plan' | 'presencial_verification';
  requestedPlanTier?: OndeDormirPlanTier;
  amountMt: number;
  paymentMethod: 'mpesa' | 'emola' | 'transferencia_bancaria' | 'outro';
  paymentReference: string;
  paymentProofNote: string;
  status: 'pending_payment_review' | 'approved' | 'rejected';
  adminNotes: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface OndeDormirAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: 'owner' | 'visitor' | 'admin';
  action: string;
  targetType:
    | 'establishment'
    | 'owner_doc'
    | 'plan_request'
    | 'report'
    | 'config'
    | 'inquiry';
  targetId: string;
  summary: string;
  createdAtMs: number;
}

export interface OndeDormirFilterState {
  searchQuery: string;
  province: string;
  district: string;
  city: string;
  municipality: string;
  neighborhood: string;
  streetOrAvenue?: string;
  categoryIds: string[];
  minPriceMt: number | null;
  maxPriceMt: number | null;
  onlyPromo: boolean;
  amenities: string[];
  onlyVerified: boolean;
  nearMeOnly: boolean;
  maxDistanceKm: number | null;
  sortBy: OndeDormirSortOption;
}

export const INITIAL_ONDE_DORMIR_FILTERS: OndeDormirFilterState = {
  searchQuery: '',
  province: '',
  district: '',
  city: '',
  municipality: '',
  neighborhood: '',
  streetOrAvenue: '',
  categoryIds: [],
  minPriceMt: null,
  maxPriceMt: null,
  onlyPromo: false,
  amenities: [],
  onlyVerified: false,
  nearMeOnly: false,
  maxDistanceKm: null,
  sortBy: 'recentes',
};

export const ONDE_DORMIR_TAGLINE =
  'Hotéis, pensões, guest houses e clientes, todos na palma da mão.';

export const ONDE_DORMIR_NON_INTERMEDIATION_NOTICE =
  'O MOZFÁCIL liga directamente os clientes aos estabelecimentos de alojamento. Não processamos pagamentos online, venda directa de quartos nem confirmação automática de reservas.';
