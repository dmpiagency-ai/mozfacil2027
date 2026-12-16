import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  Car,
  Crown,
  Heart,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
  X,
  Camera,
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { MOZAMBIQUE_LOCATIONS } from '../data/mozambiqueLocations';
import { INITIAL_RENTACAR_VEHICLES } from '../data/rentACarInitialVehicles';
import {
  DEFAULT_ADMIN_CATEGORIES,
  RENTAL_CLASS_LIST,
  RENTAL_PURPOSE_LIST,
  RentACarBooking,
  RentACarCategoryConfig,
  RentACarFiltersState,
  RentACarVehicle,
  RentalClassId,
  RentalMode,
  RentalModalityOption,
  RentalPurposeId,
  VEHICLE_BODY_TYPE_LIST,
  VehicleBodyType,
  VehicleFuelType,
  VehicleTractionType,
  VehicleTransmissionType,
  VerifiedRenterProfile,
  WeddingQuoteRequest,
} from '../types/rentACar';
import {
  BookedAvailabilitySlot,
  RENTACAR_PAGE_SIZE,
  subscribeRentACarAvailabilitySlots,
  subscribeRentACarCategories,
  subscribeRentACarVehicles,
  subscribeUserRentACarBookings,
  subscribeUserWeddingQuotes,
} from '../services/rentACarService';
import {
  DEFAULT_RENTACAR_FILTERS,
  filterAndSortRentACarVehicles,
  formatPriceMzn,
  getModalityLabel,
  getPrimaryDisplayPrice,
  getVehicleAvailabilityBadge,
} from '../utils/rentACarValidation';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import { useStandardModuleSearch } from '../hooks/useStandardModuleSearch';
import {
  detectHubFromSearchQuery,
  useSmartResearcherGps,
} from '../utils/geoDistance';
import {
  generateSafetyCode,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  verifyIdentityPhoto,
} from '../utils/moduleSecurityVerification';
import { RentACarVehicleDetailModal } from './rentacar/RentACarVehicleDetailModal';
import { RentACarVehicleForm } from './rentacar/RentACarVehicleForm';
import { RentACarOwnerDashboard } from './rentacar/RentACarOwnerDashboard';
import { RentACarWeddingsView } from './rentacar/RentACarWeddingsView';

interface RentACarModuleProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserPhone?: string;
  currentUserMfCode?: string;
  isRegisteredUser?: boolean;
  isAdmin?: boolean;
  onRequireAuth?: () => void;
  onBackToExplore?: () => void;
}

type ModuleViewMode = 'explore' | 'weddings' | 'owner_panel' | 'form';

