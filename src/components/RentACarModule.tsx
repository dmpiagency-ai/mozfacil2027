import React, { useState, useMemo } from 'react';
import { ArrowLeft, LocateFixed, Navigation } from 'lucide-react';
import {
  RESEARCHER_REFERENCE_HUBS,
  buildDirectionsUrl,
  formatDistanceFromResearcher,
  haversineKm,
  resolveMozambiqueCoords,
  useSmartResearcherGps,
} from '../utils/geoDistance';

export type VehicleCategory = '4x4' | 'suv' | 'carrinha' | 'economico';
export type RentalMode = 'self_drive' | 'with_driver';

export interface RentACarVehicle {
  id: string;
  model: string;
  brand: string;
  category: VehicleCategory;
  categoryLabel: string;
  city: string;
  province: string;
  plateNumber: string;
  ownerName: string;
  ownerRating: number;
  vehicleRating: number;
  reviewsCount: number;
  seats: number;
  transmission: string;
  fuel: string;
  withDriverAvailable: boolean;
  ratePerDay: number;
  verified: boolean;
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

const INITIAL_VEHICLES: RentACarVehicle[] = [
  {
    id: 'car-1',
    model: 'Toyota Hilux Revo 2.8 GD-6 4x4',
    brand: 'Toyota',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Maputo',
    province: 'Maputo Cidade',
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
    tenure: 'Membro há 1 ano',
    phone: '+258 84 310 8899',
    whatsapp: '258843108899',
    description:
      'Pickup 4x4 cabine dupla equipada para viagens interprovinciais, obras e turismo costeiro (Ponta do Ouro, Bilene, Vilankulo). Ar condicionado dual-zone e seguro contra todos os riscos.',
    photo:
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=900&q=80',
    photos: [
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=900&q=80',
    ],
  },
  {
    id: 'car-2',
    model: 'Toyota Prado TXL Land Cruiser',
    brand: 'Toyota',
    category: 'suv',
    categoryLabel: 'SUV Familiar',
    city: 'Maputo',
    province: 'Maputo Cidade',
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
    tenure: 'Membro há 9 meses',
    phone: '+258 82 400 7711',
    whatsapp: '258824007711',
    description:
      'SUV executivo de 7 lugares com interior em couro, ideal para delegações, eventos diplomáticos e viagens familiares com máximo conforto.',
    photo:
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=900&q=80',
    photos: [
      'https://images.unsplash.com/photo-1519641471654-76ce0107ad1b?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=80',
    ],
  },
  {
    id: 'car-3',
    model: 'Toyota Ractis / Vitz Económico',
    brand: 'Toyota',
    category: 'economico',
    categoryLabel: 'Económicos / Sedans',
    city: 'Beira',
    province: 'Sofala',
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
    tenure: 'Membro há 8 meses',
    phone: '+258 86 910 2233',
    whatsapp: '258869102233',
    description:
      'Viatura super económica para deslocações urbanas na cidade da Beira e arredores. Baixo consumo de combustível e ar condicionado gelado.',
    photo:
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=900&q=80',
    photos: [
      'https://images.unsplash.com/photo-1541899481282-d53bffe3c35d?auto=format&fit=crop&w=900&q=80',
    ],
  },
  {
    id: 'car-4',
    model: 'Ford Ranger Wildtrak 4x4',
    brand: 'Ford',
    category: '4x4',
    categoryLabel: '4x4 Todo-o-Terreno',
    city: 'Vilankulo',
    province: 'Inhambane',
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
    tenure: 'Membro há 1 ano',
    phone: '+258 84 702 1190',
    whatsapp: '258847021190',
    description:
      'Preparada para areia e estradas costeiras de Inhambane, Tofo e Vilankulo. Disponível em regime Self-Drive ou com motorista guia local.',
    photo:
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
    photos: [
      'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
    ],
  },
];

const CATEGORY_LABELS: Record<VehicleCategory, string> = {
  '4x4': '4x4 Todo-o-Terreno',
  suv: 'SUV Familiar',
  carrinha: 'Pickups & Carrinhas',
  economico: 'Económicos / Sedans',
};

const ANGLE_LABELS = ['Frente', 'Lateral', 'Traseira', 'Interior', 'Bagageira'];

export const RentACarModule: React.FC<RentACarModuleProps> = ({ onBackToExplore }) => {
  const [vehicles, setVehicles] = useState<RentACarVehicle[]>(INITIAL_VEHICLES);
  const [searchQuery, setSearchQuery] = useState('');
  const [cityFilter, setCityFilter] = useState<string>('all');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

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

  // Detail modal state
  const [activeVehicle, setActiveVehicle] = useState<RentACarVehicle | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);

