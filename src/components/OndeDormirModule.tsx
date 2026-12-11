import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BedDouble,
  Building2,
  Building,
  Compass,
  Heart,
  Home,
  Hotel,
  Info,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TreePine,
  TreePalm,
  UsersRound,
  User,
  X,
} from 'lucide-react';
import {
  DEFAULT_ONDE_DORMIR_CATALOG_CONFIG,
  INITIAL_ONDE_DORMIR_FILTERS,
  ONDE_DORMIR_NON_INTERMEDIATION_NOTICE,
  ONDE_DORMIR_TAGLINE,
  STANDARD_ONDE_DORMIR_AMENITIES,
  type OndeDormirAccountMode,
  type OndeDormirCatalogConfig,
  type OndeDormirEstablishment,
  type OndeDormirFavoriteRecord,
  type OndeDormirFilterState,
  type OndeDormirGeoPoint,
  type OndeDormirInquiry,
  type OndeDormirSortOption,
  type OndeDormirTab,
} from '../types/ondeDormir';
import {
  buildEstablishmentCallHref,
  buildEstablishmentWhatsAppUrl,
  computePopularityScore,
  filterAndSortEstablishments,
  formatEstablishmentDistanceLabel,
  formatEstablishmentLocationLine,
  formatPriceBadgeMt,
  getEnabledCategories,
  getEstablishmentMainPhotoUrl,
  getHierarchicalGeoOptions,
  getInquiryStatusLabel,
  isVerifiedVsSponsoredDistinct,
} from '../utils/ondeDormirLogic';
import {
  cancelOndeDormirInquiryInDb,
  createOndeDormirInquiryInDb,
  ONDE_DORMIR_PAGE_SIZE,
  subscribeOndeDormirCatalogConfig,
  subscribePublishedOndeDormirEstablishments,
  subscribeUserOndeDormirFavorites,
  subscribeUserOndeDormirInquiries,
  toggleOndeDormirFavoriteInDb,
} from '../services/ondeDormirService';
import { OndeDormirMapExplorer } from './onde_dormir/OndeDormirMapExplorer';
import { OndeDormirEstablishmentDetail } from './onde_dormir/OndeDormirEstablishmentDetail';
import { OndeDormirOwnerWorkspace } from './onde_dormir/OndeDormirOwnerWorkspace';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import { lookupPublicMfCode } from '../services/mfIdentityService';
import {
  findDirectMatchByMfCode,
  normalizeMfQueryCode,
} from '../utils/standardizedSearchLogic';

interface OndeDormirModuleProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserPhone?: string;
  currentUserMfCode?: string;
  isRegisteredUser?: boolean;
  isAdmin?: boolean;
  onRequireAuth?: () => void;
  onBackToExplore?: () => void;
}

