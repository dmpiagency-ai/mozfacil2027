import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Heart,
  X,
  MapPin,
  ChevronLeft,
  ChevronRight,
  Navigation,
  LocateFixed,
  ShieldCheck,
  Camera,
  Upload,
  Phone,
  Share2,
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
import {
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
  generateSafetyCode,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  validateMozambiquePlate,
  verifyIdentityPhoto,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';

export type VehicleCategory = '4x4' | 'suv' | 'carrinha' | 'economico';
export type RentalMode = 'self_drive' | 'with_driver';

export interface RentACarVehicle {
  id: string;
  model: string;
  brand: string;
  category: VehicleCategory;
  categoryLabel: string;
  city: string;
  neighborhood: string;
  province: string;
  lat?: number;
  lng?: number;
  plateNumber: string;
  ownerName: string;
  ownerRating: number;
  vehicleRating: number;
  reviewsCount: number;
  seats: number;
  transmission: 'Automático' | 'Manual';
  fuel: 'Gasóleo' | 'Gasolina';
  withDriverAvailable: boolean;
  ratePerDay: number;
  verified: boolean;
  isPremium?: boolean;
  tenure: string;
  phone: string;
  whatsapp: string;
  description: string;
  photo: string;
  photos: string[];
}

export interface VerifiedRenterProfile {
  name: string;
  bi: string;
  phone: string;
  mode: RentalMode;
  license: string | null;
  code: string;
}

interface RentACarModuleProps {
  onBackToExplore?: () => void;
}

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

const CATEGORY_LABELS: Record<VehicleCategory, string> = {
  '4x4': '4x4 Todo-o-Terreno',
  suv: 'SUV Executivo',
  carrinha: 'Pickups & Carrinhas',
  economico: 'Económicos / Sedans',
};

const INITIAL_VEHICLES: RentACarVehicle[] = [
  {
    id: 'car-1',
    model: 'Toyota Hilux Revo 2.8 GD-6 4x4',
    brand: 'Toyota',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Maputo',
    neighborhood: 'Polana Cimento',
    province: 'Maputo Cidade',
    lat: -25.9685,
    lng: 32.5932,
    plateNumber: 'AKZ-842-MC',
    ownerName: 'Frota Índico Executiva',
    ownerRating: 4.9,
    vehicleRating: 4.9,
    reviewsCount: 38,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 6500,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 310 8899',
    whatsapp: '258843108899',
    description:
      'Pickup 4x4 cabine dupla equipada para viagens interprovinciais, obras e turismo costeiro (Ponta do Ouro, Bilene, Vilankulo). Ar condicionado dual-zone e seguro contra todos os riscos.',
    photo:
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-2',
    model: 'Toyota Prado TXL Land Cruiser',
    brand: 'Toyota',
    category: 'suv',
    categoryLabel: 'SUV Executivo',
    city: 'Maputo',
    neighborhood: 'Sommerschield',
    province: 'Maputo Cidade',
    lat: -25.9553,
    lng: 32.5966,
    plateNumber: 'ALH-120-MC',
    ownerName: 'Maputo VIP Motors',
    ownerRating: 4.8,
    vehicleRating: 4.9,
    reviewsCount: 24,
    seats: 7,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 8500,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 82 400 7711',
    whatsapp: '258824007711',
    description:
      'SUV executivo de 7 lugares com interior em couro, ideal para delegações, eventos diplomáticos e viagens familiares com máximo conforto.',
    photo:
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-3',
    model: 'Toyota Ractis / Vitz Económico',
    brand: 'Toyota',
    category: 'economico',
    categoryLabel: 'Económicos / Sedans',
    city: 'Beira',
    neighborhood: 'Ponta Gêa',
    province: 'Sofala',
    lat: -19.8465,
    lng: 34.8435,
    plateNumber: 'AFI-509-SF',
    ownerName: 'Auto Beira Aluguer',
    ownerRating: 4.6,
    vehicleRating: 4.7,
    reviewsCount: 31,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasolina',
    withDriverAvailable: false,
    ratePerDay: 2500,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 86 910 2233',
    whatsapp: '258869102233',
    description:
      'Viatura super económica para deslocações urbanas na cidade da Beira e arredores. Baixo consumo de combustível e ar condicionado gelado.',
    photo:
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-4',
    model: 'Ford Ranger Wildtrak 4x4',
    brand: 'Ford',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Vilankulo',
    neighborhood: 'Praia do Tofo',
    province: 'Inhambane',
    lat: -23.8569,
    lng: 35.5453,
    plateNumber: 'AJM-901-IB',
    ownerName: 'Bazaruto Safari Rent',
    ownerRating: 4.9,
    vehicleRating: 4.8,
    reviewsCount: 19,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 6000,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 702 1190',
    whatsapp: '258847021190',
    description:
      'Preparada para areia e estradas costeiras de Inhambane, Tofo e Vilankulo. Disponível em regime Self-Drive ou com motorista guia local.',
    photo:
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-5',
    model: 'Nissan Navara PRO-4X Cabine Dupla',
    brand: 'Nissan',
    category: 'carrinha',
    categoryLabel: 'Pickups & Carrinhas',
    city: 'Matola',
    neighborhood: 'Matola A',
    province: 'Maputo Província',
    lat: -25.9645,
    lng: 32.4612,
    plateNumber: 'AMM-310-MP',
    ownerName: 'Matola Frota Logística',
    ownerRating: 4.8,
    vehicleRating: 4.8,
    reviewsCount: 27,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 5200,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 84 550 3210',
    whatsapp: '258845503210',
    description:
      'Carrinha robusta e confortável na Cidade da Matola, pronta para trabalho, transporte executivo e viagens familiares.',
    photo:
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-6',
    model: 'Toyota Fortuner 2.8 GD-6',
    brand: 'Toyota',
    category: 'suv',
    categoryLabel: 'SUV Executivo',
    city: 'Nampula',
    neighborhood: 'Muahivire',
    province: 'Nampula',
    lat: -15.1135,
    lng: 39.2695,
    plateNumber: 'ANP-704-NP',
    ownerName: 'Norte Rent-a-Car',
    ownerRating: 4.9,
    vehicleRating: 4.9,
    reviewsCount: 21,
    seats: 7,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 7200,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 820 4410',
    whatsapp: '258848204410',
    description:
      'SUV de 7 lugares disponível no centro de Nampula e corredor de Nacala, com motorista opcional e assistência 24 horas.',
    photo:
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-7',
    model: 'Mitsubishi Triton L200 4x4',
    brand: 'Mitsubishi',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Pemba',
    neighborhood: 'Wimbe',
    province: 'Cabo Delgado',
    lat: -12.9695,
    lng: 40.5485,
    plateNumber: 'ACD-218-CD',
    ownerName: 'Wimbe Motors Lda',
    ownerRating: 4.8,
    vehicleRating: 4.8,
    reviewsCount: 16,
    seats: 5,
    transmission: 'Manual',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 5900,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 84 912 3300',
    whatsapp: '258849123300',
    description:
      '4x4 preparada para projetos, turismo e deslocações em Pemba e Cabo Delgado, com manutenção certificada.',
    photo:
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-8',
    model: 'Honda Fit / Sedan Económico',
    brand: 'Honda',
    category: 'economico',
    categoryLabel: 'Económicos / Sedans',
    city: 'Maputo',
    neighborhood: 'Alto Maé',
    province: 'Maputo Cidade',
    lat: -25.9665,
    lng: 32.567,
    plateNumber: 'ALC-409-MC',
    ownerName: 'Maputo City Drive',
    ownerRating: 4.7,
    vehicleRating: 4.7,
    reviewsCount: 29,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasolina',
    withDriverAvailable: true,
    ratePerDay: 2200,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 611 9080',
    whatsapp: '258846119080',
    description:
      'Compacto, ágil e muito económico para circular em Maputo e Matola, com ar condicionado e entrega rápida.',
    photo:
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-9',
    model: 'Toyota Hilux D-4D 4x4 Cabine Dupla',
    brand: 'Toyota',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Xai-Xai',
    neighborhood: 'Praia de Xai-Xai',
    province: 'Gaza',
    lat: -25.0519,
    lng: 33.6442,
    plateNumber: 'AGZ-512-GZ',
    ownerName: 'Limpopo Auto Rent',
    ownerRating: 4.8,
    vehicleRating: 4.8,
    reviewsCount: 18,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 5800,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 602 4411',
    whatsapp: '258846024411',
    description:
      '4x4 ideal para deslocações em Xai-Xai, Bilene e toda a província de Gaza, disponível com ou sem motorista.',
    photo:
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-10',
    model: 'Ford Ranger XLT 3.2 4x4',
    brand: 'Ford',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Tete',
    neighborhood: 'Chingodzi',
    province: 'Tete',
    lat: -16.1564,
    lng: 33.5867,
    plateNumber: 'ATT-890-TT',
    ownerName: 'Zambeze Fleet Lda',
    ownerRating: 4.9,
    vehicleRating: 4.8,
    reviewsCount: 22,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 6200,
    verified: true,
    isPremium: true,
    tenure: 'Na plataforma há 2 anos',
    phone: '+258 84 733 1900',
    whatsapp: '258847331900',
    description:
      'Pickup 4x4 preparada para o corredor de Tete, Moatize e Songo com ar condicionado reforçado e assistência técnica.',
    photo:
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-11',
    model: 'Toyota Prado VX Executivo',
    brand: 'Toyota',
    category: 'suv',
    categoryLabel: 'SUV Executivo',
    city: 'Quelimane',
    neighborhood: 'Centro Urbano',
    province: 'Zambézia',
    lat: -17.8786,
    lng: 36.8883,
    plateNumber: 'AZB-304-ZB',
    ownerName: 'Bons Sinais Rent-a-Car',
    ownerRating: 4.8,
    vehicleRating: 4.8,
    reviewsCount: 15,
    seats: 7,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 6800,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 84 519 8200',
    whatsapp: '258845198200',
    description:
      'SUV espaçoso em Quelimane para viagens executivas, missões empresariais e deslocações na Zambézia.',
    photo:
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-12',
    model: 'Isuzu D-Max 4x4 Cabine Dupla',
    brand: 'Isuzu',
    category: 'carrinha',
    categoryLabel: 'Pickups & Carrinhas',
    city: 'Chimoio',
    neighborhood: 'Bairro 2',
    province: 'Manica',
    lat: -19.1164,
    lng: 33.4833,
    plateNumber: 'AMN-615-MN',
    ownerName: 'Chimoio Auto Frota',
    ownerRating: 4.7,
    vehicleRating: 4.8,
    reviewsCount: 14,
    seats: 5,
    transmission: 'Automático',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 5400,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 84 490 6711',
    whatsapp: '258844906711',
    description:
      'Carrinha 4x4 económica e potente em Chimoio, excelente para trabalho, turismo e corredor da Beira/Manica.',
    photo:
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    ],
  },
  {
    id: 'car-13',
    model: 'Toyota Land Cruiser Hardtop 4x4',
    brand: 'Toyota',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Lichinga',
    neighborhood: 'Sanjala',
    province: 'Niassa',
    lat: -13.3128,
    lng: 35.2406,
    plateNumber: 'ANS-207-NS',
    ownerName: 'Planalto Rent-a-Car',
    ownerRating: 4.8,
    vehicleRating: 4.9,
    reviewsCount: 12,
    seats: 5,
    transmission: 'Manual',
    fuel: 'Gasóleo',
    withDriverAvailable: true,
    ratePerDay: 6100,
    verified: true,
    isPremium: false,
    tenure: 'Na plataforma há 1 ano',
    phone: '+258 84 890 1244',
    whatsapp: '258848901244',
    description:
      'Viatura 4x4 de alta resistência em Lichinga, preparada para deslocações interdistritais e projetos no Niassa.',
    photo:
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=1000&q=85',
    ],
  },
];

