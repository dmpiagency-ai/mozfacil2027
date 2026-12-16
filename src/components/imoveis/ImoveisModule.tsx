import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bath,
  BedDouble,
  Bookmark,
  Building2,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Edit3,
  Eye,
  Film,
  Flag,
  Heart,
  Home,
  Info,
  LandPlot,
  Loader2,
  Mail,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Phone,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CURATED_IMOVEIS_LISTINGS,
  IMOVEIS_CATEGORY_HERO_IMAGES,
} from '../../data/imoveisCatalog';
import {
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
  getProvinces,
} from '../../data/mozambiqueLocations';
import { toUserFriendlyError } from '../../firebase';
import {
  createPropertyInquiryInDb,
  IMOVEIS_PAGE_SIZE,
  incrementPropertyViewCountInDb,
  replyToPropertyInquiryInDb,
  subscribeImoveisPlansConfig,
  subscribeOwnerInquiries,
  subscribeOwnerPropertyListings,
  subscribePublicPropertyListings,
  subscribeUserFavorites,
  subscribeUserInquiries,
  submitPropertyReportInDb,
  togglePropertyFavoriteInDb,
  updatePropertyAvailabilityStatusInDb,
} from '../../services/imoveisService';
import {
  AVAILABILITY_STATUS_LABELS,
  CONSERVATION_STATE_LABELS,
  DEFAULT_PROPERTY_PLANS,
  HOUSE_TYPE_LABELS,
  IMOVEIS_LEGAL_DISCLAIMER,
  INITIAL_IMOVEIS_FILTERS,
  LAND_CATEGORY_LABELS,
  LAND_DOC_DECLARED_LABELS,
  PROPERTY_PURPOSE_BADGES,
  PROPERTY_PURPOSE_LABELS,
  VERIFICATION_STATUS_LABELS,
  type HouseConservationState,
  type ImoveisFilterState,
  type LandCategory,
  type LandLegalDocDeclared,
  type PropertyFavoriteRecord,
  type PropertyGeoPoint,
  type PropertyInquiry,
  type PropertyListing,
  type PropertyPlanConfig,
  type PropertyPlanTier,
  type PropertyPurpose,
  type PropertyReport,
  type PropertySortOption,
  buildPropertyWhatsAppUrl,
  calculateDistanceKm,
  computeValidPricePerM2,
  filterAndSortProperties,
  formatMznNumber,
  formatPropertyPriceMzn,
  getMainPhotoUrl,
  getPrimaryPropertyAreaM2,
} from '../../types/imoveis';
import { StandardModuleSearchBar } from '../StandardModuleSearchBar';
import { useStandardModuleSearch } from '../../hooks/useStandardModuleSearch';
import { PropertyFullScreenViewer } from './PropertyFullScreenViewer';
import { PropertyMapExplorer } from './PropertyMapExplorer';
import { PropertyRegistrationWizard } from './PropertyRegistrationWizard';

interface ImoveisModuleProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserPhone?: string;
  currentUserMfCode?: string;
  isRegisteredUser?: boolean;
  onRequireAuth?: () => void;
  onBackToExplore?: () => void;
}

type ImoveisView =
  | 'home'
  | 'list'
  | 'detail'
  | 'map'
  | 'visitor'
  | 'owner'
  | 'wizard';

