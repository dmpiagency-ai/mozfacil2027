import React, { useState, useMemo } from 'react';
import {
  Building2,
  Search,
  MapPin,
  Phone,
  MessageCircle,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Film,
  PlusCircle,
  ChevronRight,
  SlidersHorizontal,
  X,
  LocateFixed,
  Navigation,
} from 'lucide-react';
import {
  CompanyCategory,
  CompanyEntityType,
  CompanyProfile,
  CompanyService,
  getEntityVisibilityPolicySummary,
  isPublicInstitutionEntityType,
} from '../types/mozfacil';
import { getProvinces } from '../data/mozambiqueLocations';
import { evaluateCompanySearchWithProductAvailability } from '../services/mozfacilService';
import {
  RESEARCHER_REFERENCE_HUBS,
  buildDirectionsUrl,
  formatDistanceFromResearcher,
  haversineKm,
  resolveMozambiqueCoords,
  useSmartResearcherGps,
} from '../utils/geoDistance';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import { useStandardModuleSearch } from '../hooks/useStandardModuleSearch';

interface CompaniesDirectoryProps {
  companies: CompanyProfile[];
  myCompanies?: CompanyProfile[];
  companyServices?: CompanyService[];
  categories: CompanyCategory[];
  onSelectCompany: (company: CompanyProfile) => void;
  onRegisterCompany: () => void;
  onEditCompany?: (company: CompanyProfile) => void;
  isAdmin: boolean;
  hasMoreCompanies?: boolean;
  loadingMoreCompanies?: boolean;
  onLoadMoreCompanies?: () => void;
}

