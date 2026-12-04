export type PropertyPurpose = 'rent_house' | 'buy_house' | 'buy_land';

export type HousePropertyType =
  | 'casa'
  | 'vivenda'
  | 'apartamento'
  | 'flat'
  | 'moradia'
  | 'dependencia'
  | 'quarto'
  | 'condominio';

export type LandCategory =
  | 'terreno_urbano'
  | 'terreno_rural'
  | 'talhao_residencial'
  | 'talhao_comercial'
  | 'terreno_industrial'
  | 'terreno_agricola'
  | 'machamba'
  | 'lote_urbanizado';

export type HouseConservationState =
  | 'nova_construcao'
  | 'excelente'
  | 'bom_estado'
  | 'para_remodelar';

export type PropertyVerificationStatus =
  | 'pendente_analise'
  | 'em_analise'
  | 'verificado'
  | 'nao_verificado'
  | 'rejeitado'
  | 'suspenso';

export type PropertyAvailabilityStatus =
  | 'available'
  | 'reserved'
  | 'rented'
  | 'sold'
  | 'unavailable'
  | 'suspended';

export type PropertyPlanTier = 'gratuito' | 'basico' | 'premium' | 'patrocinado';

export type LandLegalDocDeclared =
  | 'duat_declarado'
  | 'licenca_construcao_declarada'
  | 'titulo_propriedade_declarado'
  | 'declaracao_bairro'
  | 'sem_documentacao_formal'
  | 'em_regularizacao';

export type PropertySortOption =
  | 'recentes'
  | 'menor_preco'
  | 'maior_preco'
  | 'maior_area'
  | 'menor_area'
  | 'perto_de_mim'
  | 'destaque';

export const IMOVEIS_LEGAL_DISCLAIMER =
  'A situação documental indicada foi declarada pelo anunciante e não constitui certificação jurídica, validação oficial nem registo predial. Recomenda-se verificação documental presencial junto das entidades competentes.';

export const PROPERTY_PURPOSE_LABELS: Record<PropertyPurpose, string> = {
  rent_house: 'Alugar Casa',
  buy_house: 'Comprar Casa',
  buy_land: 'Comprar Terreno',
};

export const PROPERTY_PURPOSE_BADGES: Record<PropertyPurpose, string> = {
  rent_house: 'CASA PARA ALUGAR',
  buy_house: 'CASA À VENDA',
  buy_land: 'TERRENO À VENDA',
};

export const HOUSE_TYPE_LABELS: Record<HousePropertyType, string> = {
  casa: 'Casa',
  vivenda: 'Vivenda',
  apartamento: 'Apartamento',
  flat: 'Flat',
  moradia: 'Moradia',
  dependencia: 'Dependência',
  quarto: 'Quarto / Anexo',
  condominio: 'Casa em Condomínio',
};

export const LAND_CATEGORY_LABELS: Record<LandCategory, string> = {
  terreno_urbano: 'Terreno Urbano',
  terreno_rural: 'Terreno Rural',
  talhao_residencial: 'Talhão Residencial',
  talhao_comercial: 'Talhão Comercial',
  terreno_industrial: 'Terreno Industrial',
  terreno_agricola: 'Terreno Agrícola',
  machamba: 'Machamba / Quinta',
  lote_urbanizado: 'Lote Urbanizado',
};

export const CONSERVATION_STATE_LABELS: Record<HouseConservationState, string> = {
  nova_construcao: 'Nova Construção',
  excelente: 'Excelente Estado',
  bom_estado: 'Bom Estado',
  para_remodelar: 'Para Remodelar / Obras',
};

export const LAND_DOC_DECLARED_LABELS: Record<LandLegalDocDeclared, string> = {
  duat_declarado: 'DUAT (Declarado)',
  licenca_construcao_declarada: 'Licença / Autorização Municipal (Declarada)',
  titulo_propriedade_declarado: 'Título de Propriedade (Declarado)',
  declaracao_bairro: 'Declaração do Bairro / Secretário (Declarada)',
  em_regularizacao: 'Processo em Regularização (Declarado)',
  sem_documentacao_formal: 'Sem Documentação Formal Declarada',
};

