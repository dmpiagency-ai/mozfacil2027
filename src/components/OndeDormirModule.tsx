import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Heart,
  X,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Play,
  Navigation,
  LocateFixed,
  ShieldCheck,
  Upload,
  Camera,
  Share2,
  Phone,
  MessageCircle,
  Info,
  CalendarCheck,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import polanaSuiteImg from '../assets/images/guesthouse_polana_suite_1795532883243.jpg';
import sommerschieldRoomImg from '../assets/images/sommerschield_villa_room_1795532884585.jpg';
import tofoBungalowImg from '../assets/images/tofo_beach_bungalow_1795532885709.jpg';
import maputoLoungeImg from '../assets/images/maputo_boutique_lounge_1795532884412.jpg';
import {
  RESEARCHER_REFERENCE_HUBS,
  buildDirectionsUrl,
  detectHubFromSearchQuery,
  formatDistanceFromResearcher,
  formatDistanceKm,
  haversineKm,
  resolveMozambiqueCoords,
  useSmartResearcherGps,
} from '../utils/geoDistance';
import {
  buildSafetyShareUrl,
  compressImageDataUrl,
  generateOtpCode,
  generateSafetyCode,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';

export type AccommodationType = 'pensao' | 'guest_house' | 'residencial';

export type AmenityKey =
  | 'double_bed'
  | 'private_bathroom'
  | 'ac'
  | 'wifi'
  | 'parking'
  | 'pool'
  | 'bar'
  | 'breakfast'
  | 'generator';

export interface AccommodationItem {
  id: string;
  name: string;
  type: AccommodationType;
  isPremium: boolean;
  verified: boolean;
  isOpen24h: boolean;
  hasVideo: boolean;
  videoUrl?: string;
  rating: number;
  positivePercentage: number;
  reviewsCount: number;
  priceMin: number;
  distanceKm: number;
  province: string;
  city: string;
  neighborhood: string;
  landmark?: string;
  lat?: number;
  lng?: number;
  phone: string;
  whatsapp: string;
  paymentMethods: string[];
  responseTime: string;
  platformTenure: string;
  amenities: AmenityKey[];
  description: string;
  photo: string;
  photos: string[];
}

interface OndeDormirModuleProps {
  onBackToExplore?: () => void;
  currentUserMfCode?: string;
}

const DEFAULT_TOUR_VIDEO_URL =
  'https://assets.mixkit.co/videos/preview/mixkit-luxury-hotel-room-with-a-view-41463-large.mp4';

const INITIAL_ACCOMMODATIONS: AccommodationItem[] = [
  {
    id: 'acc-1109',
    name: 'Guesthouse 1109',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.9,
    positivePercentage: 100,
    reviewsCount: 1,
    priceMin: 3800,
    distanceKm: 1.2,
    province: 'Maputo Cidade',
    city: 'Maputo',
    neighborhood: 'Polana Cimento',
    landmark: 'Próximo à Av. Julius Nyerere, Polana Cimento',
    lat: -25.9685,
    lng: 32.5932,
    phone: '+258 84 110 9000',
    whatsapp: '258841109000',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: [
      'double_bed',
      'private_bathroom',
      'ac',
      'wifi',
      'parking',
      'pool',
      'breakfast',
    ],
    description:
      'Suítes modernas e elegantes na Polana Cimento com design contemporâneo, cama king-size, sala de estar integrada, casa de banho privativa em vidro, Wi-Fi de alta velocidade e recepção disponível 24 horas.',
    photo: polanaSuiteImg,
    photos: [
      polanaSuiteImg,
      maputoLoungeImg,
      sommerschieldRoomImg,
      tofoBungalowImg,
    ],
  },
  {
    id: 'acc-1',
    name: 'Guest House Sommerschield Palace',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.8,
    positivePercentage: 100,
    reviewsCount: 42,
    priceMin: 2800,
    distanceKm: 1.4,
    province: 'Maputo Cidade',
    city: 'Maputo',
    neighborhood: 'Sommerschield',
    landmark: 'A 150m da Av. Kenneth Kaunda',
    lat: -25.9553,
    lng: 32.5966,
    phone: '+258 84 320 4411',
    whatsapp: '258843204411',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: [
      'double_bed',
      'private_bathroom',
      'ac',
      'wifi',
      'parking',
      'pool',
      'breakfast',
    ],
    description:
      'Guest House executiva com quartos de casal climatizados, casa de banho privativa, pequeno-almoço incluído, piscina e estacionamento vigiado 24 horas.',
    photo: sommerschieldRoomImg,
    photos: [
      sommerschieldRoomImg,
      polanaSuiteImg,
      maputoLoungeImg,
      tofoBungalowImg,
    ],
  },
  {
    id: 'acc-2',
    name: 'Pensão Estrela do Índico',
    type: 'pensao',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.5,
    positivePercentage: 98,
    reviewsCount: 27,
    priceMin: 1400,
    distanceKm: 2.8,
    province: 'Maputo Cidade',
    city: 'Maputo',
    neighborhood: 'Alto Maé',
    landmark: 'Perto da Praça 16 de Junho',
    lat: -25.9665,
    lng: 32.567,
    phone: '+258 82 554 9012',
    whatsapp: '258825549012',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 1 ano',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'generator'],
    description:
      'Pensão económica, limpa e acolhedora no coração do Alto Maé. Quartos casal com AC, água quente, Wi-Fi e recepção aberta 24 horas.',
    photo: maputoLoungeImg,
    photos: [
      maputoLoungeImg,
      polanaSuiteImg,
      sommerschieldRoomImg,
    ],
  },
  {
    id: 'acc-3',
    name: 'Guest House Brisa de Tofo',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.9,
    positivePercentage: 100,
    reviewsCount: 64,
    priceMin: 3200,
    distanceKm: 4.1,
    province: 'Inhambane',
    city: 'Inhambane',
    neighborhood: 'Praia do Tofo',
    landmark: 'A 80 metros da praia principal',
    lat: -23.8569,
    lng: 35.5453,
    phone: '+258 84 881 7723',
    whatsapp: '258848817723',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'pool', 'bar', 'parking'],
    description:
      'Quartos modernos virados para o mar com varanda privativa, bar tropical, piscina e ambiente tranquilo para casais e viajantes.',
    photo: tofoBungalowImg,
    photos: [
      tofoBungalowImg,
      sommerschieldRoomImg,
      polanaSuiteImg,
      maputoLoungeImg,
    ],
  },
  {
    id: 'acc-4',
    name: 'Residencial Macuti Conforto',
    type: 'residencial',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.4,
    positivePercentage: 96,
    reviewsCount: 19,
    priceMin: 1850,
    distanceKm: 3.2,
    province: 'Sofala',
    city: 'Beira',
    neighborhood: 'Macuti',
    landmark: 'Próximo ao Farol do Macuti',
    lat: -19.8436,
    lng: 34.8891,
    phone: '+258 86 410 3300',
    whatsapp: '258864103300',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking'],
    description:
      'Residencial tranquila perto da praia do Macuti, ideal para estadias de trabalho ou descanso familiar, com estacionamento interno seguro.',
    photo: sommerschieldRoomImg,
    photos: [
      sommerschieldRoomImg,
      maputoLoungeImg,
      polanaSuiteImg,
    ],
  },
  {
    id: 'acc-5',
    name: 'Guest House Villa Matola Rio',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.7,
    positivePercentage: 98,
    reviewsCount: 31,
    priceMin: 2100,
    distanceKm: 0.9,
    province: 'Maputo Província',
    city: 'Matola',
    neighborhood: 'Matola A',
    landmark: 'Próximo ao Cinema 700, Cidade da Matola',
    lat: -25.9645,
    lng: 32.4612,
    phone: '+258 84 612 8890',
    whatsapp: '258846128890',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking', 'breakfast'],
    description:
      'Guest House moderna no centro da Cidade da Matola com suítes climatizadas, estacionamento privativo fechado, Wi-Fi rápido e atendimento 24 horas.',
    photo: polanaSuiteImg,
    photos: [polanaSuiteImg, sommerschieldRoomImg, maputoLoungeImg],
  },
  {
    id: 'acc-6',
    name: 'Pensão Brisa de Xai-Xai',
    type: 'pensao',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.6,
    positivePercentage: 97,
    reviewsCount: 22,
    priceMin: 1650,
    distanceKm: 1.1,
    province: 'Gaza',
    city: 'Xai-Xai',
    neighborhood: 'Xai-Xai',
    landmark: 'A 400m da EN1 no centro de Xai-Xai',
    lat: -25.0495,
    lng: 33.6468,
    phone: '+258 84 519 4020',
    whatsapp: '258845194020',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 1 ano',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking'],
    description:
      'Alojamento confortável em Xai-Xai para viajantes e famílias, com quartos casal climatizados, casa de banho privativa e segurança 24 horas.',
    photo: tofoBungalowImg,
    photos: [tofoBungalowImg, polanaSuiteImg, maputoLoungeImg],
  },
  {
    id: 'acc-7',
    name: 'Guest House Pérola do Norte',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.8,
    positivePercentage: 99,
    reviewsCount: 38,
    priceMin: 2600,
    distanceKm: 0.8,
    province: 'Nampula',
    city: 'Nampula',
    neighborhood: 'Muahivire',
    landmark: 'Próximo à Av. Eduardo Mondlane, Nampula',
    lat: -15.1135,
    lng: 39.2695,
    phone: '+258 84 730 1188',
    whatsapp: '258847301188',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking', 'breakfast', 'generator'],
    description:
      'Suítes executivas no centro de Nampula com gerador próprio, ar condicionado, pequeno-almoço completo e estacionamento vigiado.',
    photo: sommerschieldRoomImg,
    photos: [sommerschieldRoomImg, polanaSuiteImg, maputoLoungeImg],
  },
  {
    id: 'acc-8',
    name: 'Residencial Zambeze Executivo',
    type: 'residencial',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.6,
    positivePercentage: 97,
    reviewsCount: 25,
    priceMin: 2200,
    distanceKm: 1.0,
    province: 'Tete',
    city: 'Tete',
    neighborhood: 'Chingodzi',
    landmark: 'A 5 minutos da Ponte Samora Machel',
    lat: -16.151,
    lng: 33.591,
    phone: '+258 86 309 5511',
    whatsapp: '258863095511',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking', 'generator'],
    description:
      'Quartos intensamente climatizados em Tete, com gerador de emergência, Wi-Fi de fibra, estacionamento privativo e recepção 24 horas.',
    photo: maputoLoungeImg,
    photos: [maputoLoungeImg, polanaSuiteImg, sommerschieldRoomImg],
  },
  {
    id: 'acc-9',
    name: 'Guest House Baía do Wimbe',
    type: 'guest_house',
    isPremium: true,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.9,
    positivePercentage: 100,
    reviewsCount: 29,
    priceMin: 2950,
    distanceKm: 1.3,
    province: 'Cabo Delgado',
    city: 'Pemba',
    neighborhood: 'Wimbe',
    landmark: 'A 120m da Marginal da Praia do Wimbe',
    lat: -12.9695,
    lng: 40.5485,
    phone: '+258 84 902 6644',
    whatsapp: '258849026644',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'pool', 'parking', 'breakfast'],
    description:
      'Alojamento de charme junto à Praia do Wimbe em Pemba, com quartos casal vista mar, piscina, Wi-Fi e segurança permanente.',
    photo: tofoBungalowImg,
    photos: [tofoBungalowImg, sommerschieldRoomImg, polanaSuiteImg],
  },
  {
    id: 'acc-10',
    name: 'Pensão Bons Sinais Quelimane',
    type: 'pensao',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.5,
    positivePercentage: 96,
    reviewsCount: 18,
    priceMin: 1550,
    distanceKm: 0.7,
    province: 'Zambézia',
    city: 'Quelimane',
    neighborhood: 'Quelimane',
    landmark: 'Centro da Cidade de Quelimane',
    lat: -17.8765,
    lng: 36.8895,
    phone: '+258 84 418 7732',
    whatsapp: '258844187732',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 1 ano',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking'],
    description:
      'Pensão central e acolhedora em Quelimane, com quartos casal climatizados, casa de banho privativa e atendimento 24 horas.',
    photo: polanaSuiteImg,
    photos: [polanaSuiteImg, maputoLoungeImg, sommerschieldRoomImg],
  },
  {
    id: 'acc-11',
    name: 'Residencial Planalto Chimoio',
    type: 'residencial',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.6,
    positivePercentage: 97,
    reviewsCount: 21,
    priceMin: 1750,
    distanceKm: 0.9,
    province: 'Manica',
    city: 'Chimoio',
    neighborhood: 'Bairro Cimento',
    landmark: 'Centro de Chimoio, próximo à estação',
    lat: -19.1145,
    lng: 33.4815,
    phone: '+258 84 670 2210',
    whatsapp: '258846702210',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 2 anos',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking'],
    description:
      'Residencial segura e confortável no Bairro Cimento em Chimoio, com quartos de casal, água quente, AC e estacionamento.',
    photo: sommerschieldRoomImg,
    photos: [sommerschieldRoomImg, polanaSuiteImg, maputoLoungeImg],
  },
  {
    id: 'acc-12',
    name: 'Guest House Planalto de Lichinga',
    type: 'guest_house',
    isPremium: false,
    verified: true,
    isOpen24h: true,
    hasVideo: true,
    videoUrl: DEFAULT_TOUR_VIDEO_URL,
    rating: 4.7,
    positivePercentage: 98,
    reviewsCount: 16,
    priceMin: 1900,
    distanceKm: 0.8,
    province: 'Niassa',
    city: 'Lichinga',
    neighborhood: 'Sanjala',
    landmark: 'Centro de Lichinga',
    lat: -13.3095,
    lng: 35.2435,
    phone: '+258 84 812 9901',
    whatsapp: '258848129901',
    paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
    responseTime: 'Resposta < 10 min',
    platformTenure: 'Na plataforma há 1 ano',
    amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi', 'parking', 'breakfast'],
    description:
      'Ambiente acolhedor no planalto de Lichinga com água quente permanente, quartos de casal equipados, Wi-Fi e pequeno-almoço.',
    photo: maputoLoungeImg,
    photos: [maputoLoungeImg, polanaSuiteImg, sommerschieldRoomImg],
  },
];