export const CompaniesDirectory: React.FC<CompaniesDirectoryProps> = ({
  companies,
  myCompanies = [],
  companyServices = [],
  categories,
  onSelectCompany,
  onRegisterCompany,
  onEditCompany,
  hasMoreCompanies = false,
  loadingMoreCompanies = false,
  onLoadMoreCompanies,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedEntityType, setSelectedEntityType] = useState<string>('all');
  const [selectedProvince, setSelectedProvince] = useState<string>('all');
  const [operationalFilter, setOperationalFilter] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);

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

  // StandardModuleSearchBar integration for MF code + geographic search
  const standardSearch = useStandardModuleSearch({
    items: companies.map(c => ({
      ...c,
      publicationStatus: c.publicationStatus,
      province: c.province,
      district: c.district,
      neighborhood: c.neighborhood,
      streetOrReference: c.streetOrReference,
      nearestStop: c.nearestStop,
      locality: c.locality,
      latitude: c.latitude,
      longitude: c.longitude,
    })),
    itemType: 'company',
    userCoords: researcherOrigin.lat && researcherOrigin.lng ? { lat: researcherOrigin.lat, lng: researcherOrigin.lng } : null,
    userGpsActive: gpsStatus === 'active' || sortByNearest,
    onOpenDetail: (company) => onSelectCompany(company),
  });

  const entityTypeLabels: Record<CompanyEntityType, string> = {
    private_company: 'Empresa Privada',
    public_institution: 'Instituição Pública',
    state_institution: 'Instituição de Estado',
    ngo: 'ONG / Organização Sem Fins Lucrativos',
    agency: 'Agência / Serviço Público',
  };

  const visibleCategories = useMemo(() => {
    return categories
      .filter((cat) => cat.reviewStatus !== 'rejected')
      .sort((a, b) =>
        (a.name || a.originalName).localeCompare(b.name || b.originalName, 'pt')
      );
  }, [categories]);

  const filteredCompanies = useMemo(() => {
    const selectedCatObj = visibleCategories.find((cat) => cat.id === selectedCategory);
    const selectedCatNorm = selectedCatObj
      ? (selectedCatObj.normalizedName || (selectedCatObj.name || selectedCatObj.originalName).toLowerCase().trim())
      : '';

    const matched = companies
      .filter((c) => {
        // Must be published in public directory
        if (c.publicationStatus !== 'published') return false;

        // Smart product-aware text search (excludes companies where searched product is marked OFF / unavailable)
        if (searchTerm.trim()) {
          const matchesSearch = evaluateCompanySearchWithProductAvailability({
            company: c,
            companyServices,
            searchQuery: searchTerm,
          });
          if (!matchesSearch) return false;
        }

        // Category filter
        if (selectedCategory !== 'all') {
          const matchesById = c.primaryCategoryId === selectedCategory;
          const matchesByName =
            selectedCatNorm.length > 0 &&
            (c.primaryCategoryName || '').toLowerCase().trim() === selectedCatNorm;
          if (!matchesById && !matchesByName) {
            return false;
          }
        }

        // Entity type filter
        if (selectedEntityType !== 'all' && c.entityType !== selectedEntityType) {
          return false;
        }

        // Province filter
        if (selectedProvince !== 'all' && c.province !== selectedProvince) {
          return false;
        }

        // Operational state
        if (operationalFilter !== 'all' && c.operationalState !== operationalFilter) {
          return false;
        }

        return true;
      })
      .map((c) => {
        const coords = resolveMozambiqueCoords({
          latitude: c.latitude,
          longitude: c.longitude,
          hasGps: c.hasGps,
          neighborhood: c.neighborhood,
          district: c.district,
          province: c.province,
        });
        const distanceKm = haversineKm(
          researcherOrigin.lat,
          researcherOrigin.lng,
          coords.lat,
          coords.lng
        );
        return { company: c, coords, distanceKm };
      });

    if (sortByNearest || researcherOrigin.isLiveGps) {
      matched.sort((a, b) => a.distanceKm - b.distanceKm);
    }

    return matched;
  }, [
    companies,
    companyServices,
    visibleCategories,
    searchTerm,
    selectedCategory,
    selectedEntityType,
    selectedProvince,
    operationalFilter,
    researcherOrigin,
    sortByNearest,
  ]);

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    selectedEntityType !== 'all' ||
    selectedProvince !== 'all' ||
    operationalFilter !== 'all' ||
    Boolean(searchTerm.trim());

  const handleResetFilters = () => {
    setSearchTerm('');
    setSelectedCategory('all');
    setSelectedEntityType('all');
    setSelectedProvince('all');
    setOperationalFilter('all');
    setSortByNearest(true);
    setGpsMessage(null);
  };

  const handleToggleGps = () => {
    activateGps({ enableSort: true });
  };

  return (
    <div className="h-full flex-1 min-h-0 flex flex-col gap-2.5 max-w-4xl lg:max-w-6xl xl:max-w-7xl w-full mx-auto overflow-hidden">
      {/* Top Compact Header, Search & Quick Filter Control Bar (shrink-0) */}
      <div className="shrink-0 bg-gradient-to-r from-[#071F4A] via-[#0D316E] to-[#1E4B9B] rounded-2xl p-2.5 sm:p-4 text-white shadow-md border border-[#1E4B9B]/80 space-y-2 max-h-[55dvh] overflow-y-auto no-scrollbar">
        {/* Row 1: Title + Count + Quick Register CTA */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#EA580C]/20 border border-[#EA580C]/40 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4 text-[#F97316]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h1 className="text-sm sm:text-lg font-black tracking-tight text-white truncate">
                  Empresas e Instituições
                </h1>
                <span className="px-2 py-0.5 rounded-full bg-white/15 text-orange-300 text-[10px] sm:text-xs font-extrabold tabular-nums shrink-0">
                  {filteredCompanies.length}
                </span>
              </div>
              <p className="text-[11px] text-blue-200 truncate hidden sm:block">
                Empresas privadas, instituições públicas, ONGs e serviços validados em Moçambique
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onRegisterCompany}
            className="h-8 sm:h-9 px-3 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl text-[11px] sm:text-xs font-extrabold flex items-center gap-1 shadow-xs transition-transform active:scale-95 shrink-0"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Registar</span>
          </button>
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
          onResetAll={standardSearch.handleResetAll}
        />

        {/* Row 2: Search Input + Compact Filter Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Pesquisar empresa, instituição, categoria ou bairro..."
              className="w-full h-9 sm:h-10 pl-9 pr-8 text-xs sm:text-sm font-medium rounded-xl bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-[#F97316]"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleToggleGps}
            className={`h-9 sm:h-10 px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-colors shrink-0 ${
              gpsStatus === 'active' || sortByNearest
                ? 'bg-emerald-500 border-emerald-400 text-white shadow-xs'
                : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {gpsStatus === 'locating'
                ? 'A localizar...'
                : gpsStatus === 'active'
                ? 'GPS Ativo'
                : 'Perto (GPS)'}
            </span>
            <span className="sm:hidden">GPS</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className={`h-9 sm:h-10 px-3 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 transition-colors shrink-0 ${
              showFilters || selectedEntityType !== 'all' || operationalFilter !== 'all'
                ? 'bg-[#F97316] border-[#F97316] text-white'
                : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Filtros</span>
          </button>
        </div>

        {/* Row 3: 2-Column Quick Selectors (Categoria + Província) & Quick Status Chips */}
        <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 sm:gap-2 items-center">
          <div className="sm:col-span-4">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full h-8 sm:h-9 px-2.5 rounded-xl bg-white/95 text-slate-900 text-[11px] sm:text-xs font-bold focus:outline-hidden focus:ring-2 focus:ring-[#F97316]"
            >
              <option value="all">Todas as Categorias ({visibleCategories.length})</option>
              {visibleCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name || cat.originalName}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={selectedProvince}
              onChange={(e) => {
                const prov = e.target.value;
                setSelectedProvince(prov);
                if (prov !== 'all') {
                  syncHubWithProvince(prov, true);
                }
              }}
              className="w-full h-8 sm:h-9 px-2.5 rounded-xl bg-white/95 text-slate-900 text-[11px] sm:text-xs font-bold focus:outline-hidden focus:ring-2 focus:ring-[#F97316]"
            >
              <option value="all">Todo Moçambique</option>
              {getProvinces().map((p: string) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Quick Pills Strip */}
          <div className="col-span-2 sm:col-span-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            <button
              type="button"
              onClick={() =>
                setOperationalFilter((prev) => (prev === 'on' ? 'all' : 'on'))
              }
              className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all whitespace-nowrap shrink-0 ${
                operationalFilter === 'on'
                  ? 'bg-emerald-500 text-white shadow-xs'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Abertos (ON)</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedEntityType((prev) =>
                  prev === 'private_company' ? 'all' : 'private_company'
                )
              }
              className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] font-extrabold transition-all whitespace-nowrap shrink-0 ${
                selectedEntityType === 'private_company'
                  ? 'bg-[#F97316] text-white shadow-xs'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              <span>Empresas</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSelectedEntityType((prev) =>
                  prev === 'public_institution' ? 'all' : 'public_institution'
                )
              }
              className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] font-extrabold transition-all whitespace-nowrap shrink-0 ${
                selectedEntityType === 'public_institution'
                  ? 'bg-[#F97316] text-white shadow-xs'
                  : 'bg-white/10 text-blue-100 hover:bg-white/20'
              }`}
            >
              <span>Instituições</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="h-7 sm:h-8 px-2.5 rounded-lg bg-red-500/20 border border-red-300/40 text-orange-200 hover:bg-red-500/30 text-[11px] font-extrabold whitespace-nowrap shrink-0"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        {/* Expandable Advanced Filter Panel */}
        {showFilters && (
          <div className="pt-2 border-t border-white/15 grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-900">
            <select
              value={selectedEntityType}
              onChange={(e) => setSelectedEntityType(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
            >
              <option value="all">Todos os Tipos de Entidade</option>
              <option value="private_company">Empresa Privada</option>
              <option value="public_institution">Instituição Pública</option>
              <option value="state_institution">Instituição de Estado</option>
              <option value="ngo">ONG / Sem Fins Lucrativos</option>
              <option value="agency">Agência / Serviço Público</option>
            </select>

            <select
              value={operationalFilter}
              onChange={(e) => setOperationalFilter(e.target.value)}
              className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
            >
              <option value="all">Qualquer Estado (ON/OFF)</option>
              <option value="on">Apenas Abertos (ON)</option>
              <option value="off">Fechados (OFF)</option>
            </select>

            <select
              value={selectedHubId}
              onChange={(e) => selectManualHub(e.target.value, true)}
              aria-label="Ponto de partida do pesquisador"
              className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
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
        )}
        {gpsMessage && (
          <div className="bg-white/15 text-white px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center justify-between">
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
      </div>

      {/* Dynamic Self-Contained Results Viewport (flex-1 min-h-0 overflow-y-auto) */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 pb-6 space-y-3">
        {myCompanies.length > 0 && (
          <div className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-3.5 shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0D316E]">
                As Minhas Empresas e Rascunhos ({myCompanies.length})
              </span>
              <button
                type="button"
                onClick={onRegisterCompany}
                className="text-[11px] font-extrabold text-[#EA580C] hover:underline"
              >
                + Nova empresa
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {myCompanies.map((ownComp) => {
                const statusBadge =
                  ownComp.publicationStatus === 'draft'
                    ? { label: 'Rascunho', cls: 'bg-amber-100 text-amber-800 border-amber-300' }
                    : ownComp.publicationStatus === 'pending_review'
                    ? { label: 'Em Revisão', cls: 'bg-blue-100 text-blue-800 border-blue-300' }
                    : ownComp.publicationStatus === 'published'
                    ? { label: 'Publicada', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                    : ownComp.publicationStatus === 'rejected'
                    ? { label: 'Rejeitada', cls: 'bg-red-100 text-red-800 border-red-300' }
                    : { label: 'Suspensa', cls: 'bg-slate-200 text-slate-700 border-slate-300' };

                return (
                  <div
                    key={ownComp.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#0D316E] truncate">
                          {ownComp.tradeName || ownComp.displayName || ownComp.officialName}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${statusBadge.cls}`}
                        >
                          {statusBadge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {ownComp.primaryCategoryName || 'Categoria em definição'} ·{' '}
                        {getEntityVisibilityPolicySummary(ownComp.entityType).badgeText}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectCompany(ownComp)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[#0D316E] text-[11px] font-bold"
                      >
                        Ver
                      </button>
                      {onEditCompany && (
                        <button
                          type="button"
                          onClick={() => onEditCompany(ownComp)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#0D316E] hover:bg-[#092452] text-white text-[11px] font-extrabold"
                        >
                          {ownComp.publicationStatus === 'draft'
                            ? 'Continuar rascunho'
                            : 'Editar'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {filteredCompanies.length > 0 ? (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:gap-3.5">
            {filteredCompanies.map(({ company: c, coords, distanceKm }) => {
              const cleanWhatsapp = (c.whatsapp || c.phone).replace(/\D/g, '');
              const cleanPhone = c.phone.replace(/[^\d+]/g, '');

              return (
                <div
                  key={c.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-shadow p-3.5 sm:p-4 flex flex-col justify-between gap-3 relative overflow-hidden"
                >
                  {/* Header Row: Logo/Avatar + Name + Status */}
                  <div className="flex items-start gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectCompany(c)}
                      className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center"
                    >
                      {c.logoUrl ? (
                        <img
                          src={c.logoUrl}
                          alt={c.tradeName || c.displayName}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Building2 className="w-5 h-5 text-[#1E4B9B]" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1 min-w-0">
                          <h3
                            onClick={() => onSelectCompany(c)}
                            className="font-extrabold text-[#0D316E] text-sm sm:text-base truncate cursor-pointer hover:text-[#F97316] transition-colors"
                          >
                            {c.tradeName || c.displayName}
                          </h3>
                          {(c.verificationStatus === 'verified' || c.companyVerified) && (
                            <span title="Entidade Verificada" className="shrink-0">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            </span>
                          )}
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full font-black uppercase text-[10px] shrink-0 ${
                            c.operationalState === 'on'
                              ? 'bg-emerald-600 text-white'
                              : c.operationalState === 'off'
                              ? 'bg-slate-600 text-white'
                              : 'bg-red-600 text-white'
                          }`}
                        >
                          {c.operationalState}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-extrabold border border-emerald-200">
                          {c.primaryCategoryName}
                        </span>

                        <span className="text-slate-400">·</span>

                        <span className="text-slate-600 font-semibold">
                          {entityTypeLabels[c.entityType]}
                        </span>

                        {c.videoUrl && (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-extrabold">
                            <Film className="w-3 h-3 text-blue-600 shrink-0" />
                            <span>Vídeo</span>
                          </span>
                        )}
                      </div>

                      {/* Compact Location & Schedule Inline */}
                      <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                        <div className="flex items-center gap-1 text-slate-700 font-semibold min-w-0">
                          <MapPin className="w-3 h-3 text-[#F97316] shrink-0" />
                          <span className="truncate">
                            {c.neighborhood}, {c.district} ({c.province})
                          </span>
                        </div>

                        <div className="flex items-center gap-1 text-slate-500 shrink-0">
                          <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[95px]">{c.workingDaysSummary}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Área Inferior: Distância em km a partir do pesquisador + Rota */}
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px]">
                    <div className="flex items-center gap-1.5 font-extrabold text-slate-800 min-w-0">
                      <Navigation className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate tabular-nums">
                        {formatDistanceFromResearcher(
                          distanceKm,
                          researcherOrigin.isLiveGps,
                          researcherOrigin.shortLabel
                        )}
                      </span>
                    </div>
                    <a
                      href={buildDirectionsUrl(researcherOrigin, coords)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 hover:underline font-extrabold shrink-0"
                    >
                      Rota
                    </a>
                  </div>

                  {/* Action Buttons: WhatsApp, Call, View Profile */}
                  <div className="grid grid-cols-3 gap-2 pt-0.5">
                    <a
                      href={`https://wa.me/${cleanWhatsapp}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] sm:min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs flex items-center justify-center gap-1 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp</span>
                    </a>

                    <a
                      href={`tel:${cleanPhone}`}
                      className="min-h-[38px] sm:min-h-[40px] rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white font-extrabold text-xs flex items-center justify-center gap-1 transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>Ligar</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => onSelectCompany(c)}
                      className="min-h-[38px] sm:min-h-[40px] rounded-xl bg-white border border-[#0D316E] hover:bg-blue-50 text-[#0D316E] font-extrabold text-xs flex items-center justify-center gap-1 transition-colors"
                    >
                      <span>Perfil</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {hasMoreCompanies && onLoadMoreCompanies && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreCompanies}
                onClick={onLoadMoreCompanies}
                className="px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0D316E] font-extrabold text-xs shadow-xs disabled:opacity-60"
              >
                {loadingMoreCompanies ? 'A carregar...' : 'Carregar mais empresas'}
              </button>
            </div>
          )}
          </>
        ) : (
          <div className="bg-white rounded-2xl p-6 border border-slate-200 text-center space-y-2.5 max-w-md mx-auto my-2">
            <Building2 className="w-9 h-9 text-slate-300 mx-auto" />
            <h3 className="text-sm font-extrabold text-[#0D316E]">Nenhuma entidade encontrada</h3>
            <p className="text-xs text-slate-500">
              Não foram encontradas empresas ou instituições com os filtros selecionados.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="h-9 px-3.5 bg-[#0D316E] text-white rounded-xl text-xs font-extrabold"
                >
                  Limpar Filtros
                </button>
              )}
              <button
                type="button"
                onClick={onRegisterCompany}
                className="h-9 px-3.5 bg-[#EA580C] hover:bg-[#C2410C] text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Registar Empresa</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