  // Renter Verification state
  const [verifiedRenter, setVerifiedRenter] = useState<VerifiedRenterProfile | null>(null);
  const [showRenterVerifyModal, setShowRenterVerifyModal] = useState(false);
  const [rentalMode, setRentalMode] = useState<RentalMode>('self_drive');
  const [biFrontLoaded, setBiFrontLoaded] = useState(false);
  const [biBackLoaded, setBiBackLoaded] = useState(false);
  const [licenseLoaded, setLicenseLoaded] = useState(false);
  const [renterLicenseNumber, setRenterLicenseNumber] = useState('');
  const [renterFullName, setRenterFullName] = useState('');
  const [renterBiNumber, setRenterBiNumber] = useState('');
  const [renterPhone, setRenterPhone] = useState('');
  const [pendingContact, setPendingContact] = useState<{
    car: RentACarVehicle;
    type: 'call' | 'whatsapp';
  } | null>(null);

  // Owner Add Vehicle modal state
  const [showOwnerModal, setShowOwnerModal] = useState(false);
  const [newCarModel, setNewCarModel] = useState('');
  const [newCarCategory, setNewCarCategory] = useState<VehicleCategory>('4x4');
  const [newCarProvince, setNewCarProvince] = useState('Maputo Cidade');
  const [newCarRate, setNewCarRate] = useState('4500');
  const [newCarPlate, setNewCarPlate] = useState('');
  const [newCarWhatsapp, setNewCarWhatsapp] = useState('');