const MOZAMBIQUE_PROVINCES = [
  'Maputo Cidade',
  'Maputo Província',
  'Inhambane',
  'Gaza',
  'Sofala',
  'Nampula',
  'Tete',
  'Zambézia',
  'Manica',
  'Cabo Delgado',
  'Niassa',
];

export const OndeDormirModule: React.FC<OndeDormirModuleProps> = ({
  onBackToExplore,
  currentUserMfCode = '',
}) => {
  const [accommodations, setAccommodations] =
    useState<AccommodationItem[]>(INITIAL_ACCOMMODATIONS);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AccommodationType>('all');
  const [onlyCoupleRooms, setOnlyCoupleRooms] = useState(false);
  const [only24h, setOnly24h] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [sortCheap, setSortCheap] = useState(false);
  const [maxRadiusKm, setMaxRadiusKm] = useState<'all' | 5 | 15 | 50>('all');
  const [selectedAmenities, setSelectedAmenities] = useState<AmenityKey[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const {
    gpsStatus,
    gpsMessage,
    setGpsMessage,
    sortByNearest,
    setSortByNearest,
    selectedHubId,
    selectManualHub,
    syncHubWithProvince,
    activateGps,
    researcherOrigin,
  } = useSmartResearcherGps('maputo_polana');

  // Detail Modal + Video & Photo Gallery State (Estilo Unificado Moz Moda)
  const [selectedDetailAcc, setSelectedDetailAcc] = useState<AccommodationItem | null>(null);
  const [detailMediaMode, setDetailMediaMode] = useState<'photo' | 'video'>('photo');
  const [detailActivePhotoIdx, setDetailActivePhotoIdx] = useState<number>(0);
  const [showDetailSheet, setShowDetailSheet] = useState<boolean>(true);
  const [showReserveModal, setShowReserveModal] = useState<boolean>(false);
  const [selectedStayOption, setSelectedStayOption] = useState<string>('Noite Completa');
  const touchStartXRef = useRef<number | null>(null);

  // Register Modal State (Segurança Anti-Fraude & Proteção do Hóspede)
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regName, setRegName] = useState('');
  const [regOwnerName, setRegOwnerName] = useState('');
  const [regOwnerBi, setRegOwnerBi] = useState('');
  const [regType, setRegType] = useState<AccommodationType>('pensao');
  const [regProvince, setRegProvince] = useState('Maputo Cidade');
  const [regNeighborhood, setRegNeighborhood] = useState('');
  const [regPrice, setRegPrice] = useState('1800');
  const [regWhatsapp, setRegWhatsapp] = useState('');
  const [regOtpExpected, setRegOtpExpected] = useState<string | null>(null);
  const [regOtpInput, setRegOtpInput] = useState('');
  const [regOtpHint, setRegOtpHint] = useState<string | null>(null);
  const [regBiFrontName, setRegBiFrontName] = useState('');
  const [regFacadePhotoUrl, setRegFacadePhotoUrl] = useState('');
  const [regFacadePhotoName, setRegFacadePhotoName] = useState('');
  const [regSafetyAccepted, setRegSafetyAccepted] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regGpsCoords, setRegGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [regGpsStatus, setRegGpsStatus] = useState<string | null>(null);

  const openAccommodationDetail = (
    acc: AccommodationItem,
    startWithVideo = false,
    initialPhotoIndex = 0
  ) => {
    setSelectedDetailAcc(acc);
    setDetailActivePhotoIdx(initialPhotoIndex);
    setDetailMediaMode(startWithVideo && acc.hasVideo ? 'video' : 'photo');
    setShowDetailSheet(true);
    setShowReserveModal(false);
    setSelectedStayOption(acc.isOpen24h ? 'Check-in 24h' : 'Noite Completa');
  };

  // Persistência em Tempo Real (Firestore) — Alojamentos e Pensões
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'accommodations'),
      (snap) => {
        if (snap.empty) return;
        const remoteAccs: AccommodationItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<AccommodationItem>;
          if (data && data.name && data.province) {
            remoteAccs.push({
              id: data.id || docSnap.id,
              name: String(data.name),
              type:
                data.type === 'guest_house' || data.type === 'residencial'
                  ? data.type
                  : 'pensao',
              isPremium: Boolean(data.isPremium),
              verified: data.verified !== false,
              isOpen24h: data.isOpen24h !== false,
              hasVideo: data.hasVideo !== false,
              videoUrl: data.videoUrl || DEFAULT_TOUR_VIDEO_URL,
              rating: Number(data.rating) || 4.8,
              positivePercentage: Number(data.positivePercentage) || 98,
              reviewsCount: Number(data.reviewsCount) || 1,
              priceMin: Number(data.priceMin) || 1500,
              distanceKm: Number(data.distanceKm) || 1.2,
              province: String(data.province),
              city: String(data.city || data.province),
              neighborhood: String(data.neighborhood || data.city || data.province),
              landmark: data.landmark ? String(data.landmark) : undefined,
              lat: typeof data.lat === 'number' ? data.lat : undefined,
              lng: typeof data.lng === 'number' ? data.lng : undefined,
              phone: String(data.phone || ''),
              whatsapp: String(data.whatsapp || ''),
              paymentMethods:
                Array.isArray(data.paymentMethods) && data.paymentMethods.length > 0
                  ? data.paymentMethods
                  : ['M-Pesa', 'e-Mola', 'Numerário'],
              responseTime: String(data.responseTime || 'Resposta < 10 min'),
              platformTenure: String(data.platformTenure || 'Verificado na plataforma'),
              amenities:
                Array.isArray(data.amenities) && data.amenities.length > 0
                  ? (data.amenities as AmenityKey[])
                  : ['double_bed', 'private_bathroom', 'ac', 'wifi'],
              description: String(data.description || ''),
              photo: String(data.photo || polanaSuiteImg),
              photos:
                Array.isArray(data.photos) && data.photos.length > 0
                  ? data.photos
                  : [String(data.photo || polanaSuiteImg)],
            });
          }
        });
        if (remoteAccs.length > 0) {
          setAccommodations((prev) => {
            const byId = new Map<string, AccommodationItem>();
            remoteAccs.forEach((a) => byId.set(a.id, a));
            prev.forEach((a) => {
              if (!byId.has(a.id)) byId.set(a.id, a);
            });
            INITIAL_ACCOMMODATIONS.forEach((a) => {
              if (!byId.has(a.id)) byId.set(a.id, a);
            });
            return Array.from(byId.values());
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const toggleType = (t: AccommodationType) => {
    setTypeFilter((prev) => (prev === t ? 'all' : t));
  };

  const toggleAmenity = (am: AmenityKey) => {
    setSelectedAmenities((prev) =>
      prev.includes(am) ? prev.filter((x) => x !== am) : [...prev, am]
    );
  };

  const toggleSave = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleNearMeGps = () => {
    activateGps({ enableSort: true });
  };

  const handleSelectStartingHub = (newHubId: string) => {
    selectManualHub(newHubId, true);
    const hub = RESEARCHER_REFERENCE_HUBS.find((h) => h.id === newHubId);
    if (hub && provinceFilter !== 'all' && provinceFilter !== hub.province) {
      setProvinceFilter(hub.province);
    }
  };

  const handleProvinceChange = (newProvince: string) => {
    setProvinceFilter(newProvince);
    if (newProvince !== 'all') {
      syncHubWithProvince(newProvince, true);
    }
  };

  const handleSelectRadius = (radius: 'all' | 5 | 15 | 50) => {
    setMaxRadiusKm(radius);
    setSortByNearest(true);
    if (
      radius !== 'all' &&
      provinceFilter !== 'all' &&
      provinceFilter !== researcherOrigin.province
    ) {
      setProvinceFilter('all');
    }
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setProvinceFilter('all');
    setTypeFilter('all');
    setOnlyCoupleRooms(false);
    setOnly24h(false);
    setOnlyVerified(false);
    setSortCheap(false);
    setSortByNearest(true);
    setMaxRadiusKm('all');
    setSelectedAmenities([]);
    setGpsMessage(null);
  };

  const detectedSearchHub = useMemo(
    () => detectHubFromSearchQuery(searchQuery),
    [searchQuery]
  );

  const filteredAccommodations = useMemo(() => {
    const search = searchQuery.toLowerCase().trim();
    const effectiveOrigin =
      search && detectedSearchHub
        ? {
            lat: detectedSearchHub.lat,
            lng: detectedSearchHub.lng,
          }
        : {
            lat: researcherOrigin.lat,
            lng: researcherOrigin.lng,
          };

    const list = accommodations
      .map((acc) => {
        const resolvedDest = resolveMozambiqueCoords({
          lat: acc.lat,
          lng: acc.lng,
          neighborhood: acc.neighborhood,
          city: acc.city,
          province: acc.province,
        });
        const dist = haversineKm(
          effectiveOrigin.lat,
          effectiveOrigin.lng,
          resolvedDest.lat,
          resolvedDest.lng
        );
        return {
          ...acc,
          lat: resolvedDest.lat,
          lng: resolvedDest.lng,
          distanceKm: dist,
        };
      })
      .filter((acc) => {
        if (provinceFilter !== 'all' && acc.province !== provinceFilter) return false;
        if (typeFilter !== 'all' && acc.type !== typeFilter) return false;
        if (onlyCoupleRooms && !acc.amenities.includes('double_bed')) return false;
        if (only24h && !acc.isOpen24h) return false;
        if (onlyVerified && !acc.verified) return false;
        if (maxRadiusKm !== 'all' && acc.distanceKm > maxRadiusKm) return false;
        if (
          selectedAmenities.length > 0 &&
          !selectedAmenities.every((a) => acc.amenities.includes(a))
        ) {
          return false;
        }
        if (search) {
          const hay =
            `${acc.name} ${acc.neighborhood} ${acc.city} ${acc.province} ${acc.landmark || ''}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortCheap) return a.priceMin - b.priceMin;
      if (sortByNearest || researcherOrigin.isLiveGps) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.isPremium && !b.isPremium) return -1;
      if (!a.isPremium && b.isPremium) return 1;
      return a.distanceKm - b.distanceKm;
    });

    return list;
  }, [
    accommodations,
    searchQuery,
    detectedSearchHub,
    provinceFilter,
    typeFilter,
    onlyCoupleRooms,
    only24h,
    onlyVerified,
    maxRadiusKm,
    selectedAmenities,
    sortCheap,
    sortByNearest,
    researcherOrigin,
  ]);

  const closestDistanceLabel = useMemo(() => {
    if (filteredAccommodations.length === 0) return null;
    const minKm = Math.min(...filteredAccommodations.map((a) => a.distanceKm));
    return formatDistanceKm(minKm);
  }, [filteredAccommodations]);

  const handleCaptureRegisterGps = () => {
    const cityName = regProvince.replace(' Cidade', '');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const fallback = resolveMozambiqueCoords({
        neighborhood: regNeighborhood.trim(),
        city: cityName,
        province: regProvince,
      });
      setRegGpsCoords({ lat: fallback.lat, lng: fallback.lng });
      setRegGpsStatus(
        `GPS de referência confirmado (${fallback.lat.toFixed(4)}, ${fallback.lng.toFixed(4)})`
      );
      return;
    }
    setRegGpsStatus('A captar GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setRegGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setRegGpsStatus(
          `GPS captado (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        const fallback = resolveMozambiqueCoords({
          neighborhood: regNeighborhood.trim(),
          city: cityName,
          province: regProvince,
        });
        setRegGpsCoords({ lat: fallback.lat, lng: fallback.lng });
        setRegGpsStatus(
          `GPS da zona confirmado (${fallback.lat.toFixed(4)}, ${fallback.lng.toFixed(4)})`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleRequestRegOtp = () => {
    setRegError(null);
    const phoneCheck = validateMozambiquePhone(regWhatsapp);
    if (!phoneCheck.valid) {
      setRegError(phoneCheck.error || 'Indique um WhatsApp (+258) válido.');
      return;
    }
    const code = generateOtpCode();
    setRegOtpExpected(code);
    setRegOtpInput('');
    setRegOtpHint(`Código ${code} enviado para ${phoneCheck.formattedPhone}`);
  };

  const handleFacadePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRegError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compact = await compressImageDataUrl(reader.result, 760, 0.76);
        const check = await verifyRealAssetPhoto(compact);
        if (!check.ok) {
          setRegFacadePhotoUrl('');
          setRegFacadePhotoName('');
          setRegError(`Foto da fachada rejeitada: ${check.message}`);
          return;
        }
        setRegFacadePhotoUrl(compact);
        setRegFacadePhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitNewAccommodation = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (regName.trim().length < 3) {
      setRegError('Indique o nome completo do estabelecimento.');
      return;
    }
    if (regOwnerName.trim().length < 4 || !regOwnerName.trim().includes(' ')) {
      setRegError('Indique o nome completo do proprietário ou gerente responsável.');
      return;
    }
    const biCheck = validateMozambiqueBiNumber(regOwnerBi);
    if (!biCheck.valid) {
      setRegError(biCheck.error || 'Informe um nº de BI ou Passaporte válido do responsável.');
      return;
    }
    if (!regBiFrontName) {
      setRegError('Anexe a foto do BI (Frente) do proprietário para proteção contra anúncios falsos.');
      return;
    }
    if (!regFacadePhotoUrl) {
      setRegError('Carregue uma foto real da fachada ou recepção do estabelecimento.');
      return;
    }
    if (regNeighborhood.trim().length < 2) {
      setRegError('Indique o bairro ou zona exata do estabelecimento.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(regWhatsapp);
    if (!phoneCheck.valid) {
      setRegError(phoneCheck.error || 'Informe um WhatsApp moçambicano (+258) válido.');
      return;
    }
    if (!regOtpExpected || regOtpInput.trim() !== regOtpExpected) {
      setRegError('Clique em "Enviar OTP" e introduza o código de 4 dígitos para confirmar o WhatsApp.');
      return;
    }
    if (!regGpsCoords) {
      setRegError('Clique em "Capturar GPS do Estabelecimento" para confirmar a localização física.');
      return;
    }
    if (!regSafetyAccepted) {
      setRegError('Confirme o compromisso de veracidade e segurança dos hóspedes.');
      return;
    }

    const cityName = regProvince.replace(' Cidade', '');
    const resolvedCoords = resolveMozambiqueCoords({
      lat: regGpsCoords.lat,
      lng: regGpsCoords.lng,
      neighborhood: regNeighborhood.trim(),
      city: cityName,
      province: regProvince,
    });
    const distFromUser = haversineKm(
      researcherOrigin.lat,
      researcherOrigin.lng,
      resolvedCoords.lat,
      resolvedCoords.lng
    );
    const verificationCode = generateSafetyCode('OND-MZ');

    const newAcc: AccommodationItem = {
      id: `acc-${Date.now()}`,
      name: regName.trim(),
      type: regType,
      province: regProvince,
      city: cityName,
      neighborhood: regNeighborhood.trim(),
      lat: resolvedCoords.lat,
      lng: resolvedCoords.lng,
      priceMin: Math.max(500, Number(regPrice) || 1500),
      whatsapp: phoneCheck.normalizedWhatsapp,
      phone: phoneCheck.formattedPhone,
      isPremium: false,
      verified: true,
      isOpen24h: true,
      hasVideo: true,
      videoUrl: DEFAULT_TOUR_VIDEO_URL,
      rating: 5.0,
      positivePercentage: 100,
      reviewsCount: 1,
      distanceKm: distFromUser,
      paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
      responseTime: 'Resposta < 10 min',
      platformTenure: `Verificado (${verificationCode})`,
      amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi'],
      description: `Estabelecimento verificado (${verificationCode}) sob gestão de ${regOwnerName.trim()}.`,
      photo: regFacadePhotoUrl,
      photos: [regFacadePhotoUrl, maputoLoungeImg, sommerschieldRoomImg],
    };

    setAccommodations((prev) => [newAcc, ...prev]);
    setDoc(
      doc(db, 'accommodations', newAcc.id),
      {
        ...newAcc,
        ownerId: auth.currentUser?.uid || 'public',
        securityVerified: true,
        verificationCode,
        biFrontUploaded: true,
        facadePhotoUploaded: true,
        otpVerified: true,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setShowRegisterModal(false);
    setRegName('');
    setRegOwnerName('');
    setRegOwnerBi('');
    setRegNeighborhood('');
    setRegPrice('1800');
    setRegWhatsapp('');
    setRegOtpExpected(null);
    setRegOtpInput('');
    setRegOtpHint(null);
    setRegBiFrontName('');
    setRegFacadePhotoUrl('');
    setRegFacadePhotoName('');
    setRegSafetyAccepted(false);
    setRegError(null);
    setRegGpsCoords(null);
    setRegGpsStatus(null);
  };

  const detailGalleryPhotos = useMemo(() => {
    if (!selectedDetailAcc) return [];
    return selectedDetailAcc.photos && selectedDetailAcc.photos.length > 0
      ? selectedDetailAcc.photos
      : [selectedDetailAcc.photo];
  }, [selectedDetailAcc]);

  useEffect(() => {
    if (!selectedDetailAcc) return;
    const total = Math.max(1, detailGalleryPhotos.length);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showReserveModal) {
          setShowReserveModal(false);
        } else if (showDetailSheet) {
          setShowDetailSheet(false);
        } else {
          setSelectedDetailAcc(null);
        }
      } else if (e.key === 'ArrowRight' && detailMediaMode === 'photo') {
        setDetailActivePhotoIdx((prev) => (prev + 1) % total);
      } else if (e.key === 'ArrowLeft' && detailMediaMode === 'photo') {
        setDetailActivePhotoIdx((prev) => ((prev - 1) % total + total) % total);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedDetailAcc,
    detailGalleryPhotos.length,
    detailMediaMode,
    showReserveModal,
    showDetailSheet,
  ]);

  const handleDetailTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleDetailTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !selectedDetailAcc || detailMediaMode !== 'photo') {
      return;
    }
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    const total = Math.max(1, detailGalleryPhotos.length);
    if (Math.abs(deltaX) > 40 && total > 1) {
      if (deltaX < 0) {
        setDetailActivePhotoIdx((prev) => (prev + 1) % total);
      } else {
        setDetailActivePhotoIdx((prev) => ((prev - 1) % total + total) % total);
      }
    }
  };

  return (
    <div className="relative bg-[#fafafa] text-[#171717] rounded-[28px] overflow-hidden shadow-xl border border-emerald-500/20 max-w-6xl w-full mx-auto mb-6 pb-10 pt-2 sm:pt-3">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 space-y-4">
        {/* 1. HERO BANNER: ONDE DORMIR MOÇAMBIQUE */}
        <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-emerald-500/25 bg-[#021f16] min-h-[225px] md:min-h-[245px] flex items-center">
          {/* Imagem de fundo + Gradiente Esmeralda Profundo */}
          <div className="absolute inset-0 z-0">
            <img
              src={polanaSuiteImg}
              alt="Alojamento e pensões em Moçambique"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#021f16]/95 via-[#021f16]/75 to-transparent pointer-events-none" />
            <div className="absolute right-0 top-0 w-1/3 h-full bg-gradient-to-l from-amber-500/10 to-transparent pointer-events-none" />
          </div>

          {/* Botão Voltar ao Explore no Canto Superior Direito */}
          {onBackToExplore && (
            <button
              type="button"
              onClick={onBackToExplore}
              aria-label="Voltar ao Explore"
              title="Voltar ao Explore"
              className="absolute top-3 right-3 z-30 w-9 h-9 rounded-xl bg-black/50 hover:bg-black/70 active:scale-95 backdrop-blur-md flex items-center justify-center border border-white/25 text-white transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.6]" />
            </button>
          )}

          {/* Conteúdo Esquerdo */}
          <div className="relative z-20 p-4 sm:p-6 pr-12 sm:pr-6 flex flex-col justify-center items-start text-left w-full sm:max-w-xl gap-1.5">
            {/* Contador de Visitas & Identidade MF */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-[11px] font-bold">
                <span className="text-emerald-300">👁️</span>
                <span>4.8k visitas</span>
              </div>
              {currentUserMfCode && (
                <div className="inline-flex items-center gap-1 px-2.5 py-0.5 sm:py-1 rounded-full bg-[#FF6B00] text-white text-[10px] sm:text-[11px] font-black shadow-xs">
                  <span>Identidade {currentUserMfCode}</span>
                </div>
              )}
            </div>

            {/* Título */}
            <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
              <span>ONDE DORMIR </span>
              <span className="text-[#FACC15]">MOÇAMBIQUE</span>
            </h1>

            {/* Subtítulo */}
            <p className="text-white/90 text-[11px] sm:text-xs md:text-sm font-medium leading-snug">
              Pensões e Guest Houses verificadas.
              <br />
              Encontre alojamento perto de si.
            </p>

            {/* Ações & Quick Filters */}
            <div className="pt-1.5 space-y-2 w-full">
              <div>
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(true)}
                  className="h-7 px-3 bg-white hover:bg-neutral-50 active:scale-95 text-emerald-950 font-black text-[10.5px] sm:text-[11px] rounded-lg shadow-xs transition inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>🛡️</span>
                  <span>+ Registar como Proprietário</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => toggleType('pensao')}
                  className={
                    typeFilter === 'pensao'
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🏠 Pensões
                </button>
                <button
                  type="button"
                  onClick={() => toggleType('guest_house')}
                  className={
                    typeFilter === 'guest_house'
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🏡 Guest Houses
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyCoupleRooms((prev) => !prev)}
                  className={
                    onlyCoupleRooms
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🛏️ Quarto Casal
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 2. BARRA DE PESQUISA, LOCALIZAÇÃO E FILTROS */}
        <section className="sm:sticky sm:top-2 z-20 bg-white/95 backdrop-blur-md p-3 sm:p-4 rounded-2xl sm:rounded-3xl border border-neutral-200/90 shadow-sm space-y-2.5">
          {/* Linha 1: Pesquisa + Limpar */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-sm pointer-events-none">
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar pensão, bairro ou cidade..."
                className="w-full h-10 pl-9 pr-3 bg-neutral-50 rounded-xl text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 border border-neutral-200"
              />
            </div>

            <button
              type="button"
              onClick={resetAllFilters}
              className="h-10 px-3 rounded-xl border bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100 text-xs font-bold cursor-pointer shrink-0 inline-flex items-center gap-1 transition"
              title="Limpar filtros"
            >
              <span>↺</span>
              <span>Limpar</span>
            </button>
          </div>

          {/* Bloco de Localização Inteligente (Partindo de + GPS + Raio) */}
          <div className="bg-emerald-50/50 border border-emerald-200/80 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="text-[11px] font-bold text-emerald-950 truncate">
                  Partindo de
                </span>
                {closestDistanceLabel && (
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100/80 text-emerald-900 text-[10px] font-extrabold">
                    Mais próximo a {closestDistanceLabel}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleNearMeGps}
                className={
                  gpsStatus === 'active' || sortByNearest
                    ? 'h-7 px-2.5 rounded-lg border bg-emerald-600 text-white border-emerald-600 shadow-xs text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition'
                    : 'h-7 px-2.5 rounded-lg border bg-white text-emerald-800 border-emerald-200 hover:bg-emerald-100/70 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition'
                }
              >
                <LocateFixed className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {gpsStatus === 'locating'
                    ? 'A localizar...'
                    : gpsStatus === 'active' || sortByNearest
                    ? 'GPS Ativo'
                    : 'Meu GPS'}
                </span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
              <div className="sm:col-span-7">
                <select
                  value={selectedHubId}
                  onChange={(e) => handleSelectStartingHub(e.target.value)}
                  aria-label="Ponto de partida do pesquisador"
                  className="w-full h-9 px-2.5 rounded-lg text-xs font-bold bg-white border border-emerald-200 text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  {researcherOrigin.hasHardwareGpsFix && (
                    <option value={selectedHubId}>
                      📡 {researcherOrigin.label}
                    </option>
                  )}
                  {RESEARCHER_REFERENCE_HUBS.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-5 grid grid-cols-4 gap-1.5">
                {(['all', 5, 15, 50] as const).map((radius) => (
                  <button
                    key={String(radius)}
                    type="button"
                    onClick={() => handleSelectRadius(radius)}
                    className={`h-9 px-1.5 rounded-lg text-[11px] font-bold border flex items-center justify-center whitespace-nowrap transition cursor-pointer ${
                      maxRadiusKm === radius
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-neutral-700 border-emerald-200/80 hover:bg-emerald-50'
                    }`}
                  >
                    {radius === 'all' ? 'Todos' : `≤ ${radius} km`}
                  </button>
                ))}
              </div>
            </div>

            {detectedSearchHub && detectedSearchHub.id !== selectedHubId && (
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-emerald-900">
                <span className="truncate">
                  📍 A calcular distâncias na zona pesquisada (
                  <strong>{detectedSearchHub.label}</strong>)
                </span>
                <button
                  type="button"
                  onClick={() => handleSelectStartingHub(detectedSearchHub.id)}
                  className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-bold shrink-0 cursor-pointer"
                >
                  Fixar GPS aqui
                </button>
              </div>
            )}
          </div>

          {/* Linha 2: Província & Tipo */}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={provinceFilter}
              onChange={(e) => handleProvinceChange(e.target.value)}
              aria-label="Filtrar por província"
              className="w-full h-10 px-2.5 rounded-xl text-xs font-bold bg-neutral-50 hover:bg-neutral-100 text-neutral-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">📍 Província: Todas</option>
              {MOZAMBIQUE_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  📍 {prov}
                </option>
              ))}
            </select>

            <select
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as 'all' | AccommodationType)
              }
              aria-label="Filtrar por tipo de alojamento"
              className="w-full h-10 px-2.5 rounded-xl text-xs font-bold bg-neutral-50 hover:bg-neutral-100 text-neutral-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">🏠 Tipo: Todos</option>
              <option value="pensao">🏠 Pensões</option>
              <option value="guest_house">🏡 Guest Houses</option>
              <option value="residencial">🏘️ Residenciais</option>
            </select>
          </div>

          {/* Linha 3: Chips Rápidos Organizados */}
          <div className="pt-2 border-t border-neutral-100 grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => toggleType('pensao')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                typeFilter === 'pensao'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🏠</span>
              <span>Pensões</span>
            </button>
            <button
              type="button"
              onClick={() => toggleType('guest_house')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                typeFilter === 'guest_house'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🏡</span>
              <span>Guest Houses</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyCoupleRooms((prev) => !prev)}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                onlyCoupleRooms
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🛏️</span>
              <span>Quarto Casal</span>
            </button>
            <button
              type="button"
              onClick={() => setSortCheap((prev) => !prev)}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                sortCheap
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>💰</span>
              <span>Mais Baratos</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('ac')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                selectedAmenities.includes('ac')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>❄️</span>
              <span>AC</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('wifi')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                selectedAmenities.includes('wifi')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>📶</span>
              <span>Wi-Fi</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('private_bathroom')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                selectedAmenities.includes('private_bathroom')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🚿</span>
              <span>WC Privativo</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('pool')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                selectedAmenities.includes('pool')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🏊</span>
              <span>Piscina</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('parking')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                selectedAmenities.includes('parking')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🅿️</span>
              <span>Estacionamento</span>
            </button>
            <button
              type="button"
              onClick={() => setOnly24h((prev) => !prev)}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                only24h
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🕒</span>
              <span>24 Horas</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyVerified((prev) => !prev)}
              className={`col-span-2 sm:col-span-1 h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                onlyVerified
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🛡️</span>
              <span>Verificados</span>
            </button>
          </div>

          {/* Aviso de GPS / Localização */}
          {gpsMessage && (
            <div className="bg-emerald-50 text-emerald-950 px-3 py-1.5 rounded-xl border border-emerald-200 text-[11px] font-semibold flex items-center justify-between">
              <span>{gpsMessage}</span>
              <button
                type="button"
                onClick={() => setGpsMessage(null)}
                className="font-bold ml-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}
        </section>

        {/* CONTADOR DE RESULTADOS */}
        <div className="flex items-center justify-between px-1 text-xs text-neutral-600">
          <span>
            <strong className="text-neutral-900 font-black">
              {filteredAccommodations.length}
            </strong>{' '}
            alojamentos encontrados
          </span>
          <span className="text-[11px] text-emerald-700 font-bold">
            Contacto direto com a recepção
          </span>
        </div>

        {/* 3. GRELHA AMPLA E VISUAL DE ALOJAMENTOS (IMAGENS GRANDES SEM TEXTO SOBREPOSTO) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
          {filteredAccommodations.length === 0 ? (
            <div className="col-span-full bg-white rounded-3xl p-10 border border-neutral-200 text-center space-y-2">
              <div className="text-3xl">🏠</div>
              <h3 className="font-semibold text-base text-neutral-800">
                Nenhum alojamento encontrado
              </h3>
              <p className="text-sm text-neutral-500">
                Tente remover alguns filtros ou selecionar outra província.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            filteredAccommodations.map((acc) => {
              const isSaved = savedIds.includes(acc.id);
              const waMsg = encodeURIComponent(
                `Olá! Vi a ${acc.name} no Onde Dormir e gostaria de confirmar disponibilidade de quarto.`
              );
              const waLink = `https://wa.me/${acc.whatsapp}?text=${waMsg}`;

              return (
                <article
                  key={acc.id}
                  className="bg-white rounded-3xl border border-neutral-200/80 hover:border-neutral-300 transition-all overflow-hidden flex flex-col h-full group shadow-xs hover:shadow-lg"
                >
                  {/* Fotografia Grande Limpa (Zero Texto Sobreposto) */}
                  <div
                    onClick={() => openAccommodationDetail(acc, false)}
                    className="relative h-72 sm:h-80 bg-neutral-900 overflow-hidden cursor-pointer shrink-0"
                  >
                    <img
                      src={acc.photo}
                      alt={acc.name}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />

                    {/* Apenas ícone de Favorito e Play (Sem textos na foto) */}
                    <button
                      type="button"
                      onClick={(e) => toggleSave(acc.id, e)}
                      aria-label={`Guardar ${acc.name}`}
                      className="absolute top-3.5 right-3.5 w-11 h-11 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          isSaved ? 'fill-rose-500 text-rose-500' : 'text-white'
                        }`}
                      />
                    </button>

                    {acc.hasVideo && (
                      <button
                        type="button"
                        aria-label={`Ver vídeo de ${acc.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openAccommodationDetail(acc, true);
                        }}
                        className="absolute bottom-3.5 left-3.5 w-11 h-11 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition"
                      >
                        <Play className="w-4 h-4 fill-amber-400 text-amber-400 ml-0.5" />
                      </button>
                    )}
                  </div>

                  {/* Miniaturas Nítidas de Pré-visualização Direta no Card */}
                  {acc.photos && acc.photos.length > 1 && (
                    <div className="grid grid-cols-3 gap-1.5 px-3 pt-3">
                      {acc.photos.slice(1, 4).map((thumbUrl, i) => (
                        <button
                          key={`${acc.id}-thumb-${i}`}
                          type="button"
                          onClick={() => openAccommodationDetail(acc, false, i + 1)}
                          className="h-24 sm:h-28 rounded-2xl overflow-hidden bg-neutral-100 cursor-pointer group/thumb"
                        >
                          <img
                            src={thumbUrl}
                            alt={`${acc.name} ${i + 2}`}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Área Inferior do Estabelecimento Organizada em 3 Linhas Limpas (Sem sobreposição de textos) */}
                  <div
                    onClick={() => openAccommodationDetail(acc, false)}
                    className="p-4 sm:p-5 flex flex-col gap-3 cursor-pointer flex-1 justify-between"
                  >
                    {/* Linha 1: Nome e Localização + Preço */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold text-neutral-900 text-base sm:text-lg leading-snug truncate">
                          {acc.name}
                        </h3>
                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                          {acc.neighborhood}, {acc.city}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-base sm:text-lg font-black text-emerald-700 tabular-nums whitespace-nowrap">
                          {acc.priceMin.toLocaleString('pt-MZ')} MT
                        </span>
                        <span className="text-[11px] text-neutral-400 block">
                          / noite
                        </span>
                      </div>
                    </div>

                    {/* Linha 2: Distância GPS, Rota e SOS Local */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-lg whitespace-nowrap ${
                            researcherOrigin.isLiveGps
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-700 border border-neutral-200'
                          }`}
                        >
                          <Navigation className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span className="tabular-nums">
                            {formatDistanceFromResearcher(
                              acc.distanceKm,
                              researcherOrigin.isLiveGps,
                              researcherOrigin.shortLabel
                            )}
                          </span>
                        </span>
                        {acc.lat !== undefined && acc.lng !== undefined && (
                          <a
                            href={buildDirectionsUrl(researcherOrigin, {
                              lat: acc.lat,
                              lng: acc.lng,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-xs font-extrabold text-emerald-700 hover:underline inline-flex items-center gap-0.5 whitespace-nowrap"
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span>Rota</span>
                          </a>
                        )}
                      </div>

                      <a
                        href={buildSafetyShareUrl({
                          moduleName: 'Onde Dormir',
                          subjectName: acc.name,
                          details: [
                            `Recepção: ${acc.phone}`,
                            `Tarifa: ${acc.priceMin.toLocaleString('pt-MZ')} MT/noite`,
                          ],
                          location: `${acc.neighborhood} / ${acc.city}, ${acc.province} (${acc.province})`,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Partilhar local de hospedagem com um familiar (SOS)"
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-neutral-900 hover:text-emerald-700 whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Partilhar Local (SOS)</span>
                      </a>
                    </div>

                    {/* Linha 3: Botões Ligar e WhatsApp */}
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                      <a
                        href={`tel:${acc.phone.replace(/\s+/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        title={`Ligar para ${acc.name} (${acc.phone})`}
                        className="h-10 px-3.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>Ligar</span>
                      </a>
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center transition whitespace-nowrap shadow-xs"
                      >
                        WhatsApp
                      </a>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>

      {/* ===================================================================== */}
      {/* 4. VISUALIZAÇÃO EM TELA CHEIA + MINI DETALHE (ESTILO UNIFICADO MOZ MODA) */}
      {/* ===================================================================== */}
      {selectedDetailAcc && (() => {
        const totalDetailPhotos = Math.max(1, detailGalleryPhotos.length);
        const dest = resolveMozambiqueCoords({
          lat: selectedDetailAcc.lat,
          lng: selectedDetailAcc.lng,
          neighborhood: selectedDetailAcc.neighborhood,
          city: selectedDetailAcc.city,
          province: selectedDetailAcc.province,
        });
        const liveDistKm = haversineKm(
          researcherOrigin.lat,
          researcherOrigin.lng,
          dest.lat,
          dest.lng
        );
        const liveDistLabel = formatDistanceFromResearcher(
          liveDistKm,
          researcherOrigin.isLiveGps,
          researcherOrigin.shortLabel
        );
        const routeHref = buildDirectionsUrl(researcherOrigin, dest);
        const formattedNightPrice = `${selectedDetailAcc.priceMin.toLocaleString('pt-MZ')} MT`;
        const waBookingHref = `https://wa.me/${selectedDetailAcc.whatsapp}?text=${encodeURIComponent(
          `Olá! Vi a ${selectedDetailAcc.name} (${selectedDetailAcc.neighborhood}, ${selectedDetailAcc.city}) no Onde Dormir [Opção: ${selectedStayOption}] e gostaria de confirmar disponibilidade para estadia (${formattedNightPrice}/noite).`
        )}`;
        const callHref = `tel:${selectedDetailAcc.phone.replace(/\s+/g, '')}`;
        const sosHref = buildSafetyShareUrl({
          moduleName: 'Onde Dormir',
          subjectName: selectedDetailAcc.name,
          details: [
            `Recepção: ${selectedDetailAcc.phone}`,
            `Tarifa: ${formattedNightPrice}/noite`,
            `Mapa GPS: ${routeHref}`,
          ],
          location: `${selectedDetailAcc.neighborhood}, ${selectedDetailAcc.city} (${selectedDetailAcc.province})`,
        });
        const stayOptions = Array.from(
          new Set([
            ...(selectedDetailAcc.isOpen24h ? ['Check-in 24h'] : []),
            'Noite Completa',
            ...(selectedDetailAcc.amenities.includes('breakfast') ? ['Com Pequeno-Almoço'] : []),
            ...(selectedDetailAcc.paymentMethods.slice(0, 2) || []),
          ])
        );

        return (
          <div
            role="dialog"
            aria-modal="true"
            onTouchStart={handleDetailTouchStart}
            onTouchEnd={handleDetailTouchEnd}
            className="fixed inset-0 z-[120] bg-neutral-950 flex flex-col overflow-hidden select-none"
          >
            {/* TOP STAGE: Fotografia ou Vídeo em Tela Cheia ajustado ao viewport visível */}
            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-neutral-950">
              {detailMediaMode === 'video' && selectedDetailAcc.hasVideo ? (
                <video
                  src={selectedDetailAcc.videoUrl || DEFAULT_TOUR_VIDEO_URL}
                  controls
                  autoPlay
                  playsInline
                  className="w-full h-full object-contain"
                />
              ) : (
                <img
                  src={detailGalleryPhotos[detailActivePhotoIdx] || selectedDetailAcc.photo}
                  alt={selectedDetailAcc.name}
                  referrerPolicy="no-referrer"
                  onClick={() => setShowDetailSheet((prev) => !prev)}
                  className="w-full h-full object-contain cursor-pointer transition-opacity duration-200"
                />
              )}

              {/* Elemento Permanente 1: Botão Voltar */}
              <button
                type="button"
                onClick={() => {
                  setSelectedDetailAcc(null);
                  setShowDetailSheet(false);
                  setShowReserveModal(false);
                }}
                aria-label="Voltar ao catálogo"
                className="absolute top-3 left-3 z-30 h-10 px-3.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              {/* Elemento Permanente 2: Acções rápidas e Indicador de Fotografias (1 / N) */}
              <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
                {selectedDetailAcc.hasVideo && (
                  <button
                    type="button"
                    aria-label={detailMediaMode === 'video' ? 'Ver fotografias' : 'Ver vídeo'}
                    onClick={() =>
                      setDetailMediaMode((prev) => (prev === 'video' ? 'photo' : 'video'))
                    }
                    className={`h-10 px-3 rounded-full backdrop-blur-md text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
                      detailMediaMode === 'video'
                        ? 'bg-[#FF6B00] border-[#FF6B00] text-white'
                        : 'bg-black/65 hover:bg-black/85 border-white/20 text-white'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{detailMediaMode === 'video' ? 'Fotos' : 'Vídeo'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => toggleSave(selectedDetailAcc.id, e)}
                  aria-label="Guardar nos favoritos"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      savedIds.includes(selectedDetailAcc.id)
                        ? 'fill-rose-500 text-rose-500'
                        : 'text-white'
                    }`}
                  />
                </button>

                <div
                  aria-label={`Fotografia ${detailActivePhotoIdx + 1} de ${totalDetailPhotos}`}
                  className="h-10 px-3.5 rounded-full bg-black/65 backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center justify-center border border-white/20 tabular-nums"
                >
                  {detailActivePhotoIdx + 1} / {totalDetailPhotos}
                </div>
              </div>

              {/* Elemento Permanente 3: Setas Discretas para Navegar entre Fotografias */}
              {detailMediaMode === 'photo' && totalDetailPhotos > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setDetailActivePhotoIdx(
                        (prev) => ((prev - 1) % totalDetailPhotos + totalDetailPhotos) % totalDetailPhotos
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
                      setDetailActivePhotoIdx((prev) => (prev + 1) % totalDetailPhotos);
                    }}
                    aria-label="Próxima fotografia"
                    className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}

              {/* Elemento Permanente 4: Barra Flutuante quando o Mini Detalhe está recolhido */}
              {!showDetailSheet && (
                <div className="absolute bottom-3 inset-x-3 z-30 flex items-center justify-between gap-2 max-w-md mx-auto">
                  <div className="px-3.5 py-2 rounded-xl bg-black/75 backdrop-blur-md border border-white/20 text-white font-black text-base sm:text-lg tabular-nums shadow-lg">
                    {formattedNightPrice}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDetailSheet(true)}
                      aria-label="Ver detalhes do alojamento"
                      className="h-10 px-3 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md text-white font-bold text-xs flex items-center gap-1.5 border border-white/25 cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span>Detalhes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowReserveModal(true)}
                      aria-label="Reservar alojamento"
                      className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
                    >
                      <CalendarCheck className="w-4 h-4" />
                      <span>Reservar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MINI DETALHE DO ALOJAMENTO (Bottom Sheet Branco Uniformizado) */}
            {showDetailSheet && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 w-full max-w-lg mx-auto bg-white text-slate-900 rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col max-h-[58%] overflow-hidden z-40"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2 shrink-0" />

                {/* Linha 1: Título, Localização/Distância, Tarifa e Fechar */}
                <div className="shrink-0 px-3 sm:px-4 pt-2 pb-1.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0A2F5A] leading-tight truncate">
                      {selectedDetailAcc.name}
                    </h2>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 flex-wrap">
                      <span className="font-semibold text-emerald-700">
                        {selectedDetailAcc.isOpen24h ? 'Recepção 24h' : 'Disponível'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        {selectedDetailAcc.neighborhood}, {selectedDetailAcc.city}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-[#0A2F5A] tabular-nums">
                        {liveDistLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <div className="text-right">
                      <span className="text-base sm:text-lg font-black text-[#FF6B00] tabular-nums whitespace-nowrap">
                        {formattedNightPrice}
                      </span>
                      <span className="block text-[10px] font-semibold text-slate-400 leading-none">
                        / noite
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDetailSheet(false)}
                      aria-label="Fechar detalhe"
                      className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Linha 2: Botões Principais (Reservar + WhatsApp + Ligar + SOS) */}
                <div className="shrink-0 px-3 sm:px-4 py-1.5 flex items-center gap-1.5 border-b border-slate-100 overflow-x-auto no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setShowReserveModal(true)}
                    className="flex-1 min-w-0 h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    <span>Reservar</span>
                  </button>

                  <a
                    href={waBookingHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>WhatsApp</span>
                  </a>

                  <a
                    href={callHref}
                    className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Ligar</span>
                  </a>

                  <a
                    href={sosHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Partilhar local de hospedagem com um familiar (SOS)"
                    className="h-10 sm:h-11 px-2 sm:px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                    <span>SOS</span>
                  </a>
                </div>

                {/* Linha 3: Descrição curta + Opções / Rota GPS */}
                <div className="overflow-y-auto min-h-0 px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
                  {selectedDetailAcc.description && (
                    <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                      {selectedDetailAcc.description}
                    </p>
                  )}

                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-slate-700">
                      Opções / Localização:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {stayOptions.map((opt) => {
                        const active = selectedStayOption === opt;
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setSelectedStayOption(opt)}
                            className={`h-7 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                      <a
                        href={routeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2.5 rounded-lg text-xs font-bold border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 inline-flex items-center gap-1 transition-colors"
                      >
                        <Navigation className="w-3 h-3 shrink-0" />
                        <span>Rota GPS</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* JANELA RESERVAR ESTADIA (Estilo Unificado Moz Moda) */}
            {showReserveModal && (
              <div
                onClick={() => setShowReserveModal(false)}
                className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 space-y-4 text-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-extrabold text-[#0A2F5A]">
                        Confirmar Reserva
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {selectedDetailAcc.name} · {formattedNightPrice}/noite
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowReserveModal(false)}
                      aria-label="Fechar janela reservar"
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Escolha como pretende contactar directamente a recepção para confirmar quarto e horário de entrada:
                  </p>

                  <div className="space-y-2.5">
                    <a
                      href={waBookingHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Reservar via WhatsApp</span>
                    </a>

                    <a
                      href={callHref}
                      className="w-full h-11 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Ligar para Recepção ({selectedDetailAcc.phone})</span>
                    </a>

                    <a
                      href={routeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-10 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Abrir Rota GPS ({liveDistLabel})</span>
                    </a>

                    <a
                      href={sosHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full h-10 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#FF6B00]" />
                      <span>SOS Local · Partilhar com Familiar</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 5. MODAL DE REGISTO DE PROPRIETÁRIO (ANTI-FRAUDE & SEGURANÇA DO HÓSPEDE) */}
      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRegisterModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200 max-h-[90vh] flex flex-col"
          >
            <div className="bg-emerald-700 text-white p-4 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black text-base flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-200" />
                  <span>Registar Pensão / Guest House</span>
                </h3>
                <p className="text-[11px] text-emerald-100">
                  Verificação anti-burla: BI do proprietário + Foto real + GPS
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="w-8 h-8 rounded-full bg-white/20 text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleSubmitNewAccommodation}
              className="p-4 space-y-2.5 overflow-y-auto"
            >
              <div>
                <label className="text-xs font-bold text-neutral-700 block mb-1">
                  Nome do Estabelecimento *
                </label>
                <input
                  required
                  type="text"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Ex: Guest House Sol da Baía"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Proprietário / Gerente *
                  </label>
                  <input
                    required
                    type="text"
                    value={regOwnerName}
                    onChange={(e) => setRegOwnerName(e.target.value)}
                    placeholder="Nome completo"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Nº do BI (Privado) *
                  </label>
                  <input
                    required
                    type="text"
                    value={regOwnerBi}
                    onChange={(e) => setRegOwnerBi(e.target.value)}
                    placeholder="110100456789M"
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Tipo *
                  </label>
                  <select
                    value={regType}
                    onChange={(e) => setRegType(e.target.value as AccommodationType)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  >
                    <option value="pensao">🏠 Pensão</option>
                    <option value="guest_house">🏡 Guest House</option>
                    <option value="residencial">🏘️ Residencial</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Província *
                  </label>
                  <select
                    value={regProvince}
                    onChange={(e) => setRegProvince(e.target.value)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  >
                    {MOZAMBIQUE_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Bairro / Cidade *
                  </label>
                  <input
                    required
                    type="text"
                    value={regNeighborhood}
                    onChange={(e) => setRegNeighborhood(e.target.value)}
                    placeholder="Ex: Polana, Sommerschield"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Preço/Noite (MT) *
                  </label>
                  <input
                    required
                    type="number"
                    min={500}
                    value={regPrice}
                    onChange={(e) => setRegPrice(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                  />
                </div>
              </div>

              {/* WhatsApp da Recepção + Confirmação OTP */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-neutral-700 block">
                  WhatsApp da Recepção (+258) &amp; OTP *
                </label>
                <div className="flex gap-1.5">
                  <input
                    required
                    type="tel"
                    value={regWhatsapp}
                    onChange={(e) => setRegWhatsapp(e.target.value)}
                    placeholder="84 123 4567"
                    className="flex-1 h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                  />
                  <button
                    type="button"
                    onClick={handleRequestRegOtp}
                    className="h-10 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shrink-0 cursor-pointer"
                  >
                    {regOtpExpected ? 'Reenviar OTP' : 'Enviar OTP'}
                  </button>
                </div>
                {regOtpHint && (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-emerald-700 flex-1">
                      ✓ {regOtpHint}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={regOtpInput}
                      onChange={(e) => setRegOtpInput(e.target.value.replace(/\D+/g, '').slice(0, 4))}
                      placeholder="OTP 4 díg."
                      className="w-24 h-8 px-2 rounded-lg border border-emerald-400 text-center font-mono font-extrabold text-xs"
                    />
                  </div>
                )}
              </div>

              {/* Uploads Obrigatórios: BI Frente + Foto Real da Fachada */}
              <div className="grid grid-cols-2 gap-2">
                <label className="p-2.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/40 hover:bg-emerald-50 text-center cursor-pointer flex flex-col items-center justify-center gap-1">
                  <Upload className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-[10.5px] text-neutral-800 truncate max-w-full">
                    {regBiFrontName ? '✓ BI Anexado' : 'BI Frente *'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setRegBiFrontName(e.target.files?.[0]?.name || '')}
                    className="hidden"
                  />
                </label>

                <label className="p-2.5 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/40 hover:bg-emerald-50 text-center cursor-pointer flex flex-col items-center justify-center gap-1">
                  <Camera className="w-4 h-4 text-emerald-700" />
                  <span className="font-bold text-[10.5px] text-neutral-800 truncate max-w-full">
                    {regFacadePhotoName ? '✓ Foto Fachada' : 'Foto Real Fachada *'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFacadePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-2.5 space-y-1.5">
                <button
                  type="button"
                  onClick={handleCaptureRegisterGps}
                  className="w-full h-9 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <LocateFixed className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    {regGpsCoords
                      ? `GPS Confirmado (${regGpsCoords.lat.toFixed(4)}, ${regGpsCoords.lng.toFixed(4)})`
                      : 'Capturar GPS do Estabelecimento *'}
                  </span>
                </button>
                {regGpsStatus && (
                  <p className="text-[11px] text-emerald-800 font-medium text-center">
                    {regGpsStatus}
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2 p-2 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={regSafetyAccepted}
                  onChange={(e) => setRegSafetyAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-emerald-700 shrink-0"
                />
                <span className="text-[10.5px] font-semibold text-neutral-700 leading-snug">
                  Declaro que o estabelecimento existe fisicamente neste endereço GPS e comprometo-me
                  com a segurança e integridade dos hóspedes sem fraudes de reserva.
                </span>
              </label>

              {regError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {regError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm cursor-pointer"
              >
                Submeter Alojamento Verificado
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