export const ImoveisModule: React.FC<ImoveisModuleProps> = ({
  currentUserId = '',
  currentUserName = '',
  currentUserPhone = '',
  currentUserMfCode = '',
  isRegisteredUser = false,
  onRequireAuth,
  onBackToExplore,
}) => {
  const [view, setView] = useState<ImoveisView>('home');
  const [selectedPurpose, setSelectedPurpose] = useState<PropertyPurpose | 'all'>(
    'rent_house'
  );
  const [filters, setFilters] = useState<ImoveisFilterState>(INITIAL_IMOVEIS_FILTERS);
  const [filtersExpanded, setFiltersExpanded] = useState(false);

  // Data state
  const [dbListings, setDbListings] = useState<PropertyListing[]>([]);
  const [publicLimit, setPublicLimit] = useState<number>(IMOVEIS_PAGE_SIZE);
  const [hasMoreListings, setHasMoreListings] = useState<boolean>(false);
  const [ownerListings, setOwnerListings] = useState<PropertyListing[]>([]);
  const [favorites, setFavorites] = useState<PropertyFavoriteRecord[]>([]);
  const [userInquiries, setUserInquiries] = useState<PropertyInquiry[]>([]);
  const [ownerInquiries, setOwnerInquiries] = useState<PropertyInquiry[]>([]);
  const [plansConfig, setPlansConfig] =
    useState<Record<PropertyPlanTier, PropertyPlanConfig>>(DEFAULT_PROPERTY_PLANS);

  // GPS state (non-blocking)
  const [userGps, setUserGps] = useState<PropertyGeoPoint | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Detail & Gallery state
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [fullScreenOpen, setFullScreenOpen] = useState(false);
  const [showVideoPlayer, setShowVideoPlayer] = useState(false);
  const [showAllSpecs, setShowAllSpecs] = useState(false);

  // Inquiry & Report modals/forms
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState(currentUserPhone || '');
  const [inquiryName, setInquiryName] = useState(currentUserName || '');
  const [inquirySending, setInquirySending] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<string | null>(null);

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] =
    useState<PropertyReport['reason']>('preco_enganoso');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSending, setReportSending] = useState(false);

  // Visitor & Owner tabs
  const [visitorTab, setVisitorTab] = useState<'pedidos' | 'favoritos'>('pedidos');
  const [ownerTab, setOwnerTab] = useState<'imoveis' | 'pedidos' | 'planos'>('imoveis');
  const [editingProperty, setEditingProperty] = useState<PropertyListing | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [globalNotice, setGlobalNotice] = useState<string | null>(null);

  useEffect(() => {
    if (currentUserName && !inquiryName) setInquiryName(currentUserName);
    if (currentUserPhone && !inquiryPhone) setInquiryPhone(currentUserPhone);
  }, [currentUserName, currentUserPhone, inquiryName, inquiryPhone]);

  useEffect(() => {
    const unsubPublic = subscribePublicPropertyListings(
      (items) => {
        setDbListings(items);
      },
      undefined,
      {
        limitCount: publicLimit,
        onMeta: (meta) => setHasMoreListings(meta.hasMore),
      }
    );
    const unsubPlans = subscribeImoveisPlansConfig((cfg) => {
      setPlansConfig(cfg);
    });
    return () => {
      unsubPublic();
      unsubPlans();
    };
  }, [publicLimit]);

  useEffect(() => {
    if (!currentUserId) {
      setFavorites([]);
      setUserInquiries([]);
      setOwnerListings([]);
      setOwnerInquiries([]);
      return;
    }
    const unsubFav = subscribeUserFavorites(currentUserId, setFavorites);
    const unsubUserInq = subscribeUserInquiries(currentUserId, setUserInquiries);
    const unsubOwnerList = subscribeOwnerPropertyListings(
      currentUserId,
      setOwnerListings
    );
    const unsubOwnerInq = subscribeOwnerInquiries(currentUserId, setOwnerInquiries);

    return () => {
      unsubFav();
      unsubUserInq();
      unsubOwnerList();
      unsubOwnerInq();
    };
  }, [currentUserId]);

  // Combined active listings (Firestore real listings take priority over curated entries)
  const allPublicListings = useMemo(() => {
    const map = new Map<string, PropertyListing>();
    dbListings.forEach((item) => map.set(item.id, item));
    CURATED_IMOVEIS_LISTINGS.forEach((item) => {
      if (!map.has(item.id)) map.set(item.id, item);
    });
    return Array.from(map.values()).filter(
      (item) =>
        (item.status === 'available' || item.status === 'reserved') &&
        item.verificationStatus !== 'rejeitado' &&
        item.verificationStatus !== 'suspenso'
    );
  }, [dbListings]);

  const favoriteIdSet = useMemo(
    () => new Set(favorites.map((f) => f.propertyId)),
    [favorites]
  );

  const selectedProperty = useMemo(() => {
    if (!selectedPropertyId) return null;
    return (
      ownerListings.find((p) => p.id === selectedPropertyId) ||
      allPublicListings.find((p) => p.id === selectedPropertyId) ||
      null
    );
  }, [selectedPropertyId, ownerListings, allPublicListings]);

  const provinces = useMemo(() => getProvinces(), []);
  const districtsForSelectedProvince = useMemo(
    () => (filters.province ? getDistrictsByProvince(filters.province) : []),
    [filters.province]
  );
  const neighborhoodsForSelectedDistrict = useMemo(
    () =>
      filters.province && filters.district
        ? getNeighborhoodsByDistrict(filters.province, filters.district)
        : [],
    [filters.province, filters.district]
  );

  const filteredListResults = useMemo(
    () => filterAndSortProperties(allPublicListings, selectedPurpose, filters, userGps),
    [allPublicListings, selectedPurpose, filters, userGps]
  );

  const featuredListings = useMemo(
    () =>
      filterAndSortProperties(
        allPublicListings,
        'all',
        { ...INITIAL_IMOVEIS_FILTERS, sortBy: 'destaque' },
        userGps
      )
        .filter(
          (p) => p.isFeatured || p.planTier === 'patrocinado' || p.planTier === 'premium'
        )
        .slice(0, 4),
    [allPublicListings, userGps]
  );

  const recentListings = useMemo(
    () =>
      filterAndSortProperties(
        allPublicListings,
        'all',
        { ...INITIAL_IMOVEIS_FILTERS, sortBy: 'recentes' },
        userGps
      ).slice(0, 4),
    [allPublicListings, userGps]
  );

  const nearbyListings = useMemo(() => {
    if (!userGps) return [];
    return filterAndSortProperties(
      allPublicListings,
      'all',
      { ...INITIAL_IMOVEIS_FILTERS, sortBy: 'perto_de_mim', nearMeOnly: true },
      userGps
    ).slice(0, 6);
  }, [allPublicListings, userGps]);

  // StandardModuleSearchBar integration for MF code + geographic search
  const standardSearch = useStandardModuleSearch({
    items: allPublicListings.map(l => ({
      ...l,
      publicationStatus: l.status,
      province: l.province,
      district: l.district,
      neighborhood: l.neighborhood,
      streetOrReference: l.streetAddress,
      locality: l.locality,
      latitude: l.gps?.lat,
      longitude: l.gps?.lng,
    })),
    itemType: 'imoveis',
    userCoords: userGps,
    userGpsActive: !!userGps,
    currentUserId,
    currentUserMfCode,
    onOpenDetail: (listing) => {
      setSelectedPropertyId(listing.id);
      setView('detail');
    },
  });

  const handleRequestGps = (activateNearMe = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsNotice(
        'Geolocalização não suportada neste dispositivo. Pode pesquisar normalmente por província e distrito.'
      );
      return;
    }
    setGpsLoading(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: PropertyGeoPoint = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setUserGps(point);
        setGpsLoading(false);
        if (activateNearMe) {
          setFilters((prev) => ({
            ...prev,
            nearMeOnly: true,
            sortBy: 'perto_de_mim',
          }));
        }
      },
      () => {
        setGpsLoading(false);
        setGpsNotice(
          'Localização GPS não autorizada. A pesquisa por província, distrito e bairro continua disponível.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const openCategorySearch = (purpose: PropertyPurpose) => {
    setSelectedPurpose(purpose);
    setFilters((prev) => ({
      ...INITIAL_IMOVEIS_FILTERS,
      searchQuery: prev.searchQuery,
      province: prev.province,
      district: prev.district,
      neighborhood: prev.neighborhood,
    }));
    setFiltersExpanded(false);
    setView('list');
  };

  const openPropertyDetail = (listing: PropertyListing) => {
    setSelectedPropertyId(listing.id);
    setGalleryIndex(
      listing.mainPhotoIndex >= 0 && listing.mainPhotoIndex < listing.photos.length
        ? listing.mainPhotoIndex
        : 0
    );
    setFullScreenOpen(false);
    setShowVideoPlayer(false);
    setShowAllSpecs(false);
    setInquiryFeedback(null);
    setView('detail');
    void incrementPropertyViewCountInDb(listing.id);
  };

  const handleToggleFavorite = async (
    listing: PropertyListing,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    if (!currentUserId || !isRegisteredUser) {
      setGlobalNotice('Entre ou conclua o cadastro para guardar imóveis favoritos.');
      onRequireAuth?.();
      return;
    }
    const isFav = favoriteIdSet.has(listing.id);
    try {
      await togglePropertyFavoriteInDb(currentUserId, listing.id, isFav);
    } catch (err) {
      setGlobalNotice(
        toUserFriendlyError(err, 'Não foi possível atualizar os favoritos.')
      );
    }
  };

  const handleSendInquiry = async (listing: PropertyListing) => {
    if (!currentUserId || !isRegisteredUser) {
      setInquiryFeedback(
        'Por favor, inicie sessão para enviar um pedido de informação ao anunciante.'
      );
      onRequireAuth?.();
      return;
    }
    if (!inquiryName.trim() || !inquiryPhone.trim() || !inquiryMessage.trim()) {
      setInquiryFeedback('Preencha o seu nome, contacto e mensagem do pedido.');
      return;
    }
    setInquirySending(true);
    setInquiryFeedback(null);
    try {
      await createPropertyInquiryInDb({
        propertyId: listing.id,
        propertyRef: listing.referenceCode,
        propertyTitle: listing.title,
        propertyPurpose: listing.purpose,
        propertyPhotoUrl: getMainPhotoUrl(listing),
        propertyLocation: `${listing.neighborhood}, ${listing.district}`,
        ownerId: listing.ownerId,
        ownerName: listing.ownerName,
        requesterId: currentUserId,
        requesterName: inquiryName.trim(),
        requesterPhone: inquiryPhone.trim(),
        message: inquiryMessage.trim(),
      });
      setInquiryMessage('');
      setInquiryFeedback(
        'Pedido enviado com sucesso! Pode acompanhar a resposta na área Meus Pedidos.'
      );
    } catch (err) {
      setInquiryFeedback(
        toUserFriendlyError(err, 'Não foi possível enviar o pedido neste momento.')
      );
    } finally {
      setInquirySending(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!selectedProperty) return;
    if (!currentUserId) {
      setGlobalNotice('Inicie sessão para enviar uma denúncia.');
      onRequireAuth?.();
      return;
    }
    if (!reportDetails.trim()) {
      setGlobalNotice('Descreva o motivo da denúncia.');
      return;
    }
    setReportSending(true);
    try {
      await submitPropertyReportInDb({
        propertyId: selectedProperty.id,
        propertyRef: selectedProperty.referenceCode,
        propertyTitle: selectedProperty.title,
        reporterId: currentUserId,
        reporterName: currentUserName || 'Utilizador MozFácil',
        reason: reportReason,
        details: reportDetails.trim(),
      });
      setReportModalOpen(false);
      setReportDetails('');
      setGlobalNotice(
        'Denúncia enviada para análise da moderação MozFácil. Obrigado pela colaboração.'
      );
    } catch (err) {
      setGlobalNotice(
        toUserFriendlyError(err, 'Não foi possível registar a denúncia.')
      );
    } finally {
      setReportSending(false);
    }
  };

  const handleOpenWizard = (propertyToEdit?: PropertyListing | null) => {
    if (!currentUserId || !isRegisteredUser) {
      setGlobalNotice(
        'Inicie sessão e conclua o seu cadastro para anunciar imóveis no MozFácil.'
      );
      onRequireAuth?.();
      return;
    }
    setEditingProperty(propertyToEdit || null);
    setView('wizard');
  };

  const handleOwnerStatusChange = async (
    propertyId: string,
    newStatus: PropertyListing['status']
  ) => {
    setBusyActionId(propertyId);
    try {
      await updatePropertyAvailabilityStatusInDb(propertyId, newStatus);
      setGlobalNotice(
        `Estado do imóvel atualizado para: ${AVAILABILITY_STATUS_LABELS[newStatus]}.`
      );
    } catch (err) {
      setGlobalNotice(
        toUserFriendlyError(err, 'Não foi possível alterar o estado do imóvel.')
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReplyInquiry = async (inquiryId: string) => {
    const text = (replyDrafts[inquiryId] || '').trim();
    if (!text) return;
    setBusyActionId(inquiryId);
    try {
      await replyToPropertyInquiryInDb(inquiryId, text);
      setReplyDrafts((prev) => ({ ...prev, [inquiryId]: '' }));
      setGlobalNotice('Resposta enviada ao interessado.');
    } catch (err) {
      setGlobalNotice(
        toUserFriendlyError(err, 'Não foi possível enviar a resposta.')
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const ownerKpis = useMemo(() => {
    return {
      total: ownerListings.length,
      activos: ownerListings.filter((i) => i.status === 'available').length,
      pendentes: ownerListings.filter(
        (i) => i.verificationStatus === 'pendente_analise'
      ).length,
      alugados: ownerListings.filter((i) => i.status === 'rented').length,
      vendidos: ownerListings.filter((i) => i.status === 'sold').length,
      pedidos: ownerInquiries.length,
      visualizacoes: ownerListings.reduce((acc, i) => acc + (i.viewsCount || 0), 0),
    };
  }, [ownerListings, ownerInquiries]);

  const renderPropertyCard = (listing: PropertyListing) => {
    const mainUrl = getMainPhotoUrl(listing);
    const area = getPrimaryPropertyAreaM2(listing);
    const isFav = favoriteIdSet.has(listing.id);
    const dist = userGps ? calculateDistanceKm(userGps, listing.gps) : null;
    const isVerified = listing.verificationStatus === 'verificado';

    return (
      <article
        key={listing.id}
        onClick={() => openPropertyDetail(listing)}
        className="group bg-white rounded-2xl border border-slate-200 hover:border-[#0A2F5A]/40 shadow-xs hover:shadow-md transition-all overflow-hidden cursor-pointer flex flex-col"
      >
        <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
          {mainUrl ? (
            <img
              src={mainUrl}
              alt={listing.title}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400">
              <Home className="w-10 h-10" />
            </div>
          )}

          {/* Purpose Badge */}
          <span
            className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wide shadow-sm ${
              listing.purpose === 'rent_house'
                ? 'bg-[#0A2F5A] text-white'
                : listing.purpose === 'buy_house'
                  ? 'bg-[#FF6B00] text-white'
                  : 'bg-emerald-700 text-white'
            }`}
          >
            {PROPERTY_PURPOSE_BADGES[listing.purpose]}
          </span>

          {/* Photo counter + Favorite toggle */}
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {listing.photos.length > 1 && (
              <span className="px-2 py-1 rounded-lg bg-black/60 text-white text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs">
                <Camera className="w-3 h-3" />
                <span>{listing.photos.length}</span>
              </span>
            )}
            <button
              type="button"
              onClick={(e) => handleToggleFavorite(listing, e)}
              aria-label={isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition shadow-sm ${
                isFav
                  ? 'bg-[#FF6B00] text-white'
                  : 'bg-white/90 text-slate-700 hover:text-[#FF6B00]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
            </button>
          </div>

          {isVerified && (
            <span className="absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded-md bg-emerald-600/95 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-xs">
              <ShieldCheck className="w-3 h-3" />
              <span>Verificado</span>
            </span>
          )}
        </div>

        <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
          <div>
            <p className="text-base sm:text-lg font-black text-[#FF6B00] leading-tight">
              {formatPropertyPriceMzn(listing)}
            </p>
            <h3 className="text-sm font-extrabold text-[#0A2F5A] line-clamp-2 mt-1 leading-snug">
              {listing.title}
            </h3>
            <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1 mt-1">
              <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
              <span className="truncate">
                {listing.neighborhood}, {listing.district}
              </span>
              {dist !== null && (
                <span className="text-[#0A2F5A] font-extrabold shrink-0">
                  · {dist} km
                </span>
              )}
            </p>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-slate-600">
            <div className="flex items-center gap-3">
              {area ? (
                <span>{area.toLocaleString('pt-MZ')} m²</span>
              ) : listing.landDimensionsText ? (
                <span>{listing.landDimensionsText}</span>
              ) : null}
              {(listing.purpose === 'rent_house' || listing.purpose === 'buy_house') &&
                typeof listing.bedrooms === 'number' &&
                listing.bedrooms > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5 text-slate-400" />
                    T{listing.bedrooms}
                  </span>
                )}
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              {listing.referenceCode}
            </span>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="max-w-6xl mx-auto pb-8 space-y-4">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs px-3.5 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (view === 'home') {
                onBackToExplore?.();
              } else if (view === 'detail' || view === 'map') {
                setView('list');
              } else {
                setView('home');
              }
            }}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] flex items-center justify-center shrink-0 transition"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-black text-[#0A2F5A] tracking-tight truncate">
              MOZFÁCIL <span className="text-[#FF6B00]">IMÓVEIS</span>
            </h1>
            <p className="text-[11px] text-slate-500 font-medium truncate">
              Casas e terrenos, oportunidades imobiliárias na palma da mão
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {currentUserMfCode && (
            <span className="px-2.5 py-1.5 rounded-xl bg-[#0A2F5A] text-white text-[11px] font-black tracking-wide">
              {currentUserMfCode}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setVisitorTab('pedidos');
              setView('visitor');
            }}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition ${
              view === 'visitor'
                ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                : 'bg-white text-[#0A2F5A] border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>Meus Pedidos</span>
            {(userInquiries.length > 0 || favorites.length > 0) && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#FF6B00] text-white text-[10px]">
                {userInquiries.length + favorites.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setView('owner')}
            className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border transition ${
              view === 'owner'
                ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                : 'bg-white text-[#0A2F5A] border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-[#FF6B00]" />
            <span>Anunciante</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenWizard(null)}
            className="px-3 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publicar</span>
          </button>
        </div>
      </div>

      {/* Notices */}
      {globalNotice && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-[#0A2F5A] flex items-center justify-between gap-2">
          <span>{globalNotice}</span>
          <button
            type="button"
            onClick={() => setGlobalNotice(null)}
            className="text-slate-500 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {gpsNotice && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-900 flex items-center justify-between gap-2">
          <span>{gpsNotice}</span>
          <button
            type="button"
            onClick={() => setGpsNotice(null)}
            className="text-amber-700 hover:text-amber-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 1: PÁGINA INICIAL DO MÓDULO IMÓVEIS                            */}
      {/* =================================================================== */}
      {view === 'home' && (
        <div className="space-y-6">
          {/* Hero Minimalista + Barra de Pesquisa */}
          <div className="bg-gradient-to-br from-[#0A2F5A] via-[#0D3A6E] to-[#12498A] rounded-3xl p-4 sm:p-6 text-white shadow-md space-y-4">
            <div className="max-w-2xl space-y-1">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF6B00]">
                Imobiliário em Moçambique
              </p>
              <h2 className="text-xl sm:text-2xl font-black leading-tight">
                Encontre casas para alugar, comprar ou terrenos seguros
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      setView('list');
                    }
                  }}
                  placeholder="Pesquisar por província, distrito, bairro ou referência..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                />
              </div>

              <button
                type="button"
                onClick={() => setView('list')}
                className="px-5 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 shrink-0 transition"
              >
                <Search className="w-4 h-4" />
                <span>Pesquisar</span>
              </button>

              <button
                type="button"
                disabled={gpsLoading}
                onClick={() => handleRequestGps(true)}
                className={`px-4 py-3 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border shrink-0 transition ${
                  userGps
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-white/10 hover:bg-white/20 border-white/25 text-white'
                }`}
              >
                {gpsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Compass className="w-4 h-4 text-[#FF6B00]" />
                )}
                <span>{userGps ? 'Perto de mim Ativo' : 'Perto de mim'}</span>
              </button>
            </div>
          </div>

          {/* 3 Categorias Principais */}
          <section className="space-y-3">
            <h3 className="text-sm font-black text-[#0A2F5A] uppercase tracking-wide">
              O que procura hoje?
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {(
                [
                  {
                    id: 'rent_house' as PropertyPurpose,
                    title: 'Alugar Casa',
                    desc: 'Encontre casas disponíveis para aluguer.',
                    badge: 'ALUGUER',
                  },
                  {
                    id: 'buy_house' as PropertyPurpose,
                    title: 'Comprar Casa',
                    desc: 'Descubra casas disponíveis para venda.',
                    badge: 'COMPRA',
                  },
                  {
                    id: 'buy_land' as PropertyPurpose,
                    title: 'Comprar Terreno',
                    desc: 'Encontre terrenos para construir ou investir.',
                    badge: 'TERRENOS',
                  },
                ] as const
              ).map((card) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => openCategorySearch(card.id)}
                  className="group relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-xs hover:shadow-md transition text-left"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-slate-100">
                    <img
                      src={IMOVEIS_CATEGORY_HERO_IMAGES[card.id]}
                      alt={card.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A2F5A]/90 via-[#0A2F5A]/30 to-transparent" />
                  </div>
                  <div className="absolute bottom-0 inset-x-0 p-4 text-white">
                    <span className="inline-block px-2 py-0.5 rounded bg-[#FF6B00] text-[10px] font-black tracking-wider mb-1">
                      {card.badge}
                    </span>
                    <h4 className="text-lg font-black">{card.title}</h4>
                    <p className="text-xs text-blue-100 mt-0.5">{card.desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Oportunidades Próximas (GPS Ativo) */}
          {userGps && nearbyListings.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#0A2F5A] flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-[#FF6B00]" />
                  <span>Oportunidades próximas de mim</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setView('map')}
                  className="text-xs font-extrabold text-[#FF6B00] hover:underline flex items-center gap-1"
                >
                  <MapIcon className="w-3.5 h-3.5" />
                  <span>Ver no mapa</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {nearbyListings.map(renderPropertyCard)}
              </div>
            </section>
          )}

          {/* Imóveis em Destaque */}
          {featuredListings.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#0A2F5A] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#FF6B00]" />
                  <span>Imóveis em destaque</span>
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setFilters((prev) => ({ ...prev, sortBy: 'destaque' }));
                    setView('list');
                  }}
                  className="text-xs font-extrabold text-[#FF6B00] hover:underline"
                >
                  Ver lista
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {featuredListings.map(renderPropertyCard)}
              </div>
            </section>
          )}

          {/* Recentemente Publicados */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#0A2F5A]">
                Recentemente publicados
              </h3>
              <button
                type="button"
                onClick={() => setView('map')}
                className="text-xs font-extrabold text-[#0A2F5A] hover:text-[#FF6B00] flex items-center gap-1"
              >
                <MapIcon className="w-3.5 h-3.5 text-[#FF6B00]" />
                <span>Explorar mapa</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {recentListings.map(renderPropertyCard)}
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: LISTA DE IMÓVEIS, PESQUISA GEOGRÁFICA E FILTROS DINÂMICOS   */}
      {/* =================================================================== */}
      {view === 'list' && (
        <div className="space-y-4">
          {/* Category Switcher (Sem misturar Aluguer e Venda por omissão) */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'rent_house', label: 'Alugar Casa' },
                { id: 'buy_house', label: 'Comprar Casa' },
                { id: 'buy_land', label: 'Comprar Terreno' },
                { id: 'all', label: 'Todas as Categorias' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedPurpose(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-black transition border ${
                  selectedPurpose === cat.id
                    ? 'bg-[#0A2F5A] text-white border-[#0A2F5A] shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#0A2F5A]/40'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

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

          {/* Search, Geo Cascade & Actions Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  placeholder="Pesquisar local, título ou referência..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#FF6B00]"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={filters.province}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      province: e.target.value,
                      district: '',
                      neighborhood: '',
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="">Todas as Províncias</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={filters.district}
                  disabled={!filters.province}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      district: e.target.value,
                      neighborhood: '',
                    }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white disabled:opacity-50"
                >
                  <option value="">Distrito</option>
                  {districtsForSelectedProvince.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={filters.neighborhood}
                  disabled={!filters.district}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, neighborhood: e.target.value }))
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white disabled:opacity-50"
                >
                  <option value="">Bairro</option>
                  {neighborhoodsForSelectedDistrict.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFiltersExpanded((prev) => !prev)}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                    filtersExpanded
                      ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                      : 'bg-slate-50 text-[#0A2F5A] border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{filtersExpanded ? 'Ocultar Filtros' : 'Filtros Avançados'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (userGps) {
                      setFilters((prev) => ({
                        ...prev,
                        nearMeOnly: !prev.nearMeOnly,
                        sortBy: !prev.nearMeOnly ? 'perto_de_mim' : 'recentes',
                      }));
                    } else {
                      handleRequestGps(true);
                    }
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border ${
                    filters.nearMeOnly
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>Perto de mim</span>
                </button>

                <button
                  type="button"
                  onClick={() => setView('map')}
                  className="px-3 py-2 rounded-xl bg-[#0A2F5A] hover:bg-[#082447] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#FF6B00]" />
                  <span>VER IMÓVEIS NO MAPA</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((prev) => ({
                      ...prev,
                      sortBy: e.target.value as PropertySortOption,
                    }))
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-[#0A2F5A] bg-white"
                >
                  <option value="recentes">Mais recentes</option>
                  <option value="menor_preco">Menor preço</option>
                  <option value="maior_preco">Maior preço</option>
                  <option value="maior_area">Maior área</option>
                  <option value="menor_area">Menor área</option>
                  <option value="destaque">Em destaque</option>
                  {userGps && <option value="perto_de_mim">Mais próximos (GPS)</option>}
                </select>
              </div>
            </div>

            {/* Expandable Dynamic Filter Panel */}
            {filtersExpanded && (
              <div className="pt-3 border-t border-slate-200 space-y-4">
                {/* General Filters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">
                      Preço mínimo (MT)
                    </label>
                    <input
                      type="number"
                      value={filters.minPriceMzn}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, minPriceMzn: e.target.value }))
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">
                      Preço máximo (MT)
                    </label>
                    <input
                      type="number"
                      value={filters.maxPriceMzn}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, maxPriceMzn: e.target.value }))
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">
                      Área mínima (m²)
                    </label>
                    <input
                      type="number"
                      value={filters.minAreaM2}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, minAreaM2: e.target.value }))
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">
                      Área máxima (m²)
                    </label>
                    <input
                      type="number"
                      value={filters.maxAreaM2}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, maxAreaM2: e.target.value }))
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {[
                    { key: 'verifiedOnly' as const, label: 'Apenas verificados' },
                    { key: 'withPhotosOnly' as const, label: 'Com fotografias' },
                    { key: 'recentOnly' as const, label: 'Publicações recentes' },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer inline-flex items-center gap-1.5 ${
                        filters[item.key]
                          ? 'bg-[#0A2F5A] text-white border-[#0A2F5A]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={filters[item.key]}
                        onChange={(e) =>
                          setFilters((prev) => ({ ...prev, [item.key]: e.target.checked }))
                        }
                        className="sr-only"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {/* House-specific Filters */}
                {(selectedPurpose === 'rent_house' || selectedPurpose === 'buy_house') && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Quartos mínimos
                        </label>
                        <select
                          value={filters.minBedrooms}
                          onChange={(e) =>
                            setFilters((prev) => ({ ...prev, minBedrooms: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="">Qualquer</option>
                          <option value="1">1+</option>
                          <option value="2">2+</option>
                          <option value="3">3+</option>
                          <option value="4">4+</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Casas de banho mín.
                        </label>
                        <select
                          value={filters.minBathrooms}
                          onChange={(e) =>
                            setFilters((prev) => ({ ...prev, minBathrooms: e.target.value }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="">Qualquer</option>
                          <option value="1">1+</option>
                          <option value="2">2+</option>
                          <option value="3">3+</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Mobília
                        </label>
                        <select
                          value={filters.furnishedFilter}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              furnishedFilter: e.target.value as 'all' | 'yes' | 'no',
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="all">Qualquer</option>
                          <option value="yes">Mobilada</option>
                          <option value="no">Não mobilada</option>
                        </select>
                      </div>
                      {selectedPurpose === 'buy_house' && (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-1">
                            Conservação
                          </label>
                          <select
                            value={filters.conservationFilter}
                            onChange={(e) =>
                              setFilters((prev) => ({
                                ...prev,
                                conservationFilter: e.target.value as
                                  | ''
                                  | HouseConservationState,
                              }))
                            }
                            className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                          >
                            <option value="">Qualquer</option>
                            {Object.entries(CONSERVATION_STATE_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[
                        { key: 'hasYard' as const, label: 'Quintal' },
                        { key: 'hasGarage' as const, label: 'Garagem' },
                        { key: 'hasParking' as const, label: 'Estacionamento' },
                        { key: 'hasSecurity' as const, label: 'Segurança' },
                        { key: 'hasPipedWater' as const, label: 'Água canalizada' },
                        { key: 'hasElectricity' as const, label: 'Energia eléctrica' },
                        ...(selectedPurpose === 'rent_house'
                          ? [
                              { key: 'hasAirConditioning' as const, label: 'Ar condicionado' },
                              { key: 'hasEquippedKitchen' as const, label: 'Cozinha equipada' },
                              { key: 'hasInternet' as const, label: 'Internet' },
                              { key: 'petsAllowed' as const, label: 'Animais permitidos' },
                            ]
                          : [
                              { key: 'hasPool' as const, label: 'Piscina' },
                              { key: 'hasRoadAccess' as const, label: 'Acesso rodoviário' },
                            ]),
                      ].map((feat) => (
                        <label
                          key={feat.key}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            filters[feat.key]
                              ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(filters[feat.key])}
                            onChange={(e) =>
                              setFilters((prev) => ({
                                ...prev,
                                [feat.key]: e.target.checked,
                              }))
                            }
                            className="sr-only"
                          />
                          <span>{feat.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Land-specific Filters */}
                {selectedPurpose === 'buy_land' && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Tipo de terreno
                        </label>
                        <select
                          value={filters.landCategoryFilter}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              landCategoryFilter: e.target.value as '' | LandCategory,
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="">Todos</option>
                          {Object.entries(LAND_CATEGORY_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Zona
                        </label>
                        <select
                          value={filters.landUrbanFilter}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              landUrbanFilter: e.target.value as 'all' | 'urban' | 'rural',
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="all">Urbano ou Rural</option>
                          <option value="urban">Urbano</option>
                          <option value="rural">Rural</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Documentação declarada
                        </label>
                        <select
                          value={filters.landDocFilter}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              landDocFilter: e.target.value as '' | LandLegalDocDeclared,
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="">Qualquer</option>
                          {Object.entries(LAND_DOC_DECLARED_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">
                          Vedação
                        </label>
                        <select
                          value={filters.fencedFilter}
                          onChange={(e) =>
                            setFilters((prev) => ({
                              ...prev,
                              fencedFilter: e.target.value as 'all' | 'yes' | 'no',
                            }))
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                        >
                          <option value="all">Qualquer</option>
                          <option value="yes">Vedado</option>
                          <option value="no">Não vedado</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {[
                        { key: 'hasRoadAccess' as const, label: 'Acesso à estrada' },
                        { key: 'hasPipedWater' as const, label: 'Água disponível' },
                        { key: 'hasElectricity' as const, label: 'Energia disponível' },
                      ].map((feat) => (
                        <label
                          key={feat.key}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                            filters[feat.key]
                              ? 'bg-[#FF6B00] text-white border-[#FF6B00]'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(filters[feat.key])}
                            onChange={(e) =>
                              setFilters((prev) => ({
                                ...prev,
                                [feat.key]: e.target.checked,
                              }))
                            }
                            className="sr-only"
                          />
                          <span>{feat.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setFilters(INITIAL_IMOVEIS_FILTERS)}
                    className="text-xs font-bold text-slate-500 hover:text-[#FF6B00]"
                  >
                    Limpar todos os filtros
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Results Count */}
          <div className="flex items-center justify-between text-xs font-bold text-slate-600 px-1">
            <span>
              {filteredListResults.length}{' '}
              {filteredListResults.length === 1
                ? 'imóvel encontrado'
                : 'imóveis encontrados'}
            </span>
          </div>

          {filteredListResults.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
              <Home className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-extrabold text-[#0A2F5A]">
                Nenhum imóvel encontrado com os critérios selecionados.
              </p>
              <button
                type="button"
                onClick={() => setFilters(INITIAL_IMOVEIS_FILTERS)}
                className="px-4 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-black"
              >
                Redefinir filtros
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredListResults.map(renderPropertyCard)}
              </div>
              {hasMoreListings && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setPublicLimit((prev) => prev + IMOVEIS_PAGE_SIZE)}
                    className="h-11 px-6 rounded-2xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black cursor-pointer transition shadow-xs"
                  >
                    Carregar mais imóveis ({dbListings.length}+)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: PERFIL DO IMÓVEL                                            */}
      {/* =================================================================== */}
      {view === 'detail' && selectedProperty && (() => {
        const primaryArea = getPrimaryPropertyAreaM2(selectedProperty);
        const pricePerM2 = computeValidPricePerM2(
          selectedProperty.priceMzn,
          primaryArea,
          selectedProperty.consultPrice
        );
        const whatsappUrl = buildPropertyWhatsAppUrl(selectedProperty);
        const photos = selectedProperty.photos || [];
        const activePhoto = photos[galleryIndex] || photos[0];
        const isFav = favoriteIdSet.has(selectedProperty.id);

        const houseTraits = [
          selectedProperty.hasYard && 'Quintal',
          selectedProperty.hasGarage && 'Garagem',
          selectedProperty.hasParking && 'Estacionamento',
          selectedProperty.hasPool && 'Piscina',
          selectedProperty.hasSecurity && 'Segurança 24h',
          selectedProperty.hasPipedWater && 'Água canalizada',
          selectedProperty.hasElectricity && 'Energia eléctrica',
          selectedProperty.hasAirConditioning && 'Ar condicionado',
          selectedProperty.hasEquippedKitchen && 'Cozinha equipada',
          selectedProperty.hasInternet && 'Internet',
          selectedProperty.hasRoadAccess && 'Acesso rodoviário',
          selectedProperty.furnished === true && 'Mobilada',
          selectedProperty.furnished === false && 'Não mobilada',
          selectedProperty.petsAllowed === true && 'Animais permitidos',
        ].filter((v): v is string => Boolean(v));

        return (
          <div className="space-y-5">
            {/* Gallery Slider */}
            <div className="bg-black rounded-3xl overflow-hidden relative aspect-[16/10] sm:aspect-[16/8]">
              {showVideoPlayer && selectedProperty.videoUrl ? (
                <video
                  src={selectedProperty.videoUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain bg-black"
                />
              ) : activePhoto ? (
                <img
                  src={activePhoto.url}
                  alt={activePhoto.caption || selectedProperty.title}
                  onClick={() => setFullScreenOpen(true)}
                  className="w-full h-full object-cover cursor-zoom-in"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-400">
                  <Home className="w-14 h-14" />
                </div>
              )}

              {/* Top Overlay */}
              <div className="absolute top-3 inset-x-3 flex items-center justify-between pointer-events-none">
                <span
                  className={`px-3 py-1 rounded-xl text-[11px] font-black uppercase shadow ${
                    selectedProperty.purpose === 'rent_house'
                      ? 'bg-[#0A2F5A] text-white'
                      : selectedProperty.purpose === 'buy_house'
                        ? 'bg-[#FF6B00] text-white'
                        : 'bg-emerald-700 text-white'
                  }`}
                >
                  {PROPERTY_PURPOSE_BADGES[selectedProperty.purpose]}
                </span>

                <div className="flex items-center gap-2 pointer-events-auto">
                  {selectedProperty.videoUrl && (
                    <button
                      type="button"
                      onClick={() => setShowVideoPlayer((prev) => !prev)}
                      className="px-3 py-1.5 rounded-xl bg-black/70 hover:bg-black text-white text-xs font-extrabold inline-flex items-center gap-1.5 backdrop-blur-xs"
                    >
                      <Film className="w-3.5 h-3.5 text-[#FF6B00]" />
                      <span>{showVideoPlayer ? 'Ver Fotos' : 'Ver Vídeo'}</span>
                    </button>
                  )}

                  {photos.length > 0 && !showVideoPlayer && (
                    <button
                      type="button"
                      onClick={() => setFullScreenOpen(true)}
                      className="px-3 py-1.5 rounded-xl bg-black/70 hover:bg-black text-white text-xs font-extrabold inline-flex items-center gap-1.5 backdrop-blur-xs"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Tela Cheia</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(selectedProperty)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center backdrop-blur-xs transition ${
                      isFav
                        ? 'bg-[#FF6B00] text-white'
                        : 'bg-black/65 text-white hover:bg-black'
                    }`}
                    aria-label="Favoritar"
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>

              {photos.length > 1 && !showVideoPlayer && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex(
                        (prev) => (prev - 1 + photos.length) % photos.length
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
                    aria-label="Foto anterior"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setGalleryIndex((prev) => (prev + 1) % photos.length)
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black text-white flex items-center justify-center"
                    aria-label="Próxima foto"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/70 text-white text-[11px] font-black tabular-nums">
                    {galleryIndex + 1} / {photos.length}
                  </div>
                </>
              )}
            </div>

            {/* Thumbnail Strip */}
            {photos.length > 1 && !showVideoPlayer && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((photo, idx) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => setGalleryIndex(idx)}
                    className={`w-20 h-14 rounded-xl overflow-hidden shrink-0 border-2 transition ${
                      idx === galleryIndex
                        ? 'border-[#FF6B00]'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={photo.url}
                      alt={photo.caption || `Foto ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Mini Detalhe + Principal + Contact Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 space-y-4">
                {/* Mini Detalhe */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-2xl sm:text-3xl font-black text-[#FF6B00]">
                        {formatPropertyPriceMzn(selectedProperty)}
                      </p>
                      {pricePerM2 !== null && (
                        <p className="text-xs font-extrabold text-slate-500 mt-0.5">
                          Valor por m²: {formatMznNumber(pricePerM2)}/m²
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-mono font-bold">
                        Ref: {selectedProperty.referenceCode}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 ${
                          selectedProperty.verificationStatus === 'verificado'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {VERIFICATION_STATUS_LABELS[selectedProperty.verificationStatus]}
                        </span>
                      </span>
                    </div>
                  </div>

                  <h2 className="text-lg sm:text-xl font-black text-[#0A2F5A] leading-snug">
                    {selectedProperty.title}
                  </h2>

                  <p className="text-xs sm:text-sm font-semibold text-slate-600 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#FF6B00] shrink-0" />
                    <span>
                      {selectedProperty.neighborhood}, {selectedProperty.district} —{' '}
                      {selectedProperty.province}
                    </span>
                  </p>

                  {/* Essential Counters */}
                  <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100 text-xs font-extrabold text-[#0A2F5A]">
                    {primaryArea && (
                      <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                        Área: {primaryArea.toLocaleString('pt-MZ')} m²
                      </span>
                    )}
                    {selectedProperty.landDimensionsText && (
                      <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                        Dimensões: {selectedProperty.landDimensionsText}
                      </span>
                    )}
                    {typeof selectedProperty.bedrooms === 'number' &&
                      selectedProperty.bedrooms > 0 && (
                        <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 inline-flex items-center gap-1.5">
                          <BedDouble className="w-4 h-4 text-[#FF6B00]" />
                          {selectedProperty.bedrooms} Quartos
                        </span>
                      )}
                    {typeof selectedProperty.bathrooms === 'number' &&
                      selectedProperty.bathrooms > 0 && (
                        <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 inline-flex items-center gap-1.5">
                          <Bath className="w-4 h-4 text-[#FF6B00]" />
                          {selectedProperty.bathrooms} Casas de banho
                        </span>
                      )}
                  </div>

                  {/* Description */}
                  <div className="pt-2 space-y-1.5">
                    <h3 className="text-xs font-black text-[#0A2F5A] uppercase tracking-wider">
                      Descrição do imóvel
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {selectedProperty.description}
                    </p>
                  </div>

                  {/* Expandable Complete Specs Button */}
                  <button
                    type="button"
                    onClick={() => setShowAllSpecs((prev) => !prev)}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-black text-[#0A2F5A] flex items-center justify-between transition"
                  >
                    <span>VER TODAS AS CARACTERÍSTICAS</span>
                    {showAllSpecs ? (
                      <ChevronUp className="w-4 h-4 text-[#FF6B00]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#FF6B00]" />
                    )}
                  </button>

                  {showAllSpecs && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4 text-xs">
                      {/* House Specs */}
                      {selectedProperty.purpose !== 'buy_land' ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {selectedProperty.houseType && (
                              <div>
                                <span className="text-slate-500 block">Tipologia</span>
                                <strong className="text-[#0A2F5A]">
                                  {HOUSE_TYPE_LABELS[selectedProperty.houseType]}
                                </strong>
                              </div>
                            )}
                            {selectedProperty.conservationState && (
                              <div>
                                <span className="text-slate-500 block">Conservação</span>
                                <strong className="text-[#0A2F5A]">
                                  {
                                    CONSERVATION_STATE_LABELS[
                                      selectedProperty.conservationState
                                    ]
                                  }
                                </strong>
                              </div>
                            )}
                            {selectedProperty.builtAreaM2 && (
                              <div>
                                <span className="text-slate-500 block">Área construída</span>
                                <strong className="text-[#0A2F5A]">
                                  {selectedProperty.builtAreaM2} m²
                                </strong>
                              </div>
                            )}
                            {selectedProperty.landAreaM2 && (
                              <div>
                                <span className="text-slate-500 block">Área do terreno</span>
                                <strong className="text-[#0A2F5A]">
                                  {selectedProperty.landAreaM2} m²
                                </strong>
                              </div>
                            )}
                            {selectedProperty.floors && (
                              <div>
                                <span className="text-slate-500 block">Pisos</span>
                                <strong className="text-[#0A2F5A]">
                                  {selectedProperty.floors}
                                </strong>
                              </div>
                            )}
                          </div>

                          {houseTraits.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {houseTraits.map((trait) => (
                                <span
                                  key={trait}
                                  className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A2F5A]"
                                >
                                  ✓ {trait}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {selectedProperty.landCategory && (
                              <div>
                                <span className="text-slate-500 block">Finalidade</span>
                                <strong className="text-[#0A2F5A]">
                                  {LAND_CATEGORY_LABELS[selectedProperty.landCategory]}
                                </strong>
                              </div>
                            )}
                            <div>
                              <span className="text-slate-500 block">Localização</span>
                              <strong className="text-[#0A2F5A]">
                                {selectedProperty.isUrbanLand ? 'Urbano' : 'Rural'}
                              </strong>
                            </div>
                            <div>
                              <span className="text-slate-500 block">Vedação</span>
                              <strong className="text-[#0A2F5A]">
                                {selectedProperty.isFenced ? 'Vedado' : 'Não vedado'}
                              </strong>
                            </div>
                            {selectedProperty.declaredDocumentStatus && (
                              <div className="col-span-2 sm:col-span-3">
                                <span className="text-slate-500 block">
                                  Situação documental declarada
                                </span>
                                <strong className="text-[#0A2F5A]">
                                  {
                                    LAND_DOC_DECLARED_LABELS[
                                      selectedProperty.declaredDocumentStatus
                                    ]
                                  }
                                </strong>
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {selectedProperty.hasRoadAccess && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A2F5A]">
                                ✓ Acesso à estrada
                              </span>
                            )}
                            {selectedProperty.hasPipedWater && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A2F5A]">
                                ✓ Água disponível
                              </span>
                            )}
                            {selectedProperty.hasElectricity && (
                              <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-[#0A2F5A]">
                                ✓ Energia disponível
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Financial Conditions */}
                      {(selectedProperty.negotiable ||
                        selectedProperty.depositMzn ||
                        selectedProperty.advanceMonths ||
                        selectedProperty.entryAmountMzn) && (
                        <div className="pt-3 border-t border-slate-200 space-y-1">
                          <h4 className="font-black text-[#0A2F5A]">Condições Financeiras</h4>
                          <div className="flex flex-wrap gap-3 text-slate-700 font-semibold">
                            {selectedProperty.negotiable && <span>• Preço negociável</span>}
                            {selectedProperty.depositMzn && (
                              <span>
                                • Caução: {formatMznNumber(selectedProperty.depositMzn)}
                              </span>
                            )}
                            {selectedProperty.advanceMonths && (
                              <span>
                                • Meses adiantados: {selectedProperty.advanceMonths}
                              </span>
                            )}
                            {selectedProperty.entryAmountMzn && (
                              <span>
                                • Entrada inicial:{' '}
                                {formatMznNumber(selectedProperty.entryAmountMzn)}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Legal Disclaimer whenever documentation declared */}
                  {selectedProperty.declaredDocumentStatus && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                      <Info className="w-4 h-4 text-[#FF6B00] shrink-0 mt-0.5" />
                      <p className="leading-relaxed">{IMOVEIS_LEGAL_DISCLAIMER}</p>
                    </div>
                  )}
                </div>

                {/* Location & Map Block */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-[#0A2F5A] flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#FF6B00]" />
                      <span>Localização e Mapa</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setView('map')}
                      className="px-3 py-1.5 rounded-xl bg-[#0A2F5A] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      <MapIcon className="w-3.5 h-3.5 text-[#FF6B00]" />
                      <span>VER IMÓVEIS NO MAPA</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-slate-500 block">Província</span>
                      <strong className="text-[#0A2F5A]">{selectedProperty.province}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Distrito</span>
                      <strong className="text-[#0A2F5A]">{selectedProperty.district}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Bairro / Localidade</span>
                      <strong className="text-[#0A2F5A]">
                        {selectedProperty.neighborhood}
                      </strong>
                    </div>
                  </div>

                  {selectedProperty.hideExactAddress ? (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                      O anunciante optou por ocultar o endereço exacto da rua. Contacte o
                      anunciante para agendar visita presencial.
                    </p>
                  ) : (
                    selectedProperty.streetAddress && (
                      <p className="text-xs text-slate-700 font-semibold">
                        Endereço: {selectedProperty.streetAddress}
                      </p>
                    )
                  )}
                </div>
              </div>

              {/* Right Column: CONTACTAR ANUNCIANTE (Only Registered Channels) + Report */}
              <div className="lg:col-span-4 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF6B00]">
                      CONTACTAR ANUNCIANTE
                    </p>
                    <h3 className="text-base font-black text-[#0A2F5A] mt-0.5">
                      {selectedProperty.ownerName}
                    </h3>
                    <p className="text-xs text-slate-500 capitalize">
                      {selectedProperty.ownerRole === 'agencia'
                        ? 'Agência Imobiliária'
                        : selectedProperty.ownerRole === 'agente'
                          ? 'Agente / Corretor'
                          : 'Proprietário Direto'}
                    </p>
                  </div>

                  {/* Direct Channels — Strictly only displayed if configured */}
                  <div className="space-y-2">
                    {whatsappUrl && (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 transition"
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Contactar via WhatsApp</span>
                      </a>
                    )}

                    {selectedProperty.contactPhone && (
                      <a
                        href={`tel:${selectedProperty.contactPhone.replace(/\s+/g, '')}`}
                        className="w-full py-3 px-4 rounded-xl bg-[#0A2F5A] hover:bg-[#082447] text-white text-xs font-black flex items-center justify-center gap-2 transition"
                      >
                        <Phone className="w-4 h-4 text-[#FF6B00]" />
                        <span>Ligar ({selectedProperty.contactPhone})</span>
                      </a>
                    )}

                    {selectedProperty.contactEmail && (
                      <a
                        href={`mailto:${selectedProperty.contactEmail}?subject=${encodeURIComponent(
                          `Interesse no imóvel ${selectedProperty.referenceCode}`
                        )}`}
                        className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-xs font-extrabold flex items-center justify-center gap-2 transition"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Enviar Email</span>
                      </a>
                    )}
                  </div>

                  {/* Platform Inquiry Form */}
                  {selectedProperty.allowInquiryForm && (
                    <div className="pt-3 border-t border-slate-200 space-y-2.5">
                      <h4 className="text-xs font-black text-[#0A2F5A]">
                        Pedir informações pela plataforma
                      </h4>

                      <input
                        type="text"
                        value={inquiryName}
                        onChange={(e) => setInquiryName(e.target.value)}
                        placeholder="Seu nome completo"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <input
                        type="tel"
                        value={inquiryPhone}
                        onChange={(e) => setInquiryPhone(e.target.value)}
                        placeholder="Seu número (+258 8X ...)"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />
                      <textarea
                        rows={3}
                        value={inquiryMessage}
                        onChange={(e) => setInquiryMessage(e.target.value)}
                        placeholder="Olá! Gostaria de agendar visita ou confirmar disponibilidade deste imóvel..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                      />

                      {inquiryFeedback && (
                        <p className="text-[11px] font-bold text-[#0A2F5A] bg-blue-50 border border-blue-200 rounded-lg p-2">
                          {inquiryFeedback}
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={inquirySending}
                        onClick={() => handleSendInquiry(selectedProperty)}
                        className="w-full py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50 transition"
                      >
                        {inquirySending ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>Enviar Pedido de Informação</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Report Listing */}
                <button
                  type="button"
                  onClick={() => setReportModalOpen(true)}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 bg-white hover:bg-red-50 text-slate-600 hover:text-red-700 text-xs font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Denunciar anúncio</span>
                </button>
              </div>
            </div>

            {/* Strict Fullscreen Photo Viewer */}
            <PropertyFullScreenViewer
              isOpen={fullScreenOpen}
              photos={photos}
              initialIndex={galleryIndex}
              title={selectedProperty.title}
              onClose={(lastIdx) => {
                setGalleryIndex(lastIdx);
                setFullScreenOpen(false);
              }}
            />

            {/* Report Modal */}
            {reportModalOpen && (
              <div className="fixed inset-0 z-[150] bg-black/60 flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 shadow-xl">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#0A2F5A] flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-[#FF6B00]" />
                      <span>Denunciar anúncio</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(false)}
                      className="text-slate-500 hover:text-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <select
                    value={reportReason}
                    onChange={(e) =>
                      setReportReason(e.target.value as PropertyReport['reason'])
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="preco_enganoso">Preço enganoso ou falso</option>
                    <option value="imovel_indisponivel">Imóvel já alugado / vendido</option>
                    <option value="localizacao_falsa">Localização incorreta</option>
                    <option value="suspeita_fraude">Suspeita de burla ou fraude</option>
                    <option value="outro">Outro motivo</option>
                  </select>

                  <textarea
                    rows={3}
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                    placeholder="Descreva o problema encontrado..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setReportModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={reportSending}
                      onClick={handleSubmitReport}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-50"
                    >
                      {reportSending ? 'A enviar...' : 'Enviar Denúncia'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* =================================================================== */}
      {/* VIEW 4: EXPLORADOR DE MAPA                                          */}
      {/* =================================================================== */}
      {view === 'map' && (
        <PropertyMapExplorer
          listings={filteredListResults}
          userGps={userGps}
          gpsLoading={gpsLoading}
          onRequestGps={() => handleRequestGps(false)}
          onSelectProperty={openPropertyDetail}
          onBack={() => setView('list')}
        />
      )}

      {/* =================================================================== */}
      {/* VIEW 5: ÁREA DO VISITANTE (MEUS PEDIDOS + FAVORITOS)                */}
      {/* =================================================================== */}
      {view === 'visitor' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#0A2F5A]">
                Área do Visitante
              </h2>
              <p className="text-xs text-slate-500">
                Acompanhe os seus pedidos de informação e imóveis guardados.
              </p>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setVisitorTab('pedidos')}
                className={`px-3.5 py-2 rounded-lg text-xs font-black transition ${
                  visitorTab === 'pedidos'
                    ? 'bg-[#0A2F5A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Meus Pedidos ({userInquiries.length})
              </button>
              <button
                type="button"
                onClick={() => setVisitorTab('favoritos')}
                className={`px-3.5 py-2 rounded-lg text-xs font-black transition ${
                  visitorTab === 'favoritos'
                    ? 'bg-[#0A2F5A] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Favoritos ({favorites.length})
              </button>
            </div>
          </div>

          {!currentUserId ? (
            <div className="p-8 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-200">
              <UserCheck className="w-10 h-10 text-[#0A2F5A] mx-auto" />
              <p className="text-sm font-extrabold text-[#0A2F5A]">
                Inicie sessão para visualizar os seus pedidos e favoritos.
              </p>
              <button
                type="button"
                onClick={() => onRequireAuth?.()}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-black"
              >
                Entrar / Registar
              </button>
            </div>
          ) : visitorTab === 'pedidos' ? (
            userInquiries.length === 0 ? (
              <div className="p-8 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-200">
                <MessageSquare className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-sm font-extrabold text-[#0A2F5A]">
                  Ainda não enviou nenhum pedido de informação.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Explore casas para alugar, comprar ou terrenos e envie um pedido direto ao
                  anunciante.
                </p>
                <button
                  type="button"
                  onClick={() => setView('list')}
                  className="px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white text-xs font-black inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>ADICIONAR PEDIDO</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {userInquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono text-slate-500">
                          {inq.propertyRef}
                        </span>
                        <h4 className="text-sm font-black text-[#0A2F5A]">
                          {inq.propertyTitle}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          {inq.propertyLocation} · Anunciante: {inq.ownerName}
                        </p>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                          inq.status === 'respondido'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {inq.status === 'respondido' ? 'Respondido' : 'A aguardar resposta'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 bg-white p-2.5 rounded-lg border border-slate-200">
                      <strong>Seu pedido:</strong> {inq.message}
                    </p>
                    {inq.ownerReply && (
                      <p className="text-xs text-emerald-950 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                        <strong>Resposta do anunciante:</strong> {inq.ownerReply}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : (
            (() => {
              const favListings = allPublicListings.filter((item) =>
                favoriteIdSet.has(item.id)
              );
              if (favListings.length === 0) {
                return (
                  <div className="p-8 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-200">
                    <Heart className="w-10 h-10 text-slate-400 mx-auto" />
                    <p className="text-sm font-extrabold text-[#0A2F5A]">
                      Nenhum imóvel guardado nos favoritos.
                    </p>
                    <button
                      type="button"
                      onClick={() => setView('list')}
                      className="px-4 py-2 rounded-xl bg-[#0A2F5A] text-white text-xs font-black"
                    >
                      Explorar imóveis
                    </button>
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {favListings.map(renderPropertyCard)}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 6: PAINEL DO ANUNCIANTE / PROPRIETÁRIO                         */}
      {/* =================================================================== */}
      {view === 'owner' && (
        <div className="space-y-4">
          {!currentUserId || !isRegisteredUser ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
              <Building2 className="w-12 h-12 text-[#0A2F5A] mx-auto" />
              <h2 className="text-base font-black text-[#0A2F5A]">
                Painel do Proprietário / Agente Imobiliário
              </h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Inicie sessão com uma conta registada para publicar imóveis, gerir a
                disponibilidade e responder aos interessados.
              </p>
              <button
                type="button"
                onClick={() => onRequireAuth?.()}
                className="px-5 py-2.5 rounded-xl bg-[#FF6B00] text-white text-xs font-black"
              >
                Iniciar Sessão / Registar
              </button>
            </div>
          ) : (
            <>
              {/* KPI Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {[
                  { label: 'Total', val: ownerKpis.total },
                  { label: 'Activos', val: ownerKpis.activos },
                  { label: 'Em Análise', val: ownerKpis.pendentes },
                  { label: 'Alugados', val: ownerKpis.alugados },
                  { label: 'Vendidos', val: ownerKpis.vendidos },
                  { label: 'Pedidos', val: ownerKpis.pedidos },
                  { label: 'Visualizações', val: ownerKpis.visualizacoes },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white rounded-2xl border border-slate-200 p-3 text-center shadow-xs"
                  >
                    <span className="text-[11px] font-bold text-slate-500 block">
                      {kpi.label}
                    </span>
                    <span className="text-lg font-black text-[#0A2F5A] tabular-nums">
                      {kpi.val}
                    </span>
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setOwnerTab('imoveis')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        ownerTab === 'imoveis'
                          ? 'bg-[#0A2F5A] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Meus Imóveis ({ownerListings.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOwnerTab('pedidos')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        ownerTab === 'pedidos'
                          ? 'bg-[#0A2F5A] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Pedidos Recebidos ({ownerInquiries.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOwnerTab('planos')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-black ${
                        ownerTab === 'planos'
                          ? 'bg-[#0A2F5A] text-white'
                          : 'text-slate-600'
                      }`}
                    >
                      Planos
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenWizard(null)}
                    className="px-4 py-2 rounded-xl bg-[#FF6B00] hover:bg-[#E05E00] text-white text-xs font-black inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Novo Anúncio</span>
                  </button>
                </div>

                {ownerTab === 'imoveis' && (
                  <div className="space-y-3">
                    {ownerListings.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                        <LandPlot className="w-10 h-10 text-slate-400 mx-auto" />
                        <p className="text-sm font-extrabold text-[#0A2F5A]">
                          Ainda não tem imóveis anunciados.
                        </p>
                        <button
                          type="button"
                          onClick={() => handleOpenWizard(null)}
                          className="px-4 py-2 rounded-xl bg-[#FF6B00] text-white text-xs font-black"
                        >
                          Publicar primeiro imóvel
                        </button>
                      </div>
                    ) : (
                      ownerListings.map((item) => (
                        <div
                          key={item.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            {getMainPhotoUrl(item) ? (
                              <img
                                src={getMainPhotoUrl(item)}
                                alt={item.title}
                                className="w-20 h-16 rounded-xl object-cover shrink-0 border border-slate-200"
                              />
                            ) : (
                              <div className="w-20 h-16 rounded-xl bg-slate-200 flex items-center justify-center shrink-0">
                                <Home className="w-6 h-6 text-slate-400" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black">
                                <span className="px-2 py-0.5 rounded bg-[#0A2F5A] text-white">
                                  {PROPERTY_PURPOSE_LABELS[item.purpose]}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                                  {AVAILABILITY_STATUS_LABELS[item.status]}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0A2F5A]">
                                  {VERIFICATION_STATUS_LABELS[item.verificationStatus]}
                                </span>
                              </div>
                              <h4 className="text-sm font-black text-[#0A2F5A] truncate mt-1">
                                {item.title}
                              </h4>
                              <p className="text-xs font-bold text-[#FF6B00]">
                                {formatPropertyPriceMzn(item)} ·{' '}
                                <span className="text-slate-500 font-medium">
                                  {item.viewsCount} visualizações · {item.inquiriesCount}{' '}
                                  pedidos
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openPropertyDetail(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-[#0A2F5A] inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Ver</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenWizard(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-bold text-[#0A2F5A] inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            {item.status === 'available' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busyActionId === item.id}
                                  onClick={() =>
                                    handleOwnerStatusChange(
                                      item.id,
                                      item.purpose === 'rent_house' ? 'rented' : 'sold'
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"
                                >
                                  {item.purpose === 'rent_house'
                                    ? 'Marcar Alugado'
                                    : 'Marcar Vendido'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyActionId === item.id}
                                  onClick={() =>
                                    handleOwnerStatusChange(item.id, 'suspended')
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold disabled:opacity-50"
                                >
                                  Suspender
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busyActionId === item.id}
                                onClick={() =>
                                  handleOwnerStatusChange(item.id, 'available')
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#0A2F5A] text-white text-xs font-bold disabled:opacity-50"
                              >
                                Reativar
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {ownerTab === 'pedidos' && (
                  <div className="space-y-3">
                    {ownerInquiries.length === 0 ? (
                      <div className="p-8 text-center bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
                        Ainda não recebeu pedidos de informação sobre os seus imóveis.
                      </div>
                    ) : (
                      ownerInquiries.map((inq) => (
                        <div
                          key={inq.id}
                          className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs font-black text-[#0A2F5A]">
                                {inq.propertyTitle} ({inq.propertyRef})
                              </h4>
                              <p className="text-[11px] font-bold text-slate-600">
                                Interessado: {inq.requesterName} · {inq.requesterPhone}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                inq.status === 'respondido'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {inq.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-800 bg-white p-2.5 rounded-lg border border-slate-200">
                            {inq.message}
                          </p>
                          {inq.ownerReply ? (
                            <p className="text-xs text-emerald-900 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200">
                              <strong>Sua resposta:</strong> {inq.ownerReply}
                            </p>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={replyDrafts[inq.id] || ''}
                                onChange={(e) =>
                                  setReplyDrafts((prev) => ({
                                    ...prev,
                                    [inq.id]: e.target.value,
                                  }))
                                }
                                placeholder="Escreva a resposta para o interessado..."
                                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                              />
                              <button
                                type="button"
                                disabled={busyActionId === inq.id}
                                onClick={() => handleReplyInquiry(inq.id)}
                                className="px-4 py-2 rounded-xl bg-[#0A2F5A] text-white text-xs font-black disabled:opacity-50"
                              >
                                Responder
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                )}

                {ownerTab === 'planos' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {(['gratuito', 'basico', 'premium', 'patrocinado'] as PropertyPlanTier[]).map(
                      (tier) => {
                        const plan = plansConfig[tier];
                        return (
                          <div
                            key={tier}
                            className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <h4 className="text-sm font-black text-[#0A2F5A]">
                                {plan.name}
                              </h4>
                              <p className="text-lg font-black text-[#FF6B00] mt-1">
                                {plan.priceMzn === 0
                                  ? 'Gratuito'
                                  : formatMznNumber(plan.priceMzn)}
                              </p>
                              <p className="text-xs text-slate-600 mt-1">
                                {plan.description}
                              </p>
                            </div>
                            <ul className="text-[11px] font-bold text-slate-700 space-y-1">
                              <li>• Até {plan.maxPhotos} fotografias</li>
                              <li>
                                • Vídeo: {plan.allowVideo ? 'Permitido' : 'Não incluído'}
                              </li>
                              <li>• Prioridade: Nível {plan.featuredPriority}</li>
                            </ul>
                          </div>
                        );
                      }
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 7: ASSISTENTE DE REGISTO / EDIÇÃO (9 PASSOS)                   */}
      {/* =================================================================== */}
      {view === 'wizard' && (
        <PropertyRegistrationWizard
          currentUserId={currentUserId}
          currentUserName={currentUserName || 'Anunciante MozFácil'}
          currentUserPhone={currentUserPhone}
          plansConfig={plansConfig}
          initialProperty={editingProperty}
          onSuccess={(saved) => {
            setEditingProperty(null);
            setSelectedPropertyId(saved.id);
            setGlobalNotice(
              `Imóvel "${saved.title}" (${saved.referenceCode}) guardado com sucesso!`
            );
            setView('owner');
          }}
          onCancel={() => {
            setEditingProperty(null);
            setView('owner');
          }}
        />
      )}
    </div>
  );
};
