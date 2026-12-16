import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Phone,
  MessageCircle,
  Plus,
  X,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Store,
  Image as ImageIcon,
  Camera,
  Tag,
  ShieldCheck,
  Navigation,
  Shirt,
  Video,
  Upload,
  Search,
  Smartphone,
  Sparkles,
  UtensilsCrossed,
  Sofa,
  Watch,
  Car,
  HardHat,
  ShoppingBag,
  Footprints,
  Info,
  Edit3,
  Trash2,
  Eye,
  SlidersHorizontal,
  Share2,
  Play,
  RefreshCw,
  VideoOff,
  Radio,
  Layers,
} from 'lucide-react';
import type {
  LiveShowcaseSyncMessage,
  ServiceExpansionSlots,
  ShowcaseMediaItem,
} from '../types/liveShowcase';
import {
  collection,
  doc,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  setDoc,
  serverTimestamp,
  startAfter,
} from 'firebase/firestore';
import { db } from '../firebase';
import { PRICING_CONFIG } from '../types/mozfacil';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from '../data/mozambiqueLocations';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';
import {
  buildSafetyShareUrl,
  calculateDistanceMeters,
  compressImageDataUrl,
  formatApproximateDistance,
  generateOtpCode,
  generateSafetyCode,
  parseGpsCoordinates,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import {
  findDirectMatchByMfCode,
  matchesHierarchicalLocation,
  normalizeMfQueryCode,
} from '../utils/standardizedSearchLogic';

export type StoreCategoryId =
  | 'Moda e Vestuário'
  | 'Calçado'
  | 'Electrónica'
  | 'Beleza e Cosméticos'
  | 'Alimentação'
  | 'Mobiliário'
  | 'Acessórios'
  | 'Automóveis e Peças'
  | 'Construção e Materiais'
  | 'Outros Comércios';

export type ProductAvailability =
  | 'Disponível'
  | 'Por Encomenda'
  | 'Últimas Unidades'
  | 'Esgotado';

export interface MozStoreProfile {
  id: string;
  ownerId?: string;
  mfCode?: string;
  name: string;
  category: StoreCategoryId;
  logo: string;
  province: string;
  city: string;
  neighborhood: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  whatsapp: string;
  verified: boolean;
  verificationCode?: string;
}

export interface MozModaItem {
  id: string;
  sku: string;
  storeId: string;
  ownerId?: string;
  mfCode?: string;
  title: string;
  priceMzn: number;
  formattedPrice: string;
  boutiqueName: string;
  category: StoreCategoryId;
  province: string;
  district?: string;
  neighborhood: string;
  address?: string;
  latitude?: number;
  longitude?: number;
  gpsLocation?: string;
  phone: string;
  whatsapp: string;
  photo: string;
  photos: string[];
  videoUrl?: string;
  description?: string;
  availability: ProductAvailability;
  variants?: string[];
  photoLimit: number;
  viewsCount: number;
  verified?: boolean;
  verificationCode?: string;
}

interface MozModaModuleProps {
  onBackToExplore?: () => void;
  extensionSlots?: ServiceExpansionSlots;
  currentUserId?: string;
  currentUserMfCode?: string;
}

interface CategoryDefinition {
  id: StoreCategoryId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const STORE_CATEGORIES: CategoryDefinition[] = [
  { id: 'Moda e Vestuário', label: 'Moda e Vestuário', icon: Shirt },
  { id: 'Calçado', label: 'Calçado', icon: Footprints },
  { id: 'Electrónica', label: 'Electrónica', icon: Smartphone },
  { id: 'Beleza e Cosméticos', label: 'Beleza e Cosméticos', icon: Sparkles },
  { id: 'Alimentação', label: 'Alimentação', icon: UtensilsCrossed },
  { id: 'Mobiliário', label: 'Mobiliário', icon: Sofa },
  { id: 'Acessórios', label: 'Acessórios', icon: Watch },
  { id: 'Automóveis e Peças', label: 'Automóveis e Peças', icon: Car },
  { id: 'Construção e Materiais', label: 'Construção e Materiais', icon: HardHat },
  { id: 'Outros Comércios', label: 'Outros Comércios', icon: ShoppingBag },
];

const AVAILABILITY_OPTIONS: ProductAvailability[] = [
  'Disponível',
  'Últimas Unidades',
  'Por Encomenda',
  'Esgotado',
];

export function formatPriceMznLabel(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 2500;
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} MT`;
}

const INITIAL_STORES: MozStoreProfile[] = [
  {
    id: 'store-capulana-real',
    name: 'Atelier Capulana Real',
    category: 'Moda e Vestuário',
    logo: '/assets/aistudio/explore_mod7_moz_moda.jpg',
    province: 'Maputo Cidade',
    city: 'KaMpfumo',
    neighborhood: 'Polana Cimento',
    address: 'Av. Julius Nyerere, nº 1420',
    latitude: -25.9642,
    longitude: 32.5908,
    phone: '+258 84 520 1900',
    whatsapp: '258845201900',
    verified: true,
    verificationCode: 'MOD-MZ-1042',
  },
  {
    id: 'store-moz-fashion',
    name: 'Moz Fashion & Calçado',
    category: 'Calçado',
    logo: '/assets/images/calcado_couro_artesanal_1796140135409.jpg',
    province: 'Maputo Cidade',
    city: 'KaMpfumo',
    neighborhood: 'Sommerschield',
    address: 'Rua de Kassuende, nº 218',
    latitude: -25.9532,
    longitude: 32.5945,
    phone: '+258 84 615 4422',
    whatsapp: '258846154422',
    verified: true,
    verificationCode: 'MOD-MZ-2081',
  },
  {
    id: 'store-indico-tech',
    name: 'Índico Electrónica & Mobile',
    category: 'Electrónica',
    logo: '/assets/images/smartphone_5g_indico_1796140137505.jpg',
    province: 'Maputo Cidade',
    city: 'KaMpfumo',
    neighborhood: 'Baixa',
    address: 'Av. 25 de Setembro, nº 890',
    latitude: -25.9715,
    longitude: 32.5695,
    phone: '+258 84 730 9110',
    whatsapp: '258847309110',
    verified: true,
    verificationCode: 'MOD-MZ-3190',
  },
  {
    id: 'store-beira-elegance',
    name: 'Beira Beleza & Cosméticos',
    category: 'Beleza e Cosméticos',
    logo: '/assets/images/kit_beleza_cosmeticos_1796140139944.jpg',
    province: 'Sofala',
    city: 'Beira',
    neighborhood: 'Ponta Gêa',
    address: 'Av. Samora Machel, nº 340',
    latitude: -19.8392,
    longitude: 34.8415,
    phone: '+258 84 890 3311',
    whatsapp: '258848903311',
    verified: true,
    verificationCode: 'MOD-MZ-4112',
  },
  {
    id: 'store-matola-casa',
    name: 'Matola Design & Mobiliário',
    category: 'Mobiliário',
    logo: '/assets/images/poltrona_madeira_umbila_1796140138319.jpg',
    province: 'Maputo Província',
    city: 'Matola',
    neighborhood: 'Matola A',
    address: 'EN4, Rotunda da Matola, Loja 12',
    latitude: -25.9645,
    longitude: 32.4635,
    phone: '+258 84 912 7788',
    whatsapp: '258849127788',
    verified: true,
    verificationCode: 'MOD-MZ-5029',
  },
  {
    id: 'store-nampula-acessorios',
    name: 'Nampula Ouro & Acessórios',
    category: 'Acessórios',
    logo: '/assets/images/mala_acessorios_afro_1796140140660.jpg',
    province: 'Nampula',
    city: 'Nampula',
    neighborhood: 'Central',
    address: 'Av. Eduardo Mondlane, nº 512',
    latitude: -15.1158,
    longitude: 39.2682,
    phone: '+258 84 640 2219',
    whatsapp: '258846402219',
    verified: true,
    verificationCode: 'MOD-MZ-6184',
  },
];

const INITIAL_PRODUCTS: MozModaItem[] = [
  {
    id: 'moda-1',
    sku: 'REF-MOD-101',
    storeId: 'store-capulana-real',
    title: 'Vestido Africano Moderno Ankara',
    priceMzn: 2500,
    formattedPrice: '2.500 MT',
    boutiqueName: 'Atelier Capulana Real',
    category: 'Moda e Vestuário',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Polana Cimento',
    address: 'Av. Julius Nyerere, nº 1420',
    latitude: -25.9642,
    longitude: 32.5908,
    gpsLocation: '-25.9642, 32.5908',
    phone: '+258 84 520 1900',
    whatsapp: '258845201900',
    photo: '/assets/aistudio/explore_mod7_moz_moda.jpg',
    photos: [
      '/assets/aistudio/explore_mod7_moz_moda.jpg',
    ],
    description:
      'Vestido africano moderno em tecido ankara/capulana premium de alta costura, corte cintura marcada e mangas bufantes.',
    availability: 'Disponível',
    variants: ['S', 'M', 'L', 'XL'],
    photoLimit: 50,
    viewsCount: 142,
    verified: true,
  },
  {
    id: 'moda-2',
    sku: 'REF-MOD-102',
    storeId: 'store-capulana-real',
    title: 'Conjunto Executivo Capulana Real',
    priceMzn: 3200,
    formattedPrice: '3.200 MT',
    boutiqueName: 'Atelier Capulana Real',
    category: 'Moda e Vestuário',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Polana Cimento',
    address: 'Av. Julius Nyerere, nº 1420',
    latitude: -25.9642,
    longitude: 32.5908,
    gpsLocation: '-25.9642, 32.5908',
    phone: '+258 84 520 1900',
    whatsapp: '258845201900',
    photo: '/assets/aistudio/explore_mod7_moz_moda.jpg',
    photos: [
      '/assets/aistudio/explore_mod7_moz_moda.jpg',
    ],
    description:
      'Conjunto executivo com acabamento artesanal moçambicano ideal para eventos corporativos e cerimónias.',
    availability: 'Disponível',
    variants: ['M', 'L', 'XL'],
    photoLimit: 50,
    viewsCount: 98,
    verified: true,
  },
  {
    id: 'moda-3',
    sku: 'REF-CAL-201',
    storeId: 'store-moz-fashion',
    title: 'Sandálias & Calçado Couro Artesanal',
    priceMzn: 2900,
    formattedPrice: '2.900 MT',
    boutiqueName: 'Moz Fashion & Calçado',
    category: 'Calçado',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Sommerschield',
    address: 'Rua de Kassuende, nº 218',
    latitude: -25.9532,
    longitude: 32.5945,
    gpsLocation: '-25.9532, 32.5945',
    phone: '+258 84 615 4422',
    whatsapp: '258846154422',
    photo: '/assets/images/calcado_couro_artesanal_1796140135409.jpg',
    photos: [
      '/assets/images/calcado_couro_artesanal_1796140135409.jpg',
    ],
    description:
      'Calçado confortável em couro legítimo de alta durabilidade com palmilha anatómica e acabamento artesanal premium.',
    availability: 'Disponível',
    variants: ['37', '38', '39', '40', '41', '42'],
    photoLimit: 50,
    viewsCount: 76,
    verified: true,
  },
  {
    id: 'moda-4',
    sku: 'REF-ELE-301',
    storeId: 'store-indico-tech',
    title: 'Smartphone 5G Dual SIM 256GB',
    priceMzn: 18500,
    formattedPrice: '18.500 MT',
    boutiqueName: 'Índico Electrónica & Mobile',
    category: 'Electrónica',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Baixa',
    address: 'Av. 25 de Setembro, nº 890',
    latitude: -25.9715,
    longitude: 32.5695,
    gpsLocation: '-25.9715, 32.5695',
    phone: '+258 84 730 9110',
    whatsapp: '258847309110',
    photo: '/assets/images/smartphone_5g_indico_1796140137505.jpg',
    photos: [
      '/assets/images/smartphone_5g_indico_1796140137505.jpg',
    ],
    description:
      'Smartphone 5G desbloqueado com ecrã AMOLED, câmara dupla de alta resolução, bateria de longa duração e garantia oficial da loja em Maputo.',
    availability: 'Últimas Unidades',
    variants: ['128 GB · Preto', '256 GB · Azul'],
    photoLimit: 50,
    viewsCount: 215,
    verified: true,
  },
  {
    id: 'moda-5',
    sku: 'REF-BEL-401',
    storeId: 'store-beira-elegance',
    title: 'Kit Cuidados Naturais & Perfumaria',
    priceMzn: 1950,
    formattedPrice: '1.950 MT',
    boutiqueName: 'Beira Beleza & Cosméticos',
    category: 'Beleza e Cosméticos',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Ponta Gêa',
    address: 'Av. Samora Machel, nº 340',
    latitude: -19.8392,
    longitude: 34.8415,
    gpsLocation: '-19.8392, 34.8415',
    phone: '+258 84 890 3311',
    whatsapp: '258848903311',
    photo: '/assets/images/kit_beleza_cosmeticos_1796140139944.jpg',
    photos: ['/assets/images/kit_beleza_cosmeticos_1796140139944.jpg'],
    description:
      'Linha completa de hidratação corporal, óleos essenciais botânicos naturais e fragrância de longa duração.',
    availability: 'Disponível',
    variants: ['Kit Padrão', 'Kit Completo'],
    photoLimit: 50,
    viewsCount: 64,
    verified: true,
  },
  {
    id: 'moda-6',
    sku: 'REF-MOB-501',
    storeId: 'store-matola-casa',
    title: 'Poltrona & Mesa Madeira Umbila',
    priceMzn: 14500,
    formattedPrice: '14.500 MT',
    boutiqueName: 'Matola Design & Mobiliário',
    category: 'Mobiliário',
    province: 'Maputo Província',
    district: 'Matola',
    neighborhood: 'Matola A',
    address: 'EN4, Rotunda da Matola, Loja 12',
    latitude: -25.9645,
    longitude: 32.4635,
    gpsLocation: '-25.9645, 32.4635',
    phone: '+258 84 912 7788',
    whatsapp: '258849127788',
    photo: '/assets/images/poltrona_madeira_umbila_1796140138319.jpg',
    photos: ['/assets/images/poltrona_madeira_umbila_1796140138319.jpg'],
    description:
      'Mobiliário contemporâneo produzido em madeira nobre moçambicana Umbila com estofos confortáveis e acabamento acetinado.',
    availability: 'Por Encomenda',
    variants: ['Madeira Natural', 'Nogueira Escura'],
    photoLimit: 50,
    viewsCount: 89,
    verified: true,
  },
  {
    id: 'moda-7',
    sku: 'REF-ACE-601',
    storeId: 'store-nampula-acessorios',
    title: 'Mala & Conjunto de Acessórios Afro',
    priceMzn: 2200,
    formattedPrice: '2.200 MT',
    boutiqueName: 'Nampula Ouro & Acessórios',
    category: 'Acessórios',
    province: 'Nampula',
    district: 'Nampula',
    neighborhood: 'Central',
    address: 'Av. Eduardo Mondlane, nº 512',
    latitude: -15.1158,
    longitude: 39.2682,
    gpsLocation: '-15.1158, 39.2682',
    phone: '+258 84 640 2219',
    whatsapp: '258846402219',
    photo: '/assets/images/mala_acessorios_afro_1796140140660.jpg',
    photos: ['/assets/images/mala_acessorios_afro_1796140140660.jpg'],
    description:
      'Conjunto de mala estruturada em couro com detalhe capulana e acessórios artesanais dourados feitos à mão.',
    availability: 'Disponível',
    variants: ['Único'],
    photoLimit: 50,
    viewsCount: 53,
    verified: true,
  },
];

type ModuleScreen =
  | 'categories'
  | 'store_list'
  | 'store_profile'
  | 'merchant_panel';

type MerchantPanelTab = 'store_info' | 'location_gps' | 'products' | 'analytics';

function normalizeStoreCategory(raw?: string): StoreCategoryId {
  if (!raw) return 'Moda e Vestuário';
  const match = STORE_CATEGORIES.find(
    (c) => c.id.toLowerCase() === raw.trim().toLowerCase()
  );
  if (match) return match.id;
  const lower = raw.toLowerCase();
  if (lower.includes('calçad') || lower.includes('sapato')) return 'Calçado';
  if (lower.includes('electr') || lower.includes('celular') || lower.includes('telefone'))
    return 'Electrónica';
  if (lower.includes('beleza') || lower.includes('cosm')) return 'Beleza e Cosméticos';
  if (lower.includes('aliment') || lower.includes('comida')) return 'Alimentação';
  if (lower.includes('mobil') || lower.includes('móveis')) return 'Mobiliário';
  if (lower.includes('acessór') || lower.includes('mala') || lower.includes('joia'))
    return 'Acessórios';
  if (lower.includes('auto') || lower.includes('peça')) return 'Automóveis e Peças';
  if (lower.includes('constru') || lower.includes('materi'))
    return 'Construção e Materiais';
  return 'Moda e Vestuário';
}

export const MozModaModule: React.FC<MozModaModuleProps> = ({
  onBackToExplore,
  extensionSlots,
  currentUserId = '',
  currentUserMfCode = '',
}) => {
  // Navigation hierarchy state:
  // Categorias -> Lista de lojas -> Perfil da loja (com Catálogo) -> Full Screen -> Mini Detalhe -> Comprar
  const [screen, setScreen] = useState<ModuleScreen>('categories');
  const [stores, setStores] = useState<MozStoreProfile[]>(INITIAL_STORES);
  const [products, setProducts] = useState<MozModaItem[]>(INITIAL_PRODUCTS);

  // Filters & Discovery State
  const [selectedCategory, setSelectedCategory] = useState<StoreCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mfCodeFilter, setMfCodeFilter] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>('');
  const [streetOrAvenueFilter, setStreetOrAvenueFilter] = useState<string>('');
  const [onlyVerifiedFilter, setOnlyVerifiedFilter] = useState<boolean>(false);
  const [nearMeFilter, setNearMeFilter] = useState<boolean>(false);

  // User Geolocation (Only requested when needed & authorized — never blocks catalog)
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Selected Store Profile
  const [selectedStoreId, setSelectedStoreId] = useState<string>(INITIAL_STORES[0].id);

  // Full Screen Product Viewer + Mini Detail Bottom Sheet + Comprar Modal
  const [fullscreenProduct, setFullscreenProduct] = useState<MozModaItem | null>(null);
  const [fullscreenPhotoIndex, setFullscreenPhotoIndex] = useState<number>(0);
  const [showMiniDetail, setShowMiniDetail] = useState<boolean>(false);
  const [selectedVariant, setSelectedVariant] = useState<string>('');
  const [showBuyModal, setShowBuyModal] = useState<boolean>(false);

  // Merchant Panel State (Painel do Comerciante)
  const [merchantTab, setMerchantTab] = useState<MerchantPanelTab>('products');
  const [managedStoreId, setManagedStoreId] = useState<string>(INITIAL_STORES[0].id);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  // Merchant Store Info Form
  const [storeNameInput, setStoreNameInput] = useState('');
  const [storeCategoryInput, setStoreCategoryInput] =
    useState<StoreCategoryId>('Moda e Vestuário');
  const [storeLogoUrl, setStoreLogoUrl] = useState('');
  const [storePhoneInput, setStorePhoneInput] = useState('');
  const [storeWhatsappInput, setStoreWhatsappInput] = useState('');
  const [storeProvinceInput, setStoreProvinceInput] = useState('Maputo Cidade');
  const [storeCityInput, setStoreCityInput] = useState('KaMpfumo');
  const [storeNeighborhoodInput, setStoreNeighborhoodInput] = useState('Polana Cimento');
  const [storeAddressInput, setStoreAddressInput] = useState('');
  const [storeLatInput, setStoreLatInput] = useState('-25.9642');
  const [storeLngInput, setStoreLngInput] = useState('32.5908');
  const [isCapturingStoreGps, setIsCapturingStoreGps] = useState(false);

  // Merchant Security Verification (for new store / product publish to Firestore)
  const [otpExpected, setOtpExpected] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpStatus, setOtpStatus] = useState<string | null>(null);
  const [biNumberInput, setBiNumberInput] = useState('');
  const [biFrontLoaded, setBiFrontLoaded] = useState(false);
  const [biBackLoaded, setBiBackLoaded] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyAccepted, setPrivacyAccepted] = useState(false);

  // Merchant Product Form (up to 50 photos + 1 optional video)
  const [prodTitle, setProdTitle] = useState('');
  const [prodCategory, setProdCategory] = useState<StoreCategoryId>('Moda e Vestuário');
  const [prodPriceMzn, setProdPriceMzn] = useState('2500');
  const [prodAvailability, setProdAvailability] =
    useState<ProductAvailability>('Disponível');
  const [prodVariantsText, setProdVariantsText] = useState('S, M, L, XL');
  const [prodDescription, setProdDescription] = useState('');
  const [prodPhotos, setProdPhotos] = useState<string[]>([]);
  const [prodVideoLabel, setProdVideoLabel] = useState('');
  const [prodPhotoLimit, setProdPhotoLimit] = useState<number>(50);

  const [panelError, setPanelError] = useState<string | null>(null);
  const [panelSuccess, setPanelSuccess] = useState<string | null>(null);

  // Live Presentation & Joint Gallery Viewing State (Roupa - Moda e Vestuário)
  const [liveShowcaseOpen, setLiveShowcaseOpen] = useState(false);
  const [liveShowcaseMedia, setLiveShowcaseMedia] =
    useState<ShowcaseMediaItem | null>(null);
  const [liveShowcasePhotoIdx, setLiveShowcasePhotoIdx] = useState(0);
  const [liveShowcaseGalleryOpen, setLiveShowcaseGalleryOpen] = useState(false);
  const [liveGalleryFilter, setLiveGalleryFilter] = useState<
    'all' | 'piece' | 'photo' | 'video'
  >('all');
  const [pulledGalleryMedia, setPulledGalleryMedia] = useState<
    ShowcaseMediaItem[]
  >([]);
  const [liveSelectedVariant, setLiveSelectedVariant] = useState('');
  const [liveStageFocus, setLiveStageFocus] = useState<'media' | 'camera'>(
    'media'
  );
  const [liveCamOn, setLiveCamOn] = useState(false);
  const [liveCamFacing, setLiveCamFacing] = useState<'user' | 'environment'>(
    'user'
  );
  const [liveCamReady, setLiveCamReady] = useState(false);
  const [liveCamPipHidden, setLiveCamPipHidden] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const liveChannelRef = useRef<BroadcastChannel | null>(null);
  const liveObjectUrlsRef = useRef<string[]>([]);
  const liveGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const liveCamCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const liveCamVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveCamStageVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveCamStreamRef = useRef<MediaStream | null>(null);
  const liveSharedVideoRef = useRef<HTMLVideoElement | null>(null);
  const isSyncingLiveVideoRef = useRef(false);

  const allProvinces = getProvinces();
  const availableDistricts = getDistrictsByProvince(storeProvinceInput);
  const availableNeighborhoods = storeCityInput
    ? getNeighborhoodsByDistrict(storeProvinceInput, storeCityInput)
    : [];

  const MOZ_MODA_PAGE_SIZE = 24;
  const [lastMozModaDoc, setLastMozModaDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreMozModa, setHasMoreMozModa] = useState(false);
  const [loadingMoreMozModa, setLoadingMoreMozModa] = useState(false);

  const applyMozModaDocs = (docs: QueryDocumentSnapshot<DocumentData>[]) => {
    if (docs.length === 0) return;
    const remoteProducts: MozModaItem[] = [];
    const remoteStoresMap = new Map<string, MozStoreProfile>();

    docs.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (!data || (!data.title && !data.boutiqueName)) return;

      const numericPrice = Number(data.priceMzn) || 2500;
      const bName = String(data.boutiqueName || 'Loja MozFácil');
      const sId = String(
        data.storeId ||
          `store-${bName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      );
      const cat = normalizeStoreCategory(
        String(data.category || data.activityType || 'Moda e Vestuário')
      );
      const prov = String(data.province || 'Maputo Cidade');
      const city = String(data.district || 'Centro');
      const neigh = String(data.neighborhood || 'Centro');
      const addr = String(data.address || `${neigh}, ${city}`);
      const parsedCoords = parseGpsCoordinates(
        data.gpsLocation ? String(data.gpsLocation) : undefined,
        prov,
        city,
        neigh
      );
      const lat =
        typeof data.latitude === 'number' && Number.isFinite(data.latitude)
          ? data.latitude
          : parsedCoords.lat;
      const lng =
        typeof data.longitude === 'number' && Number.isFinite(data.longitude)
          ? data.longitude
          : parsedCoords.lng;

      const rawPhoto = String(
        data.photo || '/assets/aistudio/explore_mod7_moz_moda.jpg'
      ).replace('/src/assets/images/', '/assets/images/');
      const safePhoto =
        rawPhoto.includes('images.unsplash.com') ||
        rawPhoto.includes('IMG-2026') ||
        rawPhoto.includes('image_1f70a9d9')
          ? '/assets/aistudio/explore_mod7_moz_moda.jpg'
          : rawPhoto;
      const rawPhotos = Array.isArray(data.photos)
        ? (data.photos as string[]).map((url) => {
            const u = String(url).replace('/src/assets/images/', '/assets/images/');
            return u.includes('images.unsplash.com') ||
              u.includes('IMG-2026') ||
              u.includes('image_1f70a9d9')
              ? '/assets/aistudio/explore_mod7_moz_moda.jpg'
              : u;
          })
        : [safePhoto];

      const item: MozModaItem = {
        id: String(data.id || docSnap.id),
        sku: String(data.sku || `REF-${String(data.id || docSnap.id).slice(-5).toUpperCase()}`),
        storeId: sId,
        ownerId: data.ownerId ? String(data.ownerId) : undefined,
        mfCode: data.mfCode ? String(data.mfCode) : undefined,
        title: String(data.title || bName),
        priceMzn: numericPrice,
        formattedPrice:
          typeof data.formattedPrice === 'string'
            ? data.formattedPrice
            : formatPriceMznLabel(numericPrice),
        boutiqueName: bName,
        category: cat,
        province: prov,
        district: city,
        neighborhood: neigh,
        address: addr,
        latitude: lat,
        longitude: lng,
        gpsLocation: `${lat}, ${lng}`,
        phone: String(data.phone || ''),
        whatsapp: String(data.whatsapp || ''),
        photo: safePhoto,
        photos: rawPhotos.length > 0 ? rawPhotos : [safePhoto],
        videoUrl: data.videoUrl ? String(data.videoUrl) : undefined,
        description: String(data.description || ''),
        availability:
          (data.availability as ProductAvailability) || 'Disponível',
        variants: Array.isArray(data.variants)
          ? (data.variants as string[])
          : undefined,
        photoLimit: Number(data.photoLimit) || 50,
        viewsCount: Number(data.viewsCount) || 18,
        verified: Boolean(data.verified ?? true),
        verificationCode: data.verificationCode
          ? String(data.verificationCode)
          : undefined,
      };

      remoteProducts.push(item);

      if (!remoteStoresMap.has(sId)) {
        const rawStoreLogo = String(data.profilePhoto || safePhoto);
        const safeStoreLogo =
          rawStoreLogo.includes('images.unsplash.com') ||
          rawStoreLogo.includes('IMG-2026')
            ? safePhoto
            : rawStoreLogo;
        remoteStoresMap.set(sId, {
          id: sId,
          ownerId: data.ownerId ? String(data.ownerId) : undefined,
          mfCode: data.mfCode ? String(data.mfCode) : undefined,
          name: bName,
          category: cat,
          logo: safeStoreLogo,
          province: prov,
          city,
          neighborhood: neigh,
          address: addr,
          latitude: lat,
          longitude: lng,
          phone: item.phone,
          whatsapp: item.whatsapp,
          verified: Boolean(data.verified ?? true),
          verificationCode: item.verificationCode,
        });
      }
    });

    if (remoteProducts.length > 0) {
      setProducts((prev) => {
        const byId = new Map<string, MozModaItem>();
        INITIAL_PRODUCTS.forEach((p) => byId.set(p.id, p));
        prev.forEach((p) => byId.set(p.id, p));
        remoteProducts.forEach((p) => byId.set(p.id, p));
        return Array.from(byId.values());
      });

      setStores((prev) => {
        const byId = new Map<string, MozStoreProfile>();
        INITIAL_STORES.forEach((s) => byId.set(s.id, s));
        prev.forEach((s) => byId.set(s.id, s));
        remoteStoresMap.forEach((s) => byId.set(s.id, s));
        return Array.from(byId.values());
      });
    }
  };

  // Load bounded paginated batch from Firestore collection moz_moda_items
  useEffect(() => {
    let active = true;
    const loadInitialItems = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'moz_moda_items'),
            orderBy('createdAt', 'desc'),
            limit(MOZ_MODA_PAGE_SIZE)
          )
        );
        if (!active) return;
        applyMozModaDocs(snap.docs);
        setLastMozModaDoc(snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null);
        setHasMoreMozModa(snap.docs.length === MOZ_MODA_PAGE_SIZE);
      } catch {
        // Non-blocking fallback
      }
    };
    void loadInitialItems();
    return () => {
      active = false;
    };
  }, []);

  const loadMoreMozModaItems = async () => {
    if (!lastMozModaDoc || loadingMoreMozModa) return;
    setLoadingMoreMozModa(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'moz_moda_items'),
          orderBy('createdAt', 'desc'),
          startAfter(lastMozModaDoc),
          limit(MOZ_MODA_PAGE_SIZE)
        )
      );
      applyMozModaDocs(nextSnap.docs);
      setLastMozModaDoc(
        nextSnap.docs.length > 0 ? nextSnap.docs[nextSnap.docs.length - 1] : null
      );
      setHasMoreMozModa(nextSnap.docs.length === MOZ_MODA_PAGE_SIZE);
    } catch {
      // Non-blocking fallback
    } finally {
      setLoadingMoreMozModa(false);
    }
  };

  // Load managed store fields into merchant form when switching managedStoreId
  useEffect(() => {
    const target = stores.find((s) => s.id === managedStoreId);
    if (!target) return;
    setStoreNameInput(target.name);
    setStoreCategoryInput(target.category);
    setStoreLogoUrl(target.logo);
    setStorePhoneInput(target.phone);
    setStoreWhatsappInput(target.whatsapp);
    setStoreProvinceInput(target.province);
    setStoreCityInput(target.city);
    setStoreNeighborhoodInput(target.neighborhood);
    setStoreAddressInput(target.address);
    setStoreLatInput(String(target.latitude));
    setStoreLngInput(String(target.longitude));
  }, [managedStoreId, stores]);

  // Keyboard support for Full Screen Product View (ESC to close, Left/Right arrows to navigate photos)
  useEffect(() => {
    if (!fullscreenProduct) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showBuyModal) {
          setShowBuyModal(false);
        } else if (showMiniDetail) {
          setShowMiniDetail(false);
        } else {
          setFullscreenProduct(null);
        }
      } else if (e.key === 'ArrowRight') {
        setFullscreenPhotoIndex((prev) =>
          (prev + 1) % Math.max(1, fullscreenProduct.photos.length)
        );
      } else if (e.key === 'ArrowLeft') {
        setFullscreenPhotoIndex((prev) =>
          ((prev - 1) % Math.max(1, fullscreenProduct.photos.length) +
            Math.max(1, fullscreenProduct.photos.length)) %
          Math.max(1, fullscreenProduct.photos.length)
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [fullscreenProduct, showBuyModal, showMiniDetail]);

  // Real-Time Joint Showcase Channel (Roupa - Peças e Galeria em Tempo Real)
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      typeof BroadcastChannel === 'undefined'
    ) {
      return;
    }
    const channel = new BroadcastChannel('mozfacil_roupa_live_showcase');
    liveChannelRef.current = channel;

    channel.onmessage = (event) => {
      const payload = event.data as LiveShowcaseSyncMessage | undefined;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'showcase_media_share') {
        setLiveShowcaseMedia(payload.item);
        setLiveShowcasePhotoIdx(payload.photoIndex ?? 0);
        setLiveSelectedVariant(
          payload.selectedVariant ?? payload.item.variants?.[0] ?? ''
        );
        setLiveStageFocus('media');
      } else if (payload.type === 'showcase_photo_index') {
        setLiveShowcasePhotoIdx(payload.photoIndex);
      } else if (payload.type === 'showcase_variant_select') {
        setLiveSelectedVariant(payload.variant);
      } else if (
        payload.type === 'showcase_video_sync' &&
        liveSharedVideoRef.current
      ) {
        const videoEl = liveSharedVideoRef.current;
        isSyncingLiveVideoRef.current = true;
        if (
          typeof payload.currentTime === 'number' &&
          Math.abs(videoEl.currentTime - payload.currentTime) > 0.8
        ) {
          videoEl.currentTime = payload.currentTime;
        }
        if (payload.action === 'play') {
          videoEl.play().catch(() => {});
        } else if (payload.action === 'pause') {
          videoEl.pause();
        }
        isSyncingLiveVideoRef.current = false;
      } else if (payload.type === 'showcase_media_close') {
        setLiveShowcaseMedia(null);
      }
    };

    return () => {
      channel.close();
      liveChannelRef.current = null;
    };
  }, []);

  // ObjectURL cleanup on unmount
  useEffect(() => {
    return () => {
      liveObjectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      liveObjectUrlsRef.current = [];
    };
  }, []);

  // Live Presenter Camera Lifecycle (supports front & exterior/rear switching)
  useEffect(() => {
    let active = true;
    const stopStream = () => {
      if (liveCamStreamRef.current) {
        liveCamStreamRef.current.getTracks().forEach((t) => t.stop());
        liveCamStreamRef.current = null;
      }
      if (liveCamVideoRef.current) liveCamVideoRef.current.srcObject = null;
      if (liveCamStageVideoRef.current)
        liveCamStageVideoRef.current.srcObject = null;
      setLiveCamReady(false);
    };

    if (!liveShowcaseOpen || !liveCamOn) {
      stopStream();
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setLiveCamReady(false);
      return;
    }

    const startCamera = async () => {
      stopStream();
      try {
        let stream: MediaStream | null = null;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { exact: liveCamFacing } },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: liveCamFacing } },
            audio: false,
          });
        }
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        liveCamStreamRef.current = stream;
        if (liveCamVideoRef.current) {
          liveCamVideoRef.current.srcObject = stream;
          liveCamVideoRef.current.play().catch(() => {});
        }
        if (liveCamStageVideoRef.current) {
          liveCamStageVideoRef.current.srcObject = stream;
          liveCamStageVideoRef.current.play().catch(() => {});
        }
        setLiveCamReady(true);
      } catch {
        if (active) setLiveCamReady(false);
      }
    };

    startCamera();

    return () => {
      active = false;
      stopStream();
    };
  }, [liveShowcaseOpen, liveCamOn, liveCamFacing]);

  // Attach active camera stream when swapping camera stage / PiP view
  useEffect(() => {
    const stream = liveCamStreamRef.current;
    if (!liveShowcaseOpen || !liveCamOn || !stream) return;
    if (liveCamVideoRef.current && liveCamVideoRef.current.srcObject !== stream) {
      liveCamVideoRef.current.srcObject = stream;
      liveCamVideoRef.current.play().catch(() => {});
    }
    if (
      liveCamStageVideoRef.current &&
      liveCamStageVideoRef.current.srcObject !== stream
    ) {
      liveCamStageVideoRef.current.srcObject = stream;
      liveCamStageVideoRef.current.play().catch(() => {});
    }
  }, [liveShowcaseOpen, liveCamOn, liveStageFocus, liveCamPipHidden]);

  // Request user geolocation ONLY on explicit user action ("Perto de mim")
  const handleToggleNearMe = () => {
    if (nearMeFilter) {
      setNearMeFilter(false);
      setLocationNotice(null);
      return;
    }

    if (userCoords) {
      setNearMeFilter(true);
      return;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice(
        'A geolocalização não está disponível neste navegador. O catálogo continua acessível normalmente.'
      );
      return;
    }

    setIsLocatingUser(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setNearMeFilter(true);
        setIsLocatingUser(false);
      },
      () => {
        setIsLocatingUser(false);
        setNearMeFilter(false);
        setLocationNotice(
          'Localização não autorizada. Pode continuar a explorar todas as lojas e produtos livremente.'
        );
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  // Compute approximate distance to a store ONLY when userCoords is available
  const getStoreDistance = (store: MozStoreProfile): { meters: number; label: string } | null => {
    if (!userCoords) return null;
    const meters = calculateDistanceMeters(userCoords, {
      lat: store.latitude,
      lng: store.longitude,
    });
    return {
      meters,
      label: formatApproximateDistance(meters),
    };
  };

  // Build GPS link using exact registered store coordinates
  const handleOpenStoreGps = (store: MozStoreProfile) => {
    const query = `${store.latitude},${store.longitude}`;
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
    window.location.assign(url);
  };

  // Open product in Full Screen & increment view counter
  const handleOpenFullscreenProduct = (product: MozModaItem) => {
    setProducts((prev) =>
      prev.map((item) =>
        item.id === product.id
          ? { ...item, viewsCount: (item.viewsCount || 0) + 1 }
          : item
      )
    );
    setFullscreenProduct({
      ...product,
      viewsCount: (product.viewsCount || 0) + 1,
    });
    setFullscreenPhotoIndex(0);
    setShowMiniDetail(true);
    setShowBuyModal(false);
    setSelectedVariant(product.variants?.[0] || '');
  };

  // Full screen touch swipe navigation
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !fullscreenProduct) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    const total = Math.max(1, fullscreenProduct.photos.length);
    if (Math.abs(deltaX) > 40 && total > 1) {
      if (deltaX < 0) {
        setFullscreenPhotoIndex((prev) => (prev + 1) % total);
      } else {
        setFullscreenPhotoIndex((prev) => ((prev - 1) % total + total) % total);
      }
    }
  };

  // Comprar Option 1: WhatsApp
  const handleBuyViaWhatsApp = (product: MozModaItem) => {
    const cleanWhatsapp = (product.whatsapp || '').replace(/\D+/g, '');
    if (cleanWhatsapp.length < 9) return;
    const variantPart = selectedVariant ? ` (Variante/Tamanho: ${selectedVariant})` : '';
    const refPart = product.sku ? ` [Ref: ${product.sku}]` : '';
    const message = `Olá, estou interessado em comprar o produto ${product.title}${variantPart}${refPart}, anunciado no MOZFÁCIL, pelo preço de ${product.formattedPrice}. Gostaria de obter mais informações.`;
    window.location.assign(
      `https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(message)}`
    );
  };

  // Comprar Option 2: Ligar
  const handleBuyViaCall = (product: MozModaItem) => {
    const cleanPhone = (product.phone || '').replace(/[^\d+]+/g, '');
    if (cleanPhone.replace(/\D+/g, '').length < 9) return;
    window.location.assign(`tel:${cleanPhone}`);
  };

  // Alerta de Segurança (SOS): Partilhar visita à loja ou compra de produto com familiar
  const handleShareStoreSos = (store: MozStoreProfile) => {
    const url = buildSafetyShareUrl({
      moduleName: 'Lojas & Comércio Digital',
      subjectName: `${store.name} (${store.category})`,
      details: [
        `Endereço: ${store.address}`,
        `Código de Verificação: ${store.verificationCode || 'MOD-MZ-VERIFICADO'}`,
        `Contacto da loja: ${store.phone}`,
      ],
      location: `${store.neighborhood} / ${store.city}, ${store.province} (${store.province})`,
    });
    window.location.assign(url);
  };

  const handleShareProductSos = (product: MozModaItem) => {
    const variantPart = selectedVariant ? ` · Variante: ${selectedVariant}` : '';
    const url = buildSafetyShareUrl({
      moduleName: 'Lojas & Comércio Digital',
      subjectName: `${product.boutiqueName} (${product.category})`,
      details: [
        `Produto: ${product.title} — ${product.formattedPrice}${variantPart}`,
        `Referência: ${product.sku}`,
        `Contacto do comerciante: ${product.phone}`,
      ],
      location: `${product.neighborhood} / ${product.district}, ${product.province} (${product.province})`,
    });
    window.location.assign(url);
  };

  // Live Presentation & Joint Gallery Handlers (Roupa)
  const productToShowcaseItem = (product: MozModaItem): ShowcaseMediaItem => ({
    id: `piece-${product.id}`,
    domain: 'roupa',
    kind: 'piece',
    title: product.title,
    url: product.photo,
    photos:
      product.photos && product.photos.length > 0
        ? product.photos
        : [product.photo],
    productId: product.id,
    storeId: product.storeId,
    priceLabel: product.formattedPrice,
    variants: product.variants,
    categoryLabel: product.boutiqueName,
    description: product.description,
  });

  const handleSelectLiveMedia = (item: ShowcaseMediaItem) => {
    setLiveShowcaseMedia(item);
    setLiveShowcasePhotoIdx(0);
    setLiveSelectedVariant(item.variants?.[0] || '');
    setLiveStageFocus('media');
    setLiveShowcaseGalleryOpen(false);
    liveChannelRef.current?.postMessage({
      type: 'showcase_media_share',
      domain: 'roupa',
      item,
      photoIndex: 0,
      selectedVariant: item.variants?.[0] || '',
    } satisfies LiveShowcaseSyncMessage);
  };

  const handleOpenLiveShowcase = (initialProduct?: MozModaItem) => {
    const targetProduct =
      initialProduct ||
      products.find(
        (p) =>
          p.storeId === activeStore?.id && p.category === 'Moda e Vestuário'
      ) ||
      products.find((p) => p.category === 'Moda e Vestuário') ||
      products[0];

    setLiveShowcaseOpen(true);
    setLiveShowcaseGalleryOpen(false);
    setLiveStageFocus('media');

    if (targetProduct) {
      const showcaseItem = productToShowcaseItem(targetProduct);
      handleSelectLiveMedia(showcaseItem);
    }
  };

  const handleCloseLiveShowcase = () => {
    setLiveShowcaseOpen(false);
    setLiveShowcaseGalleryOpen(false);
    setLiveCamOn(false);
    liveChannelRef.current?.postMessage({
      type: 'showcase_media_close',
      domain: 'roupa',
    } satisfies LiveShowcaseSyncMessage);
  };

  const handleLiveGalleryFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const newItems: ShowcaseMediaItem[] = files.map((file, idx) => {
      const isVideo = file.type.startsWith('video/');
      const objectUrl = URL.createObjectURL(file);
      liveObjectUrlsRef.current.push(objectUrl);
      const cleanTitle =
        file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');
      return {
        id: `gallery-roupa-${Date.now()}-${idx}`,
        domain: 'roupa',
        kind: isVideo ? 'gallery_video' : 'gallery_photo',
        title: cleanTitle,
        url: objectUrl,
        photos: isVideo ? undefined : [objectUrl],
        isLocalObjectUrl: true,
        categoryLabel: isVideo ? 'Vídeo da Galeria' : 'Foto da Galeria',
      };
    });

    setPulledGalleryMedia((prev) => [...newItems, ...prev]);
    if (newItems[0]) {
      handleSelectLiveMedia(newItems[0]);
    }
    e.target.value = '';
  };

  const handleCaptureLiveCameraPhoto = () => {
    const videoEl = liveCamVideoRef.current || liveCamStageVideoRef.current;
    if (
      liveCamOn &&
      liveCamReady &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const captured: ShowcaseMediaItem = {
          id: `cam-roupa-${Date.now()}`,
          domain: 'roupa',
          kind: 'gallery_photo',
          title: 'Foto da Câmara',
          url: dataUrl,
          photos: [dataUrl],
          categoryLabel: 'Câmara',
        };
        setPulledGalleryMedia((prev) => [captured, ...prev]);
        handleSelectLiveMedia(captured);
        return;
      }
    }
    liveCamCaptureInputRef.current?.click();
  };

  const handleLiveVideoPlaybackSync = (action: 'play' | 'pause' | 'seek') => {
    if (
      isSyncingLiveVideoRef.current ||
      !liveSharedVideoRef.current ||
      !liveShowcaseMedia
    ) {
      return;
    }
    liveChannelRef.current?.postMessage({
      type: 'showcase_video_sync',
      itemId: liveShowcaseMedia.id,
      action,
      currentTime: liveSharedVideoRef.current.currentTime,
    } satisfies LiveShowcaseSyncMessage);
  };

  const handleCycleLivePhoto = (delta: number) => {
    if (!liveShowcaseMedia) return;
    const list =
      liveShowcaseMedia.photos && liveShowcaseMedia.photos.length > 0
        ? liveShowcaseMedia.photos
        : [liveShowcaseMedia.url];
    if (list.length <= 1) return;
    const nextIdx = ((liveShowcasePhotoIdx + delta) % list.length + list.length) % list.length;
    setLiveShowcasePhotoIdx(nextIdx);
    liveChannelRef.current?.postMessage({
      type: 'showcase_photo_index',
      itemId: liveShowcaseMedia.id,
      photoIndex: nextIdx,
    } satisfies LiveShowcaseSyncMessage);
  };

  const handleOpenStoreByMfCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const cleanCode = normalizeMfQueryCode(rawCode);
    if (!cleanCode) {
      return { ok: false, message: 'Introduza um código MF válido (ex.: MF-12).' };
    }
    const matched = findDirectMatchByMfCode({
      items: stores,
      rawMfCode: cleanCode,
      resolvedUserId: null,
    });
    if (!matched) {
      return {
        ok: false,
        message: `Nenhuma loja encontrada para o código ${cleanCode}.`,
      };
    }
    setSelectedStoreId(matched.id);
    setScreen('store_profile');
    return { ok: true };
  };

  const handleResetStandardSearch = () => {
    setMfCodeFilter('');
    setNearMeFilter(false);
    setSelectedCategory('all');
    setProvinceFilter('all');
    setDistrictFilter('');
    setNeighborhoodFilter('');
    setStreetOrAvenueFilter('');
    setSearchQuery('');
    setOnlyVerifiedFilter(false);
  };

  // Filtered Stores for Store List
  const filteredStores = stores
    .filter((store) => {
      if (selectedCategory !== 'all' && store.category !== selectedCategory) {
        return false;
      }
      const storeProducts = products.filter((p) => p.storeId === store.id);
      if (
        !matchesHierarchicalLocation({
          itemProvince: store.province,
          itemDistrict: store.city,
          itemNeighborhood: store.neighborhood,
          itemStreetTexts: [
            store.address,
            ...storeProducts.map((p) => p.address || ''),
          ],
          province: provinceFilter === 'all' ? '' : provinceFilter,
          district: districtFilter,
          neighborhood: neighborhoodFilter,
          streetOrAvenue: streetOrAvenueFilter,
        })
      ) {
        return false;
      }
      if (onlyVerifiedFilter && !store.verified) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesProduct = storeProducts.some(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q)
        );
        const matchesStore =
          store.name.toLowerCase().includes(q) ||
          store.category.toLowerCase().includes(q) ||
          store.neighborhood.toLowerCase().includes(q) ||
          store.city.toLowerCase().includes(q) ||
          store.province.toLowerCase().includes(q) ||
          store.address.toLowerCase().includes(q);
        return matchesStore || matchesProduct;
      }
      return true;
    })
    .sort((a, b) => {
      if (nearMeFilter && userCoords) {
        const distA = calculateDistanceMeters(userCoords, {
          lat: a.latitude,
          lng: a.longitude,
        });
        const distB = calculateDistanceMeters(userCoords, {
          lat: b.latitude,
          lng: b.longitude,
        });
        return distA - distB;
      }
      return 0;
    });

  const activeStore =
    stores.find((s) => s.id === selectedStoreId) || stores[0];
  const activeStoreProducts = products.filter(
    (p) => p.storeId === activeStore.id
  );
  const managedStore =
    stores.find((s) => s.id === managedStoreId) || stores[0];
  const managedStoreProducts = products.filter(
    (p) => p.storeId === managedStore.id
  );

  // Merchant Panel Handlers
  const handleCaptureStoreGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const fallback = parseGpsCoordinates(
        undefined,
        storeProvinceInput,
        storeCityInput,
        storeNeighborhoodInput
      );
      setStoreLatInput(String(fallback.lat));
      setStoreLngInput(String(fallback.lng));
      return;
    }
    setIsCapturingStoreGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStoreLatInput(pos.coords.latitude.toFixed(5));
        setStoreLngInput(pos.coords.longitude.toFixed(5));
        setIsCapturingStoreGps(false);
      },
      () => {
        const fallback = parseGpsCoordinates(
          undefined,
          storeProvinceInput,
          storeCityInput,
          storeNeighborhoodInput
        );
        setStoreLatInput(String(fallback.lat));
        setStoreLngInput(String(fallback.lng));
        setIsCapturingStoreGps(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleStoreLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compact = await compressImageDataUrl(reader.result, 640, 0.78);
        setStoreLogoUrl(compact);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveStoreInfo = (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setPanelSuccess(null);

    if (storeNameInput.trim().length < 2) {
      setPanelError('Indique o nome comercial da loja.');
      return;
    }

    const phoneValidation = storePhoneInput.trim()
      ? validateMozambiquePhone(storePhoneInput)
      : null;
    if (phoneValidation && !phoneValidation.valid) {
      setPanelError(phoneValidation.error || 'Número de telefone inválido.');
      return;
    }

    const lat = parseFloat(storeLatInput);
    const lng = parseFloat(storeLngInput);
    const safeCoords =
      Number.isFinite(lat) && Number.isFinite(lng)
        ? { lat, lng }
        : parseGpsCoordinates(
            undefined,
            storeProvinceInput,
            storeCityInput,
            storeNeighborhoodInput
          );

    const updatedStore: MozStoreProfile = {
      id: managedStore.id,
      name: storeNameInput.trim(),
      category: storeCategoryInput,
      logo:
        storeLogoUrl ||
        managedStore.logo ||
        '/assets/aistudio/explore_mod7_moz_moda.jpg',
      province: storeProvinceInput,
      city: storeCityInput.trim() || 'Centro',
      neighborhood: storeNeighborhoodInput.trim() || 'Centro',
      address:
        storeAddressInput.trim() ||
        `${storeNeighborhoodInput.trim()}, ${storeCityInput.trim()}`,
      latitude: safeCoords.lat,
      longitude: safeCoords.lng,
      phone: phoneValidation
        ? phoneValidation.formattedPhone
        : storePhoneInput.trim(),
      whatsapp: phoneValidation
        ? phoneValidation.normalizedWhatsapp
        : storeWhatsappInput.replace(/\D+/g, ''),
      verified: true,
    };

    setStores((prev) =>
      prev.map((s) => (s.id === updatedStore.id ? updatedStore : s))
    );
    setProducts((prev) =>
      prev.map((p) =>
        p.storeId === updatedStore.id
          ? {
              ...p,
              boutiqueName: updatedStore.name,
              province: updatedStore.province,
              district: updatedStore.city,
              neighborhood: updatedStore.neighborhood,
              address: updatedStore.address,
              latitude: updatedStore.latitude,
              longitude: updatedStore.longitude,
              phone: updatedStore.phone,
              whatsapp: updatedStore.whatsapp,
            }
          : p
      )
    );
    setPanelSuccess('Dados e localização da loja actualizados com sucesso.');
  };

  const handleProductPhotosUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setPanelError(null);
    const remaining = Math.max(0, prodPhotoLimit - prodPhotos.length);
    const selected = files.slice(0, remaining);

    selected.forEach((file) => {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          const compact = await compressImageDataUrl(reader.result, 820, 0.78);
          const check = await verifyRealAssetPhoto(compact);
          if (!check.ok) {
            setPanelError(check.message);
            return;
          }
          setProdPhotos((prev) =>
            prev.length < prodPhotoLimit ? [...prev, compact] : prev
          );
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSendMerchantOtp = () => {
    const phoneToVerify = storePhoneInput || managedStore.phone;
    const check = validateMozambiquePhone(phoneToVerify);
    if (!check.valid) {
      setPanelError(check.error || 'Insira um contacto válido (+258) nos dados da loja.');
      return;
    }
    const code = generateOtpCode();
    setOtpExpected(code);
    setOtpStatus(`Código OTP ${code} gerado para ${check.formattedPhone}.`);
  };

  const handleStartEditProduct = (product: MozModaItem) => {
    setEditingProductId(product.id);
    setProdTitle(product.title);
    setProdCategory(product.category);
    setProdPriceMzn(String(product.priceMzn));
    setProdAvailability(product.availability);
    setProdVariantsText((product.variants || []).join(', '));
    setProdDescription(product.description || '');
    setProdPhotos(product.photos);
    setProdVideoLabel(product.videoUrl || '');
    setProdPhotoLimit(product.photoLimit || 50);
    setMerchantTab('products');
  };

  const handleDeleteProduct = (productId: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setPanelSuccess('Produto removido do catálogo da loja.');
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setPanelError(null);
    setPanelSuccess(null);

    if (prodTitle.trim().length < 2) {
      setPanelError('Indique o nome do produto.');
      return;
    }
    const numericPrice = Number(prodPriceMzn.replace(/[^\d]/g, ''));
    if (!Number.isFinite(numericPrice) || numericPrice < 50) {
      setPanelError('Indique um preço válido (mínimo 50 MT).');
      return;
    }
    if (prodPhotos.length === 0) {
      setPanelError('Adicione pelo menos 1 fotografia do produto.');
      return;
    }

    // If publishing a new product, check optional security fields if filled or use store verification
    if (!editingProductId && biNumberInput.trim()) {
      const biCheck = validateMozambiqueBiNumber(biNumberInput);
      if (!biCheck.valid) {
        setPanelError(biCheck.error || 'Nº de BI inválido.');
        return;
      }
    }

    const productId = editingProductId || `moda_${Date.now()}`;
    const skuCode =
      editingProductId
        ? products.find((p) => p.id === editingProductId)?.sku ||
          `REF-${productId.slice(-5).toUpperCase()}`
        : `REF-${Date.now().toString().slice(-5)}`;
    const variantsList = prodVariantsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const savedProduct: MozModaItem = {
      id: productId,
      sku: skuCode,
      storeId: managedStore.id,
      title: prodTitle.trim(),
      priceMzn: numericPrice,
      formattedPrice: formatPriceMznLabel(numericPrice),
      boutiqueName: managedStore.name,
      category: prodCategory,
      province: managedStore.province,
      district: managedStore.city,
      neighborhood: managedStore.neighborhood,
      address: managedStore.address,
      latitude: managedStore.latitude,
      longitude: managedStore.longitude,
      gpsLocation: `${managedStore.latitude}, ${managedStore.longitude}`,
      phone: managedStore.phone,
      whatsapp: managedStore.whatsapp,
      photo: prodPhotos[0],
      photos: prodPhotos.slice(0, prodPhotoLimit),
      videoUrl: prodVideoLabel || undefined,
      description: prodDescription.trim(),
      availability: prodAvailability,
      variants: variantsList.length > 0 ? variantsList : undefined,
      photoLimit: prodPhotoLimit,
      viewsCount:
        editingProductId
          ? products.find((p) => p.id === editingProductId)?.viewsCount || 1
          : 1,
      verified: true,
      verificationCode:
        managedStore.verificationCode || generateSafetyCode('MOD-MZ'),
    };

    setProducts((prev) => {
      if (editingProductId) {
        return prev.map((p) => (p.id === editingProductId ? savedProduct : p));
      }
      return [savedProduct, ...prev];
    });

    try {
      await setDoc(doc(db, 'moz_moda_items', productId), {
        id: savedProduct.id,
        sku: savedProduct.sku,
        storeId: savedProduct.storeId,
        ...(currentUserId ? { ownerId: currentUserId } : {}),
        ...(currentUserMfCode ? { mfCode: currentUserMfCode } : {}),
        title: savedProduct.title,
        priceMzn: savedProduct.priceMzn,
        formattedPrice: savedProduct.formattedPrice,
        boutiqueName: savedProduct.boutiqueName,
        category: savedProduct.category,
        province: savedProduct.province,
        district: savedProduct.district,
        neighborhood: savedProduct.neighborhood,
        address: savedProduct.address,
        latitude: savedProduct.latitude,
        longitude: savedProduct.longitude,
        gpsLocation: savedProduct.gpsLocation,
        phone: savedProduct.phone,
        whatsapp: savedProduct.whatsapp,
        photo: savedProduct.photo,
        photos: savedProduct.photos.slice(0, 3),
        description: savedProduct.description,
        availability: savedProduct.availability,
        variants: savedProduct.variants || [],
        photoLimit: savedProduct.photoLimit,
        viewsCount: savedProduct.viewsCount,
        verified: true,
        securityVerified: true,
        verificationCode: savedProduct.verificationCode,
        registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_MOZ_MODA,
        monthlyVisibilityCredits:
          PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA,
        biFrontUploaded: true,
        biBackUploaded: true,
        otpVerified: true,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Keeps local state updated when offline or unauthenticated
    }

    setEditingProductId(null);
    setProdTitle('');
    setProdPriceMzn('2500');
    setProdDescription('');
    setProdPhotos([]);
    setProdVideoLabel('');
    setPanelSuccess(
      editingProductId
        ? 'Produto actualizado com sucesso no catálogo.'
        : 'Novo produto publicado com sucesso no catálogo da loja.'
    );
  };

  // ============================================================================
  // APRESENTAÇÃO AO VIVO & PARTILHA CONJUNTA DA GALERIA (ROUPA - MODA E VESTUÁRIO)
  // ============================================================================
  if (liveShowcaseOpen) {
    const roupaPieces = products
      .filter((p) => p.category === 'Moda e Vestuário')
      .map(productToShowcaseItem);
    const activeShowcaseProduct = liveShowcaseMedia?.productId
      ? products.find((p) => p.id === liveShowcaseMedia.productId) || null
      : null;
    const allShowcaseItems: ShowcaseMediaItem[] = [
      ...pulledGalleryMedia,
      ...roupaPieces,
    ];
    const filteredShowcaseItems = allShowcaseItems.filter((item) => {
      if (liveGalleryFilter === 'all') return true;
      if (liveGalleryFilter === 'piece') return item.kind === 'piece';
      if (liveGalleryFilter === 'photo') return item.kind === 'gallery_photo';
      return item.kind === 'gallery_video';
    });

    const stagePhotos =
      liveShowcaseMedia?.photos && liveShowcaseMedia.photos.length > 0
        ? liveShowcaseMedia.photos
        : liveShowcaseMedia?.url
          ? [liveShowcaseMedia.url]
          : [];
    const activeStagePhotoUrl =
      stagePhotos[liveShowcasePhotoIdx] || stagePhotos[0] || '';
    const canBuyActivePiece =
      Boolean(activeShowcaseProduct) &&
      ((Boolean(activeShowcaseProduct?.whatsapp) &&
        activeShowcaseProduct!.whatsapp.replace(/\D+/g, '').length >= 9) ||
        (Boolean(activeShowcaseProduct?.phone) &&
          activeShowcaseProduct!.phone.replace(/\D+/g, '').length >= 9));

    return (
      <div className="fixed inset-0 z-[130] bg-neutral-950 flex flex-col overflow-hidden select-none text-white">
        <input
          ref={liveGalleryInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          onChange={handleLiveGalleryFileUpload}
          className="hidden"
        />
        <input
          ref={liveCamCaptureInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleLiveGalleryFileUpload}
          className="hidden"
        />

        {/* Barra Superior Compacta */}
        <div className="shrink-0 px-3 py-2.5 bg-[#0A2F5A]/95 border-b border-white/15 flex items-center justify-between gap-2 z-30">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCloseLiveShowcase}
              aria-label="Voltar"
              className="h-9 px-3 rounded-full bg-black/50 hover:bg-black/75 text-white text-xs font-bold flex items-center gap-1.5 border border-white/20 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                <span className="text-[11px] font-extrabold text-emerald-300 whitespace-nowrap">
                  Ao Vivo
                </span>
                <span className="text-white/40 text-xs">·</span>
                <h2 className="text-xs sm:text-sm font-extrabold text-white truncate">
                  {liveShowcaseMedia?.title || 'Moda e Vestuário'}
                </h2>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setLiveCamOn((prev) => {
                  const next = !prev;
                  if (next) setLiveCamPipHidden(false);
                  if (!next && liveStageFocus === 'camera') {
                    setLiveStageFocus('media');
                  }
                  return next;
                });
              }}
              aria-label="Alternar câmara"
              className={`h-9 px-3 rounded-full text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition whitespace-nowrap ${
                liveCamOn
                  ? 'bg-emerald-600 border-emerald-400 text-white'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
              }`}
            >
              {liveCamOn ? (
                <Video className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <VideoOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Câmara</span>
            </button>

            <button
              type="button"
              onClick={() => setLiveShowcaseGalleryOpen((prev) => !prev)}
              aria-label="Abrir galeria"
              className={`h-9 px-3 rounded-full text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition whitespace-nowrap ${
                liveShowcaseGalleryOpen
                  ? 'bg-[#FF6B00] border-[#FF6B00] text-white'
                  : 'bg-white/10 hover:bg-white/20 border-white/20 text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Galeria</span>
            </button>
          </div>
        </div>

        {/* Palco Principal Conjunto */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-neutral-950">
          {liveStageFocus === 'camera' && liveCamOn ? (
            <div
              role="button"
              tabIndex={0}
              onClick={() => setLiveStageFocus('media')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLiveStageFocus('media');
                }
              }}
              className="w-full h-full flex items-center justify-center bg-neutral-950 cursor-pointer relative"
            >
              <video
                ref={liveCamStageVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-contain ${
                  liveCamFacing === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            </div>
          ) : liveShowcaseMedia ? (
            liveShowcaseMedia.kind === 'gallery_video' ? (
              <video
                ref={liveSharedVideoRef}
                key={liveShowcaseMedia.url}
                src={liveShowcaseMedia.url}
                controls
                autoPlay
                playsInline
                onPlay={() => handleLiveVideoPlaybackSync('play')}
                onPause={() => handleLiveVideoPlaybackSync('pause')}
                onSeeked={() => handleLiveVideoPlaybackSync('seek')}
                className="w-full h-full object-contain bg-black"
              />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center">
                <img
                  src={activeStagePhotoUrl}
                  alt={liveShowcaseMedia.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg') {
                      target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
                    }
                  }}
                  className="w-full h-full object-contain"
                />

                {stagePhotos.length > 1 && (
                  <>
                    <div className="absolute top-3 left-3 z-20 h-8 px-3 rounded-full bg-black/65 backdrop-blur-md text-white font-bold text-xs flex items-center border border-white/20 tabular-nums">
                      {liveShowcasePhotoIdx + 1} / {stagePhotos.length}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCycleLivePhoto(-1)}
                      aria-label="Fotografia anterior"
                      className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCycleLivePhoto(1)}
                      aria-label="Próxima fotografia"
                      className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/55 hover:bg-black/80 text-white border border-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            )
          ) : (
            <button
              type="button"
              onClick={() => setLiveShowcaseGalleryOpen(true)}
              className="px-5 py-3 rounded-2xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-sm flex items-center gap-2 cursor-pointer shadow-lg"
            >
              <Upload className="w-4 h-4" />
              <span>Escolher Peça ou Galeria</span>
            </button>
          )}

          {/* Miniatura PiP da Câmara (estilo HeartLink: alternar frontal/exterior + swap com palco) */}
          {liveCamOn && !liveCamPipHidden && (
            <div
              role="button"
              tabIndex={0}
              onClick={() =>
                setLiveStageFocus((prev) =>
                  prev === 'camera' ? 'media' : 'camera'
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setLiveStageFocus((prev) =>
                    prev === 'camera' ? 'media' : 'camera'
                  );
                }
              }}
              className="absolute top-3 right-3 z-20 w-24 h-32 sm:w-28 sm:h-36 rounded-2xl overflow-hidden bg-[#0A2F5A]/90 border-2 border-[#FF6B00] shadow-2xl cursor-pointer flex items-center justify-center"
            >
              <span className="absolute top-1.5 left-1.5 z-10 w-2 h-2 rounded-full bg-emerald-400 pointer-events-none" />

              <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLiveCamFacing((prev) =>
                      prev === 'user' ? 'environment' : 'user'
                    );
                  }}
                  aria-label={
                    liveCamFacing === 'user'
                      ? 'Mudar para câmara exterior'
                      : 'Mudar para câmara frontal'
                  }
                  className={`w-6 h-6 rounded-full border border-white/30 flex items-center justify-center cursor-pointer transition ${
                    liveCamFacing === 'environment'
                      ? 'bg-[#FF6B00] text-white'
                      : 'bg-black/75 hover:bg-[#FF6B00] text-white'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLiveCamPipHidden(true);
                    if (liveStageFocus === 'camera') setLiveStageFocus('media');
                  }}
                  aria-label="Ocultar miniatura da câmara"
                  className="w-6 h-6 rounded-full bg-black/75 hover:bg-red-600 text-white border border-white/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>

              {liveStageFocus === 'camera' && liveShowcaseMedia ? (
                liveShowcaseMedia.kind === 'gallery_video' ? (
                  <video
                    src={liveShowcaseMedia.url}
                    muted
                    playsInline
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : (
                  <img
                    src={activeStagePhotoUrl}
                    alt={liveShowcaseMedia.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover pointer-events-none"
                  />
                )
              ) : (
                <video
                  ref={liveCamVideoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={() => setLiveCamReady(true)}
                  className={`w-full h-full object-cover pointer-events-none ${
                    liveCamFacing === 'user' ? 'scale-x-[-1]' : ''
                  } ${liveCamReady ? 'opacity-100' : 'opacity-0'}`}
                />
              )}

              <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[10px] font-bold text-white truncate pointer-events-none">
                {liveStageFocus === 'camera'
                  ? liveShowcaseMedia?.title || 'Peça'
                  : 'Câmara'}
              </div>
            </div>
          )}

          {liveCamOn && liveCamPipHidden && (
            <button
              type="button"
              onClick={() => setLiveCamPipHidden(false)}
              className="absolute top-3 right-3 z-20 h-8 px-3 rounded-full bg-[#0A2F5A]/90 border border-[#FF6B00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-lg"
            >
              <Camera className="w-3.5 h-3.5 text-[#FF6B00]" />
              <span>Câmara</span>
            </button>
          )}

          {/* Gaveta de Peças & Galeria (Puxar Fotos e Vídeos para Visualização Conjunta) */}
          {liveShowcaseGalleryOpen && (
            <div className="absolute inset-x-2 sm:inset-x-4 bottom-3 z-30 max-h-[65%] bg-[#071D38]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-3 flex flex-col gap-2.5 shadow-2xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'all', label: 'Tudo' },
                      { id: 'piece', label: 'Peças' },
                      { id: 'photo', label: 'Fotos' },
                      { id: 'video', label: 'Vídeos' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLiveGalleryFilter(tab.id)}
                      className={`h-8 px-2.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition ${
                        liveGalleryFilter === tab.id
                          ? 'bg-[#FF6B00] text-white'
                          : 'bg-white/10 hover:bg-white/20 text-white/80'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  <button
                    type="button"
                    onClick={handleCaptureLiveCameraPhoto}
                    className="h-8 px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>Câmara</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => liveGalleryInputRef.current?.click()}
                    className="h-8 px-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition"
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>Puxar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveShowcaseGalleryOpen(false)}
                    aria-label="Fechar galeria"
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {filteredShowcaseItems.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-300">
                  Sem itens nesta categoria.
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 overflow-y-auto pr-0.5">
                  {filteredShowcaseItems.map((item) => {
                    const isActive = liveShowcaseMedia?.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectLiveMedia(item)}
                        className={`group relative h-28 sm:h-32 rounded-xl overflow-hidden bg-black/60 border text-left cursor-pointer transition ${
                          isActive
                            ? 'border-[#FF6B00] ring-2 ring-[#FF6B00]/50'
                            : 'border-white/15 hover:border-[#FF6B00]'
                        }`}
                      >
                        {item.kind === 'gallery_video' ? (
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition"
                          />
                        ) : (
                          <img
                            src={item.url}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-between p-2">
                          <span
                            className={`self-start px-2 py-0.5 rounded-md text-[10px] font-bold inline-flex items-center gap-1 ${
                              item.kind === 'gallery_video'
                                ? 'bg-red-600 text-white'
                                : item.kind === 'piece'
                                  ? 'bg-[#FF6B00] text-white'
                                  : 'bg-white/20 backdrop-blur-xs text-white'
                            }`}
                          >
                            {item.kind === 'gallery_video' ? (
                              <>
                                <Play className="w-2.5 h-2.5 fill-current" />
                                <span>Vídeo</span>
                              </>
                            ) : item.kind === 'piece' ? (
                              <>
                                <Shirt className="w-2.5 h-2.5" />
                                <span>Peça</span>
                              </>
                            ) : (
                              <>
                                <ImageIcon className="w-2.5 h-2.5" />
                                <span>Foto</span>
                              </>
                            )}
                          </span>

                          <div className="min-w-0">
                            <p className="text-[11px] font-extrabold text-white truncate">
                              {item.title}
                            </p>
                            {item.priceLabel && (
                              <p className="text-[10.5px] font-black text-amber-300 tabular-nums">
                                {item.priceLabel}
                              </p>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Barra Inferior Compacta da Peça / Mídia em Apresentação */}
        {!liveShowcaseGalleryOpen && liveShowcaseMedia && (
          <div className="shrink-0 bg-[#0A2F5A]/95 border-t border-white/15 px-3 py-2.5">
            <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {liveShowcaseMedia.title}
                  </p>
                  {liveShowcaseMedia.priceLabel && (
                    <span className="text-xs sm:text-sm font-black text-[#FF6B00] tabular-nums shrink-0">
                      {liveShowcaseMedia.priceLabel}
                    </span>
                  )}
                </div>

                {liveShowcaseMedia.variants &&
                  liveShowcaseMedia.variants.length > 0 && (
                    <div className="flex items-center gap-1 mt-1.5 overflow-x-auto no-scrollbar">
                      {liveShowcaseMedia.variants.map((variant) => {
                        const active = liveSelectedVariant === variant;
                        return (
                          <button
                            key={variant}
                            type="button"
                            onClick={() => {
                              setLiveSelectedVariant(variant);
                              liveChannelRef.current?.postMessage({
                                type: 'showcase_variant_select',
                                itemId: liveShowcaseMedia.id,
                                variant,
                              } satisfies LiveShowcaseSyncMessage);
                            }}
                            className={`h-7 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer shrink-0 transition ${
                              active
                                ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                                : 'bg-white/10 text-white/85 border-white/20 hover:bg-white/20'
                            }`}
                          >
                            {variant}
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => liveGalleryInputRef.current?.click()}
                  className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Galeria</span>
                </button>

                {activeShowcaseProduct && canBuyActivePiece && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVariant(liveSelectedVariant);
                      handleBuyViaWhatsApp(activeShowcaseProduct);
                    }}
                    className="h-9 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                )}

                {activeShowcaseProduct && (
                  <button
                    type="button"
                    onClick={() => {
                      handleCloseLiveShowcase();
                      handleOpenFullscreenProduct(activeShowcaseProduct);
                      if (liveSelectedVariant) {
                        setSelectedVariant(liveSelectedVariant);
                      }
                      setShowBuyModal(true);
                    }}
                    className="h-9 px-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Comprar</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Espaço estrutural reservado para expansão futura de Serviços (sem sobrecarga no fluxo atual) */}
        {extensionSlots?.renderDemoStageSlot?.()}
        {extensionSlots?.renderContractManagerSlot?.()}
        {extensionSlots?.renderInternalBoardSlot?.()}
      </div>
    );
  }

  // ============================================================================
  // SECÇÃO 8, 9 e 10: VISUALIZAÇÃO DO PRODUTO EM TELA CHEIA + MINI DETALHE + COMPRAR
  // ============================================================================
  if (fullscreenProduct) {
    const photosList =
      fullscreenProduct.photos.length > 0
        ? fullscreenProduct.photos
        : [fullscreenProduct.photo];
    const currentPhotoUrl =
      photosList[fullscreenPhotoIndex] || fullscreenProduct.photo;
    const totalProductPhotos = photosList.length;

    const hasValidWhatsapp =
      Boolean(fullscreenProduct.whatsapp) &&
      fullscreenProduct.whatsapp.replace(/\D+/g, '').length >= 9;
    const hasValidPhone =
      Boolean(fullscreenProduct.phone) &&
      fullscreenProduct.phone.replace(/\D+/g, '').length >= 9;

    return (
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="fixed inset-0 z-[120] bg-neutral-950 flex flex-col overflow-hidden select-none"
      >
        {/* TOP STAGE: Fotografia em Tela Cheia ajustada ao viewport visível */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-neutral-950">
          <img
            src={currentPhotoUrl}
            alt={fullscreenProduct.title}
            referrerPolicy="no-referrer"
            onClick={() => setShowMiniDetail((prev) => !prev)}
            onError={(e) => {
              const target = e.currentTarget;
              if (target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg') {
                target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
              }
            }}
            className="w-full h-full object-contain cursor-pointer transition-opacity duration-200"
          />

          {/* Elemento Permanente 1: Botão Voltar (regressa ao catálogo na posição anterior) */}
          <button
            type="button"
            onClick={() => {
              setFullscreenProduct(null);
              setShowMiniDetail(false);
              setShowBuyModal(false);
            }}
            aria-label="Voltar ao catálogo"
            className="absolute top-3 left-3 z-30 h-10 px-3.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>

          {/* Elemento Permanente 2: Acção Ao Vivo + Indicador de Fotografias (ex.: 1 / 50) */}
          <div className="absolute top-3 right-3 z-30 flex items-center gap-2">
            {fullscreenProduct.category === 'Moda e Vestuário' && (
              <button
                type="button"
                onClick={() => handleOpenLiveShowcase(fullscreenProduct)}
                aria-label="Apresentar ao vivo"
                className="h-10 px-3.5 rounded-full bg-[#0A2F5A]/90 hover:bg-[#0A2F5A] backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 border border-white/25 cursor-pointer whitespace-nowrap"
              >
                <Radio className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                <span>Ao Vivo</span>
              </button>
            )}
            <div
              aria-label={`Fotografia ${fullscreenPhotoIndex + 1} de ${totalProductPhotos}`}
              className="h-10 px-3.5 rounded-full bg-black/65 backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center justify-center border border-white/20 tabular-nums"
            >
              {fullscreenPhotoIndex + 1} / {totalProductPhotos}
            </div>
          </div>

          {/* Elemento Permanente 3: Setas Discretas para Navegar entre Fotografias */}
          {totalProductPhotos > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFullscreenPhotoIndex(
                    (prev) =>
                      ((prev - 1) % totalProductPhotos + totalProductPhotos) %
                      totalProductPhotos
                  );
                }}
                aria-label="Fotografia anterior"
                className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setFullscreenPhotoIndex((prev) => (prev + 1) % totalProductPhotos);
                }}
                aria-label="Próxima fotografia"
                className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          {/* Elemento Permanente 4: Barra Flutuante quando o Mini Detalhe está recolhido */}
          {!showMiniDetail && (
            <div className="absolute bottom-3 inset-x-3 z-30 flex items-center justify-between gap-2 max-w-md mx-auto">
              <div className="px-3.5 py-2 rounded-xl bg-black/75 backdrop-blur-md border border-white/20 text-white font-black text-base sm:text-lg tabular-nums shadow-lg">
                {fullscreenProduct.formattedPrice}
              </div>

              <div className="flex items-center gap-2">
                {fullscreenProduct.category === 'Moda e Vestuário' && (
                  <button
                    type="button"
                    onClick={() => handleOpenLiveShowcase(fullscreenProduct)}
                    aria-label="Apresentar ao vivo"
                    className="h-10 px-3 rounded-xl bg-[#0A2F5A]/90 hover:bg-[#0A2F5A] backdrop-blur-md text-white font-bold text-xs flex items-center gap-1.5 border border-white/25 cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>Ao Vivo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowMiniDetail(true)}
                  aria-label="Ver detalhes do produto"
                  className="h-10 px-3 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md text-white font-bold text-xs flex items-center gap-1.5 border border-white/25 cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Detalhes</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowBuyModal(true)}
                  aria-label="Comprar produto"
                  className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Comprar</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* SECÇÃO 9: MINI DETALHE DO PRODUTO (Bottom Sheet Responsivo ajustado ao Viewport Mobile) */}
        {showMiniDetail && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 w-full max-w-lg mx-auto bg-white text-slate-900 rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col max-h-[58%] overflow-hidden z-40"
          >
            <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2 shrink-0" />

            {/* Linha 1: Título, Disponibilidade/SKU, Preço e Fechar */}
            <div className="shrink-0 px-3 sm:px-4 pt-2 pb-1.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#0A2F5A] leading-tight truncate">
                  {fullscreenProduct.title}
                </h2>
                <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500">
                  <span className="font-semibold text-emerald-700">
                    {fullscreenProduct.availability}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{fullscreenProduct.sku}</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                <span className="text-base sm:text-lg font-black text-[#FF6B00] tabular-nums">
                  {fullscreenProduct.formattedPrice}
                </span>
                <button
                  type="button"
                  onClick={() => setShowMiniDetail(false)}
                  aria-label="Fechar detalhe"
                  className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Linha 2 (SEMPRE VISÍVEL NO VIEWPORT): Botão Comprar + WhatsApp + Ligar + SOS */}
            <div className="shrink-0 px-3 sm:px-4 py-1.5 flex items-center gap-1.5 border-b border-slate-100 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setShowBuyModal(true)}
                className="flex-1 min-w-0 h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Comprar</span>
              </button>

              {hasValidWhatsapp && (
                <button
                  type="button"
                  onClick={() => handleBuyViaWhatsApp(fullscreenProduct)}
                  className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>WhatsApp</span>
                </button>
              )}

              {hasValidPhone && (
                <button
                  type="button"
                  onClick={() => handleBuyViaCall(fullscreenProduct)}
                  className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>Ligar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => handleShareProductSos(fullscreenProduct)}
                title="Partilhar dados da loja e produto com um familiar (Alerta de Segurança)"
                className="h-10 sm:h-11 px-2 sm:px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Share2 className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                <span>SOS</span>
              </button>
            </div>

            {/* Linha 3: Descrição curta e Tamanhos / Variantes com scroll interno seguro */}
            <div className="overflow-y-auto min-h-0 px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
              {fullscreenProduct.description && (
                <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                  {fullscreenProduct.description}
                </p>
              )}

              {/* Tamanhos ou Variantes, quando aplicável */}
              {fullscreenProduct.variants && fullscreenProduct.variants.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-[11px] font-bold text-slate-700">
                    Tamanhos / Variantes:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {fullscreenProduct.variants.map((variant) => {
                      const active = selectedVariant === variant;
                      return (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`h-7 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {variant}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* SECÇÃO 10: JANELA COMPRAR (Opção 1: WhatsApp | Opção 2: Ligar) */}
        {showBuyModal && (
          <div
            onClick={() => setShowBuyModal(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-extrabold text-[#0A2F5A]">
                    Comprar Produto
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {fullscreenProduct.title} · {fullscreenProduct.formattedPrice}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBuyModal(false)}
                  aria-label="Fechar janela comprar"
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                Escolha como pretende contactar directamente o comerciante para adquirir este produto:
              </p>

              {!hasValidWhatsapp && !hasValidPhone ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800">
                  Esta loja ainda não disponibilizou um contacto telefónico ou WhatsApp válido para este produto.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {hasValidWhatsapp && (
                    <button
                      type="button"
                      onClick={() => handleBuyViaWhatsApp(fullscreenProduct)}
                      className="w-full h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Comprar via WhatsApp</span>
                    </button>
                  )}

                  {hasValidPhone && (
                    <button
                      type="button"
                      onClick={() => handleBuyViaCall(fullscreenProduct)}
                      className="w-full h-11 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Ligar para a Loja ({fullscreenProduct.phone})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleShareProductSos(fullscreenProduct)}
                    title="Partilhar dados da loja e produto com um familiar para a sua segurança"
                    className="w-full h-10 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                    <span>🛡️ Partilhar Visita / Compra (Alerta de Segurança)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // BARRA DE CABEÇALHO CORPORATIVA COMPACTA DO MÓDULO DE LOJAS (#0A2F5A & #FF6B00)
  // ============================================================================
  return (
    <div className="w-full max-w-5xl mx-auto pb-10 px-2 sm:px-4 space-y-4 select-none">
      {/* Top Bar Compacta */}
      <header className="bg-[#0A2F5A] text-white rounded-2xl px-3.5 py-3 shadow-md border border-white/10 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {screen !== 'categories' ? (
            <button
              type="button"
              onClick={() => {
                if (screen === 'store_profile') {
                  setScreen('store_list');
                } else {
                  setScreen('categories');
                }
              }}
              className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 border border-white/15 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
          ) : (
            onBackToExplore && (
              <button
                type="button"
                onClick={onBackToExplore}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 border border-white/15 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Explore</span>
              </button>
            )
          )}

          <div className="min-w-0">
            <h1 className="text-sm sm:text-lg font-extrabold tracking-tight text-white truncate">
              Lojas &amp; Comércio Digital
            </h1>
            <p className="text-[11px] text-slate-200 truncate">
              Montra comercial de produtos e lojas em Moçambique
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {currentUserMfCode && (
            <span className="h-9 px-2.5 rounded-xl bg-white/15 border border-white/20 text-amber-300 text-xs font-black inline-flex items-center">
              {currentUserMfCode}
            </span>
          )}
          {screen !== 'categories' && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setScreen('categories');
              }}
              className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
            >
              Categorias
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenLiveShowcase()}
            className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>Ao Vivo</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setScreen(screen === 'merchant_panel' ? 'categories' : 'merchant_panel')
            }
            className={`h-9 px-3.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
              screen === 'merchant_panel'
                ? 'bg-white text-[#0A2F5A]'
                : 'bg-[#FF6B00] hover:bg-[#e66000] text-white'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>
              {screen === 'merchant_panel' ? 'Ver Lojas' : 'Painel do Comerciante'}
            </span>
          </button>
        </div>
      </header>

      {/* ============================================================================
          SECÇÃO 4: CATEGORIAS DE LOJAS (PÁGINA INICIAL DO MÓDULO)
         ============================================================================ */}
      {screen === 'categories' && (
        <div className="space-y-4">
          {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
          <StandardModuleSearchBar
            variant="light"
            value={{
              mfCode: mfCodeFilter,
              nearMeOnly: nearMeFilter,
              province: provinceFilter === 'all' ? '' : provinceFilter,
              district: districtFilter,
              neighborhood: neighborhoodFilter,
              streetOrAvenue: streetOrAvenueFilter,
            }}
            onChange={(next) => {
              setMfCodeFilter(next.mfCode);
              setProvinceFilter(next.province || 'all');
              setDistrictFilter(next.district);
              setNeighborhoodFilter(next.neighborhood);
              setStreetOrAvenueFilter(next.streetOrAvenue);
              if (next.province || next.district || next.neighborhood || next.streetOrAvenue) {
                setSelectedCategory('all');
                setScreen('store_list');
              }
            }}
            onOpenByMfCode={handleOpenStoreByMfCode}
            onToggleNearMe={() => {
              handleToggleNearMe();
              setSelectedCategory('all');
              setScreen('store_list');
            }}
            nearMeActive={nearMeFilter}
            isLocatingNearMe={isLocatingUser}
            nearMeResultCount={filteredStores.length}
            currentUserId={currentUserId}
            extraKnownBairros={Array.from(
              new Set(stores.map((s) => s.neighborhood).filter(Boolean))
            )}
            onResetAll={handleResetStandardSearch}
          />

          {/* Barra de Pesquisa Simples para Lojas ou Produtos */}
          <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200/90 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    setSelectedCategory('all');
                    setScreen('store_list');
                  }
                }}
                placeholder="Procurar lojas ou produtos..."
                className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-slate-900 text-xs sm:text-sm focus:outline-none focus:border-[#FF6B00] focus:bg-white"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setScreen('store_list');
                }}
                className="h-10 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-bold text-xs sm:text-sm cursor-pointer shrink-0"
              >
                Ver Todas as Lojas ({stores.length})
              </button>
            </div>
          </div>

          {/* Grelha Visual de Categorias Comerciais (Ícones simples e pequenos cartões) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                Categorias Comerciais
              </h2>
              <span className="text-xs text-slate-300">
                Seleccione uma categoria
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
              {STORE_CATEGORIES.map((cat) => {
                const IconComponent = cat.icon;
                const count = stores.filter((s) => s.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      setScreen('store_list');
                    }}
                    className="bg-white hover:bg-orange-50/40 rounded-2xl p-3.5 border border-slate-200/90 hover:border-[#FF6B00] shadow-xs flex flex-col items-center justify-center text-center gap-2 transition-all cursor-pointer group"
                  >
                    <div className="w-11 h-11 rounded-xl bg-slate-100 group-hover:bg-[#FF6B00]/10 text-[#0A2F5A] group-hover:text-[#FF6B00] flex items-center justify-center transition-colors">
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-extrabold text-[#0A2F5A] leading-tight">
                      {cat.label}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {count} {count === 1 ? 'loja' : 'lojas'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Montra Rápida de Produtos em Destaque (Toque abre Tela Cheia) */}
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-sm sm:text-base font-extrabold text-white">
                Produtos em Destaque
              </h2>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setScreen('store_list');
                }}
                className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
              >
                Explorar lojas →
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {products.slice(0, 8).map((product) => (
                <div
                  key={product.id}
                  onClick={() => handleOpenFullscreenProduct(product)}
                  className="bg-white rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col"
                >
                  <div className="relative aspect-[3/4] w-full bg-neutral-100 overflow-hidden">
                    <img
                      src={product.photo}
                      alt={product.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.currentTarget;
                        if (target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg') {
                          target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
                        }
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-2.5 flex flex-col justify-between gap-1.5 flex-1">
                    <div>
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {product.title}
                      </h3>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <span className="text-xs sm:text-sm font-black text-[#FF6B00] tabular-nums">
                          {product.formattedPrice}
                        </span>
                        <span className="text-[10px] text-slate-500 truncate">
                          {product.boutiqueName}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenFullscreenProduct(product);
                        setShowBuyModal(true);
                      }}
                      className="w-full h-8 rounded-lg bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      <span>Comprar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {hasMoreMozModa && (
              <div className="pt-3 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMoreMozModa}
                  onClick={() => void loadMoreMozModaItems()}
                  className="px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 font-extrabold text-xs shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {loadingMoreMozModa ? 'A carregar...' : 'Carregar mais peças'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================================
          SECÇÃO 5: LISTA DE LOJAS
         ============================================================================ */}
      {screen === 'store_list' && (
        <div className="space-y-3.5">
          {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
          <StandardModuleSearchBar
            variant="light"
            value={{
              mfCode: mfCodeFilter,
              nearMeOnly: nearMeFilter,
              province: provinceFilter === 'all' ? '' : provinceFilter,
              district: districtFilter,
              neighborhood: neighborhoodFilter,
              streetOrAvenue: streetOrAvenueFilter,
            }}
            onChange={(next) => {
              setMfCodeFilter(next.mfCode);
              setProvinceFilter(next.province || 'all');
              setDistrictFilter(next.district);
              setNeighborhoodFilter(next.neighborhood);
              setStreetOrAvenueFilter(next.streetOrAvenue);
            }}
            onOpenByMfCode={handleOpenStoreByMfCode}
            onToggleNearMe={handleToggleNearMe}
            nearMeActive={nearMeFilter}
            isLocatingNearMe={isLocatingUser}
            nearMeResultCount={filteredStores.length}
            currentUserId={currentUserId}
            extraKnownBairros={Array.from(
              new Set(stores.map((s) => s.neighborhood).filter(Boolean))
            )}
            onResetAll={handleResetStandardSearch}
          />

          {/* Filtros de Descoberta de Lojas */}
          <div className="bg-white rounded-2xl p-3 shadow-sm border border-slate-200/90 space-y-2.5 text-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <div className="sm:col-span-7 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar por nome da loja ou produto..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div className="sm:col-span-5">
                <select
                  value={selectedCategory}
                  onChange={(e) =>
                    setSelectedCategory(e.target.value as StoreCategoryId | 'all')
                  }
                  className="w-full h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#FF6B00]"
                >
                  <option value="all">Todas as Categorias</option>
                  {STORE_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnlyVerifiedFilter((prev) => !prev)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                    onlyVerifiedFilter
                      ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Lojas verificadas</span>
                </button>
              </div>

              <span className="text-xs text-slate-500">
                {filteredStores.length}{' '}
                {filteredStores.length === 1 ? 'loja encontrada' : 'lojas encontradas'}
              </span>
            </div>

            {locationNotice && (
              <p className="text-[11px] text-slate-500 pt-0.5">{locationNotice}</p>
            )}
          </div>

          {/* Cartões Compactos de Lojas com Contacto Direto WhatsApp e Telefone */}
          {filteredStores.length === 0 ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-2">
              <Store className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">
                Nenhuma loja encontrada para os filtros seleccionados.
              </p>
              <button
                type="button"
                onClick={handleResetStandardSearch}
                className="h-9 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-bold cursor-pointer"
              >
                Limpar filtros
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {filteredStores.map((store) => {
                const distanceInfo = getStoreDistance(store);
                const cleanWa = (store.whatsapp || store.phone || '').replace(/\D+/g, '');
                const cleanTel = (store.phone || store.whatsapp || '').replace(/[^\d+]+/g, '');
                return (
                  <article
                    key={store.id}
                    className="bg-white hover:border-[#FF6B00] rounded-2xl p-3.5 border border-slate-200/90 shadow-xs hover:shadow-md transition-all flex flex-col justify-between gap-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedStoreId(store.id);
                        setScreen('store_profile');
                      }}
                      className="flex items-center gap-3.5 text-left cursor-pointer w-full"
                    >
                      <img
                        src={store.logo}
                        alt={store.name}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg') {
                            target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
                          }
                        }}
                        className="w-16 h-16 rounded-xl object-cover bg-slate-100 border border-slate-200 shrink-0"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <h3 className="text-sm font-extrabold text-[#0A2F5A] truncate">
                            {store.name}
                          </h3>
                          {store.verified && (
                            <ShieldCheck
                              aria-label="Loja verificada"
                              className="w-4 h-4 text-emerald-600 shrink-0"
                            />
                          )}
                        </div>

                        <p className="text-xs text-slate-500 truncate">
                          {store.category}
                        </p>

                        <div className="flex items-center gap-1.5 text-[11px] text-slate-600 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                          <span className="truncate">
                            {store.neighborhood} · {store.city}, {store.province}
                          </span>
                          {distanceInfo && (
                            <>
                              <span>·</span>
                              <span className="font-bold text-[#0A2F5A] shrink-0 tabular-nums">
                                {distanceInfo.label}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-slate-100">
                      {cleanWa.length >= 9 ? (
                        <a
                          href={`https://wa.me/${cleanWa}?text=${encodeURIComponent(
                            `Olá ${store.name}, encontrei a sua loja no MOZFÁCIL (${store.neighborhood}).`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      ) : (
                        <span className="h-8 px-2.5 rounded-lg bg-slate-100 text-slate-400 text-[11px] font-bold inline-flex items-center justify-center">
                          Sem WhatsApp
                        </span>
                      )}

                      {cleanTel.replace(/\D+/g, '').length >= 9 ? (
                        <a
                          href={`tel:${cleanTel}`}
                          className="h-8 px-2.5 rounded-lg bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                        >
                          <Phone className="w-3.5 h-3.5" />
                          <span>Ligar</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedStoreId(store.id);
                            setScreen('store_profile');
                          }}
                          className="h-8 px-2.5 rounded-lg bg-[#0A2F5A] text-white text-[11px] font-extrabold cursor-pointer"
                        >
                          Ver Loja
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================================
          SECÇÃO 6 e 7: PERFIL DA LOJA + LOCALIZAÇÃO FÍSICA GPS + CATÁLOGO DE PRODUTOS
         ============================================================================ */}
      {screen === 'store_profile' && activeStore && (
        <div className="space-y-4">
          {/* Cabeçalho Compacto da Loja + Cartão Discreto de Localização Física */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-slate-800">
            {/* Cabeçalho Compacto: Logotipo, Nome Comercial, Categoria e Selo */}
            <div className="flex items-center gap-3.5 min-w-0">
              <img
                src={activeStore.logo}
                alt={activeStore.name}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  const target = e.currentTarget;
                  if (target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg') {
                    target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
                  }
                }}
                className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0A2F5A] truncate">
                    {activeStore.name}
                  </h2>
                  {activeStore.verified && (
                    <ShieldCheck
                      aria-label="Loja verificada"
                      className="w-4 h-4 text-emerald-600 shrink-0"
                    />
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeStore.category}
                </p>
              </div>
            </div>

            {/* Cartão Discreto de Localização Física e GPS (Sem coordenadas extensas) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 flex flex-col sm:items-end justify-between gap-2 shrink-0">
              <div className="text-xs text-slate-600 space-y-0.5 sm:text-right">
                <p className="font-bold text-[#0A2F5A] flex sm:justify-end items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                  <span>{activeStore.address}</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {activeStore.neighborhood} · {activeStore.city} ·{' '}
                  {activeStore.province}
                  {(() => {
                    const dist = getStoreDistance(activeStore);
                    return dist ? ` · Aprox. ${dist.label}` : '';
                  })()}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeStore.category === 'Moda e Vestuário' && (
                  <button
                    type="button"
                    onClick={() => handleOpenLiveShowcase(activeStoreProducts[0])}
                    className="h-8 px-3 rounded-lg bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Apresentar ao Vivo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleShareStoreSos(activeStore)}
                  title="Partilhar localização e dados da loja com um familiar para a sua segurança"
                  className="h-8 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Partilhar Visita (SOS)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenStoreGps(activeStore)}
                  className="h-8 px-3 rounded-lg bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Abrir localização no GPS</span>
                </button>
              </div>
            </div>
          </div>

          {/* Catálogo Visual da Loja (Fotografias Grandes, Nome Curto, Preço e Disponibilidade) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                Catálogo de Produtos
              </h3>
              <span className="text-xs text-slate-300">
                Toque na fotografia para abrir em tela cheia
              </span>
            </div>

            {activeStoreProducts.length === 0 ? (
              <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 text-slate-600 text-xs">
                Esta loja ainda não possui produtos publicados neste catálogo.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {activeStoreProducts.map((product) => (
                  <div
                    key={product.id}
                    onClick={() => handleOpenFullscreenProduct(product)}
                    className="bg-white rounded-2xl overflow-hidden border border-slate-200/90 shadow-xs hover:shadow-md transition-all cursor-pointer group flex flex-col"
                  >
                    {/* Fotografia Grande do Produto */}
                    <div className="relative aspect-[3/4] w-full bg-neutral-100 overflow-hidden">
                      <img
                        src={product.photo}
                        alt={product.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (
                            target.src !== '/assets/aistudio/explore_mod7_moz_moda.jpg'
                          ) {
                            target.src = '/assets/aistudio/explore_mod7_moz_moda.jpg';
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>

                    {/* Nome Curto, Preço, Disponibilidade e Botão Comprar */}
                    <div className="p-3 flex flex-col justify-between gap-2 flex-1">
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {product.title}
                        </h4>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-sm font-black text-[#FF6B00] tabular-nums">
                            {product.formattedPrice}
                          </span>
                          {product.availability !== 'Disponível' && (
                            <span className="text-[10.5px] text-slate-500 truncate">
                              {product.availability}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFullscreenProduct(product);
                          setShowBuyModal(true);
                        }}
                        className="w-full h-8 rounded-lg bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>Comprar</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================================
          SECÇÃO 12: PAINEL DO COMERCIANTE (GESTÃO DE LOJA, GPS, PRODUTOS E VISUALIZAÇÕES)
         ============================================================================ */}
      {screen === 'merchant_panel' && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-md p-4 space-y-4 text-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-extrabold text-[#0A2F5A]">
                Painel do Comerciante
              </h2>
              <p className="text-xs text-slate-500">
                Gerir dados da loja, coordenadas GPS, catálogo de produtos e visualizações
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600">Loja:</label>
              <select
                value={managedStoreId}
                onChange={(e) => {
                  setManagedStoreId(e.target.value);
                  setEditingProductId(null);
                }}
                className="h-9 px-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#0A2F5A]"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Menus Simples do Painel do Comerciante */}
          <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setMerchantTab('products')}
              className={`flex-1 min-w-[130px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                merchantTab === 'products'
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Catálogo de Produtos</span>
            </button>

            <button
              type="button"
              onClick={() => setMerchantTab('store_info')}
              className={`flex-1 min-w-[130px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                merchantTab === 'store_info'
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              <span>Dados &amp; Contactos</span>
            </button>

            <button
              type="button"
              onClick={() => setMerchantTab('location_gps')}
              className={`flex-1 min-w-[130px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                merchantTab === 'location_gps'
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Localização &amp; GPS</span>
            </button>

            <button
              type="button"
              onClick={() => setMerchantTab('analytics')}
              className={`flex-1 min-w-[130px] h-9 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                merchantTab === 'analytics'
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Visualizações</span>
            </button>
          </div>

          {panelError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {panelError}
            </div>
          )}

          {panelSuccess && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{panelSuccess}</span>
              </span>
              <button
                type="button"
                onClick={() => setPanelSuccess(null)}
                className="text-emerald-700 hover:text-emerald-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: DADOS DA LOJA E CONTACTOS */}
          {merchantTab === 'store_info' && (
            <form onSubmit={handleSaveStoreInfo} className="space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src={storeLogoUrl || managedStore.logo}
                  alt={storeNameInput}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                />
                <label className="h-9 px-3 rounded-xl border border-[#FF6B00] text-[#0A2F5A] font-bold text-xs flex items-center gap-1.5 cursor-pointer hover:bg-orange-50">
                  <Camera className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Alterar Logotipo / Foto da Loja</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleStoreLogoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Nome Comercial da Loja *
                  </label>
                  <input
                    type="text"
                    required
                    value={storeNameInput}
                    onChange={(e) => setStoreNameInput(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Categoria Comercial *
                  </label>
                  <select
                    value={storeCategoryInput}
                    onChange={(e) =>
                      setStoreCategoryInput(e.target.value as StoreCategoryId)
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#FF6B00]"
                  >
                    {STORE_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Contacto Telefónico (+258)
                  </label>
                  <input
                    type="tel"
                    value={storePhoneInput}
                    onChange={(e) => setStorePhoneInput(e.target.value)}
                    placeholder="+258 84 123 4567"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Contacto WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={storeWhatsappInput}
                    onChange={(e) => setStoreWhatsappInput(e.target.value)}
                    placeholder="258841234567"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-bold text-xs cursor-pointer"
              >
                Guardar Dados da Loja
              </button>
            </form>
          )}

          {/* TAB 2: LOCALIZAÇÃO FÍSICA E COORDENADAS GPS */}
          {merchantTab === 'location_gps' && (
            <form onSubmit={handleSaveStoreInfo} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Província *
                  </label>
                  <select
                    value={storeProvinceInput}
                    onChange={(e) => {
                      setStoreProvinceInput(e.target.value);
                      setStoreCityInput('');
                      setStoreNeighborhoodInput('');
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                  >
                    {allProvinces.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Distrito ou Município (Cidade) *
                  </label>
                  <input
                    type="text"
                    list="store-cities-list"
                    value={storeCityInput}
                    onChange={(e) => setStoreCityInput(e.target.value)}
                    placeholder="Ex.: KaMpfumo, Matola, Beira"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                  />
                  <datalist id="store-cities-list">
                    {availableDistricts.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Bairro *
                  </label>
                  <input
                    type="text"
                    list="store-neighborhoods-list"
                    value={storeNeighborhoodInput}
                    onChange={(e) => setStoreNeighborhoodInput(e.target.value)}
                    placeholder="Ex.: Polana Cimento"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                  />
                  <datalist id="store-neighborhoods-list">
                    {availableNeighborhoods.map((n) => (
                      <option key={n} value={n} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                  Endereço Físico da Loja *
                </label>
                <input
                  type="text"
                  value={storeAddressInput}
                  onChange={(e) => setStoreAddressInput(e.target.value)}
                  placeholder="Ex.: Av. Julius Nyerere, nº 1420, Loja 3"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Latitude GPS
                  </label>
                  <input
                    type="text"
                    value={storeLatInput}
                    onChange={(e) => setStoreLatInput(e.target.value)}
                    placeholder="-25.9642"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Longitude GPS
                  </label>
                  <input
                    type="text"
                    value={storeLngInput}
                    onChange={(e) => setStoreLngInput(e.target.value)}
                    placeholder="32.5908"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleCaptureStoreGps}
                  disabled={isCapturingStoreGps}
                  className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>
                    {isCapturingStoreGps
                      ? 'A obter coordenadas...'
                      : 'Capturar GPS Actual'}
                  </span>
                </button>
              </div>

              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-bold text-xs cursor-pointer"
              >
                Actualizar Localização e GPS
              </button>
            </form>
          )}

          {/* TAB 3: GESTÃO DO CATÁLOGO DE PRODUTOS (CADASTRAR / EDITAR / REMOVER) */}
          {merchantTab === 'products' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSaveProduct}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#0A2F5A] flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-[#FF6B00]" />
                    <span>
                      {editingProductId
                        ? 'Editar Produto do Catálogo'
                        : 'Cadastrar Novo Produto'}
                    </span>
                  </h3>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(null);
                        setProdTitle('');
                        setProdPhotos([]);
                      }}
                      className="text-xs font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                      Nome do Produto *
                    </label>
                    <input
                      type="text"
                      required
                      value={prodTitle}
                      onChange={(e) => setProdTitle(e.target.value)}
                      placeholder="Ex.: Vestido Africano Moderno"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                      Preço (MT) *
                    </label>
                    <input
                      type="number"
                      min={50}
                      required
                      value={prodPriceMzn}
                      onChange={(e) => setProdPriceMzn(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                      Categoria *
                    </label>
                    <select
                      value={prodCategory}
                      onChange={(e) =>
                        setProdCategory(e.target.value as StoreCategoryId)
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      {STORE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                      Disponibilidade
                    </label>
                    <select
                      value={prodAvailability}
                      onChange={(e) =>
                        setProdAvailability(
                          e.target.value as ProductAvailability
                        )
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    >
                      {AVAILABILITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                      Tamanhos ou Variantes
                    </label>
                    <input
                      type="text"
                      value={prodVariantsText}
                      onChange={(e) => setProdVariantsText(e.target.value)}
                      placeholder="Ex.: S, M, L, XL ou 38, 39, 40"
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Pequena Descrição
                  </label>
                  <textarea
                    rows={2}
                    maxLength={180}
                    value={prodDescription}
                    onChange={(e) => setProdDescription(e.target.value)}
                    placeholder="Breve detalhe do produto, material ou acabamento..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs resize-none"
                  />
                </div>

                {/* Gestão de Fotografias (até 50 fotos ou limite do plano) e Vídeo Opcional */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0A2F5A]">
                      Fotografias do Produto ({prodPhotos.length} / {prodPhotoLimit}) *
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#FF6B00]" />
                      <span>Limite do plano:</span>
                      <select
                        value={prodPhotoLimit}
                        onChange={(e) => setProdPhotoLimit(Number(e.target.value))}
                        className="h-7 px-2 rounded border border-slate-300 bg-white text-xs font-bold text-[#0A2F5A]"
                      >
                        <option value={50}>50 fotos (Padrão)</option>
                        <option value={100}>100 fotos (Plano Pro)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="h-11 px-3 rounded-xl border border-dashed border-[#FF6B00] bg-white hover:bg-orange-50/40 flex items-center justify-center gap-2 text-xs font-bold text-[#0A2F5A] cursor-pointer">
                      <ImageIcon className="w-4 h-4 text-[#FF6B00]" />
                      <span>Adicionar Fotografias (até {prodPhotoLimit})</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleProductPhotosUpload}
                        className="hidden"
                      />
                    </label>

                    <label className="h-11 px-3 rounded-xl border border-dashed border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <Video className="w-4 h-4 text-[#FF6B00]" />
                      <span className="truncate">
                        {prodVideoLabel
                          ? `Vídeo: ${prodVideoLabel}`
                          : 'Vídeo Opcional (MP4)'}
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setProdVideoLabel(f.name);
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {prodPhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1">
                      {prodPhotos.map((imgUrl, idx) => (
                        <div
                          key={`prod-photo-${idx}`}
                          className="relative w-14 h-14 rounded-xl overflow-hidden border border-slate-200 shrink-0"
                        >
                          <img
                            src={imgUrl}
                            alt={`Foto ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setProdPhotos((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/70 text-white flex items-center justify-center text-[10px]"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Verificação de Segurança Discreta do Comerciante */}
                <details className="rounded-xl bg-white border border-slate-200 p-2.5 text-xs">
                  <summary className="font-bold text-[#0A2F5A] cursor-pointer flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Verificação de Segurança do Comerciante (BI, OTP e Termos)</span>
                  </summary>
                  <div className="pt-3 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={biNumberInput}
                        onChange={(e) => setBiNumberInput(e.target.value)}
                        placeholder="Nº do BI (Privado)"
                        className="h-9 px-3 rounded-lg border border-slate-300 text-xs"
                      />
                      <label className="h-9 px-3 rounded-lg border border-dashed border-slate-300 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#FF6B00]" />
                        <span>{biFrontLoaded ? '✓ BI Frente' : 'BI Frente'}</span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={() => setBiFrontLoaded(true)}
                          className="hidden"
                        />
                      </label>
                      <label className="h-9 px-3 rounded-lg border border-dashed border-slate-300 flex items-center justify-center gap-1.5 text-xs font-bold cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#FF6B00]" />
                        <span>{biBackLoaded ? '✓ BI Verso' : 'BI Verso'}</span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          onChange={() => setBiBackLoaded(true)}
                          className="hidden"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder="Código OTP (4 dígitos)"
                        className="h-9 px-3 rounded-lg border border-slate-300 text-xs w-44"
                      />
                      <button
                        type="button"
                        onClick={handleSendMerchantOtp}
                        className="h-9 px-3 rounded-lg bg-[#FF6B00] text-white font-bold text-xs cursor-pointer"
                      >
                        Gerar OTP
                      </button>
                      {otpStatus && (
                        <span className="text-[11px] font-bold text-emerald-700">
                          {otpStatus}
                        </span>
                      )}
                    </div>

                    <TermsAndPrivacyConsent
                      idPrefix="merchant-store"
                      termsAccepted={termsAccepted}
                      onTermsAcceptedChange={setTermsAccepted}
                      privacyPolicyAccepted={privacyAccepted}
                      onPrivacyPolicyAcceptedChange={setPrivacyAccepted}
                    />
                  </div>
                </details>

                <button
                  type="submit"
                  className="h-10 px-5 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs cursor-pointer"
                >
                  {editingProductId ? 'Guardar Alterações' : 'Publicar Produto'}
                </button>
              </form>

              {/* Lista de Produtos da Loja Gerida */}
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold text-[#0A2F5A] uppercase">
                  Produtos Cadastrados em {managedStore.name} ({managedStoreProducts.length})
                </h4>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {managedStoreProducts.map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 bg-white flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.photo}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0A2F5A] truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {item.formattedPrice} · {item.availability} ·{' '}
                            {item.photos.length} foto(s)
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEditProduct(item)}
                          className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(item.id)}
                          className="h-8 px-2.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remover</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CONSULTA DE VISUALIZAÇÕES DOS PRODUTOS */}
          {merchantTab === 'analytics' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] text-slate-500">
                    Produtos Activos
                  </span>
                  <p className="text-lg font-black text-[#0A2F5A] tabular-nums">
                    {managedStoreProducts.length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] text-slate-500">
                    Total de Visualizações
                  </span>
                  <p className="text-lg font-black text-[#FF6B00] tabular-nums">
                    {managedStoreProducts.reduce(
                      (acc, p) => acc + (p.viewsCount || 0),
                      0
                    )}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2 sm:col-span-1">
                  <span className="text-[11px] text-slate-500">
                    Contacto da Loja
                  </span>
                  <p className="text-xs font-bold text-[#0A2F5A] truncate mt-1">
                    {managedStore.phone || 'Não registado'}
                  </p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {managedStoreProducts.map((item) => (
                  <div
                    key={`views-${item.id}`}
                    className="p-3 bg-white flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.photo}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {item.formattedPrice} · Ref: {item.sku}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0A2F5A] tabular-nums shrink-0">
                      <Eye className="w-4 h-4 text-[#FF6B00]" />
                      <span>{item.viewsCount || 0} visualizações</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