  const filteredVehicles = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const matched = vehicles
      .filter((car) => {
        if (provinceFilter !== 'all' && car.province !== provinceFilter) return false;
        if (cityFilter !== 'all' && car.city !== cityFilter) return false;
        if (categoryFilter !== 'all' && car.category !== categoryFilter) return false;
        if (q) {
          const hay =
            `${car.model} ${car.brand} ${car.city} ${car.province} ${car.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((car) => {
        const coords = resolveMozambiqueCoords({
          city: car.city,
          province: car.province,
        });
        const distanceKm = haversineKm(
          researcherOrigin.lat,
          researcherOrigin.lng,
          coords.lat,
          coords.lng
        );
        return { car, coords, distanceKm };
      });

    if (sortByNearest || researcherOrigin.isLiveGps) {
      matched.sort((a, b) => a.distanceKm - b.distanceKm);
    }

    return matched;
  }, [vehicles, searchQuery, cityFilter, provinceFilter, categoryFilter, researcherOrigin, sortByNearest]);

  const executeContact = (
    car: RentACarVehicle,
    type: 'call' | 'whatsapp',
    renter: VerifiedRenterProfile
  ) => {
    if (type === 'call') {
      window.location.href = `tel:${car.phone.replace(/\s+/g, '')}`;
    } else {
      const modeText =
        renter.mode === 'with_driver'
          ? 'Com Motorista Profissional'
          : `Condução Própria (Carta Nº ${renter.license})`;
      const msg = encodeURIComponent(
        `Olá! Vi a viatura *${car.model}* (${car.city}) no Rent-a-Car Moçambique.\n` +
          `• Locatário Verificado: *${renter.name}*\n` +
          `• Código de Segurança: *${renter.code}*\n` +
          `• Modalidade: *${modeText}*\n` +
          `Gostaria de confirmar disponibilidade para aluguer.`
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
    if (!verifiedRenter) {
      setPendingContact({ car, type });
      setShowRenterVerifyModal(true);
      return;
    }
    executeContact(car, type, verifiedRenter);
  };

  const handleOpenVehicleDetail = (car: RentACarVehicle) => {
    setActiveVehicle(car);
    setActivePhotoIdx(0);
  };

  const handleSubmitRenterVerification = (e: React.FormEvent) => {
    e.preventDefault();
    const name = renterFullName.trim();
    const bi = renterBiNumber.trim().toUpperCase();
    const phone = renterPhone.trim();
    const license = renterLicenseNumber.trim().toUpperCase();
    if (!name || !bi || !phone) return;
    if (rentalMode === 'self_drive' && !license) return;

    const createdRenter: VerifiedRenterProfile = {
      name,
      bi,
      phone,
      mode: rentalMode,
      license: rentalMode === 'self_drive' ? license : null,
      code: `LOC-MZ-${Math.floor(1000 + Math.random() * 9000)}`,
    };

    setVerifiedRenter(createdRenter);
    setShowRenterVerifyModal(false);

    if (pendingContact) {
      const { car, type } = pendingContact;
      setPendingContact(null);
      executeContact(car, type, createdRenter);
    }
  };

  const handleSubmitNewVehicle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCarModel.trim() || !newCarPlate.trim() || !newCarWhatsapp.trim()) return;

    const createdCar: RentACarVehicle = {
      id: `car-${Date.now()}`,
      model: newCarModel.trim(),
      brand: 'Viatura',
      category: newCarCategory,
      categoryLabel: CATEGORY_LABELS[newCarCategory],
      city: newCarProvince.replace(' Cidade', ''),
      province: newCarProvince,
      plateNumber: newCarPlate.trim().toUpperCase(),
      ownerName: 'Frota Verificada',
      ownerRating: 5.0,
      vehicleRating: 5.0,
      reviewsCount: 1,
      seats: 5,
      transmission: 'Automático',
      fuel: 'Gasóleo',
      withDriverAvailable: true,
      ratePerDay: Number(newCarRate) || 4000,
      verified: true,
      tenure: 'Novo na plataforma',
      phone: newCarWhatsapp.trim(),
      whatsapp: newCarWhatsapp.replace(/\D/g, ''),
      description: 'Viatura registada e verificada no módulo Rent-a-Car Moçambique.',
      photo:
        'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
      photos: [
        'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=900&q=80',
      ],
    };

    setVehicles((prev) => [createdCar, ...prev]);
    setShowOwnerModal(false);
    setNewCarModel('');
    setNewCarRate('4500');
    setNewCarPlate('');
    setNewCarWhatsapp('');
  };

  const activePhotos =
    activeVehicle && activeVehicle.photos && activeVehicle.photos.length > 0
      ? activeVehicle.photos
      : activeVehicle
      ? [activeVehicle.photo]
      : [];

  return (
    <div className="relative bg-[#fafafa] text-[#171717] rounded-[28px] overflow-hidden shadow-xl border border-amber-500/20 max-w-5xl w-full mx-auto mb-6 pb-10 pt-2 sm:pt-3">
      <div className="max-w-5xl mx-auto px-2.5 sm:px-4 space-y-3">
        {/* 1. HERO BANNER COM VÍDEO EM LOOP: RENT-A-CAR MOÇAMBIQUE */}
        <section className="relative rounded-2xl sm:rounded-3xl overflow-hidden shadow-xl border border-amber-500/25 bg-neutral-950 text-white aspect-[16/9] sm:aspect-auto sm:min-h-[210px] md:min-h-[230px]">
          {/* Vídeo em Loop */}
          <video
            autoPlay
            loop
            muted
            playsInline
            className="absolute inset-0 w-full h-full object-cover object-center z-0"
            src="https://res.cloudinary.com/dwlfwnbt0/video/upload/v1791544196/Create_Motion_Loop_Animation_20261009130823_m3huz5.mp4"
          />

          {/* Gradiente lateral esquerdo para contraste perfeito do texto */}
          <div className="absolute inset-0 z-10 bg-gradient-to-r from-black/85 via-black/45 to-transparent pointer-events-none" />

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
          <div className="relative z-20 p-3.5 sm:p-6 flex flex-col justify-center items-start text-left h-full max-w-[85%] sm:max-w-lg gap-1.5">
            {/* Contador de Visitas */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 sm:py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/20 text-white text-[10px] sm:text-[11px] font-bold">
              <span className="text-amber-300">👁️</span>
              <span>3.6k visitas</span>
            </div>

            {/* Título */}
            <h1 className="text-base sm:text-xl md:text-2xl font-black tracking-tight leading-tight text-white drop-shadow-sm">
              <span>RENT-A-CAR </span>
              <span className="text-[#FACC15]">MOÇAMBIQUE</span>
            </h1>

            {/* Subtítulo */}
            <p className="text-white text-[10.5px] sm:text-xs md:text-sm font-medium leading-snug drop-shadow-xs">
              A viatura certa para cada destino.
              <br />
              Frotas e proprietários verificados.
            </p>

            {/* Botões de Ação */}
            <div className="pt-1 flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setShowOwnerModal(true)}
                className="h-7 sm:h-8 px-3 sm:px-3.5 bg-white text-orange-950 hover:bg-orange-50 active:scale-95 font-black text-[10.5px] sm:text-xs rounded-xl shadow-xs transition flex items-center gap-1 cursor-pointer"
              >
                <span className="text-orange-600 font-black">+</span>
                <span>Anunciar Viatura</span>
              </button>

              <button
                type="button"
                onClick={() => setShowRenterVerifyModal(true)}
                className="h-7 sm:h-8 px-3 bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/20 text-white font-extrabold text-[10.5px] sm:text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <span className="text-amber-300">👤</span>
                <span>
                  {verifiedRenter
                    ? `Locatário: ${verifiedRenter.name.split(' ')[0]} (${verifiedRenter.code})`
                    : 'Registo de Locatário'}
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. BARRA STICKY DE PESQUISA E FILTROS */}
        <section className="sticky top-2 z-20 bg-white/95 backdrop-blur-md p-2.5 sm:p-3.5 rounded-2xl sm:rounded-3xl border border-neutral-200/90 shadow-sm space-y-2">
          {/* Linha 1: Pesquisa + Cidade */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400 text-sm">
                🔍
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar viatura por modelo, marca, 4x4, cidade..."
                className="w-full h-10 sm:h-11 pl-9 pr-3 bg-neutral-50 rounded-xl text-xs sm:text-sm text-neutral-800 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-orange-500 border border-neutral-200"
              />
            </div>

            <div className="relative w-full sm:w-48 shrink-0">
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full h-10 sm:h-11 px-3 bg-neutral-50 rounded-xl text-xs sm:text-sm font-semibold text-neutral-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
              >
                <option value="all">📍 Todas as Cidades</option>
                <option value="Maputo">Maputo</option>
                <option value="Matola">Matola</option>
                <option value="Beira">Beira</option>
                <option value="Vilankulo">Vilankulo</option>
                <option value="Nampula">Nampula</option>
                <option value="Pemba">Pemba</option>
              </select>
            </div>
          </div>

          {/* Linha 2: Província & Categoria */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <select
              value={provinceFilter}
              onChange={(e) => {
                const prov = e.target.value;
                setProvinceFilter(prov);
                if (prov !== 'all') {
                  syncHubWithProvince(prov, true);
                }
              }}
              className="w-full h-9 px-3 rounded-xl text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="all">📍 Moçambique (Todas)</option>
              <option value="Maputo Cidade">📍 Maputo Cidade</option>
              <option value="Maputo Província">📍 Maputo Província</option>
              <option value="Inhambane">📍 Inhambane</option>
              <option value="Sofala">📍 Sofala</option>
              <option value="Nampula">📍 Nampula</option>
              <option value="Cabo Delgado">📍 Cabo Delgado</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full h-9 px-3 rounded-xl text-xs font-bold bg-neutral-100 hover:bg-neutral-200 text-neutral-800 border border-neutral-200/80 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              <option value="all">🚗 Todas as Categorias</option>
              <option value="4x4">4x4 Todo-o-Terreno</option>
              <option value="suv">SUV Familiar</option>
              <option value="carrinha">Pickups &amp; Carrinhas</option>
              <option value="economico">Económicos / Sedans</option>
            </select>
          </div>
          {/* Linha 3: GPS e Ponto de Partida do Pesquisador */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => activateGps({ enableSort: true })}
              className={`h-8 px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition ${
                gpsStatus === 'active' || sortByNearest
                  ? 'bg-orange-600 text-white border-orange-600'
                  : 'bg-orange-50 text-orange-900 border-orange-200 hover:bg-orange-100'
              }`}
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

            <select
              value={selectedHubId}
              onChange={(e) => selectManualHub(e.target.value, true)}
              aria-label="Ponto de partida do pesquisador"
              className="flex-1 min-w-[180px] h-8 px-2.5 rounded-xl text-[11px] font-bold bg-neutral-100 text-neutral-800 border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-orange-500 cursor-pointer"
            >
              {researcherOrigin.hasHardwareGpsFix && (
                <option value={selectedHubId}>📡 {researcherOrigin.label}</option>
              )}
              {RESEARCHER_REFERENCE_HUBS.map((hub) => (
                <option key={hub.id} value={hub.id}>
                  Partir de: {hub.label}
                </option>
              ))}
            </select>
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
        <div className="text-xs text-neutral-600 px-1 flex items-center justify-between">
          <span>
            <strong className="text-neutral-900 font-bold">{filteredVehicles.length}</strong>{' '}
            viaturas disponíveis
          </span>
          <span className="text-[11px] text-orange-700 font-bold">
            Livrete &amp; Proprietário Verificados
          </span>
        </div>

        {/* 3. GRELHA DE VIATURAS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-4 items-stretch">
          {filteredVehicles.map(({ car, coords, distanceKm }) => (
            <div
              key={car.id}
              onClick={() => handleOpenVehicleDetail(car)}
              className="bg-white rounded-3xl border border-neutral-200/90 overflow-hidden shadow-2xs hover:shadow-md transition-all cursor-pointer flex flex-col justify-between h-full group"
            >
              {/* Foto 16:10 */}
              <div className="relative aspect-[16/10] sm:aspect-[16/9] bg-neutral-100 overflow-hidden shrink-0">
                <img
                  src={car.photo}
                  alt={car.model}
                  decoding="async"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />

                {/* Top Badges */}
                <div className="absolute top-2.5 left-2.5 flex gap-1.5 flex-wrap">
                  <span className="text-[11px] font-extrabold bg-orange-600 text-white px-2.5 py-0.5 rounded-lg shadow-xs">
                    {car.categoryLabel}
                  </span>
                  {car.verified && (
                    <span className="text-[11px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-lg shadow-xs">
                      ✓ Verificado
                    </span>
                  )}
                  {car.photos && car.photos.length > 1 && (
                    <span className="text-[10px] font-extrabold bg-black/75 text-white px-2 py-0.5 rounded-lg">
                      📷 {car.photos.length} fotos
                    </span>
                  )}
                  <span className="text-[10px] font-black bg-black/75 text-white px-2 py-0.5 rounded-lg">
                    ⭐ {car.vehicleRating.toFixed(1)} ({car.reviewsCount})
                  </span>
                </div>

                {/* Tarifa Diária */}
                <div className="absolute bottom-2.5 right-2.5 bg-black/80 backdrop-blur-xs text-white px-2.5 py-0.5 rounded-lg text-xs font-extrabold shadow-sm">
                  {car.ratePerDay.toLocaleString('pt-MZ')} MT / dia
                </div>
              </div>

              {/* Corpo do Card */}
              <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-base text-neutral-900 leading-snug group-hover:text-orange-600 transition-colors line-clamp-1">
                    {car.model}
                  </h3>

                  <div className="flex items-center gap-1.5 text-xs text-neutral-600 mt-1 flex-wrap">
                    <span>
                      📍 {car.city}, {car.province}
                    </span>
                    <span className="text-neutral-300">·</span>
                    <span className="font-mono font-bold text-neutral-700 bg-neutral-100 px-1.5 py-0.5 rounded text-[10.5px]">
                      {car.plateNumber}
                    </span>
                    <span className="text-neutral-300">·</span>
                    <span className="text-neutral-500 text-[11px]">{car.tenure}</span>
                  </div>

                  {/* Proprietário & Nota do Operador */}
                  <div className="mt-1.5 flex items-center justify-between gap-1 text-xs text-neutral-600">
                    <span className="truncate">
                      🛡️ Proprietário:{' '}
                      <strong className="text-neutral-800">{car.ownerName}</strong>
                    </span>
                    <span className="shrink-0 bg-amber-50 text-amber-800 border border-amber-200/80 px-1.5 py-0.5 rounded-md text-[10px] font-bold">
                      ⭐ {car.ownerRating.toFixed(1)} operador
                    </span>
                  </div>

                  {/* 3 Especificações */}
                  <div className="grid grid-cols-3 gap-1.5 mt-2.5 text-[11px] font-semibold text-neutral-700">
                    <div className="bg-neutral-50 p-1.5 rounded-xl border border-neutral-200/80 text-center">
                      👥 {car.seats} Lugares
                    </div>
                    <div className="bg-neutral-50 p-1.5 rounded-xl border border-neutral-200/80 text-center truncate">
                      ⚙️ {car.transmission}
                    </div>
                    <div className="bg-neutral-50 p-1.5 rounded-xl border border-neutral-200/80 text-center truncate">
                      ⛽ {car.fuel}
                    </div>
                  </div>
                </div>

                {/* Distância do pesquisador & Rodapé com Ligar & WhatsApp */}
                <div className="pt-2.5 mt-auto border-t border-neutral-100 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1 font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg tabular-nums">
                      <Navigation className="w-3 h-3 text-emerald-600 shrink-0" />
                      <span>
                        {formatDistanceFromResearcher(
                          distanceKm,
                          researcherOrigin.isLiveGps,
                          researcherOrigin.shortLabel
                        )}
                      </span>
                    </span>
                    <a
                      href={buildDirectionsUrl(researcherOrigin, coords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="text-orange-700 font-extrabold hover:underline"
                    >
                      Ver Rota
                    </a>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-neutral-700">
                      {car.withDriverAvailable ? 'Disponível com Motorista' : 'Self-Drive'}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => initiateRentalContact(car, 'call', e)}
                        className="h-9 px-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 text-neutral-800 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <span>📞</span>
                        <span>Ligar</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => initiateRentalContact(car, 'whatsapp', e)}
                        className="h-9 px-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <span>💬</span>
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* 4. MODAL DE DETALHE DA VIATURA (GALERIA DE 5 FOTOS + REPUTAÇÃO) */}
      {activeVehicle && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveVehicle(null)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200 relative my-auto"
          >
            <div className="bg-orange-600 text-white p-3.5 sm:p-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span>🚗</span>
                <h3 className="font-extrabold text-base">Detalhes da Viatura</h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveVehicle(null)}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-bold flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 space-y-3.5 max-h-[80vh] overflow-y-auto">
              <div className="space-y-2">
                <div className="relative aspect-[16/10] rounded-2xl overflow-hidden bg-neutral-100 border border-neutral-200">
                  <img
                    src={activePhotos[activePhotoIdx] || activeVehicle.photo}
                    alt={activeVehicle.model}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 flex gap-1.5">
                    <span className="text-xs font-bold bg-orange-600 text-white px-2 py-0.5 rounded-lg">
                      {activeVehicle.categoryLabel}
                    </span>
                    <span className="text-[10px] font-extrabold bg-black/75 text-white px-2 py-0.5 rounded-lg">
                      {activePhotoIdx + 1}/{activePhotos.length} •{' '}
                      {ANGLE_LABELS[activePhotoIdx] || 'Foto'}
                    </span>
                  </div>
                  <div className="absolute bottom-2.5 right-2.5 bg-black/80 text-white px-2.5 py-0.5 rounded-lg text-xs font-extrabold">
                    {activeVehicle.ratePerDay.toLocaleString('pt-MZ')} MT / dia
                  </div>
                </div>

                {activePhotos.length > 1 && (
                  <div className="grid grid-cols-5 gap-1.5">
                    {activePhotos.map((url, idx) => (
                      <button
                        key={`${url}-${idx}`}
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`relative aspect-[4/3] rounded-xl overflow-hidden border-2 cursor-pointer ${
                          idx === activePhotoIdx
                            ? 'border-orange-600'
                            : 'border-neutral-200 opacity-60'
                        }`}
                      >
                        <img
                          src={url}
                          alt={`${activeVehicle.model} ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-black text-neutral-900">
                    {activeVehicle.model}
                  </h2>
                  <span className="text-xs font-black text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                    ⭐ {activeVehicle.vehicleRating.toFixed(1)} ({activeVehicle.reviewsCount})
                  </span>
                </div>
                <p className="text-xs text-neutral-600 mt-0.5">
                  📍 {activeVehicle.city}, {activeVehicle.province} • Matrícula:{' '}
                  <strong className="font-mono">{activeVehicle.plateNumber}</strong>
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
                <div className="bg-neutral-50 p-2 rounded-xl border border-neutral-200 text-center">
                  <span className="text-neutral-400 text-[10px] block">Lugares</span>
                  <span className="text-neutral-900 font-extrabold">
                    {activeVehicle.seats}
                  </span>
                </div>
                <div className="bg-neutral-50 p-2 rounded-xl border border-neutral-200 text-center">
                  <span className="text-neutral-400 text-[10px] block">Transmissão</span>
                  <span className="text-neutral-900 font-extrabold">
                    {activeVehicle.transmission}
                  </span>
                </div>
                <div className="bg-neutral-50 p-2 rounded-xl border border-neutral-200 text-center">
                  <span className="text-neutral-400 text-[10px] block">Combustível</span>
                  <span className="text-neutral-900 font-extrabold">
                    {activeVehicle.fuel}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-bold text-neutral-900">
                  <span>🛡️ Proprietário: {activeVehicle.ownerName}</span>
                  <span className="text-[10px] font-black uppercase text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-200">
                    Facial + BI Ativo
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-neutral-600 pt-1">
                  <span>✓ Livrete Verificado (INATRO)</span>
                  <span>✓ Título de Propriedade Válido</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs text-neutral-700 leading-relaxed">
                {activeVehicle.description}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={(e) => initiateRentalContact(activeVehicle, 'call', e)}
                  className="h-11 px-4 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-900 font-bold text-xs cursor-pointer"
                >
                  📞 Ligar
                </button>
                <button
                  type="button"
                  onClick={(e) => initiateRentalContact(activeVehicle, 'whatsapp', e)}
                  className="flex-1 h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs cursor-pointer"
                >
                  💬 Solicitar Aluguer via WhatsApp
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL DE VERIFICAÇÃO DE LOCATÁRIO (BI + SELF-DRIVE vs COM MOTORISTA) */}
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
            <div className="bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300">
                  🛡️
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base">
                    Verificação de Locatário (Rent-a-Car)
                  </h3>
                  <p className="text-[11px] text-neutral-300">
                    Bilhete de Identidade (BI) &amp; Modalidade de Aluguer
                  </p>
                </div>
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
              className="p-4 space-y-3.5 max-h-[78vh] overflow-y-auto"
            >
              {/* Modalidade: Condução Própria vs Com Motorista */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-neutral-800 block">
                  Modalidade de Aluguer Desejada *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRentalMode('self_drive')}
                    className={
                      rentalMode === 'self_drive'
                        ? 'p-2.5 rounded-2xl border text-left bg-orange-50/90 border-orange-500 ring-2 ring-orange-400/30 cursor-pointer'
                        : 'p-2.5 rounded-2xl border text-left bg-neutral-50 border-neutral-200 cursor-pointer'
                    }
                  >
                    <span className="font-extrabold text-xs text-neutral-900 block">
                      🚗 Condução Própria
                    </span>
                    <span className="text-[10px] text-neutral-500 block">
                      Carta de condução obrigatória
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRentalMode('with_driver')}
                    className={
                      rentalMode === 'with_driver'
                        ? 'p-2.5 rounded-2xl border text-left bg-blue-50/90 border-blue-500 ring-2 ring-blue-400/30 cursor-pointer'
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
              </div>

              {/* Upload BI Frente e Verso */}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="p-3 rounded-2xl border-2 border-dashed border-neutral-300 hover:border-emerald-500 bg-neutral-50 text-center cursor-pointer flex flex-col items-center justify-center space-y-1">
                  <span className="text-lg">🪪</span>
                  <span className="font-bold text-[11px] text-neutral-800">
                    BI (Frente com Foto) *
                  </span>
                  <span
                    className={
                      biFrontLoaded
                        ? 'text-[10px] font-black text-emerald-700'
                        : 'text-[10px] text-neutral-500'
                    }
                  >
                    {biFrontLoaded ? '✓ Frente Carregada' : 'Anexar foto nítida'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    required={!biFrontLoaded}
                    onChange={() => setBiFrontLoaded(true)}
                    className="hidden"
                  />
                </label>
                <label className="p-3 rounded-2xl border-2 border-dashed border-neutral-300 hover:border-emerald-500 bg-neutral-50 text-center cursor-pointer flex flex-col items-center justify-center space-y-1">
                  <span className="text-lg">🪪</span>
                  <span className="font-bold text-[11px] text-neutral-800">
                    BI (Verso) *
                  </span>
                  <span
                    className={
                      biBackLoaded
                        ? 'text-[10px] font-black text-emerald-700'
                        : 'text-[10px] text-neutral-500'
                    }
                  >
                    {biBackLoaded ? '✓ Verso Carregado' : 'Anexar foto do verso'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    required={!biBackLoaded}
                    onChange={() => setBiBackLoaded(true)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Upload Condicional da Carta de Condução (apenas Self-Drive) */}
              {rentalMode === 'self_drive' && (
                <div className="space-y-2">
                  <label className="p-3 rounded-2xl border-2 border-dashed border-orange-300 hover:border-orange-500 bg-orange-50/40 text-center cursor-pointer flex flex-col items-center justify-center space-y-1">
                    <span className="text-lg">🚗</span>
                    <span className="font-bold text-xs text-neutral-800">
                      Carta de Condução (Condução Própria) *
                    </span>
                    <span
                      className={
                        licenseLoaded
                          ? 'text-[10px] font-black text-emerald-700'
                          : 'text-[10px] text-neutral-500'
                      }
                    >
                      {licenseLoaded ? '✓ Carta Carregada' : 'Anexar foto da carta válida'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      required={!licenseLoaded}
                      onChange={() => setLicenseLoaded(true)}
                      className="hidden"
                    />
                  </label>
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
                      className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-mono font-bold"
                    />
                  </div>
                </div>
              )}

              {/* Dados do BI & Telemóvel */}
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
              </div>

              <button
                type="submit"
                className="w-full h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md cursor-pointer"
              >
                ✓ Confirmar Identidade e Contactar Viatura
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 6. MODAL: ANUNCIAR VIATURA (PROPRIETÁRIO) */}
      {showOwnerModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowOwnerModal(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200"
          >
            <div className="bg-orange-600 text-white p-4 flex items-center justify-between">
              <div>
                <h3 className="font-black text-base">Anunciar Viatura na Frota</h3>
                <p className="text-[11px] text-orange-100">
                  Publicação direta no Rent-a-Car Moçambique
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
            <form onSubmit={handleSubmitNewVehicle} className="p-4 space-y-3">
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
                    Categoria *
                  </label>
                  <select
                    value={newCarCategory}
                    onChange={(e) => setNewCarCategory(e.target.value as VehicleCategory)}
                    className="w-full h-10 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-semibold"
                  >
                    <option value="4x4">4x4 Todo-o-Terreno</option>
                    <option value="suv">SUV Familiar</option>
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
                    <option value="Maputo Cidade">Maputo Cidade</option>
                    <option value="Inhambane">Inhambane</option>
                    <option value="Sofala">Sofala</option>
                    <option value="Nampula">Nampula</option>
                  </select>
                </div>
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
                  WhatsApp do Proprietário *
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
              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs shadow-sm cursor-pointer"
              >
                Publicar Viatura
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