export const VERIFICATION_STATUS_LABELS: Record<PropertyVerificationStatus, string> = {
  pendente_analise: 'Pendente de Análise',
  em_analise: 'Em Análise',
  verificado: 'Anúncio Verificado',
  nao_verificado: 'Não Verificado',
  rejeitado: 'Rejeitado',
  suspenso: 'Suspenso',
};

export const AVAILABILITY_STATUS_LABELS: Record<PropertyAvailabilityStatus, string> = {
  available: 'Disponível',
  reserved: 'Reservado',
  rented: 'Alugado',
  sold: 'Vendido',
  unavailable: 'Indisponível',
  suspended: 'Suspenso',
};

export interface PropertyPhotoItem {
  id: string;
  url: string;
  caption?: string;
}

export interface PropertyGeoPoint {
  lat: number;
  lng: number;
}

export interface PropertyListing {
  id: string;
  referenceCode: string;
  ownerId: string;
  ownerName: string;
  ownerRole: 'proprietario' | 'agente' | 'agencia';
  purpose: PropertyPurpose;
  title: string;
  description: string;
  houseType?: HousePropertyType;
  landCategory?: LandCategory;
  province: string;
  district: string;
  municipality: string;
  neighborhood: string;
  locality: string;
  zone?: string;
  streetAddress?: string;
  hideExactAddress: boolean;
  gps?: PropertyGeoPoint | null;
  priceMzn: number | null;
  consultPrice: boolean;
  negotiable: boolean;
  depositMzn?: number | null;
  advanceMonths?: number | null;
  entryAmountMzn?: number | null;
  // Physical house attributes
  bedrooms?: number | null;
  bathrooms?: number | null;
  builtAreaM2?: number | null;
  landAreaM2?: number | null;
  floors?: number | null;
  conservationState?: HouseConservationState;
  furnished?: boolean | null;
  hasYard?: boolean;
  hasGarage?: boolean;
  hasParking?: boolean;
  hasPool?: boolean;
  hasSecurity?: boolean;
  hasPipedWater?: boolean;
  hasElectricity?: boolean;
  hasAirConditioning?: boolean;
  hasEquippedKitchen?: boolean;
  hasInternet?: boolean;
  petsAllowed?: boolean | null;
  hasRoadAccess?: boolean;
  // Physical land attributes (manual fields, never auto-computed from partial inputs)
  landDimensionsText?: string;
  landWidthM?: number | null;
  landLengthM?: number | null;
  isUrbanLand?: boolean | null;
  isFenced?: boolean | null;
  declaredDocumentStatus?: LandLegalDocDeclared;
  // Media
  photos: PropertyPhotoItem[];
  mainPhotoIndex: number;
  videoUrl?: string;
  // Direct contact channels (strictly only registered channels displayed)
  contactPhone?: string;
  contactWhatsapp?: string;
  contactEmail?: string;
  allowInquiryForm: boolean;
  // Plan, status & telemetry
  planTier: PropertyPlanTier;
  isFeatured: boolean;
  verificationStatus: PropertyVerificationStatus;
  status: PropertyAvailabilityStatus;
  viewsCount: number;
  inquiriesCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PropertyPrivateDocument {
  id: string;
  propertyId: string;
  ownerId: string;
  biNumberMasked?: string;
  biFrontDataUrl?: string;
  propertyDocNumber?: string;
  propertyDocDataUrl?: string;
  legitimacyDeclared: boolean;
  submittedAtMs: number;
}

export interface PropertyFavoriteRecord {
  id: string;
  userId: string;
  propertyId: string;
  createdAtMs: number;
}

export interface PropertyInquiry {
  id: string;
  propertyId: string;
  propertyRef: string;
  propertyTitle: string;
  propertyPurpose: PropertyPurpose;
  propertyPhotoUrl: string;
  propertyLocation: string;
  ownerId: string;
  ownerName: string;
  requesterId: string;
  requesterName: string;
  requesterPhone: string;
  message: string;
  status: 'pendente' | 'respondido' | 'arquivado';
  ownerReply?: string;
  repliedAtMs?: number;
  createdAtMs: number;
}

export interface PropertyReport {
  id: string;
  propertyId: string;
  propertyRef: string;
  propertyTitle: string;
  reporterId: string;
  reporterName: string;
  reason: 'preco_enganoso' | 'imovel_indisponivel' | 'localizacao_falsa' | 'suspeita_fraude' | 'outro';
  details: string;
  status: 'aberto' | 'em_revisao' | 'resolvido' | 'descartado';
  adminNotes?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PropertyPlanConfig {
  id: PropertyPlanTier;
  name: string;
  priceMzn: number;
  maxPhotos: number;
  allowVideo: boolean;
  featuredPriority: number;
  description: string;
  updatedAtMs?: number;
}

export const DEFAULT_PROPERTY_PLANS: Record<PropertyPlanTier, PropertyPlanConfig> = {
  gratuito: {
    id: 'gratuito',
    name: 'Gratuito',
    priceMzn: 0,
    maxPhotos: 4,
    allowVideo: false,
    featuredPriority: 0,
    description: 'Publicação padrão com até 4 fotografias.',
  },
  basico: {
    id: 'basico',
    name: 'Básico',
    priceMzn: 350,
    maxPhotos: 8,
    allowVideo: false,
    featuredPriority: 1,
    description: 'Maior visibilidade na pesquisa e até 8 fotografias.',
  },
  premium: {
    id: 'premium',
    name: 'Premium',
    priceMzn: 950,
    maxPhotos: 15,
    allowVideo: true,
    featuredPriority: 2,
    description: 'Destaque prioritário, até 15 fotografias e vídeo opcional.',
  },
  patrocinado: {
    id: 'patrocinado',
    name: 'Patrocinado',
    priceMzn: 1900,
    maxPhotos: 20,
    allowVideo: true,
    featuredPriority: 3,
    description: 'Máximo destaque na página inicial, até 20 fotos e vídeo.',
  },
};

export interface ImoveisFilterState {
  searchQuery: string;
  province: string;
  district: string;
  neighborhood: string;
  minPriceMzn: string;
  maxPriceMzn: string;
  minAreaM2: string;
  maxAreaM2: string;
  verifiedOnly: boolean;
  withPhotosOnly: boolean;
  recentOnly: boolean;
  nearMeOnly: boolean;
  sortBy: PropertySortOption;
  // House filters
  minBedrooms: string;
  minBathrooms: string;
  furnishedFilter: 'all' | 'yes' | 'no';
  floorsFilter: string;
  conservationFilter: '' | HouseConservationState;
  hasYard: boolean;
  hasGarage: boolean;
  hasParking: boolean;
  hasPool: boolean;
  hasSecurity: boolean;
  hasPipedWater: boolean;
  hasElectricity: boolean;
  hasAirConditioning: boolean;
  hasEquippedKitchen: boolean;
  hasInternet: boolean;
  petsAllowed: boolean;
  hasRoadAccess: boolean;
  // Land filters
  landUrbanFilter: 'all' | 'urban' | 'rural';
  landCategoryFilter: '' | LandCategory;
  landDocFilter: '' | LandLegalDocDeclared;
  fencedFilter: 'all' | 'yes' | 'no';
}

export const INITIAL_IMOVEIS_FILTERS: ImoveisFilterState = {
  searchQuery: '',
  province: '',
  district: '',
  neighborhood: '',
  minPriceMzn: '',
  maxPriceMzn: '',
  minAreaM2: '',
  maxAreaM2: '',
  verifiedOnly: false,
  withPhotosOnly: false,
  recentOnly: false,
  nearMeOnly: false,
  sortBy: 'recentes',
  minBedrooms: '',
  minBathrooms: '',
  furnishedFilter: 'all',
  floorsFilter: '',
  conservationFilter: '',
  hasYard: false,
  hasGarage: false,
  hasParking: false,
  hasPool: false,
  hasSecurity: false,
  hasPipedWater: false,
  hasElectricity: false,
  hasAirConditioning: false,
  hasEquippedKitchen: false,
  hasInternet: false,
  petsAllowed: false,
  hasRoadAccess: false,
  landUrbanFilter: 'all',
  landCategoryFilter: '',
  landDocFilter: '',
  fencedFilter: 'all',
};

export function generatePropertyReferenceCode(purpose: PropertyPurpose): string {
  const prefix =
    purpose === 'rent_house' ? 'MZ-AL' : purpose === 'buy_house' ? 'MZ-VC' : 'MZ-VT';
  const num = String(Math.floor(1000 + Math.random() * 9000));
  const suffix = Math.random().toString(36).slice(2, 4).toUpperCase();
  return `${prefix}-${num}${suffix}`;
}

export function formatMznNumber(amount: number): string {
  return `${Math.round(amount).toLocaleString('pt-MZ').replace(/,/g, ' ')} MT`;
}

export function formatPropertyPriceMzn(listing: Pick<PropertyListing, 'priceMzn' | 'consultPrice' | 'purpose'>): string {
  if (listing.consultPrice || listing.priceMzn === null || listing.priceMzn <= 0) {
    return 'CONSULTAR PREÇO';
  }
  const formatted = formatMznNumber(listing.priceMzn);
  return listing.purpose === 'rent_house' ? `${formatted}/mês` : formatted;
}

/**
 * Only calculates price per m² when BOTH valid numeric price (> 0) and valid numeric area (> 0) exist
 * and the listing is not marked as "CONSULTAR PREÇO". Never infers from incomplete data.
 */
export function computeValidPricePerM2(
  priceMzn: number | null | undefined,
  areaM2: number | null | undefined,
  consultPrice: boolean
): number | null {
  if (consultPrice) return null;
  if (
    typeof priceMzn !== 'number' ||
    !Number.isFinite(priceMzn) ||
    priceMzn <= 0
  ) {
    return null;
  }
  if (typeof areaM2 !== 'number' || !Number.isFinite(areaM2) || areaM2 <= 0) {
    return null;
  }
  return Math.round(priceMzn / areaM2);
}

export function getPrimaryPropertyAreaM2(listing: PropertyListing): number | null {
  if (listing.purpose === 'buy_land') {
    return typeof listing.landAreaM2 === 'number' && listing.landAreaM2 > 0
      ? listing.landAreaM2
      : null;
  }
  if (typeof listing.builtAreaM2 === 'number' && listing.builtAreaM2 > 0) {
    return listing.builtAreaM2;
  }
  if (typeof listing.landAreaM2 === 'number' && listing.landAreaM2 > 0) {
    return listing.landAreaM2;
  }
  return null;
}

export function getMainPhotoUrl(listing: PropertyListing): string {
  if (!listing.photos || listing.photos.length === 0) return '';
  const idx =
    listing.mainPhotoIndex >= 0 && listing.mainPhotoIndex < listing.photos.length
      ? listing.mainPhotoIndex
      : 0;
  return listing.photos[idx]?.url || listing.photos[0]?.url || '';
}

export function buildPropertyWhatsAppUrl(listing: PropertyListing): string | null {
  const raw = (listing.contactWhatsapp || listing.contactPhone || '').replace(/\D/g, '');
  if (!raw || raw.length < 9) return null;
  const e164Digits = raw.startsWith('258') ? raw : `258${raw.slice(-9)}`;
  const purposeLabel = PROPERTY_PURPOSE_BADGES[listing.purpose];
  const priceLabel = formatPropertyPriceMzn(listing);
  const msg = `Olá! Vi o imóvel no MOZFÁCIL IMÓVEIS (${listing.referenceCode}): "${listing.title}" (${purposeLabel}) em ${listing.neighborhood}, ${listing.district} — ${priceLabel}. Gostaria de obter mais informações.`;
  return `https://wa.me/${e164Digits}?text=${encodeURIComponent(msg)}`;
}

export function calculateDistanceKm(
  a: PropertyGeoPoint | null | undefined,
  b: PropertyGeoPoint | null | undefined
): number | null {
  if (!a || !b) return null;
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const c =
    sinDLat * sinDLat +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      sinDLng *
      sinDLng;
  const d = 2 * R * Math.atan2(Math.sqrt(c), Math.sqrt(1 - c));
  return Number.isFinite(d) ? Math.round(d * 10) / 10 : null;
}

export function filterAndSortProperties(
  listings: PropertyListing[],
  selectedPurpose: PropertyPurpose | 'all',
  filters: ImoveisFilterState,
  userGps: PropertyGeoPoint | null,
  includeInactive = false
): PropertyListing[] {
  const nowMs = Date.now();
  const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
  const searchLower = filters.searchQuery.trim().toLowerCase();
  const minP = Number(filters.minPriceMzn) || 0;
  const maxP = Number(filters.maxPriceMzn) || 0;
  const minA = Number(filters.minAreaM2) || 0;
  const maxA = Number(filters.maxAreaM2) || 0;
  const minBeds = Number(filters.minBedrooms) || 0;
  const minBaths = Number(filters.minBathrooms) || 0;
  const reqFloors = Number(filters.floorsFilter) || 0;

  const filtered = listings.filter((item) => {
    if (!includeInactive) {
      if (item.status !== 'available' && item.status !== 'reserved') return false;
      if (item.verificationStatus === 'rejeitado' || item.verificationStatus === 'suspenso') {
        return false;
      }
    }

    if (selectedPurpose !== 'all' && item.purpose !== selectedPurpose) return false;

    if (searchLower) {
      const hay = [
        item.title,
        item.referenceCode,
        item.province,
        item.district,
        item.municipality,
        item.neighborhood,
        item.locality,
        item.zone,
        item.description,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }

    if (filters.province && item.province !== filters.province) return false;
    if (filters.district && item.district !== filters.district) return false;
    if (filters.neighborhood && item.neighborhood !== filters.neighborhood) return false;

    if (minP > 0 && (item.consultPrice || !item.priceMzn || item.priceMzn < minP)) {
      return false;
    }
    if (maxP > 0 && (item.consultPrice || !item.priceMzn || item.priceMzn > maxP)) {
      return false;
    }

    const area = getPrimaryPropertyAreaM2(item);
    if (minA > 0 && (!area || area < minA)) return false;
    if (maxA > 0 && (!area || area > maxA)) return false;

    if (filters.verifiedOnly && item.verificationStatus !== 'verificado') return false;
    if (filters.withPhotosOnly && (!item.photos || item.photos.length === 0)) return false;
    if (filters.recentOnly && nowMs - item.createdAtMs > THIRTY_DAYS_MS) return false;

    if (filters.nearMeOnly && userGps) {
      const dist = calculateDistanceKm(userGps, item.gps);
      if (dist === null || dist > 60) return false;
    }

    if (item.purpose === 'rent_house' || item.purpose === 'buy_house') {
      if (minBeds > 0 && (item.bedrooms || 0) < minBeds) return false;
      if (minBaths > 0 && (item.bathrooms || 0) < minBaths) return false;
      if (filters.furnishedFilter === 'yes' && item.furnished !== true) return false;
      if (filters.furnishedFilter === 'no' && item.furnished !== false) return false;
      if (filters.hasYard && !item.hasYard) return false;
      if (filters.hasGarage && !item.hasGarage) return false;
      if (filters.hasParking && !item.hasParking) return false;
      if (filters.hasSecurity && !item.hasSecurity) return false;
      if (filters.hasPipedWater && !item.hasPipedWater) return false;
      if (filters.hasElectricity && !item.hasElectricity) return false;

      if (item.purpose === 'rent_house') {
        if (filters.hasAirConditioning && !item.hasAirConditioning) return false;
        if (filters.hasEquippedKitchen && !item.hasEquippedKitchen) return false;
        if (filters.hasInternet && !item.hasInternet) return false;
        if (filters.petsAllowed && item.petsAllowed !== true) return false;
      }

      if (item.purpose === 'buy_house') {
        if (reqFloors > 0 && (item.floors || 0) < reqFloors) return false;
        if (
          filters.conservationFilter &&
          item.conservationState !== filters.conservationFilter
        ) {
          return false;
        }
        if (filters.hasPool && !item.hasPool) return false;
        if (filters.hasRoadAccess && !item.hasRoadAccess) return false;
      }
    }

    if (item.purpose === 'buy_land') {
      if (filters.landUrbanFilter === 'urban' && item.isUrbanLand !== true) return false;
      if (filters.landUrbanFilter === 'rural' && item.isUrbanLand !== false) return false;
      if (
        filters.landCategoryFilter &&
        item.landCategory !== filters.landCategoryFilter
      ) {
        return false;
      }
      if (
        filters.landDocFilter &&
        item.declaredDocumentStatus !== filters.landDocFilter
      ) {
        return false;
      }
      if (filters.fencedFilter === 'yes' && item.isFenced !== true) return false;
      if (filters.fencedFilter === 'no' && item.isFenced !== false) return false;
      if (filters.hasRoadAccess && !item.hasRoadAccess) return false;
      if (filters.hasPipedWater && !item.hasPipedWater) return false;
      if (filters.hasElectricity && !item.hasElectricity) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (filters.sortBy === 'menor_preco') {
      const pa = a.consultPrice || !a.priceMzn ? Number.MAX_SAFE_INTEGER : a.priceMzn;
      const pb = b.consultPrice || !b.priceMzn ? Number.MAX_SAFE_INTEGER : b.priceMzn;
      return pa - pb;
    }
    if (filters.sortBy === 'maior_preco') {
      const pa = a.consultPrice || !a.priceMzn ? -1 : a.priceMzn;
      const pb = b.consultPrice || !b.priceMzn ? -1 : b.priceMzn;
      return pb - pa;
    }
    if (filters.sortBy === 'maior_area') {
      return (getPrimaryPropertyAreaM2(b) || 0) - (getPrimaryPropertyAreaM2(a) || 0);
    }
    if (filters.sortBy === 'menor_area') {
      const aa = getPrimaryPropertyAreaM2(a) || Number.MAX_SAFE_INTEGER;
      const ab = getPrimaryPropertyAreaM2(b) || Number.MAX_SAFE_INTEGER;
      return aa - ab;
    }
    if (filters.sortBy === 'perto_de_mim' && userGps) {
      const da = calculateDistanceKm(userGps, a.gps) ?? Number.MAX_SAFE_INTEGER;
      const db = calculateDistanceKm(userGps, b.gps) ?? Number.MAX_SAFE_INTEGER;
      return da - db;
    }
    if (filters.sortBy === 'destaque') {
      const pa = DEFAULT_PROPERTY_PLANS[a.planTier]?.featuredPriority ?? 0;
      const pb = DEFAULT_PROPERTY_PLANS[b.planTier]?.featuredPriority ?? 0;
      if (pb !== pa) return pb - pa;
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    }
    return b.createdAtMs - a.createdAtMs;
  });

  return sorted;
}
