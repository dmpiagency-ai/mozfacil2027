import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Heart,
  X,
  MapPin,
  Clock,
  FileText,
  ChevronUp,
  ChevronDown,
  Navigation,
  Award,
  Zap,
} from 'lucide-react';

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
    photo:
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
    photos: [
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80',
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
    photo:
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
    photos: [
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1000&q=80',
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
    photo:
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80',
    photos: [
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80',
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
    photo:
      'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1000&q=80',
    photos: [
      'https://images.unsplash.com/photo-1540541338287-41700207dee6?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=1000&q=80',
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
    photo:
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
    photos: [
      'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1000&q=80',
      'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1000&q=80',
    ],
  },
];

const AMENITY_LABELS: Record<AmenityKey, string> = {
  double_bed: '🛏️ Quarto Casal',
  private_bathroom: '🚿 WC Privativo',
  ac: '❄️ AC',
  wifi: '📶 Wi-Fi',
  parking: '🅿️ Estacionamento',
  pool: '🏊 Piscina',
  bar: '🍸 Bar',
  breakfast: '☕ Pequeno-almoço',
  generator: '⚡ 24h / Gerador',
};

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

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export const OndeDormirModule: React.FC<OndeDormirModuleProps> = ({ onBackToExplore }) => {
  const [accommodations, setAccommodations] =
    useState<AccommodationItem[]>(INITIAL_ACCOMMODATIONS);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | AccommodationType>('all');
  const [onlyCoupleRooms, setOnlyCoupleRooms] = useState(false);
  const [only24h, setOnly24h] = useState(false);
  const [onlyVerified, setOnlyVerified] = useState(false);
  const [sortCheap, setSortCheap] = useState(false);
  const [nearMe, setNearMe] = useState(false);
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedAmenities, setSelectedAmenities] = useState<AmenityKey[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);

  // Detail Modal + Video & Photo Gallery State
  const [selectedDetailAcc, setSelectedDetailAcc] = useState<AccommodationItem | null>(null);
  const [detailMediaMode, setDetailMediaMode] = useState<'photo' | 'video'>('photo');
  const [detailActivePhotoIdx, setDetailActivePhotoIdx] = useState<number>(0);
  const [aboutExpanded, setAboutExpanded] = useState<boolean>(true);
  const [servicesExpanded, setServicesExpanded] = useState<boolean>(true);

  // Register Modal State
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [regName, setRegName] = useState('');
  const [regType, setRegType] = useState<AccommodationType>('pensao');
  const [regProvince, setRegProvince] = useState('Maputo Cidade');
  const [regNeighborhood, setRegNeighborhood] = useState('');
  const [regPrice, setRegPrice] = useState('1800');
  const [regWhatsapp, setRegWhatsapp] = useState('');

  const openAccommodationDetail = (acc: AccommodationItem, startWithVideo = false) => {
    setSelectedDetailAcc(acc);
    setDetailActivePhotoIdx(0);
    setDetailMediaMode(startWithVideo && acc.hasVideo ? 'video' : 'photo');
    setAboutExpanded(true);
    setServicesExpanded(true);
  };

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

  const toggleNearMe = () => {
    if (nearMe) {
      setNearMe(false);
      setLocationNotice(null);
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationNotice('Geolocalização não disponível neste navegador.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setNearMe(true);
        setLocationNotice(
          '📍 Alojamentos ordenados pela distância real até à sua localização.'
        );
      },
      () => {
        setLocationNotice(
          'Permissão GPS negada. Filtre manualmente por Província ou Bairro.'
        );
      }
    );
  };

  const resetAllFilters = () => {
    setSearchQuery('');
    setProvinceFilter('all');
    setTypeFilter('all');
    setOnlyCoupleRooms(false);
    setOnly24h(false);
    setOnlyVerified(false);
    setSortCheap(false);
    setNearMe(false);
    setSelectedAmenities([]);
    setLocationNotice(null);
  };

  const filteredAccommodations = useMemo(() => {
    const search = searchQuery.toLowerCase().trim();

    const list = accommodations
      .map((acc) => {
        let dist = acc.distanceKm;
        if (nearMe && userCoords && acc.lat !== undefined && acc.lng !== undefined) {
          dist = Number(
            haversineKm(userCoords.lat, userCoords.lng, acc.lat, acc.lng).toFixed(1)
          );
        }
        return { ...acc, distanceKm: dist };
      })
      .filter((acc) => {
        if (provinceFilter !== 'all' && acc.province !== provinceFilter) return false;
        if (typeFilter !== 'all' && acc.type !== typeFilter) return false;
        if (onlyCoupleRooms && !acc.amenities.includes('double_bed')) return false;
        if (only24h && !acc.isOpen24h) return false;
        if (onlyVerified && !acc.verified) return false;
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
      if (a.isPremium && !b.isPremium) return -1;
      if (!a.isPremium && b.isPremium) return 1;
      if (sortCheap) return a.priceMin - b.priceMin;
      return a.distanceKm - b.distanceKm;
    });

    return list;
  }, [
    accommodations,
    searchQuery,
    provinceFilter,
    typeFilter,
    onlyCoupleRooms,
    only24h,
    onlyVerified,
    selectedAmenities,
    sortCheap,
    nearMe,
    userCoords,
  ]);

  const handleSubmitNewAccommodation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim() || !regNeighborhood.trim() || !regWhatsapp.trim()) return;

    const defaultPhoto =
      'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1000&q=80';

    const newAcc: AccommodationItem = {
      id: `acc-${Date.now()}`,
      name: regName.trim(),
      type: regType,
      province: regProvince,
      city: regProvince.replace(' Cidade', ''),
      neighborhood: regNeighborhood.trim(),
      priceMin: Number(regPrice) || 1500,
      whatsapp: regWhatsapp.replace(/\D/g, ''),
      phone: regWhatsapp.trim(),
      isPremium: false,
      verified: true,
      isOpen24h: true,
      hasVideo: true,
      videoUrl: DEFAULT_TOUR_VIDEO_URL,
      rating: 5.0,
      positivePercentage: 100,
      reviewsCount: 1,
      distanceKm: 1.0,
      paymentMethods: ['M-Pesa', 'e-Mola', 'Numerário'],
      responseTime: 'Resposta < 10 min',
      platformTenure: 'Novo na plataforma',
      amenities: ['double_bed', 'private_bathroom', 'ac', 'wifi'],
      description: 'Estabelecimento recém-registado pelo proprietário no Onde Dormir.',
      photo: defaultPhoto,
      photos: [
        defaultPhoto,
        'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=1000&q=80',
        'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=1000&q=80',
      ],
    };

    setAccommodations((prev) => [newAcc, ...prev]);
    setShowRegisterModal(false);
    setRegName('');
    setRegNeighborhood('');
    setRegPrice('1800');
    setRegWhatsapp('');
  };

  const getTypeLabel = (type: AccommodationType) =>
    type === 'pensao'
      ? '🏠 Pensão'
      : type === 'guest_house'
      ? '🏡 Guest House'
      : '🏘️ Residencial';

  const getCleanTypeLabel = (type: AccommodationType) =>
    type === 'pensao'
      ? 'Pensão'
      : type === 'guest_house'
      ? 'Guest House'
      : 'Residencial';

  const detailGalleryPhotos = useMemo(() => {
    if (!selectedDetailAcc) return [];
    return selectedDetailAcc.photos && selectedDetailAcc.photos.length > 0
      ? selectedDetailAcc.photos
      : [selectedDetailAcc.photo];
  }, [selectedDetailAcc]);

  return (
    <div className="relative bg-[#fafafa] text-[#171717] rounded-[28px] overflow-hidden shadow-xl border border-emerald-500/20 max-w-5xl w-full mx-auto mb-6 pb-10 pt-2 sm:pt-3">
      <div className="max-w-5xl mx-auto px-2.5 sm:px-4 space-y-3">
        {/* 1. HERO BANNER: ONDE DORMIR MOÇAMBIQUE */}
        <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-emerald-500/25 bg-[#021f16] aspect-[16/9] sm:aspect-auto sm:min-h-[225px] md:min-h-[245px]">
          {/* Imagem de fundo + Gradiente Esmeralda Profundo */}
          <div className="absolute inset-0 z-0">
            <img
              src="https://res.cloudinary.com/dwlfwnbt0/image/upload/v1791543459/Remove_text_and_background_elements_20261009125720_y1txom.jpg"
              alt="Alojamento e pensões em Moçambique"
              className="w-full h-full object-cover object-center"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src =
                  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80';
              }}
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
          <div className="relative z-20 p-3.5 sm:p-6 flex flex-col justify-center items-start text-left h-full max-w-[90%] sm:max-w-lg gap-1.5">
            {/* Contador de Visitas */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-[11px] font-bold">
              <span className="text-emerald-300">👁️</span>
              <span>4.8k visitas</span>
            </div>

            {/* Título */}
            <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
              <span>ONDE DORMIR </span>
              <span className="text-[#FACC15]">MOÇAMBIQUE</span>
            </h1>

            {/* Subtítulo */}
            <p className="text-white/90 text-[10.5px] sm:text-xs md:text-sm font-medium leading-snug">
              Pensões e Guest Houses verificadas.
              <br />
              Encontre alojamento perto de si.
            </p>

            {/* Ações & Quick Filters */}
            <div className="pt-1 space-y-1.5 w-full">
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

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => toggleType('pensao')}
                  className={
                    typeFilter === 'pensao'
                      ? 'h-6 px-2 rounded-lg text-[10px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap cursor-pointer shadow-xs'
                      : 'h-6 px-2 rounded-lg text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap cursor-pointer transition'
                  }
                >
                  🏠 Pensões
                </button>
                <button
                  type="button"
                  onClick={() => toggleType('guest_house')}
                  className={
                    typeFilter === 'guest_house'
                      ? 'h-6 px-2 rounded-lg text-[10px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap cursor-pointer shadow-xs'
                      : 'h-6 px-2 rounded-lg text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap cursor-pointer transition'
                  }
                >
                  🏡 Guest Houses
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyCoupleRooms((prev) => !prev)}
                  className={
                    onlyCoupleRooms
                      ? 'h-6 px-2 rounded-lg text-[10px] font-black bg-[#FACC15] text-neutral-950 border border-amber-300 whitespace-nowrap cursor-pointer shadow-xs'
                      : 'h-6 px-2 rounded-lg text-[10px] font-bold bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 whitespace-nowrap cursor-pointer transition'
                  }
                >
                  🛏️ Quarto Casal
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 2. BARRA STICKY DE PESQUISA, PERTO DE MIM E FILTROS */}
        <section className="sticky top-2 z-20 bg-white/95 backdrop-blur-md p-2.5 sm:p-3.5 rounded-2xl sm:rounded-3xl border border-neutral-200/90 shadow-sm space-y-2">
          {/* Linha 1: Pesquisa + Perto de Mim + Filtros */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm">
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar pensão, guest house, bairro, cidade..."
                className="w-full h-11 pl-9 pr-3 bg-neutral-50 rounded-xl text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 border border-neutral-200"
              />
            </div>

            <button
              type="button"
              onClick={toggleNearMe}
              className={
                nearMe
                  ? 'h-11 px-3.5 rounded-xl border bg-emerald-600 text-white border-emerald-600 shadow-xs text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition'
                  : 'h-11 px-3.5 rounded-xl border bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 transition'
              }
            >
              <span>🧭</span>
              <span className="hidden sm:inline">Perto de Mim</span>
              <span className="sm:hidden">Perto</span>
            </button>

            <button
              type="button"
              onClick={resetAllFilters}
              className="h-11 px-3 rounded-xl border bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100 text-xs font-bold cursor-pointer shrink-0"
              title="Limpar filtros"
            >
              ↺ Limpar
            </button>
          </div>

          {/* Linha 2: Província & Tipo */}
          <div className="grid grid-cols-2 gap-2">
            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              className="w-full h-9.5 px-3 rounded-xl text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">📍 Moçambique (Todas)</option>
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
              className="w-full h-9.5 px-3 rounded-xl text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="all">🏠 Todos os Alojamentos</option>
              <option value="pensao">🏠 Pensões</option>
              <option value="guest_house">🏡 Guest Houses</option>
              <option value="residencial">🏘️ Residenciais</option>
            </select>
          </div>

          {/* Linha 3: Chips Rápidos Horizontais */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              onClick={() => toggleType('pensao')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                typeFilter === 'pensao'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🏠 Pensões
            </button>
            <button
              type="button"
              onClick={() => toggleType('guest_house')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                typeFilter === 'guest_house'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🏡 Guest Houses
            </button>
            <button
              type="button"
              onClick={() => setOnlyCoupleRooms((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                onlyCoupleRooms
                  ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🛏️ Quarto Casal
            </button>
            <button
              type="button"
              onClick={() => setSortCheap((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                sortCheap
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              💰 Mais Baratos
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('ac')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                selectedAmenities.includes('ac')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              ❄️ AC
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('private_bathroom')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                selectedAmenities.includes('private_bathroom')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🚿 WC Privativo
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('wifi')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                selectedAmenities.includes('wifi')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              📶 Wi-Fi
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('parking')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                selectedAmenities.includes('parking')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🅿️ Estacionamento
            </button>
            <button
              type="button"
              onClick={() => toggleAmenity('pool')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                selectedAmenities.includes('pool')
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🏊 Piscina
            </button>
            <button
              type="button"
              onClick={() => setOnly24h((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                only24h
                  ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🕒 24 Horas
            </button>
            <button
              type="button"
              onClick={() => setOnlyVerified((prev) => !prev)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold shrink-0 cursor-pointer ${
                onlyVerified
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                  : 'bg-neutral-50 border-neutral-200 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              🛡️ Verificados
            </button>
          </div>

          {/* Aviso de GPS / Localização */}
          {locationNotice && (
            <div className="bg-sky-50 text-sky-950 px-3 py-1.5 rounded-xl border border-sky-200 text-[11px] font-medium flex items-center justify-between">
              <span>{locationNotice}</span>
              <button
                type="button"
                onClick={() => setLocationNotice(null)}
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

        {/* 3. GRELHA DE CARDS DE PENSÕES E GUEST HOUSES */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4">
          {filteredAccommodations.length === 0 ? (
            <div className="col-span-full bg-white rounded-3xl p-8 border border-neutral-200 text-center space-y-2">
              <div className="text-3xl">🏠</div>
              <h3 className="font-extrabold text-sm text-neutral-800">
                Nenhum alojamento encontrado
              </h3>
              <p className="text-xs text-neutral-500">
                Tente remover alguns filtros ou selecionar outra província.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            filteredAccommodations.map((acc) => {
              const isSaved = savedIds.includes(acc.id);
              const typeLabel = getTypeLabel(acc.type);
              const topConds = acc.amenities.slice(0, 4);
              const waMsg = encodeURIComponent(
                `Olá! Vi a ${acc.name} no Onde Dormir e gostaria de confirmar disponibilidade de quarto.`
              );
              const waLink = `https://wa.me/${acc.whatsapp}?text=${waMsg}`;

              return (
                <article
                  key={acc.id}
                  className={`bg-white rounded-3xl border transition-all overflow-hidden flex flex-col h-full group ${
                    acc.isPremium
                      ? 'border-amber-300 ring-2 ring-amber-400/20 shadow-xs'
                      : 'border-neutral-200/90 hover:border-emerald-300 shadow-2xs hover:shadow-md'
                  }`}
                >
                  {/* Foto 16:9 */}
                  <div
                    onClick={() => openAccommodationDetail(acc, false)}
                    className="relative aspect-[16/9] bg-neutral-100 overflow-hidden cursor-pointer shrink-0"
                  >
                    <img
                      src={acc.photo}
                      alt={acc.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {acc.isPremium && (
                      <span className="absolute top-2.5 left-2.5 text-[10px] font-black uppercase tracking-wider bg-amber-400 text-zinc-950 px-2 py-0.5 rounded-md shadow-xs">
                        👑 PREMIUM
                      </span>
                    )}
                    <div className="absolute bottom-2.5 left-2.5 flex items-center gap-1.5">
                      {acc.hasVideo && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAccommodationDetail(acc, true);
                          }}
                          className="text-[9.5px] font-extrabold bg-black/75 hover:bg-black backdrop-blur-md text-white px-2 py-0.5 rounded-md border border-white/20 cursor-pointer flex items-center gap-1"
                        >
                          <span className="text-amber-400">▶</span>
                          <span>Vídeo 1 min</span>
                        </button>
                      )}
                      {acc.photos && acc.photos.length > 1 && (
                        <span className="text-[9.5px] font-extrabold bg-black/75 backdrop-blur-md text-white px-2 py-0.5 rounded-md border border-white/20">
                          📷 {acc.photos.length} fotos
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => toggleSave(acc.id, e)}
                      aria-label={`Guardar ${acc.name}`}
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/45 hover:bg-black/65 text-white flex items-center justify-center cursor-pointer text-sm"
                    >
                      {isSaved ? '❤️' : '🤍'}
                    </button>
                  </div>

                  {/* Corpo do Card */}
                  <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                    <div
                      onClick={() => openAccommodationDetail(acc, false)}
                      className="cursor-pointer space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <h3 className="font-extrabold text-neutral-900 text-base leading-snug group-hover:text-emerald-700 transition-colors line-clamp-1 flex-1">
                          {acc.name}
                        </h3>
                        <div className="flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200/60 shrink-0 text-[11px] font-extrabold">
                          <span>⭐</span>
                          <span>{acc.rating.toFixed(1)}</span>
                          <span className="text-[10px] text-amber-600 font-normal">
                            ({acc.reviewsCount})
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold text-[10.5px] border border-emerald-200/80">
                          {typeLabel}
                        </span>
                        {acc.verified && (
                          <span className="text-emerald-700 font-bold text-[11px]">
                            🛡️ Verificado
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-neutral-600 font-medium truncate">
                        📍 {acc.neighborhood}, {acc.city}{' '}
                        <span className="text-neutral-300">·</span>{' '}
                        <span className="text-emerald-700 font-bold">
                          {String(acc.distanceKm).replace('.', ',')} km
                        </span>
                      </div>

                      <div className="text-xs text-neutral-600 pt-0.5">
                        A partir de{' '}
                        <strong className="text-emerald-700 text-sm font-black">
                          {acc.priceMin.toLocaleString('pt-MZ')} MT
                        </strong>
                        <span className="text-[11px] text-neutral-400">/noite</span>
                      </div>

                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {topConds.map((c) => (
                          <span
                            key={c}
                            className={`px-1.5 py-0.5 rounded text-[10px] ${
                              c === 'double_bed'
                                ? 'bg-rose-50 text-rose-700 border border-rose-200 font-bold'
                                : 'bg-neutral-100 text-neutral-600 border border-neutral-200/60 font-semibold'
                            }`}
                          >
                            {AMENITY_LABELS[c] || c}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Ação Principal WhatsApp */}
                    <div className="pt-2 border-t border-neutral-100">
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full h-11 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-xs transition"
                      >
                        <span>💬</span>
                        <span>WhatsApp</span>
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
      {/* 4. MODAL DE DETALHE DO ALOJAMENTO (COM VÍDEO REAL 1 MIN + GALERIA)    */}
      {/* ===================================================================== */}
      {selectedDetailAcc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedDetailAcc(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full sm:max-w-xl sm:rounded-3xl h-[100dvh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden shadow-2xl relative"
          >
            <div className="overflow-y-auto flex-1 pb-6">
              {/* HERO MEDIA STAGE (FOTO OU VÍDEO REAL 1 MIN) */}
              <div className="relative aspect-[16/11] bg-neutral-950 overflow-hidden select-none">
                {detailMediaMode === 'video' && selectedDetailAcc.hasVideo ? (
                  <video
                    src={selectedDetailAcc.videoUrl || DEFAULT_TOUR_VIDEO_URL}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <img
                    src={
                      detailGalleryPhotos[detailActivePhotoIdx] || selectedDetailAcc.photo
                    }
                    alt={selectedDetailAcc.name}
                    className="w-full h-full object-cover transition-all duration-300"
                  />
                )}

                {/* Gradiente suave no topo e na base */}
                <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 to-transparent pointer-events-none" />

                {/* Barra Flutuante Superior: [Guest House] | [▶ Ver Vídeo Real (1 min)] | [♡] [✕] */}
                <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold px-3.5 py-1.5 rounded-full bg-black/65 backdrop-blur-md text-white border border-white/15 shadow-sm">
                    {getCleanTypeLabel(selectedDetailAcc.type)}
                  </span>

                  {selectedDetailAcc.hasVideo && (
                    <button
                      type="button"
                      onClick={() =>
                        setDetailMediaMode((prev) =>
                          prev === 'video' ? 'photo' : 'video'
                        )
                      }
                      className="px-3.5 py-1.5 rounded-full bg-black/80 hover:bg-black backdrop-blur-md text-white text-xs font-extrabold border border-white/20 shadow-md flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                    >
                      <span className="w-4 h-4 rounded-sm bg-[#3b82f6] text-white flex items-center justify-center text-[9px] leading-none">
                        ▶
                      </span>
                      <span>
                        {detailMediaMode === 'video'
                          ? 'Ver Galeria de Fotos'
                          : 'Ver Vídeo Real (1 min)'}
                      </span>
                    </button>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={(e) => toggleSave(selectedDetailAcc.id, e)}
                      aria-label="Guardar nos favoritos"
                      className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white flex items-center justify-center border border-white/15 cursor-pointer transition"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          savedIds.includes(selectedDetailAcc.id)
                            ? 'fill-rose-500 text-rose-500'
                            : 'text-white'
                        }`}
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedDetailAcc(null)}
                      aria-label="Fechar detalhes"
                      className="w-10 h-10 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white flex items-center justify-center border border-white/15 cursor-pointer transition"
                    >
                      <X className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>

                {/* Badges Flutuantes Inferiores na Foto: [Recepção 24h] [Premium] [🧭 a X km de si] */}
                {detailMediaMode === 'photo' && (
                  <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center gap-2 flex-wrap">
                    {selectedDetailAcc.isOpen24h && (
                      <span className="px-3 py-1 rounded-full bg-black/75 backdrop-blur-md text-white text-xs font-extrabold border border-white/10">
                        Recepção 24h
                      </span>
                    )}
                    {selectedDetailAcc.isPremium && (
                      <span className="px-3 py-1 rounded-full bg-[#FACC15] text-neutral-950 text-xs font-black shadow-xs">
                        Premium
                      </span>
                    )}
                    <span className="px-3 py-1 rounded-full bg-black/75 backdrop-blur-md text-white text-xs font-extrabold border border-white/10 inline-flex items-center gap-1.5">
                      <Navigation className="w-3.5 h-3.5 text-[#10b981] fill-[#10b981]/20" />
                      <span>
                        a {String(selectedDetailAcc.distanceKm).replace('.', ',')} km de si
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {/* BARRA ESCURA DE MINIATURAS: [▶ Vídeo 1 min] + MINIATURAS DA GALERIA DE FOTOS */}
              <div className="bg-[#141414] px-3.5 py-2.5 flex items-center gap-2.5 overflow-x-auto no-scrollbar border-b border-neutral-800">
                {selectedDetailAcc.hasVideo && (
                  <button
                    type="button"
                    onClick={() => setDetailMediaMode('video')}
                    className={`w-21 h-14 rounded-2xl bg-[#222222] hover:bg-[#2a2a2a] shrink-0 flex flex-col items-center justify-center cursor-pointer transition border-2 ${
                      detailMediaMode === 'video'
                        ? 'border-[#10b981] ring-2 ring-[#10b981]/30'
                        : 'border-white/15'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <span className="w-4 h-4 rounded-xs bg-[#3b82f6] text-white flex items-center justify-center text-[9px]">
                        ▶
                      </span>
                      <span className="text-xs font-black text-[#FACC15]">Vídeo</span>
                    </div>
                    <span className="text-[10px] font-bold text-neutral-400 mt-0.5">
                      1 min
                    </span>
                  </button>
                )}

                {detailGalleryPhotos.map((imgUrl, idx) => {
                  const isSelected =
                    detailMediaMode === 'photo' && detailActivePhotoIdx === idx;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      onClick={() => {
                        setDetailMediaMode('photo');
                        setDetailActivePhotoIdx(idx);
                      }}
                      className={`w-21 h-14 rounded-2xl overflow-hidden shrink-0 cursor-pointer transition border-2 ${
                        isSelected
                          ? 'border-[#10b981] ring-2 ring-[#10b981]/30 opacity-100'
                          : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={imgUrl}
                        alt={`${selectedDetailAcc.name} foto ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>

              {/* CORPO DE INFORMAÇÕES DO ALOJAMENTO */}
              <div className="p-4 sm:p-5 space-y-4">
                {/* Título, Localização e Preço por Noite */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-xl sm:text-2xl font-black text-neutral-900 leading-tight">
                      {selectedDetailAcc.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-neutral-600 font-medium mt-1 flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#059669] shrink-0" />
                      <span className="truncate">
                        {selectedDetailAcc.neighborhood}, {selectedDetailAcc.city} ·{' '}
                        {selectedDetailAcc.province}
                      </span>
                    </p>
                    {selectedDetailAcc.landmark && (
                      <p className="text-[11px] text-emerald-700 font-semibold mt-1">
                        Referência: {selectedDetailAcc.landmark}
                      </p>
                    )}
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-neutral-400">
                      A PARTIR DE
                    </div>
                    <div className="text-xl sm:text-2xl font-black text-[#047857] leading-tight">
                      {selectedDetailAcc.priceMin} MT
                    </div>
                    <div className="text-xs text-neutral-500 font-medium">/ noite</div>
                  </div>
                </div>

                {/* PAGAMENTO: [M-Pesa] [e-Mola] [Numerário] + [⚡ Resposta < 10 min] */}
                <div className="space-y-2.5 pt-1 border-b border-neutral-100 pb-3.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold uppercase tracking-wide text-neutral-500">
                      PAGAMENTO:
                    </span>
                    {(
                      selectedDetailAcc.paymentMethods || [
                        'M-Pesa',
                        'e-Mola',
                        'Numerário',
                      ]
                    ).map((method) => {
                      const isMpesa = method.toLowerCase().includes('pesa');
                      const isEmola = method.toLowerCase().includes('mola');
                      return (
                        <span
                          key={method}
                          className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${
                            isMpesa
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : isEmola
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-neutral-100 text-neutral-800 border-neutral-200'
                          }`}
                        >
                          {method}
                        </span>
                      );
                    })}
                  </div>

                  <div>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#ecfdf5] text-[#047857] border border-[#a7f3d0] text-xs font-bold">
                      <Zap className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
                      <span>
                        {selectedDetailAcc.responseTime || 'Resposta < 10 min'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* 100% Avaliação Positiva + Tempo na Plataforma */}
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#ecfdf5] text-[#065f46] border border-[#6ee7b7] text-xs sm:text-sm">
                    <Award className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>
                      <strong className="font-black">
                        {selectedDetailAcc.positivePercentage || 100}% Avaliação Positiva
                      </strong>{' '}
                      <span className="text-[#047857] font-medium">
                        ({selectedDetailAcc.reviewsCount} relatórios)
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-xs sm:text-sm text-neutral-600 font-medium">
                    <Clock className="w-4 h-4 text-[#059669] shrink-0" />
                    <span>
                      {selectedDetailAcc.platformTenure || 'Na plataforma há 2 anos'}
                    </span>
                  </div>
                </div>

                {/* ACORDEÃO: SOBRE O ALOJAMENTO */}
                <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setAboutExpanded((prev) => !prev)}
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50/80 transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-[#059669] flex items-center justify-center shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-extrabold text-sm text-neutral-900">
                          Sobre o Alojamento
                        </div>
                        <div className="text-xs text-neutral-400 font-medium">
                          {aboutExpanded ? 'Toque para recolher' : 'Toque para expandir'}
                        </div>
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full border border-neutral-200 flex items-center justify-center text-neutral-600 shrink-0">
                      {aboutExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {aboutExpanded && (
                    <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-neutral-700 leading-relaxed border-t border-neutral-100">
                      {selectedDetailAcc.description}
                    </div>
                  )}
                </div>

                {/* ACORDEÃO: CONDIÇÕES & SERVIÇOS */}
                <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-2xs">
                  <button
                    type="button"
                    onClick={() => setServicesExpanded((prev) => !prev)}
                    className="w-full p-3.5 flex items-center justify-between gap-3 text-left hover:bg-neutral-50/80 transition cursor-pointer"
                  >
                    <div>
                      <div className="font-extrabold text-sm text-neutral-900">
                        Condições &amp; Serviços Disponíveis
                      </div>
                      <div className="text-xs text-neutral-400 font-medium">
                        {selectedDetailAcc.amenities.length} comodidades verificadas
                      </div>
                    </div>
                    <span className="w-8 h-8 rounded-full border border-neutral-200 flex items-center justify-center text-neutral-600 shrink-0">
                      {servicesExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {servicesExpanded && (
                    <div className="px-4 pb-4 pt-2 flex flex-wrap gap-1.5 border-t border-neutral-100">
                      {selectedDetailAcc.amenities.map((a) => (
                        <span
                          key={a}
                          className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-bold"
                        >
                          {AMENITY_LABELS[a] || a}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Barra de Ação Inferior */}
            <div className="p-3.5 bg-white border-t border-neutral-200 flex items-center gap-2 shrink-0">
              <a
                href={`https://wa.me/${selectedDetailAcc.whatsapp}?text=${encodeURIComponent(
                  `Olá! Vi a ${selectedDetailAcc.name} no Onde Dormir e gostaria de confirmar disponibilidade.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs flex items-center justify-center gap-1.5"
              >
                <span>💬</span>
                <span>WhatsApp Recepção</span>
              </a>
              <a
                href={`tel:${selectedDetailAcc.phone}`}
                className="h-11 px-4 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <span>📞</span>
                <span>Ligar</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL DE REGISTO DE PROPRIETÁRIO */}
      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRegisterModal(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200"
          >
            <div className="bg-emerald-700 text-white p-4 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base">Registar Pensão / Guest House</h3>
                <p className="text-[11px] text-emerald-100">
                  Verificação de identidade + Publicação direta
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
            <form onSubmit={handleSubmitNewAccommodation} className="p-4 space-y-3">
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
              <div>
                <label className="text-xs font-bold text-neutral-700 block mb-1">
                  WhatsApp da Recepção *
                </label>
                <input
                  required
                  type="tel"
                  value={regWhatsapp}
                  onChange={(e) => setRegWhatsapp(e.target.value)}
                  placeholder="+258 84 123 4567"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold"
                />
              </div>
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm cursor-pointer"
              >
                Submeter Alojamento
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