export const RentACarModule: React.FC<RentACarModuleProps> = ({ onBackToExplore }) => {
  const [vehicles, setVehicles] = useState<RentACarVehicle[]>(INITIAL_VEHICLES);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | VehicleCategory>('all');
  const [maxRadiusKm, setMaxRadiusKm] = useState<'all' | 5 | 15 | 50>('all');
  const [onlyWithDriver, setOnlyWithDriver] = useState(false);
  const [onlyAutomatic, setOnlyAutomatic] = useState(false);
  const [sortCheap, setSortCheap] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const {
    gpsStatus,
    gpsMessage,
    setGpsMessage,
    sortByNearest,
    setSortByNearest,
    syncHubWithProvince,
    activateGps,
    researcherOrigin,
  } = useSmartResearcherGps('maputo_polana');

  // Detail modal state (Estilo Unificado Moz Moda)
  const [activeVehicle, setActiveVehicle] = useState<RentACarVehicle | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);
  const [showDetailSheet, setShowDetailSheet] = useState<boolean>(true);
  const [showReserveModal, setShowReserveModal] = useState<boolean>(false);
  const [selectedDriveOption, setSelectedDriveOption] = useState<string>('Condução Própria');
  const touchStartXRef = useRef<number | null>(null);

  // Renter Verification state (Anti-Roubo de Viaturas)
  const [verifiedRenter, setVerifiedRenter] = useState<VerifiedRenterProfile | null>(null);
  const [showRenterVerifyModal, setShowRenterVerifyModal] = useState(false);
  const [rentalMode, setRentalMode] = useState<RentalMode>('self_drive');
  const [biFrontLoaded, setBiFrontLoaded] = useState(false);
  const [biBackLoaded, setBiBackLoaded] = useState(false);
  const [licenseLoaded, setLicenseLoaded] = useState(false);
  const [renterSelfieVerified, setRenterSelfieVerified] = useState(false);
  const [renterSelfieStatus, setRenterSelfieStatus] = useState<string | null>(null);
  const [renterLicenseNumber, setRenterLicenseNumber] = useState('');
  const [renterFullName, setRenterFullName] = useState('');
  const [renterBiNumber, setRenterBiNumber] = useState('');
  const [renterPhone, setRenterPhone] = useState('');
  const [renterError, setRenterError] = useState<string | null>(null);
  const [pendingContact, setPendingContact] = useState<{
    car: RentACarVehicle;
    type: 'call' | 'whatsapp';
  } | null>(null);

  // Owner Add Vehicle modal state (Anti-Frota Falsa & Anti-Viatura Furtada)
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [newCarModel, setNewCarModel] = useState('');
  const [newCarOwnerName, setNewCarOwnerName] = useState('');
  const [newCarOwnerBi, setNewCarOwnerBi] = useState('');
  const [newCarCategory, setNewCarCategory] = useState<VehicleCategory>('4x4');
  const [newCarProvince, setNewCarProvince] = useState('Maputo Cidade');
  const [newCarNeighborhood, setNewCarNeighborhood] = useState('');
  const [newCarRate, setNewCarRate] = useState('4500');
  const [newCarPlate, setNewCarPlate] = useState('');
  const [newCarWhatsapp, setNewCarWhatsapp] = useState('');
  const [newCarOwnerBiFile, setNewCarOwnerBiFile] = useState('');
  const [newCarLivreteFile, setNewCarLivreteFile] = useState('');
  const [newCarPhotoUrl, setNewCarPhotoUrl] = useState('');
  const [newCarPhotoName, setNewCarPhotoName] = useState('');
  const [newCarOwnershipAccepted, setNewCarOwnershipAccepted] = useState(false);
  const [newCarError, setNewCarError] = useState<string | null>(null);
  const [newCarGpsCoords, setNewCarGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [newCarGpsStatus, setNewCarGpsStatus] = useState<string | null>(null);

  const toggleCategory = (cat: VehicleCategory) => {
    setCategoryFilter((prev) => (prev === cat ? 'all' : cat));
  };

  // Persistência em Tempo Real (Firestore) — Frota Rent-a-Car
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'rentacar_vehicles'),
      (snap) => {
        if (snap.empty) return;
        const remoteCars: RentACarVehicle[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<RentACarVehicle>;
          if (data && data.model && data.province) {
            const cat: VehicleCategory =
              data.category === 'suv' ||
              data.category === 'carrinha' ||
              data.category === 'economico'
                ? data.category
                : '4x4';
            remoteCars.push({
              id: data.id || docSnap.id,
              model: String(data.model),
              brand: String(data.brand || String(data.model).split(' ')[0] || 'Viatura'),
              category: cat,
              categoryLabel: String(data.categoryLabel || CATEGORY_LABELS[cat]),
              city: String(data.city || data.province),
              neighborhood: String(data.neighborhood || data.city || data.province),
              province: String(data.province),
              lat: typeof data.lat === 'number' ? data.lat : undefined,
              lng: typeof data.lng === 'number' ? data.lng : undefined,
              plateNumber: String(data.plateNumber || 'AMP-000-MC'),
              ownerName: String(data.ownerName || 'Frota Verificada'),
              ownerRating: Number(data.ownerRating) || 4.9,
              vehicleRating: Number(data.vehicleRating) || 4.9,
              reviewsCount: Number(data.reviewsCount) || 1,
              seats: Number(data.seats) || 5,
              transmission: data.transmission === 'Manual' ? 'Manual' : 'Automático',
              fuel: data.fuel === 'Gasolina' ? 'Gasolina' : 'Gasóleo',
              withDriverAvailable: data.withDriverAvailable !== false,
              ratePerDay: Number(data.ratePerDay) || 4500,
              verified: data.verified !== false,
              isPremium: Boolean(data.isPremium),
              tenure: String(data.tenure || 'Verificado na plataforma'),
              phone: String(data.phone || ''),
              whatsapp: String(data.whatsapp || ''),
              description: String(data.description || ''),
              photo: String(
                data.photo ||
                  'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85'
              ),
              photos:
                Array.isArray(data.photos) && data.photos.length > 0
                  ? data.photos
                  : [
                      String(
                        data.photo ||
                          'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=85'
                      ),
                    ],
            });
          }
        });
        if (remoteCars.length > 0) {
          setVehicles((prev) => {
            const byId = new Map<string, RentACarVehicle>();
            remoteCars.forEach((c) => byId.set(c.id, c));
            prev.forEach((c) => {
              if (!byId.has(c.id)) byId.set(c.id, c);
            });
            INITIAL_VEHICLES.forEach((c) => {
              if (!byId.has(c.id)) byId.set(c.id, c);
            });
            return Array.from(byId.values());
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const toggleSave = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleToggleNearMeGps = () => {
    activateGps({ enableSort: true });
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
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setProvinceFilter('all');
    setCategoryFilter('all');
    setMaxRadiusKm('all');
    setOnlyWithDriver(false);
    setOnlyAutomatic(false);
    setSortCheap(false);
    setSortByNearest(true);
    setGpsMessage(null);
  };

  const detectedSearchHub = useMemo(
    () => detectHubFromSearchQuery(searchQuery),
    [searchQuery]
  );

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const effectiveOrigin =
      q && detectedSearchHub
        ? { lat: detectedSearchHub.lat, lng: detectedSearchHub.lng }
        : { lat: researcherOrigin.lat, lng: researcherOrigin.lng };

    const list = vehicles
      .map((car) => {
        const coords = resolveMozambiqueCoords({
          lat: car.lat,
          lng: car.lng,
          neighborhood: car.neighborhood,
          city: car.city,
          province: car.province,
        });
        const distanceKm = haversineKm(
          effectiveOrigin.lat,
          effectiveOrigin.lng,
          coords.lat,
          coords.lng
        );
        return {
          ...car,
          lat: coords.lat,
          lng: coords.lng,
          distanceKm,
        };
      })
      .filter((car) => {
        if (provinceFilter !== 'all' && car.province !== provinceFilter) return false;
        if (categoryFilter !== 'all' && car.category !== categoryFilter) return false;
        if (onlyWithDriver && !car.withDriverAvailable) return false;
        if (onlyAutomatic && car.transmission !== 'Automático') return false;
        if (maxRadiusKm !== 'all' && car.distanceKm > maxRadiusKm) return false;
        if (q) {
          const hay =
            `${car.model} ${car.brand} ${car.neighborhood} ${car.city} ${car.province} ${car.categoryLabel} ${car.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    list.sort((a, b) => {
      if (sortCheap) return a.ratePerDay - b.ratePerDay;
      if (sortByNearest || researcherOrigin.isLiveGps) {
        return a.distanceKm - b.distanceKm;
      }
      if (a.isPremium && !b.isPremium) return -1;
      if (!a.isPremium && b.isPremium) return 1;
      return a.distanceKm - b.distanceKm;
    });

    return list;
  }, [
    vehicles,
    searchQuery,
    detectedSearchHub,
    provinceFilter,
    categoryFilter,
    onlyWithDriver,
    onlyAutomatic,
    maxRadiusKm,
    sortCheap,
    sortByNearest,
    researcherOrigin,
  ]);

  const closestDistanceLabel = useMemo(() => {
    if (filteredVehicles.length === 0) return null;
    const minKm = Math.min(...filteredVehicles.map((v) => v.distanceKm));
    return formatDistanceKm(minKm);
  }, [filteredVehicles]);

  const executeContact = (
    car: RentACarVehicle,
    type: 'call' | 'whatsapp',
    renter?: VerifiedRenterProfile | null
  ) => {
    if (type === 'call') {
      window.location.href = `tel:${car.phone.replace(/\s+/g, '')}`;
    } else {
      const renterBlock = renter
        ? `\n• Locatário Verificado: *${renter.name}* (${renter.code})\n• Modalidade: *${
            renter.mode === 'with_driver'
              ? 'Com Motorista'
              : `Condução Própria (Carta ${renter.license})`
          }*`
        : '';
      const driveModeLine = selectedDriveOption ? `\n• Modalidade pretendida: *${selectedDriveOption}*` : '';
      const msg = encodeURIComponent(
        `Olá! Vi a viatura *${car.model}* (${car.neighborhood}, ${car.city}) no Rent-a-Car Moçambique.${renterBlock}${driveModeLine}\nGostaria de confirmar disponibilidade para aluguer.`
      );
      const link = document.createElement('a');
      link.href = `https://wa.me/${car.whatsapp}?text=${msg}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  const initiateRentalContact = (
    car: RentACarVehicle,
    type: 'call' | 'whatsapp',
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    executeContact(car, type, verifiedRenter);
  };

  const handleOpenVehicleDetail = (car: RentACarVehicle, initialPhotoIndex = 0) => {
    setActiveVehicle(car);
    setActivePhotoIdx(initialPhotoIndex);
    setShowDetailSheet(true);
    setShowReserveModal(false);
    setSelectedDriveOption(
      car.withDriverAvailable ? 'Com Motorista' : 'Condução Própria'
    );
  };

  const handleRenterSelfieUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRenterError(null);
    setRenterSelfieStatus('A validar rosto...');
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compact = await compressImageDataUrl(reader.result, 600, 0.75);
        const check = await verifyIdentityPhoto(compact, 'upload');
        if (!check.ok) {
          setRenterSelfieVerified(false);
          setRenterSelfieStatus(null);
          setRenterError(`Selfie de prova de vida rejeitada: ${check.message}`);
          return;
        }
        setRenterSelfieVerified(true);
        setRenterSelfieStatus(`✓ ${check.badgeLabel}`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitRenterVerification = (e: React.FormEvent) => {
    e.preventDefault();
    const name = renterFullName.trim();
    const license = renterLicenseNumber.trim().toUpperCase();

    if (name.length < 4 || !name.includes(' ')) {
      setRenterError('Informe o seu nome completo (nome e apelido conforme no BI).');
      return;
    }
    const biCheck = validateMozambiqueBiNumber(renterBiNumber);
    if (!biCheck.valid) {
      setRenterError(biCheck.error || 'Informe um número de Bilhete de Identidade válido.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(renterPhone);
    if (!phoneCheck.valid) {
      setRenterError(phoneCheck.error || 'Informe um número de telemóvel (+258) válido.');
      return;
    }
    if (!biFrontLoaded || !biBackLoaded) {
      setRenterError(
        'Por segurança anti-roubo, é obrigatório anexar a foto do BI (Frente e Verso).'
      );
      return;
    }
    if (!renterSelfieVerified) {
      setRenterError(
        'Carregue uma Selfie nítida do seu rosto (Prova de Vida) para confirmar que o BI lhe pertence.'
      );
      return;
    }
    if (rentalMode === 'self_drive' && (license.length < 5 || !licenseLoaded)) {
      setRenterError(
        'Para Condução Própria, informe o número e anexe a fotografia da Carta de Condução.'
      );
      return;
    }

    const createdRenter: VerifiedRenterProfile = {
      name,
      bi: biCheck.normalized,
      phone: phoneCheck.formattedPhone,
      mode: rentalMode,
      license: rentalMode === 'self_drive' ? license : null,
      code: generateSafetyCode('LOC-MZ'),
    };

    setVerifiedRenter(createdRenter);
    setDoc(
      doc(db, 'rentacar_renters', createdRenter.code),
      {
        ...createdRenter,
        id: createdRenter.code,
        ownerId: auth.currentUser?.uid || 'public',
        securityVerified: true,
        biFrontLoaded: true,
        biBackLoaded: true,
        selfieVerified: true,
        licenseLoaded: rentalMode === 'self_drive' ? true : licenseLoaded,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setRenterError(null);
    setShowRenterVerifyModal(false);

    if (pendingContact) {
      const { car, type } = pendingContact;
      setPendingContact(null);
      executeContact(car, type, createdRenter);
    }
  };

  const handleOwnerVehiclePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNewCarError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compact = await compressImageDataUrl(reader.result, 760, 0.76);
        const check = await verifyRealAssetPhoto(compact);
        if (!check.ok) {
          setNewCarPhotoUrl('');
          setNewCarPhotoName('');
          setNewCarError(`Foto da viatura rejeitada: ${check.message}`);
          return;
        }
        setNewCarPhotoUrl(compact);
        setNewCarPhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCaptureOwnerGps = () => {
    const cityName = newCarProvince.replace(' Cidade', '');
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const fallback = resolveMozambiqueCoords({
        neighborhood: newCarNeighborhood.trim() || cityName,
        city: cityName,
        province: newCarProvince,
      });
      setNewCarGpsCoords({ lat: fallback.lat, lng: fallback.lng });
      setNewCarGpsStatus(
        `GPS da zona confirmado (${fallback.lat.toFixed(4)}, ${fallback.lng.toFixed(4)})`
      );
      return;
    }
    setNewCarGpsStatus('A captar GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNewCarGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setNewCarGpsStatus(
          `GPS captado (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        const fallback = resolveMozambiqueCoords({
          neighborhood: newCarNeighborhood.trim() || cityName,
          city: cityName,
          province: newCarProvince,
        });
        setNewCarGpsCoords({ lat: fallback.lat, lng: fallback.lng });
        setNewCarGpsStatus(
          `GPS da zona confirmado (${fallback.lat.toFixed(4)}, ${fallback.lng.toFixed(4)})`
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmitNewVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    setNewCarError(null);

    if (newCarModel.trim().length < 3) {
      setNewCarError('Indique a marca e o modelo completo da viatura.');
      return;
    }
    if (newCarOwnerName.trim().length < 3) {
      setNewCarError('Indique o nome do proprietário ou empresa de rent-a-car.');
      return;
    }
    const ownerBiCheck = validateMozambiqueBiNumber(newCarOwnerBi);
    if (!ownerBiCheck.valid) {
      setNewCarError(ownerBiCheck.error || 'Informe o nº de BI válido do proprietário.');
      return;
    }
    const plateCheck = validateMozambiquePlate(newCarPlate);
    if (!plateCheck.valid) {
      setNewCarError(plateCheck.error || 'Informe uma matrícula moçambicana válida.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(newCarWhatsapp);
    if (!phoneCheck.valid) {
      setNewCarError(phoneCheck.error || 'Informe um WhatsApp (+258) válido.');
      return;
    }
    if (!newCarGpsCoords) {
      setNewCarError('Clique em "Captar GPS" para confirmar o ponto real de entrega da viatura.');
      return;
    }
    if (!newCarOwnerBiFile || !newCarLivreteFile) {
      setNewCarError(
        'É obrigatório anexar o BI do Proprietário e o Livrete / Título de Propriedade da viatura.'
      );
      return;
    }
    if (!newCarPhotoUrl) {
      setNewCarError('Carregue uma fotografia real da viatura com a matrícula visível.');
      return;
    }
    if (!newCarOwnershipAccepted) {
      setNewCarError(
        'Confirme a Declaração de Propriedade Legítima e Autorização de Aluguer.'
      );
      return;
    }

    const cityName = newCarProvince.replace(' Cidade', '');
    const neighborhoodName = newCarNeighborhood.trim() || cityName;
    const resolvedCoords = resolveMozambiqueCoords({
      lat: newCarGpsCoords.lat,
      lng: newCarGpsCoords.lng,
      neighborhood: neighborhoodName,
      city: cityName,
      province: newCarProvince,
    });
    const verificationCode = generateSafetyCode('CAR-MZ');

    const createdCar: RentACarVehicle = {
      id: `car-${Date.now()}`,
      model: newCarModel.trim(),
      brand: newCarModel.trim().split(' ')[0] || 'Viatura',
      category: newCarCategory,
      categoryLabel: CATEGORY_LABELS[newCarCategory],
      city: cityName,
      neighborhood: neighborhoodName,
      province: newCarProvince,
      lat: resolvedCoords.lat,
      lng: resolvedCoords.lng,
      plateNumber: plateCheck.normalized,
      ownerName: newCarOwnerName.trim(),
      ownerRating: 5.0,
      vehicleRating: 5.0,
      reviewsCount: 1,
      seats: newCarCategory === 'suv' ? 7 : 5,
      transmission: 'Automático',
      fuel: 'Gasóleo',
      withDriverAvailable: true,
      ratePerDay: Math.max(1500, Number(newCarRate) || 4000),
      verified: true,
      isPremium: false,
      tenure: `Frota Verificada (${verificationCode})`,
      phone: phoneCheck.formattedPhone,
      whatsapp: phoneCheck.normalizedWhatsapp,
      description: `Viatura verificada com livrete e propriedade validados (${verificationCode}).`,
      photo: newCarPhotoUrl,
      photos: [newCarPhotoUrl],
    };

    setVehicles((prev) => [createdCar, ...prev]);
    setDoc(
      doc(db, 'rentacar_vehicles', createdCar.id),
      {
        ...createdCar,
        ownerId: auth.currentUser?.uid || 'public',
        securityVerified: true,
        verificationCode,
        ownerBiUploaded: true,
        livreteUploaded: true,
        vehiclePhotoUploaded: true,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setShowOwnerModal(false);
    setNewCarModel('');
    setNewCarOwnerName('');
    setNewCarOwnerBi('');
    setNewCarNeighborhood('');
    setNewCarRate('4500');
    setNewCarPlate('');
    setNewCarWhatsapp('');
    setNewCarOwnerBiFile('');
    setNewCarLivreteFile('');
    setNewCarPhotoUrl('');
    setNewCarPhotoName('');
    setNewCarOwnershipAccepted(false);
    setNewCarError(null);
    setNewCarGpsCoords(null);
    setNewCarGpsStatus(null);
  };

  const activePhotos = useMemo(() => {
    if (!activeVehicle) return [];
    return activeVehicle.photos && activeVehicle.photos.length > 0
      ? activeVehicle.photos
      : [activeVehicle.photo];
  }, [activeVehicle]);

  useEffect(() => {
    if (!activeVehicle) return;
    const total = Math.max(1, activePhotos.length);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showReserveModal) {
          setShowReserveModal(false);
        } else if (showDetailSheet) {
          setShowDetailSheet(false);
        } else {
          setActiveVehicle(null);
        }
      } else if (e.key === 'ArrowRight') {
        setActivePhotoIdx((prev) => (prev + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        setActivePhotoIdx((prev) => ((prev - 1) % total + total) % total);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeVehicle, activePhotos.length, showReserveModal, showDetailSheet]);

  const handleDetailTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleDetailTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || !activeVehicle) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    const total = Math.max(1, activePhotos.length);
    if (Math.abs(deltaX) > 40 && total > 1) {
      if (deltaX < 0) {
        setActivePhotoIdx((prev) => (prev + 1) % total);
      } else {
        setActivePhotoIdx((prev) => ((prev - 1) % total + total) % total);
      }
    }
  };

  return (
    <div className="relative bg-[#fafafa] text-[#171717] rounded-[28px] overflow-hidden shadow-xl border border-amber-500/20 max-w-6xl w-full mx-auto mb-6 pb-10 pt-2 sm:pt-3">
      <div className="max-w-6xl mx-auto px-3 sm:px-5 space-y-4">
        {/* 1. HERO BANNER: RENT-A-CAR MOÇAMBIQUE */}
        <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-amber-500/25 bg-neutral-950 text-white min-h-[225px] md:min-h-[245px] flex items-center">
          {/* Vídeo em Loop */}
          <video
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover object-center z-0"
            src="https://res.cloudinary.com/dwlfwnbt0/video/upload/v1791544196/Create_Motion_Loop_Animation_20261009130823_m3huz5.mp4"
          />

          {/* Gradiente lateral esquerdo */}
          <div className="absolute inset-0 z-10 bg-gradient-to-r from-black/90 via-black/65 to-transparent pointer-events-none" />

          {/* Botão Voltar ao Explore no Canto Superior Direito */}
          {onBackToExplore && (
            <button
              type="button"
              onClick={onBackToExplore}
              aria-label="Voltar ao Explore"
              title="Voltar ao Explore"
              className="absolute top-3 right-3 z-30 w-9 h-9 rounded-xl bg-black/50 hover:bg-black/75 active:scale-95 backdrop-blur-md flex items-center justify-center border border-white/25 text-white transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.6]" />
            </button>
          )}

          {/* Conteúdo Esquerdo */}
          <div className="relative z-20 p-4 sm:p-6 pr-12 sm:pr-6 flex flex-col justify-center items-start text-left w-full sm:max-w-xl gap-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-[11px] font-bold">
              <span className="text-amber-300">👁️</span>
              <span>3.6k visitas</span>
            </div>

            <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
              <span>RENT-A-CAR </span>
              <span className="text-[#FACC15]">MOÇAMBIQUE</span>
            </h1>

            <p className="text-white/90 text-[11px] sm:text-xs md:text-sm font-medium leading-snug">
              Frotas e proprietários verificados.
              <br />
              Encontre a viatura ideal perto de si.
            </p>

            {/* Ações & Quick Filters no Hero */}
            <div className="pt-1.5 space-y-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowOwnerModal(true)}
                  className="h-7 px-3 bg-white hover:bg-orange-50 active:scale-95 text-orange-950 font-black text-[10.5px] sm:text-[11px] rounded-lg shadow-xs transition inline-flex items-center gap-1 cursor-pointer"
                >
                  <span className="text-orange-600 font-black">+</span>
                  <span>Anunciar Viatura</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setRenterError(null);
                    setShowRenterVerifyModal(true);
                  }}
                  className="h-7 px-3 bg-black/60 hover:bg-black/80 active:scale-95 backdrop-blur-md border border-white/25 text-white font-extrabold text-[10.5px] sm:text-[11px] rounded-lg shadow-xs transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="text-amber-300">👤</span>
                  <span>
                    {verifiedRenter
                      ? `Locatário: ${verifiedRenter.name.split(' ')[0]} ✓`
                      : 'Registo de Locatário'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 w-full">
                <button
                  type="button"
                  onClick={() => toggleCategory('4x4')}
                  className={
                    categoryFilter === '4x4'
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🚙 4x4
                </button>
                <button
                  type="button"
                  onClick={() => toggleCategory('suv')}
                  className={
                    categoryFilter === 'suv'
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🚘 SUV
                </button>
                <button
                  type="button"
                  onClick={() => toggleCategory('economico')}
                  className={
                    categoryFilter === 'economico'
                      ? 'h-7 px-2.5 rounded-lg text-[11px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap shrink-0 cursor-pointer shadow-xs inline-flex items-center gap-1'
                      : 'h-7 px-2.5 rounded-lg text-[11px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap shrink-0 cursor-pointer transition inline-flex items-center gap-1'
                  }
                >
                  🚗 Económicos
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 2. BARRA DE PESQUISA, LOCALIZAÇÃO GPS E FILTROS (DESIGN LIMPO IGUAL A ONDE DORMIR) */}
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
                placeholder="Pesquisar viatura, marca, 4x4, bairro ou cidade..."
                className="w-full h-10 pl-9 pr-3 bg-neutral-50 rounded-xl text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-orange-500 border border-neutral-200"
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

          {/* Bloco de Localização Inteligente (Apenas Províncias + GPS + Raio) */}
          <div className="bg-orange-50/50 border border-orange-200/80 rounded-xl p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                <span className="text-[11px] font-bold text-orange-950 truncate">
                  Províncias
                </span>
                {closestDistanceLabel && (
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-orange-100/80 text-orange-900 text-[10px] font-extrabold">
                    Mais próxima a {closestDistanceLabel}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleToggleNearMeGps}
                className={
                  gpsStatus === 'active' || sortByNearest
                    ? 'h-7 px-2.5 rounded-lg border bg-orange-600 text-white border-orange-600 shadow-xs text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition'
                    : 'h-7 px-2.5 rounded-lg border bg-white text-orange-900 border-orange-200 hover:bg-orange-100/70 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition'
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
                  value={provinceFilter}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  aria-label="Selecionar província"
                  className="w-full h-9 px-2.5 rounded-lg text-xs font-bold bg-white border border-orange-200 text-orange-950 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
                >
                  <option value="all">📍 Todas as Províncias (Moçambique)</option>
                  {MOZAMBIQUE_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      📍 {prov}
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
                        ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                        : 'bg-white text-neutral-700 border-orange-200/80 hover:bg-orange-50'
                    }`}
                  >
                    {radius === 'all' ? 'Todos' : `≤ ${radius} km`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Linha 2: Categoria de Viatura */}
          <div>
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | VehicleCategory)
              }
              aria-label="Filtrar por categoria de viatura"
              className="w-full h-10 px-2.5 rounded-xl text-xs font-bold bg-neutral-50 hover:bg-neutral-100 text-neutral-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="all">🚗 Categoria: Todas</option>
              <option value="4x4">🚙 4x4 Todo-o-Terreno</option>
              <option value="suv">🚘 SUV Executivo</option>
              <option value="carrinha">🛻 Pickups &amp; Carrinhas</option>
              <option value="economico">🚗 Económicos / Sedans</option>
            </select>
          </div>

          {/* Linha 3: Chips Rápidos Organizados */}
          <div className="pt-2 border-t border-neutral-100 grid grid-cols-2 sm:flex sm:flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => toggleCategory('4x4')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                categoryFilter === '4x4'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🚙</span>
              <span>4x4</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCategory('suv')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                categoryFilter === 'suv'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🚘</span>
              <span>SUV Executivo</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCategory('carrinha')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                categoryFilter === 'carrinha'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🛻</span>
              <span>Carrinhas</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCategory('economico')}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                categoryFilter === 'economico'
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>🚗</span>
              <span>Económicos</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyWithDriver((prev) => !prev)}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                onlyWithDriver
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>👨‍✈️</span>
              <span>Com Motorista</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyAutomatic((prev) => !prev)}
              className={`h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                onlyAutomatic
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>⚙️</span>
              <span>Automático</span>
            </button>
            <button
              type="button"
              onClick={() => setSortCheap((prev) => !prev)}
              className={`col-span-2 sm:col-span-1 h-8.5 px-2.5 rounded-lg border text-[11px] font-bold flex items-center justify-center sm:justify-start gap-1.5 whitespace-nowrap transition cursor-pointer ${
                sortCheap
                  ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <span>💰</span>
              <span>Mais Baratos</span>
            </button>
          </div>

          {gpsMessage && (
            <div className="bg-orange-50 text-orange-950 px-3 py-1.5 rounded-xl border border-orange-200 text-[11px] font-semibold flex items-center justify-between">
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

        {/* CONTADOR DE VIATURAS */}
        <div className="flex items-center justify-between px-1 text-xs text-neutral-600">
          <span>
            <strong className="text-neutral-900 font-black">
              {filteredVehicles.length}
            </strong>{' '}
            viaturas encontradas
          </span>
          <span className="text-[11px] text-orange-700 font-bold">
            Contacto direto com a frota
          </span>
        </div>

        {/* 3. GRELHA AMPLA E VISUAL DE VIATURAS (IMAGENS NÍTIDAS SEM TEXTO SOBREPOSTO) */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
          {filteredVehicles.length === 0 ? (
            <div className="col-span-full bg-white rounded-3xl p-10 border border-neutral-200 text-center space-y-2">
              <div className="text-3xl">🚗</div>
              <h3 className="font-semibold text-base text-neutral-800">
                Nenhuma viatura encontrada
              </h3>
              <p className="text-sm text-neutral-500">
                Tente remover alguns filtros ou selecionar outra província.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-5 py-2.5 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            filteredVehicles.map((car) => {
              const isSaved = savedIds.includes(car.id);

              return (
                <article
                  key={car.id}
                  className="bg-white rounded-3xl border border-neutral-200/80 hover:border-neutral-300 transition-all overflow-hidden flex flex-col h-full group shadow-xs hover:shadow-lg"
                >
                  {/* Fotografia Grande Limpa (Zero Texto Sobreposto) */}
                  <div
                    onClick={() => handleOpenVehicleDetail(car)}
                    className="relative h-68 sm:h-76 bg-neutral-900 overflow-hidden cursor-pointer shrink-0"
                  >
                    <img
                      src={car.photo}
                      alt={car.model}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                    />

                    {/* Apenas ícone de Favorito (Sem textos sobrepostos na foto) */}
                    <button
                      type="button"
                      onClick={(e) => toggleSave(car.id, e)}
                      aria-label={`Guardar ${car.model}`}
                      className="absolute top-3.5 right-3.5 w-11 h-11 rounded-full bg-black/35 hover:bg-black/60 backdrop-blur-md text-white flex items-center justify-center cursor-pointer transition"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          isSaved ? 'fill-rose-500 text-rose-500' : 'text-white'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Miniaturas Nítidas de Pré-visualização Direta no Card */}
                  {car.photos && car.photos.length > 1 && (
                    <div className="grid grid-cols-3 gap-1.5 px-3 pt-3">
                      {car.photos.slice(1, 4).map((thumbUrl, i) => (
                        <button
                          key={`${car.id}-thumb-${i}`}
                          type="button"
                          onClick={() => handleOpenVehicleDetail(car, i + 1)}
                          className="h-22 sm:h-26 rounded-2xl overflow-hidden bg-neutral-100 cursor-pointer group/thumb"
                        >
                          <img
                            src={thumbUrl}
                            alt={`${car.model} ${i + 2}`}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                          />
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Área Inferior do Card Organizada em 3 Linhas Limpas (Sem sobreposição de textos) */}
                  <div
                    onClick={() => handleOpenVehicleDetail(car)}
                    className="p-4 sm:p-5 flex flex-col gap-3 cursor-pointer flex-1 justify-between"
                  >
                    {/* Linha 1: Modelo e Especificações + Preço Diário */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-extrabold text-neutral-900 text-base sm:text-lg leading-snug truncate">
                          {car.model}
                        </h3>
                        <p className="text-xs text-neutral-500 truncate mt-0.5">
                          {car.neighborhood}, {car.city} · {car.transmission} · {car.seats} lug.
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="font-black text-base sm:text-lg text-neutral-900 tabular-nums whitespace-nowrap">
                          {car.ratePerDay.toLocaleString('pt-MZ')} MT
                        </span>
                        <span className="text-[11px] text-neutral-400 block">
                          / dia
                        </span>
                      </div>
                    </div>

                    {/* Linha 2: Distância GPS, Rota e Partilhar Viatura (SOS) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-1 rounded-lg whitespace-nowrap ${
                            researcherOrigin.isLiveGps
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-neutral-100 text-neutral-700 border border-neutral-200/80'
                          }`}
                        >
                          <Navigation className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>
                            {formatDistanceFromResearcher(
                              car.distanceKm,
                              researcherOrigin.isLiveGps,
                              researcherOrigin.shortLabel
                            )}
                          </span>
                        </span>

                        <a
                          href={buildDirectionsUrl(researcherOrigin, {
                            lat: car.lat ?? -25.9685,
                            lng: car.lng ?? 32.5832,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-extrabold text-orange-700 hover:underline whitespace-nowrap"
                        >
                          Rota
                        </a>
                      </div>

                      <a
                        href={buildSafetyShareUrl({
                          moduleName: 'Rent-a-Car & Viaturas',
                          subjectName: `${car.ownerName} (${car.model})`,
                          details: [
                            `Matrícula: ${car.plateNumber}`,
                            `Marca/Modelo: ${car.brand} / ${car.model}`,
                            `Contacto do motorista/proprietário: ${car.phone}`,
                          ],
                          location: `${car.neighborhood} / ${car.city}, ${car.province} (${car.province})`,
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Partilhar dados da viatura com um familiar (Alerta de Segurança)"
                        className="inline-flex items-center gap-1 text-[11px] font-extrabold text-neutral-900 hover:text-orange-600 whitespace-nowrap"
                      >
                        <Share2 className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <span>Partilhar Viatura (SOS)</span>
                      </a>
                    </div>

                    {/* Linha 3: Botões de Contacto (Ligar + WhatsApp) */}
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                      <button
                        type="button"
                        onClick={(e) => initiateRentalContact(car, 'call', e)}
                        title={`Ligar (${car.phone})`}
                        className="h-10 px-3.5 rounded-2xl bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Phone className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                        <span>Ligar</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => initiateRentalContact(car, 'whatsapp', e)}
                        className="h-10 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold flex items-center justify-center transition cursor-pointer shadow-xs"
                      >
                        WhatsApp
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>

      {/* 4. VISUALIZAÇÃO EM TELA CHEIA + MINI DETALHE (ESTILO UNIFICADO MOZ MODA) */}
      {activeVehicle && (() => {
        const totalVehiclePhotos = Math.max(1, activePhotos.length);
        const liveDistKm = haversineKm(
          researcherOrigin.lat,
          researcherOrigin.lng,
          activeVehicle.lat ?? -25.9685,
          activeVehicle.lng ?? 32.5832
        );
        const liveDistLabel = formatDistanceFromResearcher(
          liveDistKm,
          researcherOrigin.isLiveGps,
          researcherOrigin.shortLabel
        );
        const routeHref = buildDirectionsUrl(researcherOrigin, {
          lat: activeVehicle.lat ?? -25.9685,
          lng: activeVehicle.lng ?? 32.5832,
        });
        const formattedDailyPrice = `${activeVehicle.ratePerDay.toLocaleString('pt-MZ')} MT`;
        const sosHref = buildSafetyShareUrl({
          moduleName: 'Rent-a-Car & Viaturas',
          subjectName: `${activeVehicle.ownerName} (${activeVehicle.model})`,
          details: [
            `Matrícula: ${activeVehicle.plateNumber}`,
            `Marca/Modelo: ${activeVehicle.brand} / ${activeVehicle.model}`,
            `Contacto do motorista/proprietário: ${activeVehicle.phone}`,
          ],
          location: `${activeVehicle.neighborhood} / ${activeVehicle.city}, ${activeVehicle.province} (${activeVehicle.province})`,
        });
        const driveOptions = activeVehicle.withDriverAvailable
          ? ['Com Motorista', 'Condução Própria']
          : ['Condução Própria'];

        return (
          <div
            role="dialog"
            aria-modal="true"
            onTouchStart={handleDetailTouchStart}
            onTouchEnd={handleDetailTouchEnd}
            className="fixed inset-0 z-[120] bg-neutral-950 flex flex-col overflow-hidden select-none"
          >
            {/* TOP STAGE: Fotografia em Tela Cheia ajustada ao viewport visível */}
            <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden bg-neutral-950">
              <img
                src={activePhotos[activePhotoIdx] || activeVehicle.photo}
                alt={`${activeVehicle.model} - Foto ${activePhotoIdx + 1}`}
                referrerPolicy="no-referrer"
                onClick={() => setShowDetailSheet((prev) => !prev)}
                className="w-full h-full object-contain cursor-pointer transition-opacity duration-200"
              />

              {/* Elemento Permanente 1: Botão Voltar */}
              <button
                type="button"
                onClick={() => {
                  setActiveVehicle(null);
                  setShowDetailSheet(false);
                  setShowReserveModal(false);
                }}
                aria-label="Voltar ao catálogo"
                className="absolute top-3 left-3 z-30 h-10 px-3.5 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </button>

              {/* Elemento Permanente 2: Favorito + Indicador de Fotografias (1 / N) */}
              <div className="absolute top-3 right-3 z-30 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => toggleSave(activeVehicle.id, e)}
                  aria-label="Guardar nos favoritos"
                  className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      savedIds.includes(activeVehicle.id)
                        ? 'fill-rose-500 text-rose-500'
                        : 'text-white'
                    }`}
                  />
                </button>

                <div
                  aria-label={`Fotografia ${activePhotoIdx + 1} de ${totalVehiclePhotos}`}
                  className="h-10 px-3.5 rounded-full bg-black/65 backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center justify-center border border-white/20 tabular-nums"
                >
                  {activePhotoIdx + 1} / {totalVehiclePhotos}
                </div>
              </div>

              {/* Elemento Permanente 3: Setas Discretas para Navegar entre Fotografias */}
              {totalVehiclePhotos > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhotoIdx(
                        (prev) => ((prev - 1) % totalVehiclePhotos + totalVehiclePhotos) % totalVehiclePhotos
                      );
                    }}
                    aria-label="Foto anterior"
                    className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-all cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActivePhotoIdx((prev) => (prev + 1) % totalVehiclePhotos);
                    }}
                    aria-label="Próxima foto"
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
                    {formattedDailyPrice}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowDetailSheet(true)}
                      aria-label="Ver detalhes da viatura"
                      className="h-10 px-3 rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-md text-white font-bold text-xs flex items-center gap-1.5 border border-white/25 cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                      <span>Detalhes</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowReserveModal(true)}
                      aria-label="Reservar viatura"
                      className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg transition-colors cursor-pointer"
                    >
                      <CalendarCheck className="w-4 h-4" />
                      <span>Reservar</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* MINI DETALHE DA VIATURA (Bottom Sheet Branco Uniformizado) */}
            {showDetailSheet && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="shrink-0 w-full max-w-lg mx-auto bg-white text-slate-900 rounded-t-3xl shadow-2xl border-t border-slate-200 flex flex-col max-h-[58%] overflow-hidden z-40"
              >
                <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mt-2 shrink-0" />

                {/* Linha 1: Modelo, Proprietário/Matrícula/Distância, Tarifa e Fechar */}
                <div className="shrink-0 px-3 sm:px-4 pt-2 pb-1.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-extrabold text-[#0A2F5A] leading-tight truncate">
                      {activeVehicle.model}
                    </h2>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-slate-500 flex-wrap">
                      <span className="font-semibold text-emerald-700 truncate">
                        {activeVehicle.ownerName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{activeVehicle.plateNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-bold text-[#0A2F5A] tabular-nums">
                        {liveDistLabel}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    <div className="text-right">
                      <span className="text-base sm:text-lg font-black text-[#FF6B00] tabular-nums whitespace-nowrap">
                        {formattedDailyPrice}
                      </span>
                      <span className="block text-[10px] font-semibold text-slate-400 leading-none">
                        / dia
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

                  <button
                    type="button"
                    onClick={(e) => initiateRentalContact(activeVehicle, 'whatsapp', e)}
                    className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => initiateRentalContact(activeVehicle, 'call', e)}
                    className="h-10 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 shadow-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Ligar</span>
                  </button>

                  <a
                    href={sosHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Partilhar dados da viatura com um familiar (Alerta de Segurança)"
                    className="h-10 sm:h-11 px-2 sm:px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#0A2F5A] font-extrabold text-[11.5px] sm:text-xs flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                    <span>SOS</span>
                  </a>
                </div>

                {/* Linha 3: Descrição curta + Modalidade / Especificações + Rota GPS */}
                <div className="overflow-y-auto min-h-0 px-3 sm:px-4 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
                  <p className="text-xs text-slate-600 leading-snug line-clamp-2">
                    {activeVehicle.description || `${activeVehicle.categoryLabel} · ${activeVehicle.seats} Lugares · ${activeVehicle.transmission} · ${activeVehicle.fuel}`}
                  </p>

                  <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5 flex-wrap">
                    <span>{activeVehicle.categoryLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeVehicle.seats} Lugares</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeVehicle.transmission}</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeVehicle.fuel}</span>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[11px] font-bold text-slate-700">
                      Modalidade / Localização:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {driveOptions.map((option) => {
                        const active = selectedDriveOption === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            onClick={() => setSelectedDriveOption(option)}
                            className={`h-7 px-2.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {option}
                          </button>
                        );
                      })}
                      <a
                        href={routeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-7 px-2.5 rounded-lg text-xs font-bold border border-orange-300 bg-orange-50 hover:bg-orange-100 text-orange-800 inline-flex items-center gap-1 transition-colors"
                      >
                        <Navigation className="w-3 h-3 shrink-0" />
                        <span>Rota GPS</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* JANELA RESERVAR VIATURA (Estilo Unificado Moz Moda) */}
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
                        Reservar Viatura
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {activeVehicle.model} · {formattedDailyPrice}/dia
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowReserveModal(false)}
                      aria-label="Fechar janela reservar viatura"
                      className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    Escolha como pretende contactar directamente o proprietário da frota para confirmar a disponibilidade da viatura:
                  </p>

                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={(e) => initiateRentalContact(activeVehicle, 'whatsapp', e)}
                      className="w-full h-11 px-4 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Reservar via WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => initiateRentalContact(activeVehicle, 'call', e)}
                      className="w-full h-11 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                    >
                      <Phone className="w-4 h-4" />
                      <span>Ligar ({activeVehicle.phone})</span>
                    </button>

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
                      <span>Partilhar Viatura (SOS)</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* 5. MODAL DE REGISTO DE LOCATÁRIO (FUNCIONAL E SEM BLOQUEIOS OCULTOS) */}
      {showRenterVerifyModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRenterVerifyModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200 my-auto"
          >
            <div className="bg-neutral-900 text-white p-4 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base">
                  Registo de Locatário Verificado
                </h3>
                <p className="text-[11px] text-neutral-300">
                  Identificação rápida para reserva de viaturas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRenterVerifyModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleSubmitRenterVerification}
              className="p-4 space-y-3.5 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRentalMode('self_drive')}
                  className={
                    rentalMode === 'self_drive'
                      ? 'p-2.5 rounded-2xl border text-left bg-orange-50 border-orange-500 ring-2 ring-orange-400/30 cursor-pointer'
                      : 'p-2.5 rounded-2xl border text-left bg-neutral-50 border-neutral-200 cursor-pointer'
                  }
                >
                  <span className="font-extrabold text-xs text-neutral-900 block">
                    🚗 Condução Própria
                  </span>
                  <span className="text-[10px] text-neutral-500 block">
                    Com Carta de Condução
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setRentalMode('with_driver')}
                  className={
                    rentalMode === 'with_driver'
                      ? 'p-2.5 rounded-2xl border text-left bg-orange-50 border-orange-500 ring-2 ring-orange-400/30 cursor-pointer'
                      : 'p-2.5 rounded-2xl border text-left bg-neutral-50 border-neutral-200 cursor-pointer'
                  }
                >
                  <span className="font-extrabold text-xs text-neutral-900 block">
                    👨‍✈️ Com Motorista
                  </span>
                  <span className="text-[10px] text-neutral-500 block">
                    Sem exigência de carta
                  </span>
                </button>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Nome Completo (Conforme no BI) *
                  </label>
                  <input
                    type="text"
                    required
                    value={renterFullName}
                    onChange={(e) => setRenterFullName(e.target.value)}
                    placeholder="Ex: Manuel António Cossa"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-bold text-neutral-700 block mb-1">
                      Número do BI *
                    </label>
                    <input
                      type="text"
                      required
                      value={renterBiNumber}
                      onChange={(e) => setRenterBiNumber(e.target.value)}
                      placeholder="Ex: 110100456789M"
                      className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold uppercase"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-neutral-700 block mb-1">
                      Telemóvel (+258) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={renterPhone}
                      onChange={(e) => setRenterPhone(e.target.value)}
                      placeholder="84 123 4567"
                      className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                    />
                  </div>
                </div>

                {rentalMode === 'self_drive' && (
                  <div>
                    <label className="text-xs font-bold text-neutral-700 block mb-1">
                      Número da Carta de Condução *
                    </label>
                    <input
                      type="text"
                      required
                      value={renterLicenseNumber}
                      onChange={(e) => setRenterLicenseNumber(e.target.value)}
                      placeholder="Ex: MZ-89764521"
                      className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold uppercase"
                    />
                  </div>
                )}
              </div>

              {/* Anexos Obrigatórios Anti-Roubo de Viaturas */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <label className="p-2.5 rounded-xl border border-dashed border-orange-400 hover:border-orange-600 bg-orange-50/40 text-center cursor-pointer flex flex-col items-center justify-center gap-0.5">
                    <span className="text-sm">🪪</span>
                    <span className="font-bold text-[10px] text-neutral-800">BI Frente *</span>
                    <span
                      className={`text-[9.5px] font-bold ${
                        biFrontLoaded ? 'text-emerald-700' : 'text-orange-700'
                      }`}
                    >
                      {biFrontLoaded ? '✓ Anexado' : 'Obrigatório'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setBiFrontLoaded(Boolean(e.target.files?.[0]))}
                      className="hidden"
                    />
                  </label>

                  <label className="p-2.5 rounded-xl border border-dashed border-orange-400 hover:border-orange-600 bg-orange-50/40 text-center cursor-pointer flex flex-col items-center justify-center gap-0.5">
                    <span className="text-sm">🪪</span>
                    <span className="font-bold text-[10px] text-neutral-800">BI Verso *</span>
                    <span
                      className={`text-[9.5px] font-bold ${
                        biBackLoaded ? 'text-emerald-700' : 'text-orange-700'
                      }`}
                    >
                      {biBackLoaded ? '✓ Anexado' : 'Obrigatório'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setBiBackLoaded(Boolean(e.target.files?.[0]))}
                      className="hidden"
                    />
                  </label>

                  <label className="p-2.5 rounded-xl border border-dashed border-orange-400 hover:border-orange-600 bg-orange-50/40 text-center cursor-pointer flex flex-col items-center justify-center gap-0.5">
                    <span className="text-sm">🚗</span>
                    <span className="font-bold text-[10px] text-neutral-800">
                      Carta {rentalMode === 'self_drive' ? '*' : ''}
                    </span>
                    <span
                      className={`text-[9.5px] font-bold ${
                        licenseLoaded ? 'text-emerald-700' : 'text-orange-700'
                      }`}
                    >
                      {licenseLoaded
                        ? '✓ Anexada'
                        : rentalMode === 'self_drive'
                          ? 'Obrigatória'
                          : 'Opcional'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setLicenseLoaded(Boolean(e.target.files?.[0]))}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Selfie de Prova de Vida do Locatário */}
                <label className="p-2.5 rounded-xl border border-dashed border-orange-500 bg-orange-50/60 hover:bg-orange-50 cursor-pointer flex items-center justify-center gap-2 text-xs font-extrabold text-orange-950">
                  <Camera className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>
                    {renterSelfieStatus || 'Selfie Real de Prova de Vida (Obrigatória) *'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    onChange={handleRenterSelfieUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {renterError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {renterError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs shadow-md cursor-pointer transition"
              >
                ✓ Validar Identidade do Locatário
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: ANUNCIAR VIATURA (ANTI-FROTA FALSA & PROPRIEDADE VERIFICADA) */}
      {showOwnerModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowOwnerModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200 max-h-[90vh] flex flex-col"
          >
            <div className="bg-orange-600 text-white p-4 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black text-base flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-orange-200" />
                  <span>Anunciar Viatura na Frota</span>
                </h3>
                <p className="text-[11px] text-orange-100">
                  Proprietário verificado + Livrete + Foto real + GPS
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowOwnerModal(false)}
                className="w-8 h-8 rounded-full bg-white/20 text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form
              onSubmit={handleSubmitNewVehicle}
              className="p-4 space-y-2.5 overflow-y-auto"
            >
              <div>
                <label className="text-xs font-bold text-neutral-700 block mb-1">
                  Marca e Modelo da Viatura *
                </label>
                <input
                  required
                  type="text"
                  value={newCarModel}
                  onChange={(e) => setNewCarModel(e.target.value)}
                  placeholder="Ex: Toyota Hilux GD-6 4x4"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Proprietário / Frota *
                  </label>
                  <input
                    required
                    type="text"
                    value={newCarOwnerName}
                    onChange={(e) => setNewCarOwnerName(e.target.value)}
                    placeholder="Nome ou empresa"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    BI Proprietário (Priv.) *
                  </label>
                  <input
                    required
                    type="text"
                    value={newCarOwnerBi}
                    onChange={(e) => setNewCarOwnerBi(e.target.value)}
                    placeholder="110100456789M"
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Categoria *
                  </label>
                  <select
                    value={newCarCategory}
                    onChange={(e) => setNewCarCategory(e.target.value as VehicleCategory)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  >
                    <option value="4x4">4x4 Todo-o-Terreno</option>
                    <option value="suv">SUV Executivo</option>
                    <option value="carrinha">Pickups &amp; Carrinhas</option>
                    <option value="economico">Económicos / Sedans</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Província *
                  </label>
                  <select
                    value={newCarProvince}
                    onChange={(e) => setNewCarProvince(e.target.value)}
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

              <div>
                <label className="text-xs font-bold text-neutral-700 block mb-1">
                  Bairro / Zona de Entrega *
                </label>
                <input
                  required
                  type="text"
                  value={newCarNeighborhood}
                  onChange={(e) => setNewCarNeighborhood(e.target.value)}
                  placeholder="Ex: Polana Cimento, Sommerschield, Matola A..."
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                />
              </div>

              {/* Captura de GPS Obrigatória */}
              <div className="p-2.5 rounded-xl bg-orange-50/70 border border-orange-200 flex items-center justify-between gap-2">
                <div className="text-[11px] text-orange-950 font-semibold truncate">
                  {newCarGpsStatus || '📍 Capturar localização GPS exata da viatura *'}
                </div>
                <button
                  type="button"
                  onClick={handleCaptureOwnerGps}
                  className="h-8 px-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer"
                >
                  <LocateFixed className="w-3 h-3" />
                  <span>Captar GPS</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Valor Diário (MT/dia) *
                  </label>
                  <input
                    required
                    type="number"
                    min={1500}
                    value={newCarRate}
                    onChange={(e) => setNewCarRate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-neutral-700 block mb-1">
                    Matrícula *
                  </label>
                  <input
                    required
                    type="text"
                    value={newCarPlate}
                    onChange={(e) => setNewCarPlate(e.target.value)}
                    placeholder="Ex: AKZ-412-MC"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-neutral-700 block mb-1">
                  WhatsApp do Proprietário (+258) *
                </label>
                <input
                  required
                  type="tel"
                  value={newCarWhatsapp}
                  onChange={(e) => setNewCarWhatsapp(e.target.value)}
                  placeholder="+258 84 123 4567"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                />
              </div>

              {/* Documentos Obrigatórios: BI + Livrete + Foto Real com Matrícula */}
              <div className="grid grid-cols-3 gap-2">
                <label className="p-2 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 hover:bg-orange-50 text-center cursor-pointer flex flex-col items-center justify-center gap-1">
                  <Upload className="w-3.5 h-3.5 text-orange-600" />
                  <span className="font-bold text-[10px] text-neutral-800 truncate max-w-full">
                    {newCarOwnerBiFile ? '✓ BI Prop.' : 'BI Prop. *'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setNewCarOwnerBiFile(e.target.files?.[0]?.name || '')}
                    className="hidden"
                  />
                </label>

                <label className="p-2 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 hover:bg-orange-50 text-center cursor-pointer flex flex-col items-center justify-center gap-1">
                  <Upload className="w-3.5 h-3.5 text-orange-600" />
                  <span className="font-bold text-[10px] text-neutral-800 truncate max-w-full">
                    {newCarLivreteFile ? '✓ Livrete' : 'Livrete *'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setNewCarLivreteFile(e.target.files?.[0]?.name || '')}
                    className="hidden"
                  />
                </label>

                <label className="p-2 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 hover:bg-orange-50 text-center cursor-pointer flex flex-col items-center justify-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-orange-600" />
                  <span className="font-bold text-[10px] text-neutral-800 truncate max-w-full">
                    {newCarPhotoName ? '✓ Foto Carro' : 'Foto Real *'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleOwnerVehiclePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <label className="flex items-start gap-2 p-2 rounded-xl bg-amber-50 border border-amber-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCarOwnershipAccepted}
                  onChange={(e) => setNewCarOwnershipAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-orange-600 shrink-0"
                />
                <span className="text-[10.5px] font-semibold text-neutral-700 leading-snug">
                  Declaro ser o legítimo proprietário ou gestor autorizado desta viatura com
                  documentação legal válida para aluguer em Moçambique.
                </span>
              </label>

              {newCarError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                  {newCarError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs shadow-sm cursor-pointer"
              >
                Publicar Viatura Verificada
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