export const RentACarModule: React.FC<RentACarModuleProps> = ({
  currentUserId = '',
  currentUserName = '',
  currentUserPhone = '',
  currentUserMfCode = '',
  isRegisteredUser = false,
  isAdmin = false,
  onRequireAuth,
  onBackToExplore,
}) => {
  const [viewMode, setViewMode] = useState<ModuleViewMode>('explore');
  const [vehicles, setVehicles] = useState<RentACarVehicle[]>(
    INITIAL_RENTACAR_VEHICLES
  );
  const [vehicleLimit, setVehicleLimit] = useState<number>(RENTACAR_PAGE_SIZE);
  const [hasMoreVehicles, setHasMoreVehicles] = useState<boolean>(false);
  const [availabilitySlots, setAvailabilitySlots] = useState<
    BookedAvailabilitySlot[]
  >([]);
  const [userBookings, setUserBookings] = useState<RentACarBooking[]>([]);
  const [weddingQuotes, setWeddingQuotes] = useState<WeddingQuoteRequest[]>([]);
  const [categories, setCategories] = useState<RentACarCategoryConfig[]>(
    DEFAULT_ADMIN_CATEGORIES
  );

  const [filters, setFilters] = useState<RentACarFiltersState>(
    DEFAULT_RENTACAR_FILTERS
  );
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const [activeVehicle, setActiveVehicle] = useState<RentACarVehicle | null>(null);
  const [editingVehicle, setEditingVehicle] = useState<RentACarVehicle | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Registo de Locatário Verificado (Anti-Roubo / KYC)
  const [showRenterModal, setShowRenterModal] = useState(false);
  const [verifiedRenter, setVerifiedRenter] =
    useState<VerifiedRenterProfile | null>(null);
  const [rentalMode, setRentalMode] = useState<RentalMode>('self_drive');
  const [renterFullName, setRenterFullName] = useState(currentUserName || '');
  const [renterBiNumber, setRenterBiNumber] = useState('');
  const [renterPhone, setRenterPhone] = useState(currentUserPhone || '');
  const [renterLicenseNumber, setRenterLicenseNumber] = useState('');
  const [biFrontLoaded, setBiFrontLoaded] = useState(false);
  const [biBackLoaded, setBiBackLoaded] = useState(false);
  const [licenseLoaded, setLicenseLoaded] = useState(false);
  const [renterSelfieStatus, setRenterSelfieStatus] = useState('');
  const [renterError, setRenterError] = useState<string | null>(null);

  const {
    researcherOrigin,
    gpsStatus,
    gpsMessage,
    setGpsMessage,
    activateGps,
    syncHubWithProvince,
  } = useSmartResearcherGps();

  // StandardModuleSearchBar integration for MF code + geographic search
  const standardSearch = useStandardModuleSearch({
    items: vehicles,
    itemType: 'rentacar',
    userCoords: researcherOrigin.lat && researcherOrigin.lng ? { lat: researcherOrigin.lat, lng: researcherOrigin.lng } : null,
    userGpsActive: gpsStatus === 'active',
    currentUserId,
    currentUserMfCode,
    onOpenDetail: (vehicle) => setActiveVehicle(vehicle),
  });

  const {
    filters: standardSearchFilters,
    setFilters: setStandardSearchFilters,
  } = standardSearch;

  // Sync geographic filters from StandardModuleSearchBar -> RentACar filters
  useEffect(() => {
    const nextProvince = standardSearchFilters.province || 'all';
    const nextDistrict = standardSearchFilters.district || 'all';
    const nextNeighborhood = standardSearchFilters.neighborhood || 'all';
    const nextNearMe = Boolean(standardSearchFilters.nearMeOnly);

    setFilters((prev) => {
      if (
        prev.province === nextProvince &&
        prev.district === nextDistrict &&
        prev.neighborhood === nextNeighborhood &&
        Boolean(prev.nearMeOnly) === nextNearMe
      ) {
        return prev;
      }
      return {
        ...prev,
        province: nextProvince,
        district: nextDistrict,
        municipality: nextDistrict,
        neighborhood: nextNeighborhood,
        nearMeOnly: nextNearMe,
      };
    });
  }, [
    standardSearchFilters.province,
    standardSearchFilters.district,
    standardSearchFilters.neighborhood,
    standardSearchFilters.nearMeOnly,
  ]);

  // Sync RentACar filters -> StandardModuleSearchBar when changed locally
  useEffect(() => {
    const nextProvince = filters.province === 'all' ? '' : filters.province;
    const nextDistrict = filters.district === 'all' ? '' : filters.district;
    const nextNeighborhood = filters.neighborhood === 'all' ? '' : filters.neighborhood;
    const nextNearMe = Boolean(filters.nearMeOnly);

    setStandardSearchFilters((prev) => {
      if (
        prev.province === nextProvince &&
        prev.district === nextDistrict &&
        prev.neighborhood === nextNeighborhood &&
        Boolean(prev.nearMeOnly) === nextNearMe
      ) {
        return prev;
      }
      return {
        ...prev,
        province: nextProvince,
        district: nextDistrict,
        neighborhood: nextNeighborhood,
        nearMeOnly: nextNearMe,
      };
    });
  }, [
    filters.province,
    filters.district,
    filters.neighborhood,
    filters.nearMeOnly,
    setStandardSearchFilters,
  ]);

  // Subscriptions em tempo real (Firestore)
  useEffect(() => {
    const unsubVehicles = subscribeRentACarVehicles(
      (remoteCars) => {
        if (remoteCars.length === 0) {
          setVehicles(INITIAL_RENTACAR_VEHICLES);
          return;
        }
        const byId = new Map<string, RentACarVehicle>();
        remoteCars.forEach((v) => byId.set(v.id, v));
        INITIAL_RENTACAR_VEHICLES.forEach((v) => {
          if (!byId.has(v.id)) byId.set(v.id, v);
        });
        setVehicles(Array.from(byId.values()));
      },
      undefined,
      {
        limitCount: vehicleLimit,
        onMeta: (meta) => setHasMoreVehicles(meta.hasMore),
      }
    );

    const unsubSlots = subscribeRentACarAvailabilitySlots(setAvailabilitySlots);
    const unsubCats = subscribeRentACarCategories(setCategories);
    const unsubBookings = subscribeUserRentACarBookings(
      currentUserId,
      setUserBookings
    );
    const unsubQuotes = subscribeUserWeddingQuotes(
      currentUserId,
      isAdmin,
      setWeddingQuotes
    );

    return () => {
      unsubVehicles();
      unsubSlots();
      unsubCats();
      unsubBookings();
      unsubQuotes();
    };
  }, [currentUserId, isAdmin, vehicleLimit]);

  // Localização em cascata dinâmica (Província -> Distrito -> Bairro)
  const provinceData = useMemo(
    () =>
      MOZAMBIQUE_LOCATIONS.find((p) => p.name === filters.province) || null,
    [filters.province]
  );

  const districtData = useMemo(() => {
    if (!provinceData) return null;
    return (
      provinceData.districts.find((d) => d.name === filters.district) || null
    );
  }, [provinceData, filters.district]);

  const neighborhoodOptions = useMemo(() => {
    if (districtData) return districtData.neighborhoods;
    if (provinceData) {
      return Array.from(
        new Set(provinceData.districts.flatMap((d) => d.neighborhoods))
      );
    }
    return [];
  }, [districtData, provinceData]);

  const detectedHub = useMemo(
    () => detectHubFromSearchQuery(filters.searchQuery),
    [filters.searchQuery]
  );

  const effectiveOrigin = useMemo(
    () =>
      filters.searchQuery.trim() && detectedHub
        ? { lat: detectedHub.lat, lng: detectedHub.lng }
        : { lat: researcherOrigin.lat, lng: researcherOrigin.lng },
    [detectedHub, filters.searchQuery, researcherOrigin.lat, researcherOrigin.lng]
  );

  const bookingsForOverlap = useMemo<RentACarBooking[]>(() => {
    return availabilitySlots.map((s) => ({
      id: s.bookingId || s.id,
      vehicleId: s.vehicleId,
      vehicleModel: '',
      ownerId: '',
      ownerName: '',
      requesterId: '',
      clientName: '',
      clientPhone: '',
      modality: 'with_driver',
      startDateTime: s.startDateTime,
      endDateTime: s.endDateTime,
      pickupLocation: '',
      returnLocation: '',
      purpose: 'uso_pessoal',
      status: s.status,
      createdAt: '',
      updatedAt: '',
    }));
  }, [availabilitySlots]);

  const filteredList = useMemo(
    () =>
      filterAndSortRentACarVehicles({
        vehicles,
        filters,
        bookings: bookingsForOverlap,
        originLat: effectiveOrigin.lat,
        originLng: effectiveOrigin.lng,
      }),
    [vehicles, filters, bookingsForOverlap, effectiveOrigin]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.district !== 'all') count++;
    if (filters.neighborhood !== 'all') count++;
    if (filters.vehicleType !== 'all') count++;
    if (filters.rentalClass !== 'all') count++;
    if (filters.purpose !== 'all') count++;
    if (filters.modality !== 'all') count++;
    if (filters.fuel !== 'all') count++;
    if (filters.transmission !== 'all') count++;
    if (filters.traction !== 'all') count++;
    if (filters.seatsFilter !== 'all') count++;
    if (filters.minPrice || filters.maxPrice) count++;
    if (filters.startDate || filters.endDate) count++;
    if (filters.onlyAvailable) count++;
    return count;
  }, [filters]);

  const handleProvinceChange = (prov: string) => {
    setFilters((prev) => ({
      ...prev,
      province: prov,
      district: 'all',
      municipality: 'all',
      neighborhood: 'all',
    }));
    if (prov !== 'all') {
      syncHubWithProvince(prov, true);
    }
  };

  const handleDistrictChange = (dist: string) => {
    setFilters((prev) => ({
      ...prev,
      district: dist,
      neighborhood: 'all',
    }));
  };

  const toggleSaved = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleOpenForm = (vehicleToEdit: RentACarVehicle | null = null) => {
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    setEditingVehicle(vehicleToEdit);
    setViewMode('form');
  };

  const handleOpenOwnerPanel = () => {
    if (!isRegisteredUser || !currentUserId) {
      onRequireAuth?.();
      return;
    }
    setViewMode('owner_panel');
  };

  const handleRenterSelfieUpload = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRenterSelfieStatus('A validar selfie...');
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result !== 'string') {
        setRenterSelfieStatus('');
        return;
      }
      const res = await verifyIdentityPhoto(reader.result, 'camera');
      if (!res.ok) {
        setRenterSelfieStatus('');
        setRenterError(res.message || 'Selfie inválida.');
        return;
      }
      setRenterError(null);
      setRenterSelfieStatus('✓ Selfie de prova de vida validada');
    };
    reader.readAsDataURL(file);
  };

  const handleVerifyRenterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRenterError(null);

    if (renterFullName.trim().length < 4) {
      setRenterError('Informe o nome completo conforme consta no BI.');
      return;
    }
    if (!validateMozambiqueBiNumber(renterBiNumber)) {
      setRenterError('Número de BI inválido (Ex: 110100456789M).');
      return;
    }
    if (!validateMozambiquePhone(renterPhone)) {
      setRenterError('Informe um contacto moçambicano válido (+258 8X XXX XXXX).');
      return;
    }
    if (
      rentalMode === 'self_drive' &&
      (renterLicenseNumber.trim().length < 5 || !licenseLoaded)
    ) {
      setRenterError(
        'Para condução própria é obrigatório indicar o nº da Carta e anexar foto.'
      );
      return;
    }
    if (!biFrontLoaded || !biBackLoaded || !renterSelfieStatus) {
      setRenterError('Anexe BI frente/verso e selfie de prova de vida.');
      return;
    }

    const code = generateSafetyCode('RENTER');
    const profile: VerifiedRenterProfile = {
      name: renterFullName.trim(),
      bi: renterBiNumber.trim().toUpperCase(),
      phone: renterPhone.trim(),
      mode: rentalMode,
      license:
        rentalMode === 'self_drive'
          ? renterLicenseNumber.trim().toUpperCase()
          : null,
      code,
    };

    try {
      await setDoc(doc(db, 'rentacar_renters', code), {
        ...profile,
        ...(auth.currentUser?.uid ? { ownerId: auth.currentUser.uid } : {}),
        securityVerified: true,
        biFrontLoaded: true,
        biBackLoaded: true,
        selfieVerified: true,
        verifiedAt: serverTimestamp(),
      });
    } catch {
      // fallback preserves UI status if offline
    }

    setVerifiedRenter(profile);
    setShowRenterModal(false);
    setBannerMessage(
      `Identidade de Locatário validada com sucesso (${code}).`
    );
  };

  const availableBodyTypes = useMemo(() => {
    const activeCustoms = categories.filter((c) => c.active);
    if (activeCustoms.length === 0) return VEHICLE_BODY_TYPE_LIST;
    const matched = VEHICLE_BODY_TYPE_LIST.filter((t) =>
      activeCustoms.some(
        (c) => c.vehicleTypeKey === t.id || c.name === t.label
      )
    );
    return matched.length > 0 ? matched : VEHICLE_BODY_TYPE_LIST;
  }, [categories]);

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 pb-20">
      {/* CABEÇALHO CORPORATIVO MOZFÁCIL RENT A CAR */}
      <header className="bg-[#0A2F5A] text-white border-b border-white/10 shadow-sm">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {onBackToExplore && (
                <button
                  type="button"
                  onClick={onBackToExplore}
                  aria-label="Voltar ao Explorar"
                  className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Explorar</span>
                </button>
              )}

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-black text-base sm:text-xl tracking-tight">
                    MOZFÁCIL <span className="text-[#FF6B00]">RENT A CAR</span>
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-blue-100 truncate">
                  Mobilidade profissional em todo Moçambique — com ou sem motorista
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {currentUserMfCode && (
                <span className="h-9 px-2.5 rounded-xl bg-white/10 border border-white/20 text-[11px] font-black text-amber-300 inline-flex items-center">
                  {currentUserMfCode}
                </span>
              )}
              <button
                type="button"
                onClick={() => setShowRenterModal(true)}
                className="h-9 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>
                  {verifiedRenter ? 'Locatário ✓' : 'Registo de Locatário'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenForm(null)}
                className="h-9 px-3.5 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Anunciar Viatura</span>
              </button>
            </div>
          </div>

          {/* Navegação limpa entre vistas */}
          <nav className="flex flex-wrap items-center gap-1.5 pt-1">
            {[
              { id: 'explore', label: 'Explorar Viaturas', icon: Car },
              { id: 'weddings', label: 'Casamentos & Eventos', icon: Crown },
              { id: 'owner_panel', label: 'Painel do Proprietário', icon: CalendarCheck },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = viewMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'owner_panel') {
                      handleOpenOwnerPanel();
                    } else {
                      setViewMode(tab.id as ModuleViewMode);
                    }
                  }}
                  className={`h-9 px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#FF6B00] text-white shadow-xs'
                      : 'bg-white/10 text-blue-100 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 space-y-5">
        {bannerMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-2">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* VISTA FORMULÁRIO DE CADASTRO/EDIÇÃO */}
        {viewMode === 'form' && (
          <RentACarVehicleForm
            initialVehicle={editingVehicle}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            currentUserPhone={currentUserPhone}
            onSaved={(saved) => {
              setVehicles((prev) => {
                const idx = prev.findIndex((v) => v.id === saved.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = saved;
                  return next;
                }
                return [saved, ...prev];
              });
              setEditingVehicle(null);
              setViewMode('owner_panel');
              setBannerMessage(
                `Viatura "${saved.model}" guardada e disponível na sua frota.`
              );
            }}
            onCancel={() => {
              setEditingVehicle(null);
              setViewMode('explore');
            }}
          />
        )}

        {/* VISTA CASAMENTOS & EVENTOS */}
        {viewMode === 'weddings' && (
          <RentACarWeddingsView
            vehicles={vehicles}
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            currentUserPhone={currentUserPhone}
            isRegisteredUser={isRegisteredUser}
            onRequireAuth={onRequireAuth}
            onOpenVehicle={(v) => setActiveVehicle(v)}
          />
        )}

        {/* VISTA PAINEL DO PROPRIETÁRIO */}
        {viewMode === 'owner_panel' && (
          <RentACarOwnerDashboard
            currentUserId={currentUserId}
            currentUserName={currentUserName}
            vehicles={vehicles}
            bookings={userBookings}
            weddingQuotes={weddingQuotes}
            onCreateVehicle={() => handleOpenForm(null)}
            onEditVehicle={(v) => handleOpenForm(v)}
            onOpenVehicle={(v) => setActiveVehicle(v)}
          />
        )}

        {/* VISTA PRINCIPAL: EXPLORAR VIATURAS */}
        {viewMode === 'explore' && (
          <>
            {/* StandardModuleSearchBar: MF Code + Geographic Search (Universal) */}
            <StandardModuleSearchBar
              value={standardSearch.filters}
              onChange={standardSearch.setFilters}
              onOpenByMfCode={standardSearch.handleOpenByMfCode}
              onToggleNearMe={standardSearch.handleToggleNearMe}
              nearMeActive={standardSearch.filters.nearMeOnly}
              isLocatingNearMe={standardSearch.isLocatingNearMe}
              nearMeResultCount={standardSearch.nearMeResultCount}
              currentUserId={currentUserId}
              onResetAll={standardSearch.handleResetAll}
            />

            {/* RentACar Domain-Specific Filters (Classes, Fuel, Transmission, etc.) */}
            {standardSearch.filters.mfCode === '' && (
              <section className="bg-white rounded-3xl border border-neutral-200 shadow-xs p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={filters.searchQuery}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          searchQuery: e.target.value,
                        }))
                      }
                      placeholder="Pesquisar marca, modelo, 4x4, casamento ou bairro..."
                      className="w-full h-11 pl-10 pr-3 rounded-2xl bg-neutral-50 border border-neutral-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => activateGps({ enableSort: true })}
                      className={`h-11 px-3.5 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        gpsStatus === 'active'
                          ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                          : 'bg-neutral-50 hover:bg-neutral-100 text-[#0A2F5A] border-neutral-200'
                      }`}
                    >
                      <LocateFixed className="w-4 h-4 text-[#FF6B00]" />
                      <span>
                        {gpsStatus === 'locating'
                          ? 'A localizar...'
                          : gpsStatus === 'active'
                          ? 'Perto de mim ✓'
                          : 'Perto de mim'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters((prev) => !prev)}
                      className={`h-11 px-4 rounded-2xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                        showAdvancedFilters || activeFilterCount > 0
                          ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                          : 'bg-neutral-50 hover:bg-neutral-100 text-neutral-800 border-neutral-200'
                      }`}
                    >
                      <SlidersHorizontal className="w-4 h-4" />
                      <span>Filtros{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
                    </button>
                  </div>
                </div>

                {/* Província & Distrito Rápidos + Ordenação */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <select
                    aria-label="Filtrar por Província"
                    value={filters.province}
                    onChange={(e) => handleProvinceChange(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold text-[#0A2F5A] cursor-pointer"
                  >
                    <option value="all">Todas as Províncias</option>
                    {MOZAMBIQUE_LOCATIONS.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por Distrito"
                    value={filters.district}
                    disabled={!provinceData}
                    onChange={(e) => handleDistrictChange(e.target.value)}
                    className="h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold text-neutral-700 disabled:opacity-50 cursor-pointer"
                  >
                    <option value="all">
                      {provinceData
                        ? 'Todos os Distritos / Municípios'
                        : 'Selecione a Província primeiro'}
                    </option>
                    {provinceData?.districts.map((d) => (
                      <option key={d.name} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Ordenar resultados"
                    value={filters.sortBy}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        sortBy: e.target.value as RentACarFiltersState['sortBy'],
                      }))
                    }
                    className="h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold text-neutral-700 cursor-pointer"
                  >
                    <option value="recent">Ordenar: Mais recentes</option>
                    <option value="price_asc">Menor preço (MT)</option>
                    <option value="price_desc">Maior preço (MT)</option>
                    <option value="nearest">Perto de mim</option>
                    <option value="popular">Mais populares</option>
                  </select>
                </div>

                {/* Classes Comerciais Rápidas */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({ ...prev, rentalClass: 'all' }))
                    }
                    className={`h-8 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                      filters.rentalClass === 'all'
                        ? 'bg-[#0A2F5A] text-white'
                        : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                    }`}
                  >
                    Todas as Classes
                  </button>
                  {RENTAL_CLASS_LIST.map((cl) => {
                    const active = filters.rentalClass === cl.id;
                    return (
                      <button
                        key={cl.id}
                        type="button"
                        onClick={() =>
                          setFilters((prev) => ({
                            ...prev,
                            rentalClass: prev.rentalClass === cl.id ? 'all' : cl.id,
                          }))
                        }
                        className={`h-8 px-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                          active
                            ? 'bg-[#FF6B00] text-white'
                            : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                        }`}
                      >
                        {cl.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* PAINEL EXPANSÍVEL DE FILTROS AVANÇADOS (Não polui o ecrã principal) */}
                {showAdvancedFilters && (
                  <div className="pt-3 border-t border-neutral-100 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="font-bold text-neutral-600 block mb-1">Bairro</label>
                        <select
                          value={filters.neighborhood}
                          disabled={neighborhoodOptions.length === 0}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              neighborhood: e.target.value,
                            }))
                          }
                          className="w-full h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold disabled:opacity-50"
                        >
                          <option value="all">Todos os bairros</option>
                          {neighborhoodOptions.map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>

                    <div>
                      <label className="font-bold text-neutral-600 block mb-1">Tipo de viatura</label>
                      <select
                        value={filters.vehicleType}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            vehicleType: e.target.value as 'all' | VehicleBodyType,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                      >
                        <option value="all">Todos os tipos</option>
                        {availableBodyTypes.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-neutral-600 block mb-1">Finalidade</label>
                      <select
                        value={filters.purpose}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            purpose: e.target.value as 'all' | RentalPurposeId,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                      >
                        <option value="all">Qualquer finalidade</option>
                        {RENTAL_PURPOSE_LIST.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="font-bold text-neutral-600 block mb-1">Modalidade</label>
                      <select
                        value={filters.modality}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            modality: e.target.value as 'all' | RentalModalityOption,
                          }))
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                      >
                        <option value="all">Todas as modalidades</option>
                        <option value="com_motorista">Com motorista</option>
                        <option value="sem_motorista">Sem motorista</option>
                        <option value="ambos">Com ou sem motorista</option>
                      </select>
                    </div>
                  </div>

                  {/* Especificações Técnicas */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <select
                      aria-label="Combustível"
                      value={filters.fuel}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          fuel: e.target.value as 'all' | VehicleFuelType,
                        }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    >
                      <option value="all">Combustível: Todos</option>
                      <option value="Gasolina">Gasolina</option>
                      <option value="Gasóleo">Gasóleo</option>
                      <option value="Gás">Gás</option>
                      <option value="Eléctrico">Eléctrico</option>
                    </select>

                    <select
                      aria-label="Transmissão"
                      value={filters.transmission}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          transmission: e.target.value as
                            | 'all'
                            | VehicleTransmissionType,
                        }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    >
                      <option value="all">Transmissão: Todas</option>
                      <option value="Automática">Automática</option>
                      <option value="Manual">Manual</option>
                    </select>

                    <select
                      aria-label="Tracção"
                      value={filters.traction}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          traction: e.target.value as 'all' | VehicleTractionType,
                        }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    >
                      <option value="all">Tracção: Todas</option>
                      <option value="Simples">Simples</option>
                      <option value="4x4">4x4</option>
                    </select>

                    <select
                      aria-label="Lugares"
                      value={filters.seatsFilter}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          seatsFilter: e.target.value as RentACarFiltersState['seatsFilter'],
                        }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    >
                      <option value="all">Lugares: Qualquer</option>
                      <option value="2">2 lugares</option>
                      <option value="4">4 lugares</option>
                      <option value="5">5 lugares</option>
                      <option value="7">7 lugares</option>
                      <option value="gt7">Mais de 7 lugares</option>
                    </select>
                  </div>

                  {/* Preço & Datas & Disponibilidade */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-center">
                    <input
                      type="number"
                      min={0}
                      value={filters.minPrice}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, minPrice: e.target.value }))
                      }
                      placeholder="Preço mín. (MT)"
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={filters.maxPrice}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, maxPrice: e.target.value }))
                      }
                      placeholder="Preço máx. (MT)"
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    />
                    <input
                      type="date"
                      aria-label="Data de início"
                      value={filters.startDate}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, startDate: e.target.value }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    />
                    <input
                      type="date"
                      aria-label="Data de devolução"
                      value={filters.endDate}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, endDate: e.target.value }))
                      }
                      className="h-9 px-2.5 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                    />
                    <label className="h-9 px-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center gap-2 font-bold text-neutral-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={filters.onlyAvailable}
                        onChange={(e) =>
                          setFilters((prev) => ({
                            ...prev,
                            onlyAvailable: e.target.checked,
                          }))
                        }
                        className="accent-[#FF6B00]"
                      />
                      <span>Apenas disponíveis</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setFilters(DEFAULT_RENTACAR_FILTERS)}
                      className="h-8 px-3 rounded-lg bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold cursor-pointer"
                    >
                      Limpar filtros
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFilters(false)}
                      className="h-8 px-4 rounded-lg bg-[#0A2F5A] text-white font-bold cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              {gpsMessage && (
                <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 text-orange-950 text-[11px] font-semibold flex items-center justify-between">
                  <span>{gpsMessage}</span>
                  <button
                    type="button"
                    onClick={() => setGpsMessage(null)}
                    className="font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Contagem limpa de resultados */}
            <div className="flex items-center justify-between px-1 text-xs text-neutral-600">
              <span>
                <strong className="text-[#0A2F5A] font-black">
                  {filteredList.length}
                </strong>{' '}
                {filteredList.length === 1
                  ? 'viatura disponível'
                  : 'viaturas encontradas'}
              </span>
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_RENTACAR_FILTERS)}
                  className="text-xs font-bold text-[#FF6B00] hover:underline cursor-pointer"
                >
                  Repor pesquisa
                </button>
              )}
            </div>

            {/* GRELHA VISUAL LIMPA (FOTOGRAFIA DOMINANTE + INFORMAÇÕES ESSENCIAIS DA SECÇÃO 6) */}
            {filteredList.length === 0 ? (
              <div className="bg-white rounded-3xl border border-neutral-200 p-10 text-center space-y-2">
                <Car className="w-8 h-8 text-neutral-400 mx-auto" />
                <h3 className="font-bold text-base text-[#0A2F5A]">
                  Nenhuma viatura encontrada
                </h3>
                <p className="text-xs text-neutral-500">
                  Ajuste os filtros de localização, classe ou datas de aluguer.
                </p>
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_RENTACAR_FILTERS)}
                  className="mt-2 px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-bold cursor-pointer"
                >
                  Mostrar todas as viaturas
                </button>
              </div>
            ) : (
              <>
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredList.map(({ vehicle }) => {
                  const isSaved = savedIds.includes(vehicle.id);
                  const primaryPrice = getPrimaryDisplayPrice(vehicle);
                  const availabilityBadge = getVehicleAvailabilityBadge(
                    vehicle.availabilityStatus
                  );

                  return (
                    <article
                      key={vehicle.id}
                      onClick={() => setActiveVehicle(vehicle)}
                      className="bg-white rounded-3xl border border-neutral-200/90 hover:border-[#0A2F5A]/30 shadow-xs hover:shadow-md transition-all overflow-hidden flex flex-col cursor-pointer group"
                    >
                      {/* Fotografia principal dominante (~70% do foco visual, zero textos sobrepostos) */}
                      <div className="relative h-64 sm:h-68 bg-neutral-900 overflow-hidden shrink-0">
                        <img
                          src={vehicle.photo}
                          alt={`${vehicle.brand} ${vehicle.model}`}
                          decoding="async"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                        <button
                          type="button"
                          onClick={(e) => toggleSaved(vehicle.id, e)}
                          aria-label={`Guardar ${vehicle.model}`}
                          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/40 hover:bg-black/65 backdrop-blur-sm text-white flex items-center justify-center transition cursor-pointer"
                        >
                          <Heart
                            className={`w-4 h-4 ${
                              isSaved
                                ? 'fill-rose-500 text-rose-500'
                                : 'text-white'
                            }`}
                          />
                        </button>
                      </div>

                      {/* Bloco compacto com estritamente os campos essenciais (Secção 6) */}
                      <div className="p-4 flex-1 flex flex-col justify-between gap-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className="font-extrabold text-[#0A2F5A] text-sm sm:text-base truncate">
                                {vehicle.model}
                              </h3>
                              {vehicle.verified && (
                                <ShieldCheck
                                  className="w-4 h-4 text-[#FF6B00] shrink-0"
                                  aria-label="Viatura verificada"
                                />
                              )}
                            </div>
                            <p className="text-[11px] font-semibold text-neutral-500 mt-0.5">
                              Ano {vehicle.year} · {vehicle.categoryLabel}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="font-black text-sm sm:text-base text-[#FF6B00] tabular-nums whitespace-nowrap">
                              {primaryPrice.amount
                                ? formatPriceMzn(primaryPrice.amount)
                                : 'Sob consulta'}
                            </span>
                            <span className="block text-[10px] font-semibold text-neutral-400">
                              {primaryPrice.unitLabel}
                            </span>
                          </div>
                        </div>

                        <p className="text-xs text-neutral-600 flex items-center gap-1 truncate">
                          <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                          <span className="truncate">
                            {vehicle.neighborhood
                              ? `${vehicle.neighborhood}, `
                              : ''}
                            {vehicle.municipality || vehicle.city}, {vehicle.province}
                          </span>
                        </p>

                        <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-neutral-700 font-semibold truncate">
                            {vehicle.seats} lug. · {vehicle.traction} ·{' '}
                            {getModalityLabel(vehicle.rentalModality)}
                          </span>

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-bold shrink-0 ${availabilityBadge.bgClass}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${availabilityBadge.dotClass}`}
                            />
                            {availabilityBadge.label}
                          </span>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </section>
              {hasMoreVehicles && (
                <div className="flex justify-center pt-3">
                  <button
                    type="button"
                    onClick={() => setVehicleLimit((prev) => prev + RENTACAR_PAGE_SIZE)}
                    className="h-11 px-6 rounded-2xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black cursor-pointer transition shadow-xs"
                  >
                    Carregar mais viaturas
                  </button>
                </div>
              )}
            </>
          )}
          </>
        )}
      </main>

      {/* PÁGINA / MODAL DE DETALHE INDIVIDUAL DA VIATURA */}
      {activeVehicle && (
        <RentACarVehicleDetailModal
          vehicle={activeVehicle}
          existingSlots={availabilitySlots}
          isSaved={savedIds.includes(activeVehicle.id)}
          onToggleSave={(id) =>
            setSavedIds((prev) =>
              prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
            )
          }
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserPhone={currentUserPhone}
          isRegisteredUser={isRegisteredUser}
          onRequireAuth={onRequireAuth}
          researcherOrigin={researcherOrigin}
          onBookingCreated={() =>
            setBannerMessage(
              'Reserva enviada com sucesso! Pode acompanhar o estado em "Painel do Proprietário".'
            )
          }
          onClose={() => setActiveVehicle(null)}
        />
      )}

      {/* MODAL REGISTO DE LOCATÁRIO VERIFICADO (KYC ANTI-ROUBO PRESERVADO) */}
      {showRenterModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowRenterModal(false)}
          className="fixed inset-0 z-[150] bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-200 max-h-[90vh] flex flex-col"
          >
            <div className="bg-[#0A2F5A] text-white p-4 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black text-base flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#FF6B00]" />
                  <span>Verificação de Locatário</span>
                </h3>
                <p className="text-[11px] text-blue-100">
                  Segurança para condução própria ou com motorista
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRenterModal(false)}
                className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleVerifyRenterSubmit}
              className="p-4 space-y-3 overflow-y-auto text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRentalMode('self_drive')}
                  className={`h-10 rounded-xl border font-bold cursor-pointer ${
                    rentalMode === 'self_drive'
                      ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                      : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                  }`}
                >
                  Condução Própria
                </button>
                <button
                  type="button"
                  onClick={() => setRentalMode('with_driver')}
                  className={`h-10 rounded-xl border font-bold cursor-pointer ${
                    rentalMode === 'with_driver'
                      ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                      : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                  }`}
                >
                  Com Motorista
                </button>
              </div>

              <div>
                <label className="font-bold text-neutral-700 block mb-1">
                  Nome Completo (conforme no BI) *
                </label>
                <input
                  required
                  type="text"
                  value={renterFullName}
                  onChange={(e) => setRenterFullName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Nº do BI *
                  </label>
                  <input
                    required
                    type="text"
                    value={renterBiNumber}
                    onChange={(e) => setRenterBiNumber(e.target.value.toUpperCase())}
                    placeholder="110100456789M"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Telemóvel (+258) *
                  </label>
                  <input
                    required
                    type="tel"
                    value={renterPhone}
                    onChange={(e) => setRenterPhone(e.target.value)}
                    placeholder="84 123 4567"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-bold"
                  />
                </div>
              </div>

              {rentalMode === 'self_drive' && (
                <div>
                  <label className="font-bold text-neutral-700 block mb-1">
                    Nº Carta de Condução *
                  </label>
                  <input
                    required
                    type="text"
                    value={renterLicenseNumber}
                    onChange={(e) =>
                      setRenterLicenseNumber(e.target.value.toUpperCase())
                    }
                    placeholder="MZ-89764521"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-200 font-mono font-bold uppercase"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <label className="p-2.5 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 text-center cursor-pointer font-bold">
                  <span>{biFrontLoaded ? '✓ BI Frente' : 'BI Frente *'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setBiFrontLoaded(Boolean(e.target.files?.[0]))}
                    className="hidden"
                  />
                </label>
                <label className="p-2.5 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 text-center cursor-pointer font-bold">
                  <span>{biBackLoaded ? '✓ BI Verso' : 'BI Verso *'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setBiBackLoaded(Boolean(e.target.files?.[0]))}
                    className="hidden"
                  />
                </label>
                <label className="p-2.5 rounded-xl border border-dashed border-orange-400 bg-orange-50/40 text-center cursor-pointer font-bold">
                  <span>
                    {licenseLoaded
                      ? '✓ Carta'
                      : rentalMode === 'self_drive'
                      ? 'Carta *'
                      : 'Carta (Opc.)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setLicenseLoaded(Boolean(e.target.files?.[0]))}
                    className="hidden"
                  />
                </label>
              </div>

              <label className="p-2.5 rounded-xl border border-dashed border-orange-500 bg-orange-50/60 cursor-pointer flex items-center justify-center gap-2 font-extrabold text-[#0A2F5A]">
                <Camera className="w-4 h-4 text-[#FF6B00]" />
                <span>
                  {renterSelfieStatus ||
                    'Selfie Real de Prova de Vida (Obrigatória) *'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  onChange={handleRenterSelfieUpload}
                  className="hidden"
                />
              </label>

              {renterError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                  {renterError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-11 rounded-xl bg-[#FF6B00] hover:bg-[#e66000] text-white font-black cursor-pointer"
              >
                Validar Identidade do Locatário
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