export const OndeDormirModule: React.FC<OndeDormirModuleProps> = ({
  currentUserId = '',
  currentUserName = '',
  currentUserPhone = '',
  currentUserMfCode = '',
  isRegisteredUser = false,
  onRequireAuth = () => {},
  onBackToExplore,
}) => {
  // Category icon mapping for compact mobile selector
  const categoryIcons: Record<string, React.ComponentType<{ className?: string }>> = {
    hotel: Hotel,
    pensao: BedDouble,
    guest_house: Home,
    lodge: TreePine,
    resort: TreePalm,
    hostel: UsersRound,
    apart_hotel: Building,
    pousada: Home,
    alojamento_turistico: Building2,
    outro_alojamento: BedDouble,
  };
  const [activeTab, setActiveTab] = useState<OndeDormirTab>('inicio');
  const [accountMode, setAccountMode] =
    useState<OndeDormirAccountMode>('visitante');
  const [selectedEstId, setSelectedEstId] = useState<string | null>(null);

  const [establishments, setEstablishments] = useState<OndeDormirEstablishment[]>(
    []
  );
  const [publishedLimit, setPublishedLimit] = useState<number>(ONDE_DORMIR_PAGE_SIZE);
  const [hasMorePublished, setHasMorePublished] = useState<boolean>(false);
  const [config, setConfig] = useState<OndeDormirCatalogConfig>(
    DEFAULT_ONDE_DORMIR_CATALOG_CONFIG
  );
  const [favorites, setFavorites] = useState<OndeDormirFavoriteRecord[]>([]);
  const [myInquiries, setMyInquiries] = useState<OndeDormirInquiry[]>([]);

  const [filters, setFilters] = useState<OndeDormirFilterState>(
    INITIAL_ONDE_DORMIR_FILTERS
  );
  const [mfCodeSearch, setMfCodeSearch] = useState('');
  const [filtersDrawerOpen, setFiltersDrawerOpen] = useState(false);

  const [userGps, setUserGps] = useState<OndeDormirGeoPoint | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Quick "Adicionar Pedido" modal inside Conta > Meus Pedidos
  const [addOrderModalOpen, setAddOrderModalOpen] = useState(false);
  const [quickOrderEstId, setQuickOrderEstId] = useState('');
  const [quickOrderMsg, setQuickOrderMsg] = useState('');
  const [quickOrderGuests, setQuickOrderGuests] = useState(1);
  const [quickOrderBusy, setQuickOrderBusy] = useState(false);
  const [quickOrderFeedback, setQuickOrderFeedback] = useState<string | null>(null);

  useEffect(() => {
    const u1 = subscribePublishedOndeDormirEstablishments(
      setEstablishments,
      undefined,
      {
        limitCount: publishedLimit,
        onMeta: (meta) => setHasMorePublished(meta.hasMore),
      }
    );
    const u2 = subscribeOndeDormirCatalogConfig(setConfig);
    return () => {
      u1();
      u2();
    };
  }, [publishedLimit]);

  useEffect(() => {
    if (!currentUserId) {
      setFavorites([]);
      setMyInquiries([]);
      return;
    }
    const u1 = subscribeUserOndeDormirFavorites(currentUserId, setFavorites);
    const u2 = subscribeUserOndeDormirInquiries(currentUserId, setMyInquiries);
    return () => {
      u1();
      u2();
    };
  }, [currentUserId]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((f) => f.establishmentId)),
    [favorites]
  );

  const enabledCategories = useMemo(() => getEnabledCategories(config), [config]);

  const geoOptions = useMemo(
    () =>
      getHierarchicalGeoOptions(
        config.customLocations,
        filters.province,
        filters.district,
        filters.city
      ),
    [
      config.customLocations,
      filters.province,
      filters.district,
      filters.city,
    ]
  );

  const filteredEstablishments = useMemo(
    () => filterAndSortEstablishments(establishments, filters, userGps, false),
    [establishments, filters, userGps]
  );

  const featuredList = useMemo(
    () =>
      establishments
        .filter((e) => e.isFeatured)
        .slice()
        .sort((a, b) => {
          const wa = a.planTier === 'premium' ? 2 : 1;
          const wb = b.planTier === 'premium' ? 2 : 1;
          if (wb !== wa) return wb - wa;
          return b.createdAtMs - a.createdAtMs;
        })
        .slice(0, 6),
    [establishments]
  );
  const verifiedList = useMemo(
    () =>
      establishments
        .filter((e) => e.verifiedBadge)
        .slice()
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 6),
    [establishments]
  );
  const recentList = useMemo(
    () =>
      establishments
        .slice()
        .sort((a, b) => b.createdAtMs - a.createdAtMs)
        .slice(0, 6),
    [establishments]
  );
  const popularList = useMemo(
    () =>
      establishments
        .slice()
        .sort((a, b) => computePopularityScore(b) - computePopularityScore(a))
        .slice(0, 6),
    [establishments]
  );
  const nearMeList = useMemo(() => {
    if (!userGps) return [];
    return filterAndSortEstablishments(
      establishments,
      { ...INITIAL_ONDE_DORMIR_FILTERS, nearMeOnly: true, sortBy: 'mais_proximos' },
      userGps,
      false
    ).slice(0, 6);
  }, [establishments, userGps]);

  const favoriteEstablishments = useMemo(
    () =>
      filterAndSortEstablishments(
        establishments.filter((e) => favoriteIds.has(e.id)),
        INITIAL_ONDE_DORMIR_FILTERS,
        userGps,
        false
      ),
    [establishments, favoriteIds, userGps]
  );

  const selectedEstablishment = useMemo(
    () => establishments.find((e) => e.id === selectedEstId) || null,
    [establishments, selectedEstId]
  );

  const handleRequestGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('Geolocalização não suportada neste dispositivo.');
      return;
    }
    setGpsLoading(true);
    setGpsNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGps({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsLoading(false);
        setGpsNotice(null);
      },
      () => {
        setGpsLoading(false);
        setGpsNotice(
          'Permissão GPS recusada ou indisponível. Continue a pesquisar por província e distrito.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleToggleOndeDormirNearMe = () => {
    const nextNearMe = !filters.nearMeOnly;
    setFilters((prev) => ({
      ...prev,
      nearMeOnly: nextNearMe,
      sortBy: nextNearMe
        ? 'mais_proximos'
        : prev.sortBy === 'mais_proximos'
          ? 'recentes'
          : prev.sortBy,
    }));
    if (nextNearMe) {
      handleRequestGps();
      setActiveTab('explorar');
    }
  };

  const handleOpenEstByMfCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const cleanCode = normalizeMfQueryCode(rawCode);
    if (!cleanCode) {
      return { ok: false, message: 'Introduza um código MF válido (ex.: MF-12).' };
    }
    let resolvedUserId: string | null = null;
    try {
      const pub = await lookupPublicMfCode(cleanCode);
      if (pub.found && pub.userId) {
        resolvedUserId = pub.userId;
      }
    } catch {
      // Ignore network fallback error
    }
    const matched = findDirectMatchByMfCode({
      items: establishments,
      rawMfCode: cleanCode,
      resolvedUserId,
    });
    if (!matched) {
      return {
        ok: false,
        message: `Nenhum alojamento publicado encontrado para o código ${cleanCode}.`,
      };
    }
    setSelectedEstId(matched.id);
    return { ok: true };
  };

  const handleResetStandardSearch = () => {
    setMfCodeSearch('');
    setFilters(INITIAL_ONDE_DORMIR_FILTERS);
  };

  const handleToggleFavorite = async (estId: string) => {
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    const isFav = favoriteIds.has(estId);
    await toggleOndeDormirFavoriteInDb(currentUserId, estId, isFav);
  };

  const handleQuickAddOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !isRegisteredUser) {
      onRequireAuth();
      return;
    }
    const est = establishments.find((item) => item.id === quickOrderEstId);
    if (!est || quickOrderMsg.trim().length < 3) return;
    setQuickOrderBusy(true);
    try {
      await createOndeDormirInquiryInDb({
        establishmentId: est.id,
        establishmentName: est.name,
        establishmentProvince: est.province,
        establishmentCity: est.city || est.district,
        establishmentPhotoUrl: est.mainPhotoUrl,
        ownerId: est.ownerId,
        requesterId: currentUserId,
        requesterMfCode: currentUserMfCode,
        requesterName: currentUserName || 'Visitante MOZFÁCIL',
        requesterPhone: currentUserPhone || 'Via Cadastro MF',
        guestsCount: Math.max(1, quickOrderGuests),
        message: quickOrderMsg.trim(),
      });
      setQuickOrderMsg('');
      setQuickOrderFeedback('Pedido enviado com sucesso ao estabelecimento.');
      setAddOrderModalOpen(false);
    } finally {
      setQuickOrderBusy(false);
    }
  };

  const renderEstablishmentCard = (
    est: OndeDormirEstablishment & { distanceKm?: number | null }
  ) => {
    const mainPhoto = getEstablishmentMainPhotoUrl(est);
    const isFav = favoriteIds.has(est.id);
    const badges = isVerifiedVsSponsoredDistinct(est);

    return (
      <article
        key={est.id}
        className="group bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
      >
        <div>
          <div
            onClick={() => setSelectedEstId(est.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedEstId(est.id);
              }
            }}
            className="relative h-48 bg-slate-100 overflow-hidden cursor-pointer"
          >
            {mainPhoto ? (
              <img
                src={mainPhoto}
                alt={est.name}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                <BedDouble className="w-8 h-8 mb-1" />
                <span className="text-[11px] font-bold">Sem foto</span>
              </div>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleFavorite(est.id);
              }}
              aria-label={isFav ? 'Remover dos favoritos' : 'Guardar nos favoritos'}
              className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 hover:bg-white shadow-sm flex items-center justify-center cursor-pointer transition"
            >
              <Heart
                className={`w-4 h-4 ${
                  isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                }`}
              />
            </button>

            {badges.isSponsored && (
              <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg bg-[#FF6B00] text-white text-[10px] font-black uppercase tracking-wide shadow-sm">
                {est.planTier === 'premium' ? 'Premium' : 'Destaque'}
              </span>
            )}
          </div>

          <div
            onClick={() => setSelectedEstId(est.id)}
            className="p-4 space-y-2 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10.5px] font-black uppercase tracking-wide text-[#0A2F5A] bg-slate-100 px-2 py-0.5 rounded-md">
                {est.categoryLabel}
              </span>
              {badges.isVerified && (
                <span className="text-[11px] font-black text-emerald-700 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verificado
                </span>
              )}
            </div>

            <h3 className="text-base font-black text-[#0A2F5A] line-clamp-1">
              {est.name}
            </h3>

            <p className="text-xs text-slate-600 font-semibold flex items-center gap-1 truncate">
              <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
              <span className="truncate">
                {formatEstablishmentLocationLine(est)}
              </span>
            </p>

            {est.distanceKm !== undefined && est.distanceKm !== null && (
              <p className="text-[11px] font-bold text-sky-700">
                {formatEstablishmentDistanceLabel(est.distanceKm)}
              </p>
            )}
          </div>
        </div>

        <div className="px-4 pb-4 pt-2 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                Por noite
              </span>
              <span className="text-sm font-black text-[#FF6B00]">
                {formatPriceBadgeMt(est.minPriceMt)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSelectedEstId(est.id)}
              className="h-9 px-3.5 rounded-xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black cursor-pointer transition"
            >
              Ver Opções
            </button>
          </div>

          {(() => {
            const waUrl = buildEstablishmentWhatsAppUrl({
              whatsapp: est.whatsapp || est.phone,
              establishmentName: est.name,
            });
            const telHref = buildEstablishmentCallHref(est.phone || est.whatsapp);
            if (!waUrl && !telHref) return null;
            return (
              <div className="grid grid-cols-2 gap-1.5">
                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                ) : (
                  <span className="h-8 px-2.5 rounded-xl bg-slate-100 text-slate-400 text-[11px] font-bold inline-flex items-center justify-center">
                    Sem WhatsApp
                  </span>
                )}
                {telHref ? (
                  <a
                    href={telHref}
                    className="h-8 px-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0A2F5A] text-[11px] font-extrabold inline-flex items-center justify-center gap-1"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Ligar</span>
                  </a>
                ) : (
                  <span className="h-8 px-2.5 rounded-xl bg-slate-100 text-slate-400 text-[11px] font-bold inline-flex items-center justify-center">
                    Sem Telefone
                  </span>
                )}
              </div>
            );
          })()}
        </div>
      </article>
    );
  };

  if (selectedEstablishment) {
    return (
      <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-2 pb-10">
        <OndeDormirEstablishmentDetail
          establishment={selectedEstablishment}
          userGps={userGps}
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserPhone={currentUserPhone}
          currentUserMfCode={currentUserMfCode}
          isRegisteredUser={isRegisteredUser}
          isFavorite={favoriteIds.has(selectedEstablishment.id)}
          onToggleFavorite={handleToggleFavorite}
          onRequireAuth={onRequireAuth}
          onBack={() => setSelectedEstId(null)}
        />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 pt-1 pb-24 space-y-4">
      {/* Top Corporate Header Bar */}
      <div className="bg-[#0A2F5A] text-white rounded-3xl p-4 sm:p-5 shadow-md flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {onBackToExplore && (
            <button
              type="button"
              onClick={onBackToExplore}
              aria-label="Voltar ao menu principal"
              className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <div className="flex items-center gap-2">
              <BedDouble className="w-5 h-5 text-[#FF6B00]" />
              <h1 className="text-lg sm:text-xl font-black tracking-tight">
                ONDE DORMIR
              </h1>
            </div>
            <p className="text-xs text-blue-100 font-medium">{ONDE_DORMIR_TAGLINE}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('conta');
            setAccountMode('proprietario');
          }}
          className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition"
        >
          <Building2 className="w-4 h-4" />
          <span>Anunciar Alojamento</span>
        </button>
      </div>

      {/* 5-Tab Internal Navigation Bar */}
      <nav
        aria-label="Navegação Onde Dormir"
        className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-xs grid grid-cols-5 gap-1"
      >
        {[
          { id: 'inicio', label: 'Início', icon: Home },
          { id: 'explorar', label: 'Explorar', icon: Search },
          { id: 'mapa', label: 'Mapa', icon: MapIcon },
          {
            id: 'favoritos',
            label: `Favoritos${favoriteIds.size > 0 ? ` (${favoriteIds.size})` : ''}`,
            icon: Heart,
          },
          { id: 'conta', label: 'Conta', icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as OndeDormirTab)}
              className={`h-11 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-1 text-[11px] sm:text-xs font-extrabold cursor-pointer transition ${
                active
                  ? 'bg-[#0A2F5A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full px-1">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {gpsNotice && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs font-bold text-amber-800 flex items-center justify-between gap-2">
          <span>{gpsNotice}</span>
          <button
            type="button"
            onClick={() => setGpsNotice(null)}
            className="cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ==================== TAB 1: INÍCIO ==================== */}
      {activeTab === 'inicio' && (
        <div className="space-y-6">
          {/* Search Hero Card */}
          <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
            <div className="max-w-2xl space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-black text-[#0A2F5A] leading-tight">
                Encontre alojamento verificado em todo Moçambique
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Pesquise por província, distrito, cidade, bairro, tipo de alojamento ou
                serviços disponíveis.
              </p>
            </div>

            {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
            <StandardModuleSearchBar
              variant="light"
              value={{
                mfCode: mfCodeSearch,
                nearMeOnly: filters.nearMeOnly,
                province: filters.province,
                district: filters.district,
                neighborhood: filters.neighborhood,
                streetOrAvenue: filters.streetOrAvenue || '',
              }}
              onChange={(next) => {
                setMfCodeSearch(next.mfCode);
                setFilters((prev) => {
                  const provChanged = prev.province !== next.province;
                  const distChanged = prev.district !== next.district;
                  return {
                    ...prev,
                    nearMeOnly: next.nearMeOnly,
                    province: next.province,
                    district: next.district,
                    city: provChanged || distChanged ? '' : prev.city,
                    municipality: provChanged || distChanged ? '' : prev.municipality,
                    neighborhood: next.neighborhood,
                    streetOrAvenue: next.streetOrAvenue,
                  };
                });
              }}
              onOpenByMfCode={handleOpenEstByMfCode}
              onToggleNearMe={handleToggleOndeDormirNearMe}
              nearMeActive={filters.nearMeOnly}
              isLocatingNearMe={gpsLoading}
              nearMeResultCount={filteredEstablishments.length}
              currentUserId={currentUserId}
              extraKnownBairros={Array.from(
                new Set(establishments.map((e) => e.neighborhood).filter(Boolean))
              )}
              onResetAll={handleResetStandardSearch}
            />

            <div className="flex flex-col sm:flex-row gap-2.5">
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
                      e.preventDefault();
                      setActiveTab('explorar');
                    }
                  }}
                  placeholder="Nome do hotel, pensão, Maputo, Praia do Tofo, Ponta do Ouro, Wi-Fi..."
                  className="w-full h-12 pl-10 pr-4 rounded-2xl border border-slate-300 bg-slate-50 focus:bg-white text-sm font-medium outline-none focus:border-[#0A2F5A]"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('explorar')}
                className="h-12 px-6 rounded-2xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-sm font-black cursor-pointer shrink-0 transition tabular-nums"
              >
                Pesquisar Alojamentos ({filteredEstablishments.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('mapa')}
                className="h-12 px-4 rounded-2xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 transition"
              >
                <MapIcon className="w-4 h-4" />
                <span>Ver Mapa</span>
              </button>
            </div>

            {/* Category Cards — Visual mobile-first cards (2/3 cols on mobile, 5 on desktop) */}
            <div className="pt-2">
              <span className="text-[11px] font-black uppercase tracking-wide text-slate-500 block mb-2.5">
                Explorar por tipo de alojamento
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {enabledCategories.map((cat) => {
                  const Icon = categoryIcons[cat.id] || Building2;
                  const isSelected = filters.categoryIds.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setFilters((prev) => ({ ...prev, categoryIds: [cat.id] }));
                        setActiveTab('explorar');
                      }}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition flex flex-col items-start gap-1.5 min-h-[76px] md:min-h-[88px] ${
                        isSelected
                          ? 'border-[#0A2F5A] bg-[#0A2F5A] text-white shadow-xs'
                          : 'border-slate-200 hover:border-[#0A2F5A] hover:bg-blue-50/40 bg-white text-[#0A2F5A]'
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-white/15 text-[#FF6B00]'
                            : 'bg-blue-50 text-[#0A2F5A]'
                        }`}
                      >
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <span className="text-xs font-black leading-tight line-clamp-2">
                        {cat.label}
                      </span>
                      <span
                        className={`hidden md:block text-[10.5px] line-clamp-1 ${
                          isSelected ? 'text-blue-100' : 'text-slate-500'
                        }`}
                      >
                        {cat.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Real Published Establishments Sections */}
          {establishments.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-xs">
              <BedDouble className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-black text-[#0A2F5A]">
                Guia Nacional Pronto para Novos Estabelecimentos
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Ainda não existem alojamentos publicados nesta lista. Se gere um hotel,
                pensão, guest house, lodge ou resort, cadastre o seu estabelecimento na Área
                do Proprietário.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('conta');
                  setAccountMode('proprietario');
                }}
                className="h-11 px-5 rounded-xl bg-[#0A2F5A] text-white text-xs font-black cursor-pointer"
              >
                Cadastrar Estabelecimento
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {featuredList.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-[#FF6B00]" />
                      <span>Em Destaque</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('explorar')}
                      className="text-xs font-extrabold text-[#FF6B00] cursor-pointer"
                    >
                      Ver todos
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {featuredList.map((e) => renderEstablishmentCard(e))}
                  </div>
                </section>
              )}

              {verifiedList.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-base font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Estabelecimentos Verificados</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {verifiedList.map((e) => renderEstablishmentCard(e))}
                  </div>
                </section>
              )}

              {nearMeList.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-base font-black text-[#0A2F5A] inline-flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-[#FF6B00]" />
                    <span>Perto de Mim</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {nearMeList.map((e) => renderEstablishmentCard(e))}
                  </div>
                </section>
              )}

              <section className="space-y-3">
                <h3 className="text-base font-black text-[#0A2F5A]">
                  Mais Recentes
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {recentList.map((e) => renderEstablishmentCard(e))}
                </div>
              </section>

              {popularList.length > 0 && (
                <section className="space-y-3">
                  <h3 className="text-base font-black text-[#0A2F5A]">
                    Mais Populares
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {popularList.map((e) => renderEstablishmentCard(e))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* Scope & Non-Intermediation Notice */}
          <div className="rounded-2xl bg-white border border-slate-200 p-4 flex items-start gap-2.5 text-xs text-slate-600">
            <Info className="w-4 h-4 text-[#0A2F5A] shrink-0 mt-0.5" />
            <p>{ONDE_DORMIR_NON_INTERMEDIATION_NOTICE}</p>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: EXPLORAR ==================== */}
      {activeTab === 'explorar' && (
        <div className="space-y-4">
          {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
          <StandardModuleSearchBar
            variant="light"
            value={{
              mfCode: mfCodeSearch,
              nearMeOnly: filters.nearMeOnly,
              province: filters.province,
              district: filters.district,
              neighborhood: filters.neighborhood,
              streetOrAvenue: filters.streetOrAvenue || '',
            }}
            onChange={(next) => {
              setMfCodeSearch(next.mfCode);
              setFilters((prev) => {
                const provChanged = prev.province !== next.province;
                const distChanged = prev.district !== next.district;
                return {
                  ...prev,
                  nearMeOnly: next.nearMeOnly,
                  province: next.province,
                  district: next.district,
                  city: provChanged || distChanged ? '' : prev.city,
                  municipality: provChanged || distChanged ? '' : prev.municipality,
                  neighborhood: next.neighborhood,
                  streetOrAvenue: next.streetOrAvenue,
                };
              });
            }}
            onOpenByMfCode={handleOpenEstByMfCode}
            onToggleNearMe={handleToggleOndeDormirNearMe}
            nearMeActive={filters.nearMeOnly}
            isLocatingNearMe={gpsLoading}
            nearMeResultCount={filteredEstablishments.length}
            currentUserId={currentUserId}
            extraKnownBairros={Array.from(
              new Set(establishments.map((e) => e.neighborhood).filter(Boolean))
            )}
            onResetAll={handleResetStandardSearch}
          />

          {/* Search + Filter Toggle + Sort */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3.5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) =>
                    setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))
                  }
                  placeholder="Pesquisar nome do hotel, comodidades..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-300 text-xs"
                />
              </div>

              <button
                type="button"
                onClick={() => setFiltersDrawerOpen((v) => !v)}
                className={`h-10 px-3.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  filtersDrawerOpen
                    ? 'bg-[#0A2F5A] border-[#0A2F5A] text-white'
                    : 'bg-slate-50 border-slate-300 text-[#0A2F5A]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Filtros</span>
              </button>

              <select
                value={filters.sortBy}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    sortBy: e.target.value as OndeDormirSortOption,
                  }))
                }
                aria-label="Ordenar resultados"
                className="h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0A2F5A]"
              >
                <option value="recentes">Mais recentes</option>
                <option value="menor_preco">Menor preço</option>
                <option value="maior_preco">Maior preço</option>
                <option value="mais_proximos">Mais próximos</option>
                <option value="mais_populares">Mais populares</option>
                <option value="verificados_primeiro">Verificados primeiro</option>
              </select>
            </div>

            {/* Expandable Filter Panel */}
            {filtersDrawerOpen && (
              <div className="pt-3 border-t border-slate-100 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="font-bold text-slate-600 block mb-1">
                      Cidade / Localidade
                    </span>
                    <input
                      type="text"
                      list="odCityFilterList"
                      value={filters.city}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, city: e.target.value }))
                      }
                      placeholder="Ex: Maputo, Matola, Praia do Tofo..."
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300"
                    />
                    <datalist id="odCityFilterList">
                      {geoOptions.cities.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </label>

                  <label className="block">
                    <span className="font-bold text-slate-600 block mb-1">Município</span>
                    <input
                      type="text"
                      list="odMunicipalityFilterList"
                      value={filters.municipality}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, municipality: e.target.value }))
                      }
                      placeholder="Ex: Maputo, Matola, Beira..."
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300"
                    />
                    <datalist id="odMunicipalityFilterList">
                      {geoOptions.municipalities.map((m) => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </label>
                </div>

                {/* Price MT filters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                  <label className="block">
                    <span className="font-bold text-slate-600 block mb-1">
                      Preço mínimo (MT/noite)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={filters.minPriceMt ?? ''}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          minPriceMt: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      placeholder="Ex: 1000"
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300"
                    />
                  </label>
                  <label className="block">
                    <span className="font-bold text-slate-600 block mb-1">
                      Preço máximo (MT/noite)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={filters.maxPriceMt ?? ''}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          maxPriceMt: e.target.value ? Number(e.target.value) : null,
                        }))
                      }
                      placeholder="Ex: 5000"
                      className="w-full h-10 px-2.5 rounded-xl border border-slate-300"
                    />
                  </label>

                  <label className="h-10 px-3 rounded-xl border border-slate-200 flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filters.onlyVerified}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          onlyVerified: e.target.checked,
                        }))
                      }
                    />
                    <span>Só Verificados</span>
                  </label>

                  <label className="h-10 px-3 rounded-xl border border-slate-200 flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={filters.onlyPromo}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          onlyPromo: e.target.checked,
                        }))
                      }
                    />
                    <span>Com Promoção</span>
                  </label>
                </div>

                {/* Categories — responsive: compact icon cards on mobile, pills on desktop */}
                <div>
                  <span className="font-bold text-slate-600 block mb-1.5">
                    Tipos de Alojamento
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 lg:hidden">
                    {enabledCategories.map((cat) => {
                      const active = filters.categoryIds.includes(cat.id);
                      const Icon = categoryIcons[cat.id] || Building2;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              categoryIds: active
                                ? prev.categoryIds.filter((id) => id !== cat.id)
                                : [...prev.categoryIds, cat.id],
                            }))
                          }
                          className={`relative flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border font-bold text-sm cursor-pointer transition min-h-[72px] ${
                            active
                              ? 'bg-[#0A2F5A] border-[#0A2F5A] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-[#0A2F5A] hover:text-[#0A2F5A]'
                          }`}
                        >
                          <Icon className="w-7 h-7" aria-hidden="true" />
                          <span className="text-center leading-tight">{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="hidden lg:flex flex-wrap gap-1.5">
                    {enabledCategories.map((cat) => {
                      const active = filters.categoryIds.includes(cat.id);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              categoryIds: active
                                ? prev.categoryIds.filter((id) => id !== cat.id)
                                : [...prev.categoryIds, cat.id],
                            }))
                          }
                          className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer transition ${
                            active
                              ? 'bg-[#0A2F5A] border-[#0A2F5A] text-white'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Combinable Amenities */}
                <div>
                  <span className="font-bold text-slate-600 block mb-1.5">
                    Serviços e Comodidades
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {STANDARD_ONDE_DORMIR_AMENITIES.map((am) => {
                      const active = filters.amenities.includes(am.id);
                      return (
                        <button
                          key={am.id}
                          type="button"
                          onClick={() =>
                            setFilters((prev) => ({
                              ...prev,
                              amenities: active
                                ? prev.amenities.filter((id) => id !== am.id)
                                : [...prev.amenities, am.id],
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded-xl border font-semibold cursor-pointer transition ${
                            active
                              ? 'bg-[#FF6B00] border-[#FF6B00] text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {am.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setFilters(INITIAL_ONDE_DORMIR_FILTERS)}
                    className="h-9 px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    Limpar Todos os Filtros
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Results Count & Grid */}
          <div className="flex items-center justify-between px-1 text-xs">
            <span className="font-bold text-slate-600">
              {filteredEstablishments.length} estabelecimento(s) encontrado(s)
            </span>
          </div>

          {filteredEstablishments.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
              <BedDouble className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-black text-[#0A2F5A]">
                Nenhum estabelecimento corresponde aos filtros atuais
              </p>
              <button
                type="button"
                onClick={() => setFilters(INITIAL_ONDE_DORMIR_FILTERS)}
                className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-black cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredEstablishments.map((est) => renderEstablishmentCard(est))}
              </div>
              {hasMorePublished && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      setPublishedLimit((prev) => prev + ONDE_DORMIR_PAGE_SIZE)
                    }
                    className="h-11 px-6 rounded-2xl bg-[#0A2F5A] hover:bg-[#0d3b70] text-white text-xs font-black cursor-pointer transition shadow-xs"
                  >
                    Carregar mais alojamentos ({establishments.length}+)
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: MAPA ==================== */}
      {activeTab === 'mapa' && (
        <OndeDormirMapExplorer
          establishments={filteredEstablishments}
          userGps={userGps}
          gpsLoading={gpsLoading}
          onRequestGps={handleRequestGps}
          onSelectEstablishment={(est) => setSelectedEstId(est.id)}
          onBack={() => setActiveTab('explorar')}
          selectedProvince={filters.province}
          hasMoreEstablishments={hasMorePublished}
          onLoadMoreEstablishments={() =>
            setPublishedLimit((prev) => prev + ONDE_DORMIR_PAGE_SIZE)
          }
          onProvinceFilterChange={(prov) =>
            setFilters((prev) => ({
              ...prev,
              province: prov,
              district: '',
              city: '',
              municipality: '',
              neighborhood: '',
            }))
          }
        />
      )}

      {/* ==================== TAB 4: FAVORITOS ==================== */}
      {activeTab === 'favoritos' && (
        <div className="space-y-4">
          {!currentUserId || !isRegisteredUser ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
              <Heart className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-base font-black text-[#0A2F5A]">
                Guarde os seus alojamentos favoritos
              </h3>
              <p className="text-xs text-slate-600 max-w-md mx-auto">
                Inicie sessão na sua conta MOZFÁCIL para sincronizar os estabelecimentos
                guardados em qualquer dispositivo.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="h-10 px-5 rounded-xl bg-[#FF6B00] text-white text-xs font-black cursor-pointer"
              >
                Entrar na Conta MOZFÁCIL
              </button>
            </div>
          ) : favoriteEstablishments.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
              <Heart className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-black text-[#0A2F5A]">
                Ainda não guardou nenhum alojamento nos favoritos
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('explorar')}
                className="h-10 px-5 rounded-xl bg-[#0A2F5A] text-white text-xs font-black cursor-pointer"
              >
                Explorar Alojamentos
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {favoriteEstablishments.map((est) => renderEstablishmentCard(est))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: CONTA (ÁREA DO VISITANTE & PROPRIETÁRIO) ==================== */}
      {activeTab === 'conta' && (
        <div className="space-y-4">
          {/* Separated Account Mode Switcher */}
          <div className="bg-white rounded-2xl border border-slate-200 p-2 grid grid-cols-2 gap-2 shadow-xs">
            <button
              type="button"
              onClick={() => setAccountMode('visitante')}
              className={`h-11 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                accountMode === 'visitante'
                  ? 'bg-[#0A2F5A] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Área do Visitante · Meus Pedidos</span>
            </button>
            <button
              type="button"
              onClick={() => setAccountMode('proprietario')}
              className={`h-11 rounded-xl text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer transition ${
                accountMode === 'proprietario'
                  ? 'bg-[#FF6B00] text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Área do Proprietário</span>
            </button>
          </div>

          {accountMode === 'visitante' && (
            <div className="space-y-4">
              {/* Visitante opens Meus Pedidos directly */}
              <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-black text-[#0A2F5A]">Meus Pedidos</h2>
                    <p className="text-xs text-slate-500">
                      Acompanhe os seus pedidos directos de informação sobre alojamentos.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUserId || !isRegisteredUser) {
                        onRequireAuth();
                        return;
                      }
                      if (establishments.length === 0) {
                        setActiveTab('explorar');
                        return;
                      }
                      setQuickOrderEstId(establishments[0].id);
                      setQuickOrderFeedback(null);
                      setAddOrderModalOpen(true);
                    }}
                    className="h-10 px-4 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Adicionar Pedido</span>
                  </button>
                </div>

                {quickOrderFeedback && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800">
                    {quickOrderFeedback}
                  </div>
                )}

                {!currentUserId || !isRegisteredUser ? (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-3">
                    <p className="text-xs font-bold text-slate-600">
                      Entre com a sua conta MOZFÁCIL para enviar e acompanhar pedidos de
                      informação.
                    </p>
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="h-10 px-4 rounded-xl bg-[#0A2F5A] text-white text-xs font-black cursor-pointer"
                    >
                      Iniciar Sessão / Cadastro MF
                    </button>
                  </div>
                ) : myInquiries.length === 0 ? (
                  <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center space-y-3">
                    <MessageSquare className="w-9 h-9 text-slate-300 mx-auto" />
                    <p className="text-sm font-black text-[#0A2F5A]">
                      Ainda não tem pedidos registados
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (establishments.length === 0) {
                          setActiveTab('explorar');
                          return;
                        }
                        setQuickOrderEstId(establishments[0].id);
                        setAddOrderModalOpen(true);
                      }}
                      className="h-10 px-5 rounded-xl bg-[#FF6B00] hover:bg-[#e55f00] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Adicionar Pedido</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {myInquiries.map((inq) => (
                      <div
                        key={inq.id}
                        className="rounded-2xl border border-slate-200 p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <strong className="text-sm text-[#0A2F5A]">
                              {inq.establishmentName}
                            </strong>
                            {inq.roomName && (
                              <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0A2F5A] font-bold">
                                {inq.roomName}
                              </span>
                            )}
                          </div>
                          <span className="px-2.5 py-0.5 rounded bg-slate-100 font-bold">
                            {getInquiryStatusLabel(inq.status)}
                          </span>
                        </div>
                        <p className="text-slate-600">
                          {inq.establishmentProvince} · {inq.establishmentCity} ·{' '}
                          {inq.guestsCount} hóspede(s)
                        </p>
                        <p className="p-2.5 rounded-xl bg-slate-50 text-slate-700">
                          "{inq.message}"
                        </p>
                        {inq.ownerReply && (
                          <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                            Resposta do estabelecimento: {inq.ownerReply}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setSelectedEstId(inq.establishmentId)}
                            className="h-8 px-3 rounded-lg bg-[#0A2F5A] text-white font-bold cursor-pointer"
                          >
                            Ver Estabelecimento
                          </button>
                          {inq.status === 'pendente' && (
                            <button
                              type="button"
                              onClick={() => cancelOndeDormirInquiryInDb(inq.id)}
                              className="h-8 px-3 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                            >
                              Cancelar Pedido
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {accountMode === 'proprietario' && (
            <OndeDormirOwnerWorkspace
              currentUserId={currentUserId}
              currentUserName={currentUserName}
              currentUserPhone={currentUserPhone}
              currentUserMfCode={currentUserMfCode}
              isRegisteredUser={isRegisteredUser}
              config={config}
              onRequireAuth={onRequireAuth}
            />
          )}
        </div>
      )}

      {/* Modal: Adicionar Pedido (Visitante > Meus Pedidos) */}
      {addOrderModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[200] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-black text-[#0A2F5A]">
                Adicionar Pedido de Informação
              </h3>
              <button
                type="button"
                onClick={() => setAddOrderModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleQuickAddOrder} className="space-y-3 text-xs">
              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">
                  Escolha o Estabelecimento *
                </span>
                <select
                  value={quickOrderEstId}
                  onChange={(e) => setQuickOrderEstId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white font-bold"
                >
                  {establishments.map((est) => (
                    <option key={est.id} value={est.id}>
                      {est.name} ({est.province})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">
                  Número de Hóspedes
                </span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={quickOrderGuests}
                  onChange={(e) => setQuickOrderGuests(Number(e.target.value || 1))}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300"
                />
              </label>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">
                  Mensagem / Informação Desejada *
                </span>
                <textarea
                  rows={3}
                  required
                  value={quickOrderMsg}
                  onChange={(e) => setQuickOrderMsg(e.target.value)}
                  placeholder="Consulte disponibilidade de quartos, tarifas e condições..."
                  className="w-full p-2.5 rounded-xl border border-slate-300"
                />
              </label>

              <button
                type="submit"
                disabled={quickOrderBusy}
                className="w-full h-11 rounded-xl bg-[#FF6B00] text-white font-black cursor-pointer"
              >
                {quickOrderBusy ? 'A enviar...' : 'Enviar Pedido Directo'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
