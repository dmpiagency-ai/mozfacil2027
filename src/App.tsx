/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, useRef, Component, ErrorInfo, ReactNode } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
} from 'firebase/firestore';
import {
  Search,
  MapPin,
  Phone,
  MessageCircle,
  Plus,
  CheckCircle2,
  Briefcase,
  Filter,
  WifiOff,
  AlertTriangle,
  RefreshCw,
  LogOut,
  LogIn,
  Shield,
  UserCheck,
  UserPlus,
  Coins,
  Clock,
  Wrench,
  Edit3,
  Home,
  Building2,
  User,
  LayoutGrid,
  Eye,
  EyeOff,
  Menu,
  Lock,
  Award,
  Video,
} from 'lucide-react';
import {
  auth,
  db,
  formatFirebaseAuthError,
  googleProvider,
  handleFirestoreError,
  isTokenServiceDisabledError,
  onTokenServiceDisabled,
  OperationType,
  toUserFriendlyError,
} from './firebase';
import {
  AuditLog,
  AvailabilitySchedule,
  CompanyCategory,
  CompanyDocument,
  CompanyMedia,
  CompanyProfile,
  CompanySchedule,
  CompanyService,
  CoverageAreaType,
  DEFAULT_CONTACT_ACCESS_POLICY,
  MozUser,
  ProfessionalCategory,
  ProfessionalMedia,
  ProfessionalProfile,
  ProfessionalRecommendationMetrics,
  ProfessionalService,
  ProfileType,
  PublicPlace,
  PublicationStatus,
  ReferralAttribution,
  ReferralLink,
  SearchFilters,
  UserConsultation,
  formatUserCreditBalance,
  getConsultationCreditCostFormatted,
  PRICING_CONFIG,
} from './types/mozfacil';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from './data/mozambiqueLocations';
import {
  MOZFACIL_MODULES,
  MozfacilModuleDefinition,
  MozfacilModuleId,
  DEFAULT_MODULE_EXTERNAL_URLS,
  getModuleById,
  getModuleByRoutePath,
  normalizeExternalModuleUrl,
  resolveModuleExternalUrl,
} from './data/mozfacilModules';
import {
  activateCreditPackage,
  createOrGetReferralLink,
  ensureUserDocument,
  ownerSetProfilePublicationStatus,
  performDirectConsultationDebit,
  performEmergencyDirectCallDebit,
  recordReferralAttribution,
  resolveReferralInvitationAndTrackClick,
  resolveReferralLinkByIdOrCode,
  updateProfileOperationalState,
} from './services/mozfacilService';
import {
  computeProfessionalRecommendationMetrics,
  evaluateProfessionalContactAccess,
  parseIncomingLinkParams,
  resolveImmutableIncomingReferralLink,
} from './utils/referralValidation';
import { parseDriverRecommendationParam } from './utils/txopelaRecommendations';
import { normalizeCategoryName } from './utils/categoryNormalization';
import {
  ContextualActionGateResult,
  evaluateContextualActionGate,
  evaluateUserProfileCompleteness,
} from './utils/profileCompletion';
import { ProfessionalRegistrationForm } from './components/ProfessionalRegistrationForm';
import { ProfessionalProfileDetail } from './components/ProfessionalProfileDetail';
import { CompaniesDirectory } from './components/CompaniesDirectory';
import { CompanyProfileDetail } from './components/CompanyProfileDetail';
import { CompanyRegistrationForm } from './components/CompanyRegistrationForm';
import { AdminDashboard } from './components/AdminDashboard';
import { UtenteRegistrationScreen } from './components/UtenteRegistrationScreen';
import { MinhaIdentidadeMfPanel } from './components/MinhaIdentidadeMfPanel';
import ProfileShareViewer from './components/ProfileShareViewer';
import {
  ExploreModulesScreen,
  ModuleDestinationUnavailable,
} from './components/ExploreModulesScreen';
import {
  MozfacilHomeScreen,
  MozfacilSidebarDrawer,
  MozfacilActionModals,
  SidebarModalType,
} from './components/HomeAndSidebar';
import {
  PublicPlaceInstructionsScreen,
  PublicPlaceRegistrationScreen,
} from './components/PublicPlaceFlow';
import { MozFacilMeetingRoom } from './components/meeting/MozFacilMeetingRoom';
import { HeartLinkModule } from './components/HeartLinkModule';
import { OndeDormirModule } from './components/OndeDormirModule';
import { StandardModuleSearchBar } from './components/StandardModuleSearchBar';
import {
  IS_PILOT_MODE,
  APP_ENVIRONMENT,
} from './config/environment';
import { trackPilotMonitoringEvent } from './services/pilotService';
import {
  computeNearbyDistanceKm,
  matchesHierarchicalLocation,
  normalizeMfQueryCode,
} from './utils/standardizedSearchLogic';
import { RentACarModule } from './components/RentACarModule';
import TransporteMercadoriasModule from './components/TransporteMercadoriasModule';
import { MozModaModule } from './components/MozModaModule';
import { TxopelaMotoTaxiModule } from './components/TxopelaMotoTaxiModule';
import { ImoveisModule } from './components/imoveis/ImoveisModule';
import { ViagensMocambiqueModule } from './components/viagens/ViagensMocambiqueModule';
import { FloatingRoomButton } from './components/FloatingRoomButton';
import { ReusableInteractiveRoom } from './components/ReusableInteractiveRoom';
import {
  type InteractiveRoomConfig,
  type InteractiveRoomMediaItem,
  parseInteractiveRoomInviteFromUrl,
  clearInteractiveRoomUrlParams,
  syncInteractiveRoomUrlParams,
} from './types/interactiveRoom';
import { fetchInteractiveRoomFromDb } from './services/interactiveRoomService';

type AppView =
  | 'home'
  | 'explore'
  | 'directory'
  | 'module_info'
  | 'utente_registration'
  | 'minha_identidade_mf'
  | 'my_profiles'
  | 'register_edit'
  | 'detail'
  | 'admin'
  | 'companies_directory'
  | 'company_registration'
  | 'company_detail'
  | 'public_place_instructions'
  | 'public_place_registration'
  | 'meeting'
  | 'heartlink'
  | 'onde_dormir'
  | 'rent_a_car'
  | 'moz_moda'
  | 'txopela_moto_taxi'
  | 'imoveis'
  | 'viagens'
  | 'mf_share'
  | 'cargo_transport';

interface NavigationStateSnapshot {
  view: AppView;
  moduleId?: MozfacilModuleId | null;
  profileId?: string | null;
  editingProfileId?: string | null;
  companyId?: string | null;
  editingCompanyId?: string | null;
  referralLinkId?: string | null;
  referralCode?: string | null;
}

const AnimatedFloatingMeetingButton: React.FC<{ onOpenMeeting: () => void }> = ({
  onOpenMeeting,
}) => {
  return (
    <div className="fixed bottom-[86px] right-3 sm:bottom-[92px] sm:right-6 z-40 flex items-center gap-2">

      {/* Main Floating Icon Button */}
      <button
        type="button"
        onClick={onOpenMeeting}
        title="Entrar no MozFácil Meeting (Videoconferências, Slides & Actas)"
        aria-label="MozFácil Meeting"
        className="p-1 sm:p-1.5 rounded-2xl bg-[#041638] border-2 border-[#EA580C] hover:border-orange-400 hover:bg-[#07214E] active:scale-95 shadow-[0_4px_20px_rgba(234,88,12,0.45)] transition-all flex items-center gap-2 cursor-pointer group shrink-0"
      >
        <div className="relative">
          <img
            src="/assets/aistudio/image_8b1dbfae.png"
            alt="MozFácil Meeting"
            className="w-10 h-10 sm:w-12 sm:h-12 object-contain rounded-xl group-hover:scale-105 transition-transform shrink-0"
          />
          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#041638] animate-pulse" />
        </div>
        <div className="text-left pr-1 hidden xs:block sm:block">
          <span className="block text-[9px] font-extrabold uppercase text-[#FB923C] tracking-wider leading-none">
            MozFácil
          </span>
          <span className="block text-xs font-black text-white leading-tight">
            Meeting
          </span>
        </div>
      </button>
    </div>
  );
};

function resolveInitialNavigationFromUrl(): NavigationStateSnapshot {
  if (typeof window === 'undefined') {
    return { view: 'home', moduleId: null, profileId: null, editingProfileId: null };
  }
  const searchParams = new URLSearchParams(window.location.search);
  const mfShareToken = searchParams.get('share_mf') || searchParams.get('mf_share');
  const viagemProtegidaToken = searchParams.get('viagem_protegida');
  const roomInvite = parseInteractiveRoomInviteFromUrl(window.location.search);
  if (viagemProtegidaToken) {
    return {
      view: 'txopela_moto_taxi',
      moduleId: 'tourism_travel',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (mfShareToken) {
    return {
      view: 'mf_share',
      moduleId: null,
      profileId: mfShareToken,
      editingProfileId: null,
    };
  }
  if (roomInvite) {
    const mod = roomInvite.moduleKey;
    const view =
      mod === 'heartlink' || mod === 's2s_relationships'
        ? 'heartlink'
        : mod === 'onde_dormir' || mod === 'real_estate_accommodation'
          ? 'onde_dormir'
          : mod === 'rent_a_car' || mod === 'transport_vehicles'
            ? 'rent_a_car'
            : mod === 'txopela_moto_taxi' || mod === 'tourism_travel'
              ? 'txopela_moto_taxi'
              : mod === 'imoveis' || mod === 'imoveis_residencias'
                ? 'imoveis'
                : mod === 'viagens' || mod === 'viagens_mocambique'
                  ? 'viagens'
                  : 'explore';
    return {
      view,
      moduleId: (mod || 'professionals_services') as MozfacilModuleId,
      profileId: null,
      editingProfileId: null,
    };
  }
  if (searchParams.get('meetingRoom') || searchParams.get('sala')) {
    return {
      view: 'meeting',
      moduleId: 'professionals_services',
      profileId: null,
      editingProfileId: null,
    };
  }
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  if (pathname === '/' || pathname === '/inicio') {
    return { view: 'home', moduleId: null, profileId: null, editingProfileId: null };
  }
  if (pathname === '/explore' || pathname === '/mais') {
    return { view: 'explore', moduleId: 'professionals_services', profileId: null, editingProfileId: null };
  }
  if (pathname === '/profissionais') {
    return { view: 'directory', moduleId: 'professionals_services', profileId: null, editingProfileId: null };
  }
  if (pathname === '/profissionais/registar') {
    return { view: 'register_edit', moduleId: 'professionals_services', profileId: null, editingProfileId: null };
  }
  if (pathname.startsWith('/profissionais/')) {
    const rawProfileId = decodeURIComponent(pathname.slice('/profissionais/'.length)).trim();
    if (rawProfileId) {
      return {
        view: 'detail',
        moduleId: 'professionals_services',
        profileId: rawProfileId,
        editingProfileId: null,
      };
    }
  }
  if (pathname === '/empresas') {
    return { view: 'companies_directory', moduleId: 'companies_institutions', profileId: null, editingProfileId: null, companyId: null, editingCompanyId: null };
  }
  if (pathname === '/empresas/registar') {
    return { view: 'company_registration', moduleId: 'companies_institutions', profileId: null, editingProfileId: null, companyId: null, editingCompanyId: null };
  }
  if (pathname.startsWith('/empresas/')) {
    const rawCompanyId = decodeURIComponent(pathname.slice('/empresas/'.length)).trim();
    if (rawCompanyId) {
      return {
        view: 'company_detail',
        moduleId: 'companies_institutions',
        profileId: null,
        editingProfileId: null,
        companyId: rawCompanyId,
        editingCompanyId: null,
      };
    }
  }
  if (pathname === '/cadastro-utente') {
    return { view: 'utente_registration', moduleId: null, profileId: null, editingProfileId: null };
  }
  if (pathname === '/minha-identidade' || pathname === '/minha-identidade-mf') {
    return { view: 'minha_identidade_mf', moduleId: null, profileId: null, editingProfileId: null };
  }
  if (pathname === '/meus-perfis') {
    return { view: 'my_profiles', moduleId: null, profileId: null, editingProfileId: null };
  }
  if (pathname === '/admin') {
    return { view: 'admin', moduleId: null, profileId: null, editingProfileId: null };
  }
  if (
    pathname === '/instituicoes-publicas' ||
    pathname === '/instituicoes-publicas/instrucoes' ||
    pathname === '/locais-publicos' ||
    pathname === '/locais-publicos/instrucoes'
  ) {
    return {
      view: 'public_place_instructions',
      moduleId: null,
      profileId: null,
      editingProfileId: null,
    };
  }
  if (
    pathname === '/instituicoes-publicas/registar' ||
    pathname === '/locais-publicos/registar'
  ) {
    return {
      view: 'public_place_registration',
      moduleId: null,
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/meeting' || pathname === '/mozfacil-meeting') {
    return {
      view: 'meeting',
      moduleId: 'professionals_services',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/heartlink' || pathname === '/s2s-relacionamentos') {
    return {
      view: 'heartlink',
      moduleId: 's2s_relationships',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/onde-dormir' || pathname === '/imoveis') {
    return {
      view: 'onde_dormir',
      moduleId: 'real_estate_accommodation',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/rent-a-car' || pathname === '/transporte') {
    return {
      view: 'rent_a_car',
      moduleId: 'transport_vehicles',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/transporte-mercadorias') {
    return {
      view: 'cargo_transport',
      moduleId: 'cargo_transport',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/moz-moda' || pathname === '/compras' || pathname === '/lojas') {
    return {
      view: 'moz_moda',
      moduleId: 'shopping_opportunities',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (
    pathname === '/txopela' ||
    pathname === '/moto-taxi' ||
    pathname === '/txopela-moto-taxi' ||
    pathname === '/turismo'
  ) {
    return {
      view: 'txopela_moto_taxi',
      moduleId: 'tourism_travel',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/residencias-terrenos') {
    return {
      view: 'imoveis',
      moduleId: 'imoveis_residencias',
      profileId: null,
      editingProfileId: null,
    };
  }
  if (pathname === '/viagens-mocambique' || pathname === '/viagens') {
    return {
      view: 'viagens',
      moduleId: 'viagens_mocambique',
      profileId: null,
      editingProfileId: null,
    };
  }
  const matchedModule = getModuleByRoutePath(pathname);
  if (matchedModule) {
    if (matchedModule.id === 'companies_institutions') {
      return { view: 'companies_directory', moduleId: 'companies_institutions', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'shopping_opportunities') {
      return { view: 'moz_moda', moduleId: 'shopping_opportunities', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'tourism_travel') {
      return { view: 'txopela_moto_taxi', moduleId: 'tourism_travel', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 's2s_relationships') {
      return { view: 'heartlink', moduleId: 's2s_relationships', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'real_estate_accommodation') {
      return { view: 'onde_dormir', moduleId: 'real_estate_accommodation', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'transport_vehicles') {
      return { view: 'rent_a_car', moduleId: 'transport_vehicles', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'cargo_transport') {
      return { view: 'cargo_transport', moduleId: 'cargo_transport', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'imoveis_residencias') {
      return { view: 'imoveis', moduleId: 'imoveis_residencias', profileId: null, editingProfileId: null };
    }
    if (matchedModule.id === 'viagens_mocambique') {
      return { view: 'viagens', moduleId: 'viagens_mocambique', profileId: null, editingProfileId: null };
    }
    if (matchedModule.isAvailable) {
      return { view: 'directory', moduleId: matchedModule.id, profileId: null, editingProfileId: null };
    }
    return { view: 'module_info', moduleId: matchedModule.id, profileId: null, editingProfileId: null };
  }
  return { view: 'home', moduleId: null, profileId: null, editingProfileId: null };
}

function resolvePathForNavigation(snap: NavigationStateSnapshot): string {
  switch (snap.view) {
    case 'home':
      return '/';
    case 'explore':
      return '/explore';
    case 'directory':
      return '/profissionais';
    case 'meeting':
      return '/meeting';
    case 'heartlink':
      return '/s2s-relacionamentos';
    case 'onde_dormir':
      return '/imoveis';
    case 'rent_a_car':
      return '/transporte';
    case 'cargo_transport':
      return '/transporte-mercadorias';
    case 'moz_moda':
      return '/compras';
    case 'txopela_moto_taxi':
      return '/turismo';
    case 'imoveis':
      return '/residencias-terrenos';
    case 'viagens':
      return '/viagens-mocambique';
    case 'companies_directory':
      return '/empresas';
    case 'company_registration':
      return '/empresas/registar';
    case 'company_detail':
      return snap.companyId ? `/empresas/${snap.companyId}` : '/empresas';
    case 'public_place_instructions':
      return '/instituicoes-publicas/instrucoes';
    case 'public_place_registration':
      return '/instituicoes-publicas/registar';
    case 'module_info': {
      const mod = getModuleById(snap.moduleId);
      return mod ? mod.routePath : '/explore';
    }
    case 'utente_registration':
      return '/cadastro-utente';
    case 'minha_identidade_mf':
      return '/minha-identidade';
    case 'my_profiles':
      return '/meus-perfis';
    case 'register_edit':
      return '/profissionais/registar';
    case 'detail':
      return snap.profileId ? `/profissionais/${snap.profileId}` : '/profissionais';
    case 'admin':
      return '/admin';
    case 'mf_share':
      return snap.profileId ? `/?share_mf=${encodeURIComponent(snap.profileId)}` : '/';
  }
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class MozErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, errorMessage: error.message || String(error) };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('MozFácil Application Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-red-200 p-6 shadow-md space-y-4">
            <div className="flex items-center gap-3 text-red-700">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-extrabold">Ocorreu um problema ao carregar a página</h2>
            </div>
            <p className="text-xs text-slate-600 break-words bg-slate-50 p-3 rounded-lg border border-slate-200">
              Não foi possível concluir a operação solicitada. Verifique a sua ligação e tente recarregar a aplicação.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#0D316E] text-white text-xs font-bold"
            >
              Recarregar Aplicação
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const initialNav = useMemo(() => resolveInitialNavigationFromUrl(), []);

  // Auth & User State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [mozUser, setMozUser] = useState<MozUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [moduleExternalUrls, setModuleExternalUrls] = useState<
    Partial<Record<MozfacilModuleId, string>>
  >(() => ({ ...DEFAULT_MODULE_EXTERNAL_URLS }));
  const [authError, setAuthError] = useState<string | null>(null);

  // Network Availability State
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Navigation View State
  const [activeView, setActiveView] = useState<AppView>(initialNav.view);
  const [selectedModuleId, setSelectedModuleId] = useState<MozfacilModuleId | null>(
    initialNav.moduleId || null
  );
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(
    initialNav.profileId || null
  );
  const [editingProfileId, setEditingProfileId] = useState<string | null>(
    initialNav.editingProfileId || null
  );
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    initialNav.companyId || null
  );
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(
    initialNav.editingCompanyId || null
  );

  // Module 2 Companies State (Partitioned for Zero-Trust ABAC Security & Real-Time Sync)
  const [publishedCompanies, setPublishedCompanies] = useState<CompanyProfile[]>([]);
  const [myCompanies, setMyCompanies] = useState<CompanyProfile[]>([]);
  const [adminAllCompanies, setAdminAllCompanies] = useState<CompanyProfile[]>([]);
  const [publicCompanyCategories, setPublicCompanyCategories] = useState<CompanyCategory[]>([]);
  const [adminCompanyCategories, setAdminCompanyCategories] = useState<CompanyCategory[]>([]);
  const [publishedCompanyServices, setPublishedCompanyServices] = useState<CompanyService[]>([]);
  const [selectedCompanyServices, setSelectedCompanyServices] = useState<CompanyService[]>([]);
  const [selectedCompanySchedules, setSelectedCompanySchedules] = useState<CompanySchedule[]>([]);
  const [selectedCompanyMedia, setSelectedCompanyMedia] = useState<CompanyMedia[]>([]);
  const [selectedCompanyDocuments, setSelectedCompanyDocuments] = useState<CompanyDocument[]>([]);

  // Community Public Institutions State
  const [publishedPublicPlaces, setPublishedPublicPlaces] = useState<PublicPlace[]>([]);
  const [myPublicPlaces, setMyPublicPlaces] = useState<PublicPlace[]>([]);
  const [adminPublicPlaces, setAdminPublicPlaces] = useState<PublicPlace[]>([]);
  const [editingPublicPlaceDraft, setEditingPublicPlaceDraft] = useState<PublicPlace | null>(
    null
  );

  const [myProfilesFilter, setMyProfilesFilter] = useState<PublicationStatus | 'all'>('all');
  const [consultationNotice, setConsultationNotice] = useState<string | null>(null);
  const [isConsulting, setIsConsulting] = useState(false);
  const [showTopMenu, setShowTopMenu] = useState(false);
  const [activeSidebarModal, setActiveSidebarModal] = useState<SidebarModalType>(null);
  const [favoriteProfileIds, setFavoriteProfileIds] = useState<string[]>([]);
  const [recentProfileIds, setRecentProfileIds] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  // Persisted Firestore Collections State
  const [publishedProfiles, setPublishedProfiles] = useState<ProfessionalProfile[]>([]);
  const [myProfiles, setMyProfiles] = useState<ProfessionalProfile[]>([]);
  const [adminAllProfiles, setAdminAllProfiles] = useState<ProfessionalProfile[]>([]);
  const [publicCategories, setPublicCategories] = useState<ProfessionalCategory[]>([]);
  const [adminCategories, setAdminCategories] = useState<ProfessionalCategory[]>([]);
  const [publishedServices, setPublishedServices] = useState<ProfessionalService[]>([]);
  const [myServices, setMyServices] = useState<ProfessionalService[]>([]);
  const [targetServices, setTargetServices] = useState<ProfessionalService[]>([]);
  const [publishedSchedules, setPublishedSchedules] = useState<AvailabilitySchedule[]>([]);
  const [mySchedules, setMySchedules] = useState<AvailabilitySchedule[]>([]);
  const [targetSchedules, setTargetSchedules] = useState<AvailabilitySchedule[]>([]);
  const [publishedMedia, setPublishedMedia] = useState<ProfessionalMedia[]>([]);
  const [myMedia, setMyMedia] = useState<ProfessionalMedia[]>([]);
  const [targetMedia, setTargetMedia] = useState<ProfessionalMedia[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // Request / Loading States
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);

  // Search & Filter State
  const [filters, setFilters] = useState<SearchFilters>({
    query: '',
    mfCode: '',
    nearMeOnly: false,
    profileType: 'all',
    categoryId: '',
    specialtyId: '',
    province: '',
    district: '',
    neighborhood: '',
    streetOrAvenue: '',
    coverageAreaType: 'all',
    deliveryMode: 'all',
    availabilityStatus: 'all',
  });
  const [dirUserCoords, setDirUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocatingDirGps, setIsLocatingDirGps] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(12);
  const [lastPublishedProfDoc, setLastPublishedProfDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMorePublishedProfiles, setHasMorePublishedProfiles] = useState(false);
  const [loadingMoreProfiles, setLoadingMoreProfiles] = useState(false);
  const [lastPublishedCompDoc, setLastPublishedCompDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMorePublishedCompanies, setHasMorePublishedCompanies] = useState(false);
  const [loadingMoreCompanies, setLoadingMoreCompanies] = useState(false);

  // Phase 2 & 4: Referral Links, Attribution, Consultation Receipts & Recommendation Metrics State
  const [activeReferralLink, setActiveReferralLink] = useState<ReferralLink | null>(null);
  const [initialLockedReferralLink, setInitialLockedReferralLink] = useState<ReferralLink | null>(
    null
  );
  const [userAttribution, setUserAttribution] = useState<ReferralAttribution | null>(null);
  const [ownReferralLink, setOwnReferralLink] = useState<ReferralLink | null>(null);
  const initialLockedReferralLinkRef = useRef<ReferralLink | null>(null);
  const userAttributionRef = useRef<ReferralAttribution | null>(null);
  initialLockedReferralLinkRef.current = initialLockedReferralLink;
  userAttributionRef.current = userAttribution;
  const syncedOwnReferralKeyRef = useRef<string>('');
  const [invalidReferralTokenError, setInvalidReferralTokenError] = useState<string | null>(null);
  const [rawInvalidReferralToken, setRawInvalidReferralToken] = useState<string | null>(null);
  const [openReviewSectionInitially, setOpenReviewSectionInitially] = useState(false);
  const [myConsultationsByProfileId, setMyConsultationsByProfileId] = useState<
    Record<string, UserConsultation>
  >({});
  const [myProfilesRecommendationMetrics, setMyProfilesRecommendationMetrics] = useState<
    Record<string, ProfessionalRecommendationMetrics>
  >({});
  const [activeInteractiveRoomConfig, setActiveInteractiveRoomConfig] =
    useState<InteractiveRoomConfig | null>(null);
  const [txopelaInitialProviderId, setTxopelaInitialProviderId] = useState<string | null>(null);
  const [txopelaFamilyTrackingToken, setTxopelaFamilyTrackingToken] = useState<string | null>(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('viagem_protegida')
      : null
  );

  // Client-side History Navigation Helper (Preserves Browser Back / Forward & Active Referral Attribution)
  const navigateTo = useCallback(
    (
      nextView: AppView,
      opts?: {
        moduleId?: MozfacilModuleId | null;
        profileId?: string | null;
        editingProfileId?: string | null;
        companyId?: string | null;
        editingCompanyId?: string | null;
        replace?: boolean;
      }
    ) => {
      const preservedReferralLinkId =
        activeReferralLink?.id || userAttribution?.referralLinkId || null;
      const preservedReferralCode =
        activeReferralLink?.code || userAttribution?.referralCode || null;

      const nextSnap: NavigationStateSnapshot = {
        view: nextView,
        moduleId: opts?.moduleId !== undefined ? opts.moduleId : selectedModuleId,
        profileId: opts?.profileId !== undefined ? opts.profileId : selectedProfileId,
        editingProfileId:
          opts?.editingProfileId !== undefined ? opts.editingProfileId : editingProfileId,
        companyId: opts?.companyId !== undefined ? opts.companyId : selectedCompanyId,
        editingCompanyId:
          opts?.editingCompanyId !== undefined ? opts.editingCompanyId : editingCompanyId,
        referralLinkId: preservedReferralLinkId,
        referralCode: preservedReferralCode,
      };

      setActiveView(nextSnap.view);
      if (opts?.moduleId !== undefined) setSelectedModuleId(opts.moduleId);
      if (opts?.profileId !== undefined) setSelectedProfileId(opts.profileId);
      if (opts?.editingProfileId !== undefined) setEditingProfileId(opts.editingProfileId);
      if (opts?.companyId !== undefined) setSelectedCompanyId(opts.companyId);
      if (opts?.editingCompanyId !== undefined) setEditingCompanyId(opts.editingCompanyId);

      if (typeof window !== 'undefined') {
        const baseTargetPath = resolvePathForNavigation(nextSnap);
        const targetPath =
          preservedReferralCode && !baseTargetPath.includes('?')
            ? `${baseTargetPath}?convite=${encodeURIComponent(preservedReferralCode)}`
            : baseTargetPath;
        try {
          if (opts?.replace) {
            window.history.replaceState(nextSnap, '', targetPath);
          } else {
            window.history.pushState(nextSnap, '', targetPath);
          }
        } catch {
          // Ignore pushState restrictions in sandboxed environments
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [
      selectedModuleId,
      selectedProfileId,
      editingProfileId,
      selectedCompanyId,
      editingCompanyId,
      activeReferralLink,
      userAttribution,
    ]
  );

  const buildRoomPresetForModuleKey = useCallback(
    (
      moduleKey: string,
      overrideTitle?: string
    ): Omit<InteractiveRoomConfig, 'roomId'> => {
      const normalized = (moduleKey || '').trim();

      if (normalized === 'moz_moda' || normalized === 'shopping_opportunities') {
        const items: InteractiveRoomMediaItem[] = [
          {
            id: 'mozmoda_1',
            type: 'photo',
            title: 'Coleção Moz Moda',
            subtitle: 'Moz Moda',
            url: '/assets/aistudio/explore_mod7_moz_moda.jpg',
            photos: ['/assets/aistudio/explore_mod7_moz_moda.jpg'],
          },
          {
            id: 'mozmoda_2',
            type: 'photo',
            title: 'Calçado Couro Artesanal',
            subtitle: 'Moz Moda',
            url: '/assets/images/calcado_couro_artesanal_1796140135409.jpg',
            photos: ['/assets/images/calcado_couro_artesanal_1796140135409.jpg'],
          },
          {
            id: 'mozmoda_3',
            type: 'photo',
            title: 'Poltrona Madeira Umbila',
            subtitle: 'Moz Moda',
            url: '/assets/images/poltrona_madeira_umbila_1796140138319.jpg',
            photos: ['/assets/images/poltrona_madeira_umbila_1796140138319.jpg'],
          },
        ];
        return {
          moduleKey: normalized,
          moduleLabel: 'Moz Moda',
          roomTitle: overrideTitle || 'Moz Moda',
          accentTheme: 'mozfacil',
          initialItems: items,
          initialSharedMedia: items[0],
        };
      }

      if (normalized === 'onde_dormir' || normalized === 'real_estate_accommodation') {
        const mod = getModuleById('real_estate_accommodation');
        return {
          moduleKey: normalized,
          moduleLabel: 'Onde Dormir',
          roomTitle: overrideTitle || 'Onde Dormir',
          accentTheme: 'mozfacil',
          initialItems: mod?.imagePath
            ? [
                {
                  id: 'ondedormir_1',
                  type: 'photo',
                  title: 'Onde Dormir',
                  url: mod.imagePath,
                },
              ]
            : [],
        };
      }

      if (normalized === 'rent_a_car' || normalized === 'transport_vehicles') {
        const mod = getModuleById('transport_vehicles');
        return {
          moduleKey: normalized,
          moduleLabel: 'Rent-a-Car',
          roomTitle: overrideTitle || 'Rent-a-Car',
          accentTheme: 'mozfacil',
          initialItems: mod?.imagePath
            ? [
                {
                  id: 'rentacar_1',
                  type: 'photo',
                  title: 'Rent-a-Car',
                  url: mod.imagePath,
                },
              ]
            : [],
        };
      }

      if (normalized === 'heartlink' || normalized === 's2s_relationships') {
        const mod = getModuleById('s2s_relationships');
        return {
          moduleKey: normalized,
          moduleLabel: 'HeartLink',
          roomTitle: overrideTitle || 'HeartLink',
          accentTheme: 'heartlink',
          initialItems: mod?.imagePath
            ? [
                {
                  id: 'heartlink_1',
                  type: 'photo',
                  title: 'HeartLink',
                  url: mod.imagePath,
                },
              ]
            : [],
        };
      }

      if (normalized === 'txopela_moto_taxi' || normalized === 'tourism_travel') {
        const mod = getModuleById('tourism_travel');
        return {
          moduleKey: normalized,
          moduleLabel: 'Txopela & Moto Táxi',
          roomTitle: overrideTitle || 'Txopela & Moto Táxi',
          accentTheme: 'mozfacil',
          initialItems: mod?.imagePath
            ? [
                {
                  id: 'txopela_1',
                  type: 'photo',
                  title: 'Txopela & Moto Táxi',
                  url: mod.imagePath,
                },
              ]
            : [],
        };
      }

      if (normalized === 'imoveis' || normalized === 'imoveis_residencias') {
        return {
          moduleKey: normalized,
          moduleLabel: 'Residências e Terrenos',
          roomTitle: overrideTitle || 'MozFácil Imóveis',
          accentTheme: 'mozfacil',
          initialItems: [
            {
              id: 'imoveis_cover_1',
              type: 'photo',
              title: 'MozFácil Imóveis — Casas e Terrenos',
              url: '/assets/aistudio/explore_mod8_imoveis.jpg',
            },
          ],
        };
      }

      const matchedModule = getModuleById(normalized);
      return {
        moduleKey: normalized || 'explore',
        moduleLabel: matchedModule?.title || 'MozFácil',
        roomTitle: overrideTitle || matchedModule?.title || 'Sala MozFácil',
        accentTheme: 'mozfacil',
        initialItems: matchedModule?.imagePath
          ? [
              {
                id: `mod_${matchedModule.id}`,
                type: 'photo',
                title: matchedModule.title,
                url: matchedModule.imagePath,
              },
            ]
          : [],
      };
    },
    []
  );

  // Parse and validate incoming Professional/Company Review Links (?avaliar= / ?avaliar_empresa=) and Referral Invitation Links (?convite=...)
  const processIncomingUrlParams = useCallback(async () => {
    if (typeof window === 'undefined') return;

    const roomInvite = parseInteractiveRoomInviteFromUrl(window.location.search);
    if (roomInvite) {
      const mod = roomInvite.moduleKey;
      if (mod === 'moz_moda' || mod === 'shopping_opportunities') {
        setActiveView('moz_moda');
        setSelectedModuleId('shopping_opportunities');
      } else if (mod === 'onde_dormir' || mod === 'real_estate_accommodation') {
        setActiveView('onde_dormir');
        setSelectedModuleId('real_estate_accommodation');
      } else if (mod === 'rent_a_car' || mod === 'transport_vehicles') {
        setActiveView('rent_a_car');
        setSelectedModuleId('transport_vehicles');
      } else if (mod === 'heartlink' || mod === 's2s_relationships') {
        setActiveView('heartlink');
        setSelectedModuleId('s2s_relationships');
      } else if (mod === 'txopela_moto_taxi' || mod === 'tourism_travel') {
        setActiveView('txopela_moto_taxi');
        setSelectedModuleId('tourism_travel');
      } else if (mod === 'imoveis' || mod === 'imoveis_residencias') {
        setActiveView('imoveis');
        setSelectedModuleId('imoveis_residencias');
      } else if (mod === 'viagens' || mod === 'viagens_mocambique') {
        setActiveView('viagens');
        setSelectedModuleId('viagens_mocambique');
      } else if (
        mod === 'companies_directory' ||
        mod === 'company_detail' ||
        mod === 'companies_institutions'
      ) {
        setActiveView('companies_directory');
        setSelectedModuleId('companies_institutions');
      } else if (
        mod === 'directory' ||
        mod === 'detail' ||
        mod === 'professionals_services'
      ) {
        setActiveView('directory');
        setSelectedModuleId('professionals_services');
      } else {
        const matched = getModuleById(mod);
        setActiveView('explore');
        if (matched) {
          setSelectedModuleId(matched.id);
        }
      }

      const dbRoom = await fetchInteractiveRoomFromDb(roomInvite.roomId);
      const resolvedModuleKey = dbRoom?.moduleKey || mod;
      const resolvedTitle = dbRoom?.roomTitle || roomInvite.roomTitle;
      const preset = buildRoomPresetForModuleKey(resolvedModuleKey, resolvedTitle);
      
      // Only set room config if not already matching to prevent refresh loop
      setActiveInteractiveRoomConfig((prev) => {
        if (prev && prev.roomId === roomInvite.roomId) return prev;
        return {
          ...preset,
          roomId: roomInvite.roomId,
          moduleKey: resolvedModuleKey,
          moduleLabel: dbRoom?.moduleLabel || preset.moduleLabel,
          roomTitle: resolvedTitle || preset.roomTitle,
          accentTheme: dbRoom?.accentTheme || preset.accentTheme,
          hostName: roomInvite.hostName || dbRoom?.hostName || preset.hostName,
          hostProvince: roomInvite.hostProvince || dbRoom?.hostProvince,
          sharedByName: dbRoom?.sharedByName || roomInvite.hostName,
          sharedByReferralCode: roomInvite.referralCode || dbRoom?.sharedByCode,
          hostAvatarUrl: dbRoom?.hostAvatarUrl || preset.hostAvatarUrl,
          initialSharedMedia: dbRoom?.activeMedia || preset.initialSharedMedia,
          isHostSession: false,
        };
      });
    }

    const searchQs = new URLSearchParams(window.location.search);
    const familyPortalToken = (searchQs.get('viagem_protegida') || '').trim();
    if (familyPortalToken) {
      setTxopelaFamilyTrackingToken(familyPortalToken);
      setActiveView('txopela_moto_taxi');
      setSelectedModuleId('tourism_travel');
      return;
    }

    const txopelaRecProviderId = parseDriverRecommendationParam(window.location.search);
    if (txopelaRecProviderId) {
      // Link de recomendação directa de motorista (sem gerar atribuição de convite/bónus da plataforma)
      setTxopelaInitialProviderId(txopelaRecProviderId);
      setActiveView('txopela_moto_taxi');
      setSelectedModuleId('tourism_travel');
      return;
    }

    const parsed = parseIncomingLinkParams(window.location.search, window.location.pathname);

    if (parsed.linkPurpose === 'review') {
      if (parsed.targetCompanyId) {
        // Action A (Company): Company Review Link — opens target company for review without generating referral attribution or rewards
        setOpenReviewSectionInitially(true);
        setActiveView('company_detail');
        setSelectedModuleId('companies_institutions');
        setSelectedCompanyId(parsed.targetCompanyId);
        return;
      }
      if (parsed.targetProfessionalId) {
        // Action A (Professional/Employee): Profile Review Link — opens target profile for review without generating referral attribution or rewards
        setOpenReviewSectionInitially(true);
        setActiveView('detail');
        setSelectedModuleId('professionals_services');
        setSelectedProfileId(parsed.targetProfessionalId);
        return;
      }
    }

    if (parsed.linkPurpose === 'referral_invite') {
      // Action B: Referral Invitation Link
      if (
        parsed.rejectedArbitraryBrowserUserId &&
        (!parsed.rawReferralToken || parsed.rawReferralToken === '__UNTRUSTED_DIRECT_PARAM__')
      ) {
        setInvalidReferralTokenError(
          'Identificadores diretos de utilizador ou números na URL não são aceites como prova de indicação. Utilize um link oficial de convite MozFácil (?convite=MF-...) ou confirme o telefone do seu Indicador no Cadastro do Utente.'
        );
        setRawInvalidReferralToken('__UNTRUSTED_DIRECT_PARAM__');
        return;
      }

      if (parsed.rawReferralToken) {
        const res = await resolveReferralInvitationAndTrackClick({
          rawToken: parsed.rawReferralToken,
        });
        if (res.valid && res.link) {
          const currentAttribution = userAttributionRef.current;
          const currentLockedLink = initialLockedReferralLinkRef.current;
          const immutabilityDecision = resolveImmutableIncomingReferralLink({
            existingAttribution: currentAttribution,
            initialLockedLink: currentLockedLink,
            candidateIncomingLink: res.link,
          });

          const effectiveLink = immutabilityDecision.effectiveLink || res.link;
          setActiveReferralLink(effectiveLink);
          if (!currentLockedLink) {
            initialLockedReferralLinkRef.current = effectiveLink;
            setInitialLockedReferralLink(effectiveLink);
          }

          if (immutabilityDecision.blockedOverwriteAttempt && immutabilityDecision.error) {
            setInvalidReferralTokenError(immutabilityDecision.error);
          } else {
            setInvalidReferralTokenError(null);
            setRawInvalidReferralToken(null);
          }

          const targetCompId =
            parsed.targetCompanyId || effectiveLink.targetCompanyId || null;
          const targetProfId =
            parsed.targetProfessionalId || effectiveLink.targetProfessionalId || null;

          if (targetCompId) {
            setActiveView('company_detail');
            setSelectedModuleId('companies_institutions');
            setSelectedCompanyId(targetCompId);
          } else if (targetProfId) {
            setActiveView('detail');
            setSelectedModuleId('professionals_services');
            setSelectedProfileId(targetProfId);
          }
        } else {
          if (!initialLockedReferralLinkRef.current && !userAttributionRef.current) {
            setActiveReferralLink(null);
          }
          setInvalidReferralTokenError(
            res.error ||
              'O código de convite indicado no link é inválido ou não corresponde a nenhuma conta ativa.'
          );
          setRawInvalidReferralToken(parsed.rawReferralToken);
        }
      }
    }
  }, [buildRoomPresetForModuleKey]);

  // Sync initial history entry and listen to browser back/forward (popstate)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const initialSearch = window.location.search || '';
    try {
      window.history.replaceState(
        initialNav,
        '',
        `${resolvePathForNavigation(initialNav)}${initialSearch}`
      );
    } catch {
      // Ignore replaceState errors in restricted frames
    }

    processIncomingUrlParams();

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state as NavigationStateSnapshot | null;
      if (state && state.view) {
        setActiveView(state.view);
        setSelectedModuleId(state.moduleId ?? null);
        setSelectedProfileId(state.profileId ?? null);
        setEditingProfileId(state.editingProfileId ?? null);
        setSelectedCompanyId(state.companyId ?? null);
        setEditingCompanyId(state.editingCompanyId ?? null);
      } else {
        const fallback = resolveInitialNavigationFromUrl();
        setActiveView(fallback.view);
        setSelectedModuleId(fallback.moduleId ?? null);
        setSelectedProfileId(fallback.profileId ?? null);
        setEditingProfileId(fallback.editingProfileId ?? null);
        setSelectedCompanyId(fallback.companyId ?? null);
        setEditingCompanyId(fallback.editingCompanyId ?? null);
      }
      processIncomingUrlParams();
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [initialNav, processIncomingUrlParams]);

  const handleSaveModuleExternalUrl = useCallback(
    async (moduleId: MozfacilModuleId, rawUrl: string) => {
      const normalized = rawUrl.trim() ? normalizeExternalModuleUrl(rawUrl) : '';
      if (rawUrl.trim() && !normalized) {
        throw new Error('Endereço URL inválido.');
      }
      await setDoc(
        doc(db, 'module_external_links', moduleId),
        {
          id: moduleId,
          moduleId,
          externalUrl: normalized || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      setModuleExternalUrls((prev) => ({
        ...prev,
        [moduleId]: normalized || '',
      }));
    },
    []
  );

  const handleSelectExploreModule = useCallback(
    (module: MozfacilModuleDefinition) => {
      if (IS_PILOT_MODE && auth.currentUser) {
        void trackPilotMonitoringEvent({
          eventType: 'module_use',
          moduleKey: module.id,
        });
      }
      if (module.id === 'companies_institutions') {
        navigateTo('companies_directory', { moduleId: 'companies_institutions' });
      } else if (module.id === 'professionals_services') {
        navigateTo('directory', { moduleId: 'professionals_services' });
      } else if (module.id === 'shopping_opportunities') {
        navigateTo('moz_moda', { moduleId: 'shopping_opportunities' });
      } else if (module.id === 'tourism_travel') {
        navigateTo('txopela_moto_taxi', { moduleId: 'tourism_travel' });
      } else if (module.id === 's2s_relationships') {
        navigateTo('heartlink', { moduleId: 's2s_relationships' });
      } else if (module.id === 'real_estate_accommodation') {
        navigateTo('onde_dormir', { moduleId: 'real_estate_accommodation' });
      } else if (module.id === 'transport_vehicles') {
        navigateTo('rent_a_car', { moduleId: 'transport_vehicles' });
      } else if (module.id === 'cargo_transport') {
        navigateTo('cargo_transport', { moduleId: 'cargo_transport' });
      } else if (module.id === 'imoveis_residencias') {
        navigateTo('imoveis', { moduleId: 'imoveis_residencias' });
      } else if (module.id === 'viagens_mocambique') {
        navigateTo('viagens', { moduleId: 'viagens_mocambique' });
      }
      // Os restantes módulos permanecem inativos por enquanto em produção
    },
    [navigateTo]
  );

  const isAdmin = useMemo(() => {
    return (
      mozUser?.role === 'admin' ||
      (firebaseUser?.email?.toLowerCase() === 'inuxforty@gmail.com' &&
        firebaseUser?.emailVerified === true)
    );
  }, [mozUser, firebaseUser]);

  const categories = useMemo(() => {
    if (isAdmin && adminCategories.length > 0) {
      return adminCategories;
    }
    return publicCategories;
  }, [isAdmin, adminCategories, publicCategories]);

  // Monitor Online/Offline Network State
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 1. Firebase Auth Listener
  useEffect(() => {
    const handleGlobalError = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason = 'reason' in event ? event.reason : event.error;
      if (isTokenServiceDisabledError(reason)) {
        setAuthError(formatFirebaseAuthError(reason));
      }
    };
    window.addEventListener('error', handleGlobalError);
    window.addEventListener('unhandledrejection', handleGlobalError);

    const unsubTokenService = onTokenServiceDisabled((err) => {
      setAuthError(formatFirebaseAuthError(err));
    });

    getRedirectResult(auth).catch((err) => {
      if (err) {
        setAuthError(formatFirebaseAuthError(err));
      }
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setAuthError(null);
        try {
          await user.getIdToken();
          const userDoc = await ensureUserDocument(user);
          setMozUser(userDoc);
          if (IS_PILOT_MODE) {
            void trackPilotMonitoringEvent({ eventType: 'login' });
          }
        } catch (err: unknown) {
          console.error('Error ensuring user doc:', err);
          if (isTokenServiceDisabledError(err)) {
            setAuthError(formatFirebaseAuthError(err));
          }
        }
      } else {
        setMozUser(null);
        setMyProfiles([]);
        setMyCompanies([]);
        setAdminAllProfiles([]);
        setAdminAllCompanies([]);
        setAdminCategories([]);
        setAdminCompanyCategories([]);
        setAuditLogs([]);
      }
      setIsAuthReady(true);
    });
    return () => {
      window.removeEventListener('error', handleGlobalError);
      window.removeEventListener('unhandledrejection', handleGlobalError);
      unsubTokenService();
      unsub();
    };
  }, []);

  // Redirect away from protected screens if signed out or not admin
  useEffect(() => {
    if (!isAuthReady) return;
    if (
      !firebaseUser &&
      (activeView === 'my_profiles' || activeView === 'register_edit' || activeView === 'admin')
    ) {
      navigateTo('directory', { replace: true });
    } else if (activeView === 'admin' && !isAdmin) {
      navigateTo('directory', { replace: true });
    }
  }, [isAuthReady, firebaseUser, isAdmin, activeView, navigateTo]);

  const PUBLIC_PROFILES_PAGE_SIZE = 24;
  const PUBLIC_COMPANIES_PAGE_SIZE = 24;

  const loadInitialPublicData = useCallback(async () => {
    setIsLoadingData(true);
    setRequestError(null);
    try {
      const [
        profSnap,
        catSnap,
        srvSnap,
        compSnap,
        compCatSnap,
        compSrvSnap,
        placesSnap,
        moduleLinksSnap,
      ] = await Promise.all([
        getDocs(
          query(
            collection(db, 'professional_profiles'),
            where('publicationStatus', '==', 'published'),
            orderBy('createdAt', 'desc'),
            limit(PUBLIC_PROFILES_PAGE_SIZE)
          )
        ),
        getDocs(
          query(
            collection(db, 'professional_categories'),
            where('reviewStatus', 'in', ['approved', 'pending', 'merged']),
            limit(80)
          )
        ),
        getDocs(
          query(
            collection(db, 'professional_services'),
            where('publicationStatus', '==', 'published'),
            limit(50)
          )
        ),
        getDocs(
          query(
            collection(db, 'companies'),
            where('publicationStatus', '==', 'published'),
            orderBy('createdAt', 'desc'),
            limit(PUBLIC_COMPANIES_PAGE_SIZE)
          )
        ),
        getDocs(
          query(
            collection(db, 'company_categories'),
            where('reviewStatus', 'in', ['approved', 'pending', 'merged']),
            limit(80)
          )
        ),
        getDocs(
          query(
            collection(db, 'company_services'),
            where('publicationStatus', '==', 'published'),
            limit(50)
          )
        ),
        getDocs(
          query(
            collection(db, 'public_places'),
            where('publicationStatus', '==', 'published'),
            limit(30)
          )
        ),
        getDocs(query(collection(db, 'module_external_links'), limit(24))).catch(() => null),
      ]);

      setPublishedProfiles(profSnap.docs.map((d) => d.data() as ProfessionalProfile));
      setLastPublishedProfDoc(
        profSnap.docs.length > 0 ? profSnap.docs[profSnap.docs.length - 1] : null
      );
      setHasMorePublishedProfiles(profSnap.docs.length === PUBLIC_PROFILES_PAGE_SIZE);

      setPublicCategories(catSnap.docs.map((d) => d.data() as ProfessionalCategory));
      setPublishedServices(srvSnap.docs.map((d) => d.data() as ProfessionalService));

      setPublishedCompanies(compSnap.docs.map((d) => d.data() as CompanyProfile));
      setLastPublishedCompDoc(
        compSnap.docs.length > 0 ? compSnap.docs[compSnap.docs.length - 1] : null
      );
      setHasMorePublishedCompanies(compSnap.docs.length === PUBLIC_COMPANIES_PAGE_SIZE);

      setPublicCompanyCategories(compCatSnap.docs.map((d) => d.data() as CompanyCategory));
      setPublishedCompanyServices(compSrvSnap.docs.map((d) => d.data() as CompanyService));
      setPublishedPublicPlaces(placesSnap.docs.map((d) => d.data() as PublicPlace));

      if (moduleLinksSnap) {
        const nextMap: Partial<Record<MozfacilModuleId, string>> = {
          ...DEFAULT_MODULE_EXTERNAL_URLS,
        };
        moduleLinksSnap.docs.forEach((d) => {
          const data = d.data() as { moduleId?: MozfacilModuleId; externalUrl?: string };
          if (data?.moduleId && typeof data.externalUrl === 'string') {
            nextMap[data.moduleId] = data.externalUrl;
          }
        });
        setModuleExternalUrls(nextMap);
      }
      setIsLoadingData(false);
    } catch (err) {
      setIsLoadingData(false);
      setRequestError('Não foi possível carregar os perfis publicados.');
      handleFirestoreError(err, OperationType.LIST, 'professional_profiles');
    }
  }, []);

  const loadMorePublishedProfiles = useCallback(async () => {
    if (!lastPublishedProfDoc || loadingMoreProfiles) return;
    setLoadingMoreProfiles(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'professional_profiles'),
          where('publicationStatus', '==', 'published'),
          orderBy('createdAt', 'desc'),
          startAfter(lastPublishedProfDoc),
          limit(PUBLIC_PROFILES_PAGE_SIZE)
        )
      );
      const nextItems = nextSnap.docs.map((d) => d.data() as ProfessionalProfile);
      setPublishedProfiles((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...nextItems.filter((p) => !seen.has(p.id))];
      });
      setVisibleCount((prev) => prev + nextItems.length);
      setLastPublishedProfDoc(
        nextSnap.docs.length > 0 ? nextSnap.docs[nextSnap.docs.length - 1] : null
      );
      setHasMorePublishedProfiles(nextSnap.docs.length === PUBLIC_PROFILES_PAGE_SIZE);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'professional_profiles');
    } finally {
      setLoadingMoreProfiles(false);
    }
  }, [lastPublishedProfDoc, loadingMoreProfiles]);

  const loadMorePublishedCompanies = useCallback(async () => {
    if (!lastPublishedCompDoc || loadingMoreCompanies) return;
    setLoadingMoreCompanies(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'companies'),
          where('publicationStatus', '==', 'published'),
          orderBy('createdAt', 'desc'),
          startAfter(lastPublishedCompDoc),
          limit(PUBLIC_COMPANIES_PAGE_SIZE)
        )
      );
      const nextItems = nextSnap.docs.map((d) => d.data() as CompanyProfile);
      setPublishedCompanies((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        return [...prev, ...nextItems.filter((c) => !seen.has(c.id))];
      });
      setLastPublishedCompDoc(
        nextSnap.docs.length > 0 ? nextSnap.docs[nextSnap.docs.length - 1] : null
      );
      setHasMorePublishedCompanies(nextSnap.docs.length === PUBLIC_COMPANIES_PAGE_SIZE);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'companies');
    } finally {
      setLoadingMoreCompanies(false);
    }
  }, [lastPublishedCompDoc, loadingMoreCompanies]);

  // 2. Public Paginated Initial Directory Load (replaces heavy startup onSnapshot subscriptions)
  useEffect(() => {
    void loadInitialPublicData();
  }, [loadInitialPublicData]);

  const publicPlaces = useMemo(() => {
    const map = new Map<string, PublicPlace>();
    publishedPublicPlaces.forEach((p) => map.set(p.id, p));
    myPublicPlaces.forEach((p) => map.set(p.id, p));
    adminPublicPlaces.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [publishedPublicPlaces, myPublicPlaces, adminPublicPlaces]);

  // Memoized unified companies & categories across public, owner, and admin tiers
  const companies = useMemo(() => {
    const map = new Map<string, CompanyProfile>();
    publishedCompanies.forEach((c) => map.set(c.id, c));
    myCompanies.forEach((c) => map.set(c.id, c));
    adminAllCompanies.forEach((c) => map.set(c.id, c));
    return Array.from(map.values());
  }, [publishedCompanies, myCompanies, adminAllCompanies]);

  const companyCategories = useMemo(() => {
    if (isAdmin && adminCompanyCategories.length > 0) {
      return adminCompanyCategories;
    }
    return publicCompanyCategories;
  }, [isAdmin, adminCompanyCategories, publicCompanyCategories]);

  // Module 2: Selected or Edited Company Subcollections Listener
  useEffect(() => {
    const targetCompId = selectedCompanyId || editingCompanyId;
    if (!targetCompId) {
      setSelectedCompanyServices([]);
      setSelectedCompanySchedules([]);
      setSelectedCompanyMedia([]);
      setSelectedCompanyDocuments([]);
      return;
    }

    const targetCompany = companies.find((c) => c.id === targetCompId);
    const isOwnerOrNewlySavedCompany =
      Boolean(firebaseUser) &&
      (!targetCompany || targetCompany.ownerId === firebaseUser?.uid);
    const canReadUnpublishedCompany =
      Boolean(firebaseUser) && (isAdmin || isOwnerOrNewlySavedCompany);

    const unsubs: Array<() => void> = [];

    if (canReadUnpublishedCompany && firebaseUser) {
      // Owner or Admin: full access to all company services, hours, media, and private verification documents
      const uid = firebaseUser.uid;
      unsubs.push(
        onSnapshot(
          isAdmin
            ? query(collection(db, 'company_services'), where('companyId', '==', targetCompId), limit(50))
            : query(
                collection(db, 'company_services'),
                where('companyId', '==', targetCompId),
                where('ownerId', '==', uid),
                limit(50)
              ),
          (snap) => setSelectedCompanyServices(snap.docs.map((d) => d.data() as CompanyService)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_services')
        )
      );
      unsubs.push(
        onSnapshot(
          isAdmin
            ? query(collection(db, 'company_hours'), where('companyId', '==', targetCompId), limit(20))
            : query(
                collection(db, 'company_hours'),
                where('companyId', '==', targetCompId),
                where('ownerId', '==', uid),
                limit(20)
              ),
          (snap) => setSelectedCompanySchedules(snap.docs.map((d) => d.data() as CompanySchedule)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_hours')
        )
      );
      unsubs.push(
        onSnapshot(
          isAdmin
            ? query(collection(db, 'company_media'), where('companyId', '==', targetCompId), limit(30))
            : query(
                collection(db, 'company_media'),
                where('companyId', '==', targetCompId),
                where('ownerId', '==', uid),
                limit(30)
              ),
          (snap) => setSelectedCompanyMedia(snap.docs.map((d) => d.data() as CompanyMedia)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_media')
        )
      );
      unsubs.push(
        onSnapshot(
          isAdmin
            ? query(collection(db, 'company_documents'), where('companyId', '==', targetCompId), limit(20))
            : query(
                collection(db, 'company_documents'),
                where('companyId', '==', targetCompId),
                where('ownerId', '==', uid),
                limit(20)
              ),
          (snap) => setSelectedCompanyDocuments(snap.docs.map((d) => d.data() as CompanyDocument)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_documents')
        )
      );
    } else {
      // Public Visitor: bounded read of published services, hours, media; documents are strictly private
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'company_services'),
            where('companyId', '==', targetCompId),
            where('publicationStatus', '==', 'published'),
            limit(50)
          ),
          (snap) => setSelectedCompanyServices(snap.docs.map((d) => d.data() as CompanyService)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_services')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'company_hours'),
            where('companyId', '==', targetCompId),
            where('publicationStatus', '==', 'published'),
            limit(20)
          ),
          (snap) => setSelectedCompanySchedules(snap.docs.map((d) => d.data() as CompanySchedule)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_hours')
        )
      );
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'company_media'),
            where('companyId', '==', targetCompId),
            where('publicationStatus', '==', 'published'),
            limit(30)
          ),
          (snap) => setSelectedCompanyMedia(snap.docs.map((d) => d.data() as CompanyMedia)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'company_media')
        )
      );
      setSelectedCompanyDocuments([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [selectedCompanyId, editingCompanyId, firebaseUser, isAdmin, companies]);

  const selectedCompany = useMemo(() => {
    if (!selectedCompanyId) return null;
    return companies.find((c) => c.id === selectedCompanyId) || null;
  }, [companies, selectedCompanyId]);

  const editingCompany = useMemo(() => {
    if (!editingCompanyId) return null;
    return companies.find((c) => c.id === editingCompanyId) || null;
  }, [companies, editingCompanyId]);

  // Resolve all known profiles across public, owner, and admin listeners
  const allKnownProfiles = useMemo(() => {
    const map = new Map<string, ProfessionalProfile>();
    publishedProfiles.forEach((p) => map.set(p.id, p));
    myProfiles.forEach((p) => map.set(p.id, p));
    adminAllProfiles.forEach((p) => map.set(p.id, p));
    return Array.from(map.values());
  }, [publishedProfiles, myProfiles, adminAllProfiles]);

  // 2b. On-Demand Schedules, Media & Services Listener for Selected or Edited Profile
  useEffect(() => {
    const targetId = selectedProfileId || editingProfileId;
    if (!targetId) {
      setPublishedSchedules([]);
      setPublishedMedia([]);
      setTargetServices([]);
      setTargetSchedules([]);
      setTargetMedia([]);
      return;
    }

    const targetProfile = allKnownProfiles.find((p) => p.id === targetId);
    const isOwnerOrNewlySavedProfile =
      Boolean(firebaseUser) &&
      (!targetProfile || targetProfile.ownerId === firebaseUser?.uid);
    const canReadUnpublishedTarget =
      Boolean(firebaseUser) && (isAdmin || isOwnerOrNewlySavedProfile);

    const unsubs: Array<() => void> = [];

    const pubSchedQuery = query(
      collection(db, 'availability_schedules'),
      where('profileId', '==', targetId),
      where('publicationStatus', '==', 'published'),
      limit(14)
    );
    unsubs.push(
      onSnapshot(
        pubSchedQuery,
        (snap) => {
          setPublishedSchedules(snap.docs.map((d) => d.data() as AvailabilitySchedule));
        },
        () => {}
      )
    );

    const pubMediaQuery = query(
      collection(db, 'professional_media'),
      where('profileId', '==', targetId),
      where('publicationStatus', '==', 'published'),
      limit(20)
    );
    unsubs.push(
      onSnapshot(
        pubMediaQuery,
        (snap) => {
          setPublishedMedia(snap.docs.map((d) => d.data() as ProfessionalMedia));
        },
        () => {}
      )
    );

    if (canReadUnpublishedTarget && firebaseUser) {
      const uid = firebaseUser.uid;
      const targetSrvQuery = isAdmin
        ? query(collection(db, 'professional_services'), where('profileId', '==', targetId), limit(50))
        : query(
            collection(db, 'professional_services'),
            where('profileId', '==', targetId),
            where('ownerId', '==', uid),
            limit(50)
          );
      unsubs.push(
        onSnapshot(
          targetSrvQuery,
          (snap) => {
            setTargetServices(snap.docs.map((d) => d.data() as ProfessionalService));
          },
          () => {}
        )
      );

      const targetSchedQuery = isAdmin
        ? query(collection(db, 'availability_schedules'), where('profileId', '==', targetId), limit(14))
        : query(
            collection(db, 'availability_schedules'),
            where('profileId', '==', targetId),
            where('ownerId', '==', uid),
            limit(14)
          );
      unsubs.push(
        onSnapshot(
          targetSchedQuery,
          (snap) => {
            setTargetSchedules(snap.docs.map((d) => d.data() as AvailabilitySchedule));
          },
          () => {}
        )
      );

      const targetMediaQuery = isAdmin
        ? query(collection(db, 'professional_media'), where('profileId', '==', targetId), limit(20))
        : query(
            collection(db, 'professional_media'),
            where('profileId', '==', targetId),
            where('ownerId', '==', uid),
            limit(20)
          );
      unsubs.push(
        onSnapshot(
          targetMediaQuery,
          (snap) => {
            setTargetMedia(snap.docs.map((d) => d.data() as ProfessionalMedia));
          },
          () => {}
        )
      );
    } else {
      setTargetServices([]);
      setTargetSchedules([]);
      setTargetMedia([]);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [selectedProfileId, editingProfileId, firebaseUser, isAdmin, allKnownProfiles]);

  // 3. Authenticated Owner Listeners (User Doc, My Profiles, My Services, My Schedules, My Media, My Consultations)
  useEffect(() => {
    if (!isAuthReady || !firebaseUser) {
      setMyProfiles([]);
      setMyServices([]);
      setMySchedules([]);
      setMyMedia([]);
      setMyConsultationsByProfileId({});
      return;
    }

    const uid = firebaseUser.uid;
    const unsubUserDoc = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setMozUser(snap.data() as MozUser);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`)
    );

    const myProfQ = query(
      collection(db, 'professional_profiles'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const unsubMyProf = onSnapshot(
      myProfQ,
      (snap) => {
        setMyProfiles(snap.docs.map((d) => d.data() as ProfessionalProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'professional_profiles')
    );

    const mySrvQ = query(
      collection(db, 'professional_services'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubMySrv = onSnapshot(
      mySrvQ,
      (snap) => {
        setMyServices(snap.docs.map((d) => d.data() as ProfessionalService));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'professional_services')
    );

    const mySchedQ = query(
      collection(db, 'availability_schedules'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubMySched = onSnapshot(
      mySchedQ,
      (snap) => {
        setMySchedules(snap.docs.map((d) => d.data() as AvailabilitySchedule));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'availability_schedules')
    );

    const myMediaQ = query(
      collection(db, 'professional_media'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubMyMedia = onSnapshot(
      myMediaQ,
      (snap) => {
        setMyMedia(snap.docs.map((d) => d.data() as ProfessionalMedia));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'professional_media')
    );

    const myCompQ = query(
      collection(db, 'companies'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const unsubMyComp = onSnapshot(
      myCompQ,
      (snap) => {
        setMyCompanies(snap.docs.map((d) => d.data() as CompanyProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'companies')
    );

    // Phase 2: Listen to the authenticated user's ReferralAttribution record in Firestore
    const unsubAttribution = onSnapshot(
      doc(db, 'referral_attributions', uid),
      async (snap) => {
        if (snap.exists()) {
          const attr = snap.data() as ReferralAttribution;
          setUserAttribution(attr);
          if (attr.referralLinkId) {
            try {
              const resolvedLink = await resolveReferralLinkByIdOrCode({
                referralLinkId: attr.referralLinkId,
              });
              if (resolvedLink) {
                setActiveReferralLink((prev) => prev || resolvedLink);
              }
            } catch {
              // Ignore resolution error
            }
          }
        } else {
          setUserAttribution(null);
        }
      },
      () => {}
    );

    // Listen to the authenticated user's own general ReferralLink
    const unsubOwnLink = onSnapshot(
      doc(db, 'referral_links', `rlink_${uid}_general`),
      (snap) => {
        if (snap.exists()) {
          setOwnReferralLink(snap.data() as ReferralLink);
        } else {
          setOwnReferralLink(null);
        }
      },
      () => {}
    );

    // Phase 4: Listen to the authenticated user's consultation receipts in /user_consultations
    const myConsQ = query(
      collection(db, 'user_consultations'),
      where('userId', '==', uid),
      limit(50)
    );
    const unsubMyCons = onSnapshot(
      myConsQ,
      (snap) => {
        const map: Record<string, UserConsultation> = {};
        snap.docs.forEach((d) => {
          const rec = d.data() as UserConsultation;
          if (rec && rec.targetProfileId) {
            map[rec.targetProfileId] = rec;
          }
        });
        setMyConsultationsByProfileId(map);
      },
      () => setMyConsultationsByProfileId({})
    );

    const myPlacesQ = query(
      collection(db, 'public_places'),
      where('contributorId', '==', uid),
      limit(30)
    );
    const unsubMyPlaces = onSnapshot(
      myPlacesQ,
      (snap) => {
        setMyPublicPlaces(snap.docs.map((d) => d.data() as PublicPlace));
      },
      () => setMyPublicPlaces([])
    );

    return () => {
      unsubUserDoc();
      unsubMyProf();
      unsubMySrv();
      unsubMySched();
      unsubMyMedia();
      unsubMyComp();
      unsubAttribution();
      unsubOwnLink();
      unsubMyCons();
      unsubMyPlaces();
    };
  }, [isAuthReady, firebaseUser]);

  // Phase 2: Persist pending referral attribution in Firestore when an authenticated visitor has a valid referral link
  useEffect(() => {
    if (!isAuthReady || !firebaseUser || !activeReferralLink) return;
    if (activeReferralLink.referrerUserId === firebaseUser.uid) return;
    if (userAttribution) return;

    let cancelled = false;
    recordReferralAttribution({
      referredUserId: firebaseUser.uid,
      referredUserName: mozUser?.displayName || firebaseUser.displayName || 'Utente MozFácil',
      referralLinkId: activeReferralLink.id,
      uplinePhoneE164: activeReferralLink.referrerPhoneE164 || '',
      initialState: 'pending_attribution',
    }).catch((err) => {
      if (!cancelled) {
        console.warn('Aviso ao guardar atribuição pendente:', err);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [isAuthReady, firebaseUser, activeReferralLink, userAttribution, mozUser?.displayName]);

  // Phase 2: Ensure registered users with a verified phone have their own general ReferralLink synced
  useEffect(() => {
    if (!isAuthReady || !firebaseUser || !mozUser?.termsAccepted) return;
    const rawPhone = mozUser.whatsapp || mozUser.phone;
    if (!rawPhone) return;
    if (ownReferralLink && ownReferralLink.referrerPhoneE164) return;

    const syncKey = `${firebaseUser.uid}:${rawPhone}`;
    if (syncedOwnReferralKeyRef.current === syncKey) return;
    syncedOwnReferralKeyRef.current = syncKey;

    createOrGetReferralLink({
      referrerUserId: firebaseUser.uid,
      referrerDisplayName: mozUser.displayName || firebaseUser.displayName || 'Membro MozFácil',
      referrerPhone: rawPhone,
    })
      .then((link) => setOwnReferralLink(link))
      .catch(() => {
        syncedOwnReferralKeyRef.current = '';
      });
  }, [isAuthReady, firebaseUser, mozUser, ownReferralLink]);

  // Phase 4: Derived consultation receipt for the currently selected profile
  const selectedProfileConsultationReceipt = useMemo(() => {
    if (!selectedProfileId) return null;
    return myConsultationsByProfileId[selectedProfileId] || null;
  }, [myConsultationsByProfileId, selectedProfileId]);

  const hasConsultedSelectedProfile = Boolean(selectedProfileConsultationReceipt);

  // Phase 4: Load aggregate non-PII recommendation counters for owner's profiles only when viewing My Profiles
  useEffect(() => {
    if (!firebaseUser || myProfiles.length === 0 || activeView !== 'my_profiles') {
      return;
    }

    let cancelled = false;
    const loadOwnerMetrics = async () => {
      const results: Record<string, ReturnType<typeof computeProfessionalRecommendationMetrics>> = {};
      await Promise.all(
        myProfiles.slice(0, 10).map(async (prof) => {
          try {
            const metricSnap = await getDoc(doc(db, 'referral_public_metrics', `prof_${prof.id}`));
            const count = metricSnap.exists()
              ? Number(metricSnap.data()?.recommendationsCount || 0)
              : 0;
            const base = computeProfessionalRecommendationMetrics([], prof.id);
            results[prof.id] = {
              ...base,
              registeredReferralsCount: count,
            };
          } catch {
            // Non-blocking fallback
          }
        })
      );
      if (!cancelled) {
        setMyProfilesRecommendationMetrics(results);
      }
    };
    void loadOwnerMetrics();

    return () => {
      cancelled = true;
    };
  }, [firebaseUser, myProfiles, activeView]);

  const loadAdminConsoleData = useCallback(async () => {
    if (!isAuthReady || !firebaseUser || !isAdmin) return;
    try {
      const [profSnap, catSnap, compSnap, compCatSnap, logsSnap, placesSnap] = await Promise.all([
        getDocs(query(collection(db, 'professional_profiles'), limit(40))),
        getDocs(query(collection(db, 'professional_categories'), limit(80))),
        getDocs(query(collection(db, 'companies'), limit(40))),
        getDocs(query(collection(db, 'company_categories'), limit(80))),
        getDocs(query(collection(db, 'audit_logs'), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'public_places'), limit(40))),
      ]);

      setAdminAllProfiles(profSnap.docs.map((d) => d.data() as ProfessionalProfile));
      setAdminCategories(catSnap.docs.map((d) => d.data() as ProfessionalCategory));
      setAdminAllCompanies(compSnap.docs.map((d) => d.data() as CompanyProfile));
      setAdminCompanyCategories(compCatSnap.docs.map((d) => d.data() as CompanyCategory));
      setAuditLogs(logsSnap.docs.map((d) => d.data() as AuditLog));
      setAdminPublicPlaces(placesSnap.docs.map((d) => d.data() as PublicPlace));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
    }
  }, [isAuthReady, firebaseUser, isAdmin]);

  // 4. Administrator Bounded Fetches (Loaded on-demand only when Admin view is active)
  useEffect(() => {
    if (!isAuthReady || !firebaseUser || !isAdmin) {
      setAdminAllProfiles([]);
      setAdminAllCompanies([]);
      setAdminCategories([]);
      setAdminCompanyCategories([]);
      setAuditLogs([]);
      setAdminPublicPlaces([]);
      return;
    }
    if (activeView !== 'admin') return;
    void loadAdminConsoleData();
  }, [isAuthReady, firebaseUser, isAdmin, activeView, loadAdminConsoleData]);

  // Map services by profileId for fast search and card display
  const servicesByProfileId = useMemo(() => {
    const map: Record<string, ProfessionalService[]> = {};
    const combined = [...publishedServices];
    myServices.forEach((ms) => {
      if (!combined.some((s) => s.id === ms.id)) combined.push(ms);
    });
    targetServices.forEach((ts) => {
      if (!combined.some((s) => s.id === ts.id)) combined.push(ts);
    });
    combined.forEach((srv) => {
      if (!map[srv.profileId]) map[srv.profileId] = [];
      map[srv.profileId].push(srv);
    });
    return map;
  }, [publishedServices, myServices, targetServices]);

  const schedulesByProfileId = useMemo(() => {
    const map: Record<string, AvailabilitySchedule[]> = {};
    const combined = [...publishedSchedules];
    mySchedules.forEach((ms) => {
      if (!combined.some((s) => s.id === ms.id)) combined.push(ms);
    });
    targetSchedules.forEach((ts) => {
      if (!combined.some((s) => s.id === ts.id)) combined.push(ts);
    });
    combined.forEach((sch) => {
      if (!map[sch.profileId]) map[sch.profileId] = [];
      map[sch.profileId].push(sch);
    });
    return map;
  }, [publishedSchedules, mySchedules, targetSchedules]);

  const mediaByProfileId = useMemo(() => {
    const map: Record<string, ProfessionalMedia[]> = {};
    const combined = [...publishedMedia];
    myMedia.forEach((mm) => {
      if (!combined.some((m) => m.id === mm.id)) combined.push(mm);
    });
    targetMedia.forEach((tm) => {
      if (!combined.some((m) => m.id === tm.id)) combined.push(tm);
    });
    combined.forEach((med) => {
      if (!map[med.profileId]) map[med.profileId] = [];
      map[med.profileId].push(med);
    });
    return map;
  }, [publishedMedia, myMedia, targetMedia]);

  // Public Catalogue Categories (Approved Only for Public Filter)
  const approvedPublicProfessions = useMemo(() => {
    return publicCategories
      .filter((c) => c.categoryType === 'profession' && c.reviewStatus === 'approved')
      .sort((a, b) => a.originalName.localeCompare(b.originalName, 'pt'));
  }, [publicCategories]);

  const approvedPublicSpecialties = useMemo(() => {
    return publicCategories
      .filter((c) => c.categoryType === 'specialty' && c.reviewStatus === 'approved')
      .sort((a, b) => a.originalName.localeCompare(b.originalName, 'pt'));
  }, [publicCategories]);

  // Combined Search & Multi-Filter Engine on Published Profiles
  const filteredPublishedProfiles = useMemo(() => {
    const qNorm = normalizeCategoryName(filters.query);

    const matched = publishedProfiles.filter((prof) => {
      if (prof.publicationStatus !== 'published') return false;

      if (filters.profileType !== 'all' && prof.profileType !== filters.profileType) {
        return false;
      }
      if (filters.categoryId && prof.primaryCategoryId !== filters.categoryId) {
        return false;
      }
      if (filters.specialtyId && !prof.specialtyIds.includes(filters.specialtyId)) {
        return false;
      }
      if (
        !matchesHierarchicalLocation({
          itemProvince: prof.province,
          itemDistrict: prof.district,
          itemNeighborhood: prof.neighborhood,
          itemStreetTexts: [prof.streetOrReference, prof.nearestStop, prof.locality],
          province: filters.province,
          district: filters.district,
          neighborhood: filters.neighborhood,
          streetOrAvenue: filters.streetOrAvenue,
        })
      ) {
        return false;
      }
      if (
        filters.coverageAreaType !== 'all' &&
        prof.coverageAreaType !== filters.coverageAreaType
      ) {
        return false;
      }
      if (filters.deliveryMode !== 'all') {
        if (
          filters.deliveryMode === 'customer_location' &&
          prof.deliveryMode !== 'customer_location' &&
          prof.deliveryMode !== 'both'
        ) {
          return false;
        } else if (
          filters.deliveryMode === 'professional_location' &&
          prof.deliveryMode !== 'professional_location' &&
          prof.deliveryMode !== 'both'
        ) {
          return false;
        } else if (
          filters.deliveryMode !== 'customer_location' &&
          filters.deliveryMode !== 'professional_location' &&
          prof.deliveryMode !== filters.deliveryMode
        ) {
          return false;
        }
      }
      if (
        filters.availabilityStatus !== 'all' &&
        prof.availabilityStatus !== filters.availabilityStatus
      ) {
        return false;
      }

      if (qNorm) {
        const profServices = servicesByProfileId[prof.id] || [];
        const srvText = profServices
          .map((s) => `${s.serviceName} ${s.description} ${s.conditions}`)
          .join(' ');
        const searchable = normalizeCategoryName(
          [
            prof.displayName,
            prof.responsibleName,
            prof.primaryCategoryName,
            prof.specialtyNames.join(' '),
            prof.description,
            prof.province,
            prof.district,
            prof.locality,
            prof.neighborhood,
            prof.streetOrReference,
            prof.nearestStop,
            prof.coverageLocations,
            srvText,
          ].join(' ')
        );
        if (!searchable.includes(qNorm)) return false;
      }

      return true;
    });

    if (filters.nearMeOnly && dirUserCoords) {
      return matched.slice().sort((a, b) => {
        const dA =
          computeNearbyDistanceKm(dirUserCoords, a.latitude, a.longitude) ?? 999999;
        const dB =
          computeNearbyDistanceKm(dirUserCoords, b.latitude, b.longitude) ?? 999999;
        return dA - dB;
      });
    }

    return matched;
  }, [publishedProfiles, filters, servicesByProfileId, dirUserCoords]);

  // Real-time counts for My Profiles dashboard
  const myProfileCounts = useMemo(() => {
    return {
      all: myProfiles.length,
      published: myProfiles.filter((p) => p.publicationStatus === 'published').length,
      pending_review: myProfiles.filter((p) => p.publicationStatus === 'pending_review').length,
      draft: myProfiles.filter((p) => p.publicationStatus === 'draft').length,
      rejected: myProfiles.filter((p) => p.publicationStatus === 'rejected').length,
      suspended: myProfiles.filter((p) => p.publicationStatus === 'suspended').length,
    };
  }, [myProfiles]);

  const filteredMyProfiles = useMemo(() => {
    if (myProfilesFilter === 'all') return myProfiles;
    return myProfiles.filter((p) => p.publicationStatus === myProfilesFilter);
  }, [myProfiles, myProfilesFilter]);

  const handleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          setAuthError(formatFirebaseAuthError(redirErr));
          return;
        }
      }
      setAuthError(formatFirebaseAuthError(err));
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setMozUser(null);
    setMyProfiles([]);
    setAdminAllProfiles([]);
    setAdminCategories([]);
    setAuditLogs([]);
    navigateTo('directory', { editingProfileId: null, replace: true });
  };

  const handleToggleDirectoryNearMe = () => {
    if (filters.nearMeOnly) {
      setFilters((prev) => ({ ...prev, nearMeOnly: false }));
      return;
    }
    if (dirUserCoords) {
      setFilters((prev) => ({ ...prev, nearMeOnly: true }));
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFilters((prev) => ({ ...prev, nearMeOnly: true }));
      return;
    }
    setIsLocatingDirGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDirUserCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setFilters((prev) => ({ ...prev, nearMeOnly: true }));
        setIsLocatingDirGps(false);
      },
      () => {
        setIsLocatingDirGps(false);
        setFilters((prev) => ({ ...prev, nearMeOnly: true }));
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const handleOpenProfileByMfCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const cleanCode = normalizeMfQueryCode(rawCode);
    if (!cleanCode) {
      return { ok: false, message: 'Introduza um código MF válido (ex.: MF-12).' };
    }
    const candidates = allKnownProfiles.filter(
      (p) => p.publicationStatus === 'published' || p.ownerId === firebaseUser?.uid
    );
    const matched = candidates.find(
      (p) =>
        normalizeMfQueryCode(p.id) === cleanCode ||
        normalizeMfQueryCode((p as { mfCode?: string }).mfCode || '') === cleanCode
    );
    if (!matched) {
      return {
        ok: false,
        message: `Nenhum perfil profissional publicado encontrado para ${cleanCode}.`,
      };
    }
    handleOpenPublicProfile(matched);
    return { ok: true };
  };

  const handleResetFilters = () => {
    setFilters({
      query: '',
      mfCode: '',
      nearMeOnly: false,
      profileType: 'all',
      categoryId: '',
      specialtyId: '',
      province: '',
      district: '',
      neighborhood: '',
      streetOrAvenue: '',
      coverageAreaType: 'all',
      deliveryMode: 'all',
      availabilityStatus: 'all',
    });
  };

  const [pendingIntendedAction, setPendingIntendedAction] = useState<{
    action: 'save_favorite' | 'unlock_contact' | 'create_professional' | 'create_company';
    profileId?: string | null;
    companyId?: string | null;
    returnView: AppView;
    contextualMessage: string;
  } | null>(null);
  const [contextualGatePrompt, setContextualGatePrompt] =
    useState<ContextualActionGateResult | null>(null);

  const userProfileCompleteness = useMemo(
    () => evaluateUserProfileCompleteness(mozUser, firebaseUser),
    [mozUser, firebaseUser]
  );

  const handleToggleFavorite = useCallback(
    (profId: string) => {
      const gate = evaluateContextualActionGate({
        action: 'save_favorite',
        isAuthenticated: Boolean(firebaseUser),
        isPhoneVerified: userProfileCompleteness.phoneVerified,
        isTermsAccepted: Boolean(mozUser?.termsAccepted),
        fullNameCompleted: userProfileCompleteness.fullNameCompleted,
        locationCompleted: userProfileCompleteness.provinceCompleted,
        isAdmin,
      });

      if (!gate.allowed) {
        setPendingIntendedAction({
          action: 'save_favorite',
          profileId: profId,
          returnView: activeView,
          contextualMessage: gate.contextualMessage,
        });
        setContextualGatePrompt(gate);
        return;
      }

      setFavoriteProfileIds((prev) =>
        prev.includes(profId) ? prev.filter((id) => id !== profId) : [profId, ...prev]
      );
    },
    [firebaseUser, userProfileCompleteness, mozUser?.termsAccepted, isAdmin, activeView]
  );

  const handleStartCreateProfessional = useCallback(
    (editingId: string | null = null) => {
      const gate = evaluateContextualActionGate({
        action: 'create_professional',
        isAuthenticated: Boolean(firebaseUser),
        isPhoneVerified: userProfileCompleteness.phoneVerified,
        isTermsAccepted: Boolean(mozUser?.termsAccepted),
        fullNameCompleted: userProfileCompleteness.fullNameCompleted,
        locationCompleted: userProfileCompleteness.provinceCompleted,
        isAdmin,
      });

      if (!gate.allowed) {
        setPendingIntendedAction({
          action: 'create_professional',
          profileId: editingId,
          returnView: 'register_edit',
          contextualMessage: gate.contextualMessage,
        });
        setContextualGatePrompt(gate);
        return;
      }

      navigateTo('register_edit', { editingProfileId: editingId });
    },
    [firebaseUser, userProfileCompleteness, mozUser?.termsAccepted, isAdmin, navigateTo]
  );

  const handleStartCreateCompany = useCallback(
    (editingId: string | null = null) => {
      const gate = evaluateContextualActionGate({
        action: 'create_company',
        isAuthenticated: Boolean(firebaseUser),
        isPhoneVerified: userProfileCompleteness.phoneVerified,
        isTermsAccepted: Boolean(mozUser?.termsAccepted),
        fullNameCompleted: userProfileCompleteness.fullNameCompleted,
        locationCompleted: userProfileCompleteness.provinceCompleted,
        isAdmin,
      });

      if (!gate.allowed) {
        setPendingIntendedAction({
          action: 'create_company',
          companyId: editingId,
          returnView: 'company_registration',
          contextualMessage: gate.contextualMessage,
        });
        setContextualGatePrompt(gate);
        return;
      }

      navigateTo('company_registration', { editingCompanyId: editingId });
    },
    [firebaseUser, userProfileCompleteness, mozUser?.termsAccepted, isAdmin, navigateTo]
  );

  // Phase 4: Open Public Profile without automatic credit debit
  const handleOpenPublicProfile = useCallback(
    (prof: ProfessionalProfile) => {
      setConsultationNotice(null);
      setRecentProfileIds((prev) =>
        [prof.id, ...prev.filter((id) => id !== prof.id)].slice(0, 10)
      );
      navigateTo('detail', { profileId: prof.id });
    },
    [navigateTo]
  );

  // Direct Consultation & Contact Unlock Handler
  const handleConsultProfile = async (prof: ProfessionalProfile) => {
    if (isConsulting) return;
    setConsultationNotice(null);
    setRecentProfileIds((prev) => [prof.id, ...prev.filter((id) => id !== prof.id)].slice(0, 10));

    if (!firebaseUser) {
      const gate = evaluateContextualActionGate({
        action: 'unlock_contact',
        isAuthenticated: false,
        isPhoneVerified: false,
        isTermsAccepted: false,
        fullNameCompleted: false,
        locationCompleted: false,
        isAdmin: false,
      });
      setPendingIntendedAction({
        action: 'unlock_contact',
        profileId: prof.id,
        returnView: 'detail',
        contextualMessage: gate.contextualMessage,
      });
      setContextualGatePrompt(gate);
      navigateTo('detail', { profileId: prof.id });
      setConsultationNotice(
        'Para continuar com esta operação, entra ou cria uma conta. O contacto deste profissional é desbloqueado apenas após a confirmação da consulta por 1 crédito (1 MT).'
      );
      return;
    }

    if (prof.ownerId === firebaseUser.uid || isAdmin) {
      navigateTo('detail', { profileId: prof.id });
      return;
    }

    setIsConsulting(true);
    try {
      const res = await performDirectConsultationDebit({
        userId: firebaseUser.uid,
        userName: mozUser?.displayName || firebaseUser.displayName || 'Utente MozFácil',
        targetProfileId: prof.id,
        targetProfileName: prof.displayName,
      });

      navigateTo('detail', { profileId: prof.id });

      if (res.alreadyConsulted) {
        setConsultationNotice(
          `Contacto de "${prof.displayName}" já desbloqueado anteriormente para a sua conta (sem débito adicional). Saldo: ${formatUserCreditBalance(res.remainingCredits)}.`
        );
      } else {
        setConsultationNotice(
          `Contacto de "${prof.displayName}" desbloqueado com sucesso: débito de ${getConsultationCreditCostFormatted()}. Saldo restante: ${formatUserCreditBalance(res.remainingCredits)}.`
        );
      }
    } catch (err) {
      const msg = toUserFriendlyError(
        err,
        `Não foi possível concluir o débito de ${getConsultationCreditCostFormatted()} para esta consulta.`
      );
      setConsultationNotice(msg);
      if (msg.includes('Termos e Condições') || msg.includes('Cadastro do Utente')) {
        setPendingIntendedAction({
          action: 'unlock_contact',
          profileId: prof.id,
          returnView: 'detail',
          contextualMessage: 'Para continuar com esta operação, entra ou cria uma conta.',
        });
        navigateTo('utente_registration');
      }
    } finally {
      setIsConsulting(false);
    }
  };

  const selectedProfile = useMemo(
    () => allKnownProfiles.find((p) => p.id === selectedProfileId) || null,
    [allKnownProfiles, selectedProfileId]
  );

  const editingProfile = useMemo(
    () => allKnownProfiles.find((p) => p.id === editingProfileId) || null,
    [allKnownProfiles, editingProfileId]
  );

  const selectedModule = useMemo(
    () => getModuleById(selectedModuleId) || MOZFACIL_MODULES[0],
    [selectedModuleId]
  );

  const provinces = useMemo(() => getProvinces(), []);
  const filterDistricts = useMemo(
    () => (filters.province ? getDistrictsByProvince(filters.province) : []),
    [filters.province]
  );
  const filterNeighborhoods = useMemo(
    () =>
      filters.province && filters.district
        ? getNeighborhoodsByDistrict(filters.province, filters.district)
        : [],
    [filters.province, filters.district]
  );

  const isExploreDarkTheme =
    activeView === 'home' ||
    activeView === 'explore' ||
    activeView === 'module_info' ||
    activeView === 'meeting';

  const favoriteProfiles = useMemo(
    () => allKnownProfiles.filter((p) => favoriteProfileIds.includes(p.id)),
    [allKnownProfiles, favoriteProfileIds]
  );

  const recentProfiles = useMemo(
    () =>
      recentProfileIds
        .map((id) => allKnownProfiles.find((p) => p.id === id))
        .filter((p): p is ProfessionalProfile => Boolean(p)),
    [allKnownProfiles, recentProfileIds]
  );

  const isSelfContainedScrollView =
    activeView === 'directory' ||
    activeView === 'companies_directory' ||
    activeView === 'register_edit' ||
    activeView === 'company_registration' ||
    activeView === 'detail' ||
    activeView === 'company_detail' ||
    activeView === 'utente_registration' ||
    activeView === 'meeting';

  const currentFloatingRoomPreset = useMemo<Omit<InteractiveRoomConfig, 'roomId'> | null>(() => {
    if (activeView === 'detail' && selectedProfile) {
      const profileItems: InteractiveRoomMediaItem[] = (
        mediaByProfileId[selectedProfile.id] || []
      )
        .filter((m) => Boolean(m.storageRef))
        .map((m) => ({
          id: m.id,
          type: String(m.fileType).toLowerCase().includes('video') ? 'video' : 'photo',
          title: m.caption || selectedProfile.displayName,
          url: m.storageRef,
        }));
      return {
        moduleKey: 'detail',
        moduleLabel: 'Profissionais e Serviços',
        roomTitle: selectedProfile.displayName,
        hostName: selectedProfile.displayName,
        hostAvatarUrl: selectedProfile.photoUrl,
        accentTheme: 'mozfacil',
        initialItems:
          profileItems.length > 0
            ? profileItems
            : selectedProfile.photoUrl
              ? [
                  {
                    id: `prof_${selectedProfile.id}`,
                    type: 'photo',
                    title: selectedProfile.displayName,
                    url: selectedProfile.photoUrl,
                  },
                ]
              : [],
      };
    }

    if (activeView === 'company_detail' && selectedCompany) {
      const compItems: InteractiveRoomMediaItem[] = selectedCompanyMedia
        .filter((m) => Boolean(m.storageRef))
        .map((m) => ({
          id: m.id,
          type:
            m.mediaType === 'video' || String(m.fileType).toLowerCase().includes('video')
              ? 'video'
              : 'photo',
          title: m.caption || selectedCompany.tradeName || selectedCompany.displayName,
          url: m.storageRef,
        }));
      const companyTitle =
        selectedCompany.tradeName || selectedCompany.displayName || selectedCompany.officialName;
      const fallbackUrl = selectedCompany.photoUrl || selectedCompany.logoUrl;
      return {
        moduleKey: 'company_detail',
        moduleLabel: 'Empresas e Instituições',
        roomTitle: companyTitle,
        hostName: companyTitle,
        hostAvatarUrl: selectedCompany.logoUrl || selectedCompany.photoUrl,
        accentTheme: 'mozfacil',
        initialItems:
          compItems.length > 0
            ? compItems
            : fallbackUrl
              ? [
                  {
                    id: `comp_${selectedCompany.id}`,
                    type: 'photo',
                    title: companyTitle,
                    url: fallbackUrl,
                  },
                ]
              : [],
      };
    }

    if (
      activeView === 'explore' ||
      activeView === 'module_info'
    ) {
      return buildRoomPresetForModuleKey(selectedModule.id, selectedModule.title);
    }

    if (
      activeView === 'moz_moda' ||
      activeView === 'onde_dormir' ||
      activeView === 'rent_a_car' ||
      activeView === 'heartlink' ||
      activeView === 'txopela_moto_taxi' ||
      activeView === 'imoveis' ||
      activeView === 'companies_directory' ||
      activeView === 'directory'
    ) {
      return buildRoomPresetForModuleKey(activeView);
    }

    return null;
  }, [
    activeView,
    selectedProfile,
    mediaByProfileId,
    selectedCompany,
    selectedCompanyMedia,
    selectedModule,
    buildRoomPresetForModuleKey,
  ]);

  return (
    <MozErrorBoundary>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:top-4 focus:left-4 px-4 py-2 bg-[#0D316E] text-white text-sm font-bold rounded-lg shadow-lg"
      >
        Saltar para o conteúdo principal
      </a>
      {/* Global live region for toast/alert announcements */}
      <div
        id="global-announcer"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      />
      <div
        className={`flex flex-col transition-colors h-[100dvh] max-h-[100dvh] overflow-hidden ${
          isExploreDarkTheme
            ? 'bg-gradient-to-b from-[#02102E] via-[#062054] to-[#031438]'
            : 'bg-[#F4F7FB]'
        }`}
      >
        {/* ================================================================= */}
        {/* TOP BRAND BAR MATCHING REFERENCE PRINT (MOZFÁCIL Conexões Rápidas) */}
        {/* ================================================================= */}
        {activeView !== 'meeting' && (
          <header className="sticky top-0 z-30 pt-1.5 sm:pt-2.5 px-2 sm:px-5 lg:px-8 shrink-0">
            <div className="max-w-md sm:max-w-3xl lg:max-w-6xl xl:max-w-7xl mx-auto">
            <div className="bg-gradient-to-b from-[#FFFFFF] via-[#F1F5F9] to-[#CBD5E1] rounded-2xl shadow-[0_4px_14px_rgba(0,0,0,0.25)] border border-white/90 px-3 sm:px-4 py-1.5 sm:py-2 flex items-center justify-between gap-2">
              {/* Left / Center: Official MozFácil Logo (MF.) + Vertical Divider + MOZFÁCIL Conexões Rápidas */}
              <button
                type="button"
                onClick={() => navigateTo('home', { moduleId: null })}
                className="flex items-center gap-2 sm:gap-2.5 focus:outline-none group text-left"
              >
                <img
                  src="/assets/aistudio/image_8b1dbfae.png"
                  alt="MozFácil"
                  className="w-13 h-9 sm:w-16 sm:h-11 object-contain shrink-0 group-hover:scale-105 transition-transform"
                />

                <div className="h-7 sm:h-8 w-[1.5px] bg-[#07214E]/45 shrink-0" aria-hidden="true" />

                <div className="flex flex-col items-center leading-none">
                  <div className="text-[20px] sm:text-[28px] font-black italic tracking-tight flex items-center">
                    <span className="text-[#07214E]">MOZ</span>
                    <span className="text-[#EA580C]">FÁCIL</span>
                  </div>
                  <span className="text-[11px] sm:text-xs font-extrabold italic text-[#07214E] -mt-0.5 tracking-tight">
                    Conexões Rápidas
                  </span>
                </div>
              </button>

              {/* Right: MF Code Badge + Orange Eye Counter + Divider + UserPlus Register Icon + Divider + Orange Menu Button */}
              <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
                {mozUser?.mfCode && (
                  <button
                    type="button"
                    onClick={() => navigateTo('minha_identidade_mf')}
                    className="px-2 py-1 rounded-lg bg-[#07214E] hover:bg-[#0D316E] text-white text-[10.5px] sm:text-xs font-black tracking-wide border border-[#EA580C]/70 transition-colors cursor-pointer shrink-0"
                    title="Abrir Minha Identidade MOZFÁCIL"
                  >
                    {mozUser.mfCode}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveSidebarModal('user_info')}
                  className="flex items-center gap-1 text-[#07214E] font-extrabold text-xs sm:text-sm tabular-nums hover:opacity-80 transition-opacity"
                  title="Serviços MozFácil e Créditos"
                >
                  <svg
                    viewBox="0 0 24 16"
                    className="w-5 h-4 sm:w-6 sm:h-4.5 shrink-0"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 1C6.5 1 2 5.2 0.5 8C2 10.8 6.5 15 12 15C17.5 15 22 10.8 23.5 8C22 5.2 17.5 1 12 1Z"
                      fill="#EA580C"
                    />
                    <circle cx="12" cy="8" r="3.8" fill="#FFFFFF" />
                    <circle cx="12" cy="8" r="1.8" fill="#EA580C" />
                  </svg>
                  <span>{mozUser ? mozUser.creditsBalance : 0}</span>
                </button>

                <div className="h-5 sm:h-6 w-[1.5px] bg-[#07214E]/40" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => setActiveSidebarModal('register_choice')}
                  className="p-1 sm:p-1.5 rounded-lg hover:bg-slate-200/70 text-[#EA580C] transition-colors flex items-center justify-center"
                  aria-label="Cadastre-se Agora no MozFácil"
                  title="Cadastre-se Agora no MozFácil"
                >
                  <svg
                    viewBox="0 0 28 24"
                    className="w-6 h-5 sm:w-7 sm:h-6"
                    aria-hidden="true"
                  >
                    <circle cx="10" cy="7" r="4.5" fill="#EA580C" />
                    <path
                      d="M2 20c0-4.2 3.6-7 8-7s8 2.8 8 7H2z"
                      fill="#EA580C"
                    />
                    <path
                      d="M22 8v6M19 11h6"
                      stroke="#EA580C"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => setShowTopMenu((prev) => !prev)}
                  className="p-1 sm:p-1.5 rounded-lg hover:bg-slate-200/70 text-[#EA580C] transition-colors"
                  aria-label="Abrir menu lateral"
                  aria-expanded={showTopMenu}
                >
                  <Menu className="w-6 h-6 stroke-[2.5]" />
                </button>
              </div>
            </div>
          </div>
        </header>
      )}

        {/* Network Offline Banner */}
        {!isOnline && (
          <div className="bg-amber-600 text-white px-4 py-2 text-xs font-bold flex items-center justify-center gap-2 mt-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Rede indisponível. A exibir dados em cache local até que a ligação seja restabelecida.
            </span>
          </div>
        )}

        {/* Auth Error Notice */}
        {authError && (
          <div className="max-w-3xl mx-auto px-4 pt-2 w-full">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <span className="font-semibold leading-relaxed">{authError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setAuthError(null);
                  }}
                  className="font-bold underline shrink-0"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Consultation / Operation Notice Banner */}
        {consultationNotice && (
          <div className="max-w-3xl mx-auto px-4 pt-2 w-full">
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-[#0D316E] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-[#E85B0D] shrink-0" />
                <span>{consultationNotice}</span>
              </div>
              <button
                type="button"
                onClick={() => setConsultationNotice(null)}
                className="underline text-slate-600 shrink-0"
              >
                Fechar
              </button>
            </div>
          </div>
        )}

        {/* Phase 2: Cross-Route Active Referral Attribution or Invalid Token Banner */}
        {(invalidReferralTokenError ||
          (activeReferralLink &&
            (!mozUser?.termsAccepted ||
              userAttribution?.lifecycleState === 'pending_attribution'))) &&
          activeView !== 'utente_registration' && (
            <div className="max-w-4xl mx-auto px-2 sm:px-4 pt-1.5 w-full shrink-0">
              {invalidReferralTokenError ? (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                    <span className="font-bold truncate">
                      Link de convite inválido ({rawInvalidReferralToken || 'Token'}): confirme o Indicador (Upline) no Cadastro.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('utente_registration')}
                    className="px-3 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white font-extrabold text-[11px] shrink-0"
                  >
                    Resolver no Cadastro
                  </button>
                </div>
              ) : activeReferralLink ? (
                <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserPlus className="w-4 h-4 text-[#EA580C] shrink-0" />
                    <span className="font-bold truncate">
                      Convite ativo de <strong>{activeReferralLink.referrerDisplayName}</strong>
                      {activeReferralLink.referrerPhoneE164
                        ? ` (${activeReferralLink.referrerPhoneE164})`
                        : ''}
                      {activeReferralLink.targetCompanyName
                        ? ` · Empresa recomendada: ${activeReferralLink.targetCompanyName}`
                        : activeReferralLink.targetProfessionalName
                          ? ` · Perfil recomendado: ${activeReferralLink.targetProfessionalName}`
                          : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('utente_registration')}
                    className="px-3 py-1 rounded-lg bg-[#EA580C] hover:bg-[#C2410C] text-white font-extrabold text-[11px] shrink-0"
                  >
                    Concluir Cadastro com Upline
                  </button>
                </div>
              ) : null}
            </div>
          )}

        {/* ================================================================= */}
        {/* MAIN CONTENT AREA                                                 */}
        {/* ================================================================= */}
        <main
          id="main-content"
          className={`flex-1 w-full mx-auto ${
            activeView === 'meeting'
              ? 'p-0 max-w-none h-full min-h-0 flex flex-col overflow-hidden'
              : activeView === 'home' || activeView === 'explore'
                ? 'max-w-7xl min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-5 lg:px-8 py-1.5 sm:py-3'
                : isSelfContainedScrollView
                  ? 'max-w-7xl min-h-0 flex flex-col overflow-hidden px-2 sm:px-5 lg:px-8 py-1.5 sm:py-2.5'
                  : 'max-w-7xl min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-5 lg:px-8 pt-2 pb-6 sm:py-4'
          }`}
        >
          {/* VIEW 0.1: HOME SCREEN ("Início" button in bottom bar matching reference print) */}
          {activeView === 'home' && (
            <MozfacilHomeScreen
              searchQuery={filters.query}
              onSearchQueryChange={(q) => setFilters((prev) => ({ ...prev, query: q }))}
              onSubmitSearch={(q) => {
                const trimmed = q.trim();
                if (trimmed) {
                  setRecentSearches((prev) =>
                    [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 8)
                  );
                }
                setFilters((prev) => ({ ...prev, query: trimmed }));
                navigateTo('directory', { moduleId: 'professionals_services' });
              }}
              isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
              onOpenCustomerLine={() => setActiveSidebarModal('customer_line')}
              onOpenDirectContact={() => setActiveSidebarModal('direct_contact')}
              onOpenUserInfo={() => setActiveSidebarModal('user_info')}
              onOpenRegisterChoice={() => setActiveSidebarModal('register_choice')}
              onOpenShareMozfacil={() => navigateTo('public_place_instructions')}
              onOpenExploreModules={() =>
                navigateTo('explore', { moduleId: 'professionals_services' })
              }
              onOpenProfessionalsDirectory={() =>
                navigateTo('directory', { moduleId: 'professionals_services' })
              }
            />
          )}

          {/* VIEW 0.1b: PUBLIC INSTITUTIONS INSTRUCTIONS SCREEN */}
          {activeView === 'public_place_instructions' && (
            <PublicPlaceInstructionsScreen
              publicPlaces={publicPlaces}
              currentUserId={firebaseUser?.uid}
              onContinueToForm={() => {
                setEditingPublicPlaceDraft(null);
                navigateTo('public_place_registration');
              }}
              onResumeDraft={(draft) => {
                setEditingPublicPlaceDraft(draft);
                navigateTo('public_place_registration');
              }}
              onBackHome={() => navigateTo('home', { moduleId: null })}
              onOpenShareModal={() => setActiveSidebarModal('share_mozfacil')}
            />
          )}

          {/* VIEW 0.1c: PUBLIC INSTITUTIONS REGISTRATION FORM */}
          {activeView === 'public_place_registration' && (
            <PublicPlaceRegistrationScreen
              existingPlaces={publicPlaces}
              initialDraft={editingPublicPlaceDraft}
              onBackToInstructions={() => navigateTo('public_place_instructions')}
              onPlaceSubmitted={(newPlace) => {
                if (newPlace.publicationStatus === 'published') {
                  setPublishedPublicPlaces((prev) =>
                    prev.some((p) => p.id === newPlace.id) ? prev : [newPlace, ...prev]
                  );
                } else {
                  setMyPublicPlaces((prev) =>
                    prev.some((p) => p.id === newPlace.id)
                      ? prev.map((p) => (p.id === newPlace.id ? newPlace : p))
                      : [newPlace, ...prev]
                  );
                }
              }}
            />
          )}

          {/* VIEW 0.2: EXPLORE SCREEN (ALL 12 ORIGINAL MODULES MATCHING PRINT) */}
          {activeView === 'explore' && (
            <ExploreModulesScreen
              initialModuleId={selectedModuleId}
              onActiveModuleChange={setSelectedModuleId}
              moduleExternalUrls={moduleExternalUrls}
              onSelectModule={handleSelectExploreModule}
              onOpenMeeting={() => navigateTo('meeting')}
              onBack={() => navigateTo('home', { moduleId: null })}
            />
          )}

          {/* VIEW 0.4: HEARTLINK MOÇAMBIQUE — MÓDULO NATIVO INTEGRADO (SLIDE 5) */}
          {activeView === 'heartlink' && (
            <div className="pt-1">
              <HeartLinkModule
                currentUserName={mozUser?.displayName || firebaseUser?.displayName || undefined}
                currentUserProvince={mozUser?.province || undefined}
                ownReferralCode={ownReferralLink?.code || undefined}
                currentUserMfCode={mozUser?.mfCode || ''}
                onBackToExplore={() => navigateTo('explore', { moduleId: 's2s_relationships' })}
              />
            </div>
          )}

          {/* VIEW 0.45: ONDE DORMIR MOÇAMBIQUE — MÓDULO NATIVO INTEGRADO (SLIDE 4) */}
          {activeView === 'onde_dormir' && (
            <div className="pt-1">
              <OndeDormirModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserPhone={mozUser?.whatsapp || mozUser?.phone || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
                isAdmin={isAdmin}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'real_estate_accommodation' })
                }
              />
            </div>
          )}

          {/* VIEW 0.48: RENT-A-CAR MOÇAMBIQUE — MÓDULO NATIVO INTEGRADO (SLIDE 6) */}
          {activeView === 'rent_a_car' && (
            <div className="pt-1">
              <RentACarModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserPhone={mozUser?.whatsapp || mozUser?.phone || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
                isAdmin={isAdmin}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'transport_vehicles' })
                }
              />
            </div>
          )}

          {/* VIEW 0.48b: TRANSPORTE DE MERCADORIAS — MÓDULO NATIVO INTEGRADO (SLIDE 10) */}
          {activeView === 'cargo_transport' && (
            <div className="pt-1">
              <TransporteMercadoriasModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserPhone={mozUser?.whatsapp || mozUser?.phone || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
                isAdmin={isAdmin}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'cargo_transport' })
                }
              />
            </div>
          )}

          {/* VIEW 0.49: MOZ MODA — MÓDULO NATIVO INTEGRADO (SLIDE 3) */}
          {activeView === 'moz_moda' && (
            <div className="pt-0.5">
              <MozModaModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'shopping_opportunities' })
                }
              />
            </div>
          )}

          {/* VIEW 0.495: TXOPELA & MOTO TÁXI — MÓDULO NATIVO INTEGRADO (SLIDE 6) */}
          {activeView === 'txopela_moto_taxi' && (
            <div className="pt-0.5">
              <TxopelaMotoTaxiModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserPhone={mozUser?.whatsapp || mozUser?.phone || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                currentUserSafetySharingAutoEnabled={Boolean(mozUser?.safetySharingAutoEnabled)}
                isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
                isAdmin={isAdmin}
                ownReferralLink={ownReferralLink}
                initialProviderId={txopelaInitialProviderId}
                familyTrackingToken={txopelaFamilyTrackingToken}
                onClearFamilyTrackingToken={() => {
                  setTxopelaFamilyTrackingToken(null);
                  if (typeof window !== 'undefined') {
                    const url = new URL(window.location.href);
                    if (url.searchParams.has('viagem_protegida')) {
                      url.searchParams.delete('viagem_protegida');
                      window.history.replaceState({}, '', url.toString());
                    }
                  }
                }}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onNavigateUtenteRegistration={() => navigateTo('utente_registration')}
                onOpenCreditTopUp={() => setActiveSidebarModal('user_info')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'tourism_travel' })
                }
              />
            </div>
          )}

          {/* VIEW 0.496: MOZFÁCIL IMÓVEIS — CASAS E TERRENOS (SLIDE 8) */}
          {activeView === 'imoveis' && (
            <div className="pt-0.5">
              <ImoveisModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserPhone={mozUser?.phone || ''}
                currentUserMfCode={mozUser?.mfCode || ''}
                isRegisteredUser={Boolean(mozUser && mozUser.termsAccepted)}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'imoveis_residencias' })
                }
              />
            </div>
          )}

          {/* VIEW 0.497: VIAGENS MOÇAMBIQUE — BILHETES INTERPROVINCIAIS (SLIDE 9) */}
          {activeView === 'viagens' && (
            <div className="pt-0.5">
              <ViagensMocambiqueModule
                currentUserId={firebaseUser?.uid || ''}
                currentUserName={
                  mozUser?.displayName || firebaseUser?.displayName || ''
                }
                currentUserEmail={mozUser?.email || firebaseUser?.email || ''}
                currentUserPhone={mozUser?.whatsapp || mozUser?.phone || ''}
                mozUser={mozUser}
                isAdmin={isAdmin}
                onRequireAuth={() => setActiveSidebarModal('register_choice')}
                onBackToExplore={() =>
                  navigateTo('explore', { moduleId: 'viagens_mocambique' })
                }
              />
            </div>
          )}

          {/* VIEW 0.5: INFORMATIVE DESTINATION FOR MODULES 3-12 */}
          {activeView === 'module_info' && (
            <div className="pt-2">
              <ModuleDestinationUnavailable
                module={selectedModule}
                externalUrl={resolveModuleExternalUrl(selectedModule.id, moduleExternalUrls)}
                isAdmin={isAdmin}
                onSaveExternalUrl={handleSaveModuleExternalUrl}
                onBackToExplore={() => navigateTo('explore', { moduleId: selectedModule.id })}
                onOpenProfessionalsModule={() =>
                  navigateTo('directory', { moduleId: 'professionals_services' })
                }
              />
            </div>
          )}

          {/* VIEW 1: PUBLIC DIRECTORY & REAL-TIME SEARCH / FILTERS (MODULE 1 — DYNAMIC MOBILE VIEWPORT) */}
          {activeView === 'directory' && (
            <div className="h-full flex-1 min-h-0 flex flex-col gap-2.5 max-w-4xl lg:max-w-6xl xl:max-w-7xl w-full mx-auto overflow-hidden">
              {/* Top Compact Header, Search & Quick Filter Control Bar (shrink-0) */}
              <div className="shrink-0 bg-gradient-to-r from-[#071F4A] via-[#0D316E] to-[#1E4B9B] rounded-2xl p-2.5 sm:p-4 text-white shadow-md border border-[#1E4B9B]/80 space-y-2 max-h-[55dvh] overflow-y-auto no-scrollbar">
                {/* Row 1: Title + Count + Quick Register CTA */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-[#F97316]/20 border border-[#F97316]/40 flex items-center justify-center shrink-0">
                      <Briefcase className="w-4 h-4 text-[#F97316]" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h1 className="text-sm sm:text-lg font-black tracking-tight text-white truncate">
                          Profissionais e Serviços
                        </h1>
                        <span className="px-2 py-0.5 rounded-full bg-white/15 text-orange-300 text-[10px] sm:text-xs font-extrabold tabular-nums shrink-0">
                          {filteredPublishedProfiles.length}
                        </span>
                      </div>
                      <p className="text-[11px] text-blue-200 truncate hidden sm:block">
                        Mecânicos, técnicos, prestadores de serviços e vendedores verificados em Moçambique
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {firebaseUser && mozUser ? (
                      <button
                        type="button"
                        onClick={() => navigateTo('utente_registration')}
                        className="h-8 px-2.5 rounded-xl bg-amber-50 text-[#0D316E] font-extrabold text-[11px] flex items-center gap-1 tabular-nums md:hidden"
                      >
                        <Coins className="w-3.5 h-3.5 text-[#E85B0D]" />
                        <span>{formatUserCreditBalance(mozUser.creditsBalance)}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveSidebarModal('user_info')}
                        className="h-8 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-blue-100 font-bold text-[11px] flex items-center gap-1 md:hidden"
                      >
                        <Coins className="w-3.5 h-3.5 text-[#F97316]" />
                        <span>Créditos</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleStartCreateProfessional(null)}
                      className="h-8 sm:h-9 px-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-[11px] sm:text-xs font-extrabold flex items-center gap-1 shadow-xs transition-transform active:scale-95 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Cadastrar</span>
                    </button>
                  </div>
                </div>

                {/* Row 2: Search Input + Compact Filter Drawer Toggle */}
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={filters.query}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, query: e.target.value }))
                      }
                      placeholder="Pesquisar profissão, nome ou bairro"
                      className="w-full h-9 sm:h-10 pl-9 pr-8 rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    />
                    {filters.query && (
                      <button
                        type="button"
                        onClick={() => setFilters((prev) => ({ ...prev, query: '' }))}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAdvancedFilters((prev) => !prev)}
                    className={`h-9 sm:h-10 px-3 rounded-xl font-extrabold text-xs flex items-center gap-1.5 transition-colors shrink-0 border ${
                      showAdvancedFilters ||
                      filters.district ||
                      filters.neighborhood ||
                      filters.specialtyId ||
                      filters.profileType !== 'all' ||
                      filters.coverageAreaType !== 'all'
                        ? 'bg-[#F97316] border-[#F97316] text-white'
                        : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                    }`}
                  >
                    <Filter className="w-3.5 h-3.5" />
                    <span>Filtros</span>
                  </button>
                </div>

                {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
                <StandardModuleSearchBar
                  variant="dark"
                  value={{
                    mfCode: filters.mfCode || '',
                    nearMeOnly: Boolean(filters.nearMeOnly),
                    province: filters.province,
                    district: filters.district,
                    neighborhood: filters.neighborhood,
                    streetOrAvenue: filters.streetOrAvenue || '',
                  }}
                  onChange={(next) =>
                    setFilters((prev) => ({
                      ...prev,
                      mfCode: next.mfCode,
                      nearMeOnly: next.nearMeOnly,
                      province: next.province,
                      district: next.district,
                      neighborhood: next.neighborhood,
                      streetOrAvenue: next.streetOrAvenue,
                    }))
                  }
                  onOpenByMfCode={handleOpenProfileByMfCode}
                  onToggleNearMe={handleToggleDirectoryNearMe}
                  nearMeActive={Boolean(filters.nearMeOnly)}
                  isLocatingNearMe={isLocatingDirGps}
                  nearMeResultCount={filteredPublishedProfiles.length}
                  currentUserId={firebaseUser?.uid || ''}
                  extraKnownBairros={Array.from(
                    new Set(publishedProfiles.map((p) => p.neighborhood).filter(Boolean))
                  )}
                  onResetAll={handleResetFilters}
                />

                {/* Row 3: Quick Profissão Selector & Quick Status Chips */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-1.5 sm:gap-2 items-center">
                  <div className="sm:col-span-5">
                    <select
                      value={filters.categoryId}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, categoryId: e.target.value }))
                      }
                      className="w-full h-8 sm:h-9 px-2.5 rounded-xl bg-white/95 text-slate-900 text-[11px] sm:text-xs font-bold focus:outline-none focus:ring-2 focus:ring-[#F97316]"
                    >
                      <option value="">Todas as Profissões ({approvedPublicProfessions.length})</option>
                      {approvedPublicProfessions.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.originalName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Quick Pills Strip */}
                  <div className="col-span-2 sm:col-span-7 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          availabilityStatus:
                            prev.availabilityStatus === 'available' ? 'all' : 'available',
                        }))
                      }
                      className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 transition-all whitespace-nowrap shrink-0 ${
                        filters.availabilityStatus === 'available'
                          ? 'bg-emerald-500 text-white shadow-xs'
                          : 'bg-white/10 text-blue-100 hover:bg-white/20'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Disponíveis (ON)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setFilters((prev) => ({
                          ...prev,
                          deliveryMode:
                            prev.deliveryMode === 'customer_location'
                              ? 'all'
                              : 'customer_location',
                        }))
                      }
                      className={`h-7 sm:h-8 px-2.5 rounded-lg text-[11px] font-extrabold transition-all whitespace-nowrap shrink-0 ${
                        filters.deliveryMode === 'customer_location'
                          ? 'bg-[#F97316] text-white shadow-xs'
                          : 'bg-white/10 text-blue-100 hover:bg-white/20'
                      }`}
                    >
                      <span>Ao Domicílio</span>
                    </button>

                    {(filters.query ||
                      filters.mfCode ||
                      filters.nearMeOnly ||
                      filters.profileType !== 'all' ||
                      filters.categoryId ||
                      filters.specialtyId ||
                      filters.province ||
                      filters.district ||
                      filters.neighborhood ||
                      filters.streetOrAvenue ||
                      filters.coverageAreaType !== 'all' ||
                      filters.deliveryMode !== 'all' ||
                      filters.availabilityStatus !== 'all') && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="h-7 sm:h-8 px-2.5 rounded-lg bg-red-500/20 border border-red-300/40 text-orange-200 hover:bg-red-500/30 text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Limpar</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Compact Multi-Filter Drawer */}
                {showAdvancedFilters && (
                  <div className="pt-2 border-t border-white/15 grid grid-cols-2 sm:grid-cols-5 gap-2 text-slate-900">
                    <select
                      value={filters.district}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          district: e.target.value,
                          neighborhood: '',
                        }))
                      }
                      disabled={!filters.province}
                      className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold disabled:opacity-60"
                    >
                      <option value="">
                        {filters.province ? 'Todos os Distritos' : 'Distrito (Província 1º)'}
                      </option>
                      {filterDistricts.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filters.neighborhood}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, neighborhood: e.target.value }))
                      }
                      disabled={!filters.district}
                      className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold disabled:opacity-60"
                    >
                      <option value="">
                        {filters.district ? 'Todos os Bairros' : 'Bairro (Distrito 1º)'}
                      </option>
                      {filterNeighborhoods.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filters.specialtyId}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, specialtyId: e.target.value }))
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
                    >
                      <option value="">Todas Especialidades</option>
                      {approvedPublicSpecialties.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.originalName}
                        </option>
                      ))}
                    </select>

                    <select
                      value={filters.profileType}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          profileType: e.target.value as ProfileType | 'all',
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
                    >
                      <option value="all">Todos os Prestadores</option>
                      <option value="independent">Independente</option>
                      <option value="service_provider">Prestador de Serviços</option>
                      <option value="street_vendor">Vendedor Ambulante</option>
                    </select>

                    <select
                      value={filters.coverageAreaType}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          coverageAreaType: e.target.value as CoverageAreaType | 'all',
                        }))
                      }
                      className="col-span-2 sm:col-span-1 w-full h-8 px-2.5 rounded-lg bg-white text-[11px] font-semibold"
                    >
                      <option value="all">Qualquer Cobertura</option>
                      <option value="neighborhood">Bairro</option>
                      <option value="district">Distrito</option>
                      <option value="province">Província</option>
                      <option value="selected_locations">Zonas Selecionadas</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Dynamic Self-Contained Results Viewport (flex-1 min-h-0 overflow-y-auto) */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-0.5 pb-20 sm:pb-24 space-y-3">
                {/* INTERFACE STATE 1: REQUEST FAILED */}
                {requestError && (
                  <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-center space-y-2">
                    <AlertTriangle className="w-6 h-6 text-red-600 mx-auto" />
                    <h3 className="text-xs font-extrabold text-red-900">
                      Falha ao carregar dados da base de dados
                    </h3>
                    <p className="text-[11px] text-red-700">{requestError}</p>
                    <button
                      type="button"
                      onClick={() => window.location.reload()}
                      className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold"
                    >
                      Tentar Novamente
                    </button>
                  </div>
                )}

                {/* INTERFACE STATE 2: LOADING */}
                {isLoadingData && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:gap-3.5">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div
                        key={n}
                        className="bg-white rounded-2xl p-3.5 border border-slate-200 animate-pulse space-y-2.5"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-full bg-slate-200" />
                          <div className="space-y-1.5 flex-1">
                            <div className="h-3.5 bg-slate-200 rounded w-3/4" />
                            <div className="h-3 bg-slate-200 rounded w-1/2" />
                          </div>
                        </div>
                        <div className="h-8 bg-slate-100 rounded-xl" />
                      </div>
                    ))}
                  </div>
                )}

                {/* OWNER'S OWN PROFILES & DRAFTS (Never disappears while waiting for documents) */}
                {myProfiles.length > 0 && (
                  <div className="bg-white rounded-2xl border border-blue-200 p-3 sm:p-3.5 shadow-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0D316E]">
                        Os Meus Perfis e Rascunhos ({myProfiles.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStartCreateProfessional(null)}
                        className="text-[11px] font-extrabold text-[#EA580C] hover:underline"
                      >
                        + Novo perfil
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {myProfiles.map((ownProf) => {
                        const statusBadge =
                          ownProf.publicationStatus === 'draft'
                            ? { label: 'Rascunho', cls: 'bg-amber-100 text-amber-800 border-amber-300' }
                            : ownProf.publicationStatus === 'pending_review'
                            ? { label: 'Em Revisão', cls: 'bg-blue-100 text-blue-800 border-blue-300' }
                            : ownProf.publicationStatus === 'published'
                            ? { label: 'Publicado', cls: 'bg-emerald-100 text-emerald-800 border-emerald-300' }
                            : ownProf.publicationStatus === 'rejected'
                            ? { label: 'Rejeitado', cls: 'bg-red-100 text-red-800 border-red-300' }
                            : { label: 'Suspenso', cls: 'bg-slate-200 text-slate-700 border-slate-300' };

                        return (
                          <div
                            key={ownProf.id}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold text-[#0D316E] truncate">
                                  {ownProf.displayName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${statusBadge.cls}`}
                                >
                                  {statusBadge.label}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                {ownProf.primaryCategoryName || 'Categoria em definição'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleOpenPublicProfile(ownProf)}
                                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[#0D316E] text-[11px] font-bold"
                              >
                                Ver
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  navigateTo('register_edit', { editingProfileId: ownProf.id })
                                }
                                className="px-2.5 py-1.5 rounded-lg bg-[#0D316E] hover:bg-[#092452] text-white text-[11px] font-extrabold"
                              >
                                {ownProf.publicationStatus === 'draft'
                                  ? 'Continuar rascunho'
                                  : 'Editar'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* INTERFACE STATE 3: RESULTS FOUND */}
                {!isLoadingData && filteredPublishedProfiles.length > 0 && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 lg:gap-3.5">
                      {filteredPublishedProfiles.slice(0, visibleCount).map((prof) => {
                        const profServices = servicesByProfileId[prof.id] || [];
                        const firstService = profServices[0];
                        const cardReceipt = myConsultationsByProfileId[prof.id] || null;
                        const cardContactAccess = evaluateProfessionalContactAccess({
                          viewerUserId: firebaseUser?.uid || null,
                          isRegisteredUtente: Boolean(mozUser && mozUser.termsAccepted),
                          isAdmin,
                          targetProfileId: prof.id,
                          targetProfileOwnerId: prof.ownerId,
                          consultationReceipt: cardReceipt
                            ? {
                                id: cardReceipt.id,
                                userId: cardReceipt.userId,
                                targetProfileId: cardReceipt.targetProfileId,
                                creditsDebited: cardReceipt.creditsDebited,
                                createdAtMs: cardReceipt.createdAt?.toMillis
                                  ? cardReceipt.createdAt.toMillis()
                                  : undefined,
                              }
                            : null,
                          policy: DEFAULT_CONTACT_ACCESS_POLICY,
                        });
                        const cleanWa = cardContactAccess.unlocked
                          ? (prof.whatsapp || prof.phone).replace(/\D/g, '')
                          : '';
                        const cleanTel = cardContactAccess.unlocked
                          ? prof.phone.replace(/[^\d+]/g, '')
                          : '';

                        return (
                          <article
                            key={prof.id}
                            className="bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md transition-shadow p-3.5 sm:p-4 flex flex-col justify-between gap-3"
                          >
                            {/* Card Top: Compact Avatar + Name + Category + Location + Status */}
                            <div className="flex items-start gap-3">
                              <button
                                type="button"
                                onClick={() => handleOpenPublicProfile(prof)}
                                className="w-12 h-12 sm:w-13 sm:h-13 rounded-full border-2 border-[#0D316E] bg-blue-50 flex items-center justify-center overflow-hidden shrink-0"
                              >
                                {prof.photoUrl ? (
                                  <img
                                    src={prof.photoUrl}
                                    alt={prof.displayName}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <Briefcase className="w-5 h-5 text-[#0D316E]" />
                                )}
                              </button>

                              <div className="flex-1 min-w-0 space-y-0.5">
                                <div className="flex items-center justify-between gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPublicProfile(prof)}
                                    className="text-left font-extrabold text-sm sm:text-base text-[#0D316E] hover:text-[#F97316] transition-colors truncate"
                                  >
                                    {prof.displayName}
                                  </button>

                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${
                                      prof.operationalState === 'on'
                                        ? 'bg-emerald-600 text-white'
                                        : prof.operationalState === 'off'
                                        ? 'bg-slate-500 text-white'
                                        : 'bg-red-600 text-white'
                                    }`}
                                  >
                                    {prof.operationalState.toUpperCase()}
                                  </span>
                                </div>

                                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1">
                                  <span className="font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded-md">
                                    {prof.primaryCategoryName}
                                  </span>
                                  <span>·</span>
                                  <span className="font-semibold text-slate-700">
                                    {prof.profileType === 'independent'
                                      ? 'Independente'
                                      : prof.profileType === 'service_provider'
                                      ? 'Prestador'
                                      : 'Ambulante'}
                                  </span>
                                  {prof.phoneVerified && (
                                    <span className="text-emerald-700 font-bold">· Verificado</span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between gap-2 text-[11px] pt-0.5">
                                  <div className="flex items-center gap-1 font-semibold text-[#0D316E] min-w-0">
                                    <MapPin className="w-3 h-3 text-[#F97316] shrink-0" />
                                    <span className="truncate">
                                      {prof.neighborhood}, {prof.district} ({prof.province})
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1 text-slate-500 shrink-0">
                                    <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                                    <span className="truncate max-w-[95px]">
                                      {prof.workingDaysSummary}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Compact Service / Description Strip */}
                            {(firstService || prof.description) && (
                              <div className="bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                                {firstService ? (
                                  <>
                                    <span className="font-bold text-slate-700 truncate flex items-center gap-1">
                                      <Wrench className="w-3 h-3 text-[#0D316E] shrink-0" />
                                      <span className="truncate">{firstService.serviceName}</span>
                                      {profServices.length > 1 && (
                                        <span className="text-slate-400 font-semibold shrink-0">
                                          +{profServices.length - 1}
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono font-extrabold text-[#0D316E] shrink-0">
                                      {firstService.hasFixedPrice && firstService.price > 0
                                        ? `${firstService.price.toLocaleString('pt-MZ')} MT`
                                        : 'Sob consulta'}
                                    </span>
                                  </>
                                ) : (
                                  <span className="text-slate-600 truncate">{prof.description}</span>
                                )}
                              </div>
                            )}

                            {/* Compact Action Bar — Direct WhatsApp, Ligar & Ver Perfil */}
                            <div className="space-y-1.5 pt-0.5">
                              <div className="grid grid-cols-3 gap-2">
                                {cardContactAccess.unlocked ? (
                                  <a
                                    href={`https://wa.me/${cleanWa}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition-colors"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>WhatsApp</span>
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isConsulting}
                                    onClick={() => handleConsultProfile(prof)}
                                    title={`Desbloquear WhatsApp (${getConsultationCreditCostFormatted()})`}
                                    className="min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>WhatsApp</span>
                                  </button>
                                )}

                                {cardContactAccess.unlocked ? (
                                  <a
                                    href={`tel:${cleanTel}`}
                                    className="min-h-[44px] rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs font-extrabold flex items-center justify-center gap-1 transition-colors"
                                  >
                                    <Phone className="w-3.5 h-3.5 shrink-0" />
                                    <span>Ligar</span>
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={isConsulting}
                                    onClick={() => handleConsultProfile(prof)}
                                    title={`Desbloquear Chamada (${getConsultationCreditCostFormatted()})`}
                                    className="min-h-[44px] rounded-xl bg-[#0D316E] hover:bg-[#092452] disabled:opacity-60 text-white text-xs font-extrabold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <Phone className="w-3.5 h-3.5 shrink-0" />
                                    <span>Ligar</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleOpenPublicProfile(prof)}
                                  className="min-h-[44px] rounded-xl bg-white border border-[#0D316E] hover:bg-blue-50 text-[#0D316E] text-xs font-extrabold flex items-center justify-center transition-colors"
                                >
                                  <span>Ver Perfil</span>
                                </button>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Incremental Pagination Button */}
                    {(filteredPublishedProfiles.length > visibleCount || hasMorePublishedProfiles) && (
                      <div className="text-center pt-1 pb-2 flex items-center justify-center gap-2">
                        {filteredPublishedProfiles.length > visibleCount ? (
                          <button
                            type="button"
                            onClick={() => setVisibleCount((prev) => prev + 12)}
                            className="px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0D316E] font-extrabold text-xs shadow-xs"
                          >
                            Carregar mais ({filteredPublishedProfiles.length - visibleCount} restantes)
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={loadingMoreProfiles}
                            onClick={() => void loadMorePublishedProfiles()}
                            className="px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0D316E] font-extrabold text-xs shadow-xs disabled:opacity-60"
                          >
                            {loadingMoreProfiles ? 'A carregar...' : 'Carregar mais perfis'}
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}

                {/* INTERFACE STATE 4: NO RESULTS */}
                {!isLoadingData && filteredPublishedProfiles.length === 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center max-w-md mx-auto space-y-3 shadow-xs my-2">
                    <Briefcase className="w-8 h-8 text-[#0D316E] mx-auto" />
                    <div className="space-y-1">
                      <h3 className="text-sm font-extrabold text-[#0D316E]">
                        {publishedProfiles.length === 0
                          ? 'Ainda Não Existem Perfis Publicados'
                          : 'Nenhum profissional corresponde aos filtros'}
                      </h3>
                      <p className="text-xs text-slate-600">
                        {publishedProfiles.length === 0
                          ? 'Registe o primeiro perfil profissional ou serviço para iniciar o catálogo público.'
                          : 'Tente ajustar a pesquisa, mudar de província ou limpar os filtros ativos.'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      {publishedProfiles.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => handleStartCreateProfessional(null)}
                          className="h-9 px-4 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-extrabold flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Criar Perfil Profissional</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleResetFilters}
                          className="h-9 px-4 rounded-xl bg-[#0D316E] text-white text-xs font-extrabold"
                        >
                          Limpar Filtros
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Floating MozFácil Meeting Entry Icon Button with Animated CTA Tooltip */}
              <AnimatedFloatingMeetingButton onOpenMeeting={() => navigateTo('meeting')} />
            </div>
          )}

          {/* VIEW 1.5: CADASTRO DO UTENTE */}
          {activeView === 'utente_registration' && (
            <UtenteRegistrationScreen
              firebaseUser={firebaseUser}
              mozUser={mozUser}
              activeReferralLink={activeReferralLink}
              initialLockedReferralLink={initialLockedReferralLink || activeReferralLink}
              userAttribution={userAttribution}
              invalidReferralTokenError={invalidReferralTokenError}
              rawInvalidReferralToken={rawInvalidReferralToken}
              ownReferralLink={ownReferralLink}
              pendingIntendedActionNotice={pendingIntendedAction?.contextualMessage || null}
              onResolvedReferralLink={(resolvedLink) => {
                setActiveReferralLink(resolvedLink);
                if (!initialLockedReferralLink) {
                  setInitialLockedReferralLink(resolvedLink);
                }
                setInvalidReferralTokenError(null);
                setRawInvalidReferralToken(null);
              }}
              onOpenMinhaIdentidade={() => navigateTo('minha_identidade_mf')}
              onBack={() => {
                const targetBackView = pendingIntendedAction?.returnView || 'directory';
                setPendingIntendedAction(null);
                navigateTo(targetBackView);
              }}
              onSaved={(updatedUser) => {
                setMozUser(updatedUser);
                setInvalidReferralTokenError(null);
                setRawInvalidReferralToken(null);
                if (pendingIntendedAction) {
                  const actionToResume = pendingIntendedAction;
                  setPendingIntendedAction(null);
                  if (actionToResume.action === 'save_favorite' && actionToResume.profileId) {
                    const targetFavId = actionToResume.profileId;
                    setFavoriteProfileIds((prev) =>
                      prev.includes(targetFavId) ? prev : [targetFavId, ...prev]
                    );
                    setConsultationNotice('Conta confirmada! Serviço guardado nos teus favoritos.');
                    navigateTo(actionToResume.returnView);
                  } else if (actionToResume.action === 'create_professional') {
                    navigateTo('register_edit', {
                      editingProfileId: actionToResume.profileId || null,
                    });
                  } else if (actionToResume.action === 'create_company') {
                    navigateTo('company_registration', {
                      editingCompanyId: actionToResume.companyId || null,
                    });
                  } else if (actionToResume.action === 'unlock_contact' && actionToResume.profileId) {
                    navigateTo('detail', { profileId: actionToResume.profileId });
                  }
                }
              }}
              onRequestGoogleLogin={handleLogin}
            />
          )}

          {/* VIEW 1.6: ÁREA MINHA IDENTIDADE MOZFÁCIL */}
          {activeView === 'minha_identidade_mf' && (
            <MinhaIdentidadeMfPanel
              firebaseUser={firebaseUser}
              mozUser={mozUser}
              onBack={() => navigateTo('home', { moduleId: null })}
              onNavigateCadastroGeral={() => navigateTo('utente_registration')}
              onUserUpdated={(updatedUser) => setMozUser(updatedUser)}
            />
          )}

          {/* VIEW 1.6b: MF PROFILE SHARE VIEWER */}
          {activeView === 'mf_share' && selectedProfileId && (
            <ProfileShareViewer
              token={selectedProfileId}
              viewerUid={auth.currentUser?.uid || firebaseUser?.uid || ''}
              onClose={() => navigateTo('home', { moduleId: null })}
            />
          )}

          {/* VIEW 2: MY PROFILES (AUTHENTICATED PROFESSIONAL DASHBOARD) */}
          {activeView === 'my_profiles' && (
            <div className="space-y-5">
              <div className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0D316E]">
                    Meus Perfis Profissionais e Serviços ({myProfileCounts.all})
                  </h2>
                  <p className="text-xs text-slate-600">
                    Gira o estado de disponibilidade (ON/OFF/STOP), edite serviços, horários ou acompanhe perfis em revisão e rascunhos.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => navigateTo('register_edit', { editingProfileId: null })}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] text-white text-xs font-extrabold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar Novo Perfil Profissional</span>
                </button>
              </div>
              
              {/* Horizontally Scrollable Status Filter Carousel for My Profiles */}
              <div className="bg-white border border-slate-200 rounded-xl p-1.5 overflow-x-auto no-scrollbar scroll-smooth">
                <div className="flex items-center gap-1.5 min-w-max">
                  {(
                    [
                      { id: 'all', label: `Todos (${myProfileCounts.all})` },
                      { id: 'published', label: `Publicados (${myProfileCounts.published})` },
                      {
                        id: 'pending_review',
                        label: `Em Revisão (${myProfileCounts.pending_review})`,
                      },
                      { id: 'draft', label: `Rascunhos (${myProfileCounts.draft})` },
                      { id: 'rejected', label: `Rejeitados (${myProfileCounts.rejected})` },
                      { id: 'suspended', label: `Suspensos (${myProfileCounts.suspended})` },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setMyProfilesFilter(st.id)}
                      className={`min-h-[44px] px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition-all whitespace-nowrap shrink-0 active:scale-[0.98] ${
                        myProfilesFilter === st.id
                          ? 'bg-[#0D316E] text-white shadow-xs'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {requestError && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between">
                  <span>{requestError}</span>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold"
                  >
                    Recarregar
                  </button>
                </div>
              )}

              {isLoadingData ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2].map((n) => (
                    <div
                      key={n}
                      className="bg-white rounded-2xl p-5 border border-slate-200 animate-pulse space-y-3"
                    >
                      <div className="h-5 bg-slate-200 rounded w-2/3" />
                      <div className="h-3 bg-slate-200 rounded w-1/2" />
                      <div className="h-10 bg-slate-100 rounded-xl" />
                    </div>
                  ))}
                </div>
              ) : filteredMyProfiles.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredMyProfiles.map((prof) => {
                    const profServices = servicesByProfileId[prof.id] || [];
                    return (
                      <div
                        key={prof.id}
                        className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs space-y-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-base font-extrabold text-[#0D316E]">
                              {prof.displayName}
                            </h3>
                            <p className="text-xs text-slate-600">
                              {prof.primaryCategoryName || 'Categoria por definir'} ·{' '}
                              {prof.neighborhood}, {prof.district} ({prof.province})
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {profServices.length}{' '}
                              {profServices.length === 1
                                ? 'serviço registado'
                                : 'serviços registados'}{' '}
                              · {prof.workingDaysSummary}
                            </p>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                              prof.publicationStatus === 'published'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : prof.publicationStatus === 'pending_review'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : prof.publicationStatus === 'draft'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {prof.publicationStatus === 'published'
                              ? 'Publicado'
                              : prof.publicationStatus === 'draft'
                              ? 'Rascunho'
                              : prof.publicationStatus === 'pending_review'
                              ? 'Em Revisão'
                              : prof.publicationStatus === 'rejected'
                              ? 'Rejeitado'
                              : 'Suspenso'}
                          </span>
                        </div>

                        {prof.rejectionReason && (
                          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                            <strong>Nota da Administração:</strong> {prof.rejectionReason}
                          </div>
                        )}

                        {/* Quick Operational State Switcher */}
                        <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-xs font-bold text-slate-700">
                            Disponibilidade Atual:
                          </span>
                          <div className="flex items-center gap-1.5">
                            {(['on', 'off', 'stop'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                disabled={prof.publicationStatus === 'suspended'}
                                onClick={() =>
                                  updateProfileOperationalState({
                                    profileId: prof.id,
                                    operationalState: st,
                                  })
                                }
                                className={`px-3 py-1 rounded-full text-xs font-extrabold uppercase transition-colors ${
                                  prof.operationalState === st
                                    ? st === 'on'
                                      ? 'bg-emerald-600 text-white'
                                      : st === 'off'
                                      ? 'bg-slate-600 text-white'
                                      : 'bg-red-600 text-white'
                                    : 'bg-white border border-slate-300 text-slate-600'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Phase 4: Dedicated Persisted Recommendation Counter on Profile Management Interface */}
                        {(() => {
                          const recMetrics = myProfilesRecommendationMetrics[prof.id] || {
                            targetProfessionalId: prof.id,
                            registeredReferralsCount: 0,
                            qualifiedRecommendationsCount: 0,
                            pendingAttributionsCount: 0,
                          };
                          return (
                            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-blue-50/50 border border-blue-100 text-xs">
                              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white border border-slate-200">
                                <span className="font-bold text-emerald-800 flex items-center gap-1 truncate">
                                  <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span className="truncate">Recomendações Qualificadas</span>
                                </span>
                                <span className="font-black text-emerald-900 tabular-nums shrink-0">
                                  {recMetrics.qualifiedRecommendationsCount}
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white border border-slate-200">
                                <span className="font-bold text-slate-600 truncate">
                                  Indicações Registadas
                                </span>
                                <span className="font-black text-[#0D316E] tabular-nums shrink-0">
                                  {recMetrics.registeredReferralsCount}
                                </span>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Primary & Lifecycle Actions */}
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => navigateTo('detail', { profileId: prof.id })}
                              className="flex-1 min-h-[44px] rounded-xl border border-[#0D316E] text-[#0D316E] text-xs font-bold hover:bg-blue-50"
                            >
                              Ver Página do Perfil
                            </button>
                            <button
                              type="button"
                              disabled={prof.publicationStatus === 'suspended' && !isAdmin}
                              onClick={() =>
                                navigateTo('register_edit', { editingProfileId: prof.id })
                              }
                              className="flex-1 min-h-[44px] rounded-xl bg-[#0D316E] hover:bg-[#092452] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>
                                {prof.publicationStatus === 'draft'
                                  ? 'Continuar Rascunho'
                                  : prof.publicationStatus === 'rejected'
                                  ? 'Corrigir e Reenviar'
                                  : 'Editar Dados e Serviços'}
                              </span>
                            </button>
                          </div>

                          {/* Deactivate to Draft or Resubmit for Review */}
                          {prof.publicationStatus !== 'suspended' && firebaseUser && (
                            <div className="flex items-center justify-end gap-2">
                              {(prof.publicationStatus === 'published' ||
                                prof.publicationStatus === 'pending_review') && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await ownerSetProfilePublicationStatus({
                                        profile: prof,
                                        newStatus: 'draft',
                                        ownerId: firebaseUser.uid,
                                        ownerName:
                                          mozUser?.displayName ||
                                          firebaseUser.displayName ||
                                          'Profissional',
                                      });
                                      setConsultationNotice(
                                        `O perfil "${prof.displayName}" foi desativado do diretório público e guardado como Rascunho.`
                                      );
                                    } catch (err) {
                                      setConsultationNotice(
                                        toUserFriendlyError(err, 'Erro ao desativar publicação.')
                                      );
                                    }
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                                >
                                  Desativar Publicação (Passar a Rascunho)
                                </button>
                              )}

                              {(prof.publicationStatus === 'draft' ||
                                prof.publicationStatus === 'rejected') &&
                                prof.primaryCategoryId &&
                                prof.phone && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigateTo('register_edit', { editingProfileId: prof.id });
                                      setConsultationNotice(
                                        `Para submeter "${prof.displayName}" à revisão ou publicação, confirme explicitamente os Termos e Condições e a Política de Privacidade no Passo 5 do formulário.`
                                      );
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors"
                                  >
                                    Submeter para Revisão
                                  </button>
                                )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 space-y-3">
                  <p className="text-sm font-bold text-[#0D316E]">
                    {myProfiles.length === 0
                      ? 'Ainda não criou nenhum perfil profissional associado à sua conta.'
                      : 'Nenhum perfil encontrado para o filtro de estado selecionado.'}
                  </p>
                  {myProfiles.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => navigateTo('register_edit', { editingProfileId: null })}
                      className="px-5 py-2.5 rounded-xl bg-[#F97316] text-white text-xs font-extrabold"
                    >
                      Criar Meu Perfil Gratuito Agora
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMyProfilesFilter('all')}
                      className="px-4 py-2 rounded-xl bg-[#0D316E] text-white text-xs font-bold"
                    >
                      Mostrar Todos os Meus Perfis
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: REGISTRATION / EDIT FORM */}
          {activeView === 'register_edit' && firebaseUser && (
            <ProfessionalRegistrationForm
              currentUserId={firebaseUser.uid}
              currentUserName={
                mozUser?.displayName || firebaseUser.displayName || 'Profissional'
              }
              currentUserEmail={firebaseUser.email || ''}
              currentUserEmailVerified={Boolean(firebaseUser.emailVerified)}
              currentUserMfCode={mozUser?.mfCode || ''}
              isAdmin={isAdmin}
              categories={categories}
              existingProfile={editingProfile}
              existingServices={
                editingProfile ? servicesByProfileId[editingProfile.id] || [] : []
              }
              existingSchedules={
                editingProfile ? schedulesByProfileId[editingProfile.id] || [] : []
              }
              existingMedia={
                editingProfile ? mediaByProfileId[editingProfile.id] || [] : []
              }
              onSaved={(savedId) => {
                setMyProfilesFilter('all');
                setConsultationNotice(
                  'Perfil profissional guardado com sucesso. Pode gerir o seu estado em "Meus Perfis" ou visualizar os detalhes abaixo.'
                );
                navigateTo('my_profiles', { profileId: savedId });
              }}
              onCancel={() => navigateTo('directory')}
            />
          )}

          {/* VIEW 4: PROFILE DETAIL VIEW */}
          {activeView === 'detail' && selectedProfile && (
            <ProfessionalProfileDetail
              profile={selectedProfile}
              services={servicesByProfileId[selectedProfile.id] || []}
              schedules={schedulesByProfileId[selectedProfile.id] || []}
              media={mediaByProfileId[selectedProfile.id] || []}
              currentUserId={firebaseUser?.uid}
              firebaseUser={firebaseUser}
              mozUser={mozUser}
              hasConsultedProfile={hasConsultedSelectedProfile}
              consultationReceipt={selectedProfileConsultationReceipt}
              onUnlockContact={() => handleConsultProfile(selectedProfile)}
              isUnlockingContact={isConsulting}
              unlockFeedback={consultationNotice}
              onRequestLogin={handleLogin}
              openReviewSectionInitially={openReviewSectionInitially}
              onNavigateUtenteRegistration={() => navigateTo('utente_registration')}
              onOpenMeeting={() => navigateTo('meeting')}
              isAdmin={isAdmin}
              onBack={() => {
                setOpenReviewSectionInitially(false);
                navigateTo('directory');
              }}
              onEdit={() =>
                navigateTo('register_edit', { editingProfileId: selectedProfile.id })
              }
            />
          )}

          {/* VIEW 5: ADMINISTRATOR CONSOLE */}
          {activeView === 'admin' && isAdmin && firebaseUser && (
            <div className="max-w-4xl lg:max-w-6xl xl:max-w-7xl mx-auto w-full">
              <AdminDashboard
                profiles={adminAllProfiles.length > 0 ? adminAllProfiles : allKnownProfiles}
                categories={categories}
                companies={companies}
                companyCategories={companyCategories}
                publicPlaces={publicPlaces}
                auditLogs={auditLogs}
                adminId={firebaseUser.uid}
                adminName={mozUser?.displayName || firebaseUser.email || 'Admin'}
                onInspectProfile={(profId) => navigateTo('detail', { profileId: profId })}
                onInspectCompany={(compId) => navigateTo('company_detail', { companyId: compId })}
                moduleExternalUrls={moduleExternalUrls}
                onSaveModuleExternalUrl={handleSaveModuleExternalUrl}
                onRefreshAdminData={() => {
                  void loadAdminConsoleData();
                  void loadInitialPublicData();
                }}
              />
            </div>
          )}

          {/* VIEW 6: MODULE 2 — COMPANIES & INSTITUTIONS DIRECTORY */}
          {activeView === 'companies_directory' && (
            <CompaniesDirectory
              companies={companies}
              myCompanies={myCompanies}
              companyServices={publishedCompanyServices}
              categories={companyCategories}
              onSelectCompany={(comp) => navigateTo('company_detail', { companyId: comp.id })}
              onRegisterCompany={() => handleStartCreateCompany(null)}
              onEditCompany={(comp) => handleStartCreateCompany(comp.id)}
              isAdmin={isAdmin}
              hasMoreCompanies={hasMorePublishedCompanies}
              loadingMoreCompanies={loadingMoreCompanies}
              onLoadMoreCompanies={() => void loadMorePublishedCompanies()}
            />
          )}

          {/* VIEW 7: MODULE 2 — COMPANY REGISTRATION / EDIT FORM */}
          {activeView === 'company_registration' && firebaseUser && (
            <CompanyRegistrationForm
              categories={companyCategories}
              currentUserId={firebaseUser.uid}
              currentUserMfCode={mozUser?.mfCode || ''}
              initialCompany={editingCompany}
              initialServices={selectedCompanyServices}
              initialSchedules={selectedCompanySchedules}
              initialMedia={selectedCompanyMedia}
              initialDocuments={selectedCompanyDocuments}
              onBack={() => navigateTo('companies_directory')}
              onSaved={(savedId) => navigateTo('company_detail', { companyId: savedId })}
            />
          )}

          {/* VIEW 8: MODULE 2 — COMPANY PROFILE DETAIL */}
          {activeView === 'company_detail' && selectedCompany && (
            <CompanyProfileDetail
              company={selectedCompany}
              services={selectedCompanyServices}
              schedules={selectedCompanySchedules}
              media={selectedCompanyMedia}
              documents={selectedCompanyDocuments}
              currentUserId={firebaseUser?.uid}
              firebaseUser={firebaseUser}
              mozUser={mozUser}
              onRequestLogin={handleLogin}
              onNavigateUtenteRegistration={() => navigateTo('utente_registration')}
              openReviewSectionInitially={openReviewSectionInitially}
              isAdmin={isAdmin}
              onBack={() => {
                setOpenReviewSectionInitially(false);
                navigateTo('companies_directory');
              }}
              onEdit={() =>
                navigateTo('company_registration', { editingCompanyId: selectedCompany.id })
              }
            />
          )}

          {/* VIEW 9: MOZFÁCIL MEETING ROOM (Video, Slides, ScreenShare, Acta & Fechar Contrato com Créditos) */}
          {activeView === 'meeting' && (
            <MozFacilMeetingRoom
              onBackToApp={() => navigateTo('directory', { moduleId: 'professionals_services' })}
              userCredits={mozUser?.creditsBalance}
              firebaseUserUid={firebaseUser?.uid || null}
              userName={mozUser?.displayName || firebaseUser?.displayName || null}
              userPhone={mozUser?.whatsapp || firebaseUser?.phoneNumber || null}
              userProvince={mozUser?.province || null}
              isUserPhoneVerified={Boolean(mozUser?.phoneVerified || firebaseUser?.phoneNumber)}
              onActivateCreditPackage={async (pkgId) => {
                if (!firebaseUser || !mozUser) return;
                await activateCreditPackage({
                  userId: firebaseUser.uid,
                  userName: mozUser.displayName || firebaseUser.displayName || 'Utente',
                  packageId: pkgId,
                });
              }}
            />
          )}
        </main>

        {/* ================================================================= */}
        {/* SLIDE-OVER SIDEBAR DRAWER & INTERACTIVE MODALS                    */}
        {/* ================================================================= */}
        <MozfacilSidebarDrawer
          isOpen={showTopMenu}
          onClose={() => setShowTopMenu(false)}
          firebaseUserUid={firebaseUser?.uid}
          userDisplayName={firebaseUser?.displayName}
          userEmail={firebaseUser?.email}
          mozUser={mozUser}
          isAdmin={isAdmin}
          myProfilesCount={myProfiles.length}
          favoriteCount={favoriteProfileIds.length}
          onLogin={handleLogin}
          onLogout={handleLogout}
          onNavigateUtenteRegistration={() => navigateTo('utente_registration')}
          onNavigateMinhaIdentidade={() => navigateTo('minha_identidade_mf')}
          onNavigateProfessionalRegistration={() => handleStartCreateProfessional(null)}
          onNavigateMyProfiles={() => navigateTo('my_profiles')}
          onNavigateAdmin={() => navigateTo('admin')}
          onOpenModal={(modal) => setActiveSidebarModal(modal)}
        />

        <MozfacilActionModals
          activeModal={activeSidebarModal}
          onClose={() => setActiveSidebarModal(null)}
          favoriteProfiles={favoriteProfiles}
          recentProfiles={recentProfiles}
          recentSearches={recentSearches}
          mozUser={mozUser}
          firebaseUserUid={firebaseUser?.uid || null}
          onSelectProfile={(prof) => handleOpenPublicProfile(prof)}
          onToggleFavorite={handleToggleFavorite}
          onApplySearch={(q) => {
            setFilters((prev) => ({ ...prev, query: q }));
            navigateTo('directory', { moduleId: 'professionals_services' });
          }}
          onNavigateUtenteRegistration={() => navigateTo('utente_registration')}
          onNavigateProfessionalRegistration={() => handleStartCreateProfessional(null)}
          onNavigateCompanyRegistration={() => handleStartCreateCompany(null)}
          onActivatePackage={async (pkgId) => {
            if (!firebaseUser || !mozUser) {
              navigateTo('utente_registration');
              return;
            }
            await activateCreditPackage({
              userId: firebaseUser.uid,
              userName: mozUser.displayName || firebaseUser.displayName || 'Utente',
              packageId: pkgId,
            });
          }}
          onEmergencyDirectCall={async () => {
            if (firebaseUser && mozUser && mozUser.creditsBalance >= PRICING_CONFIG.DIRECT_CONTACT_CREDITS) {
              await performEmergencyDirectCallDebit({
                userId: firebaseUser.uid,
                userName: mozUser.displayName || firebaseUser.displayName || 'Utente',
              });
            }
            window.location.href = 'tel:+258847664935';
          }}
          onSwitchModal={(modal) => setActiveSidebarModal(modal)}
        />

        {/* ================================================================= */}
        {/* CONTEXTUAL AUTHENTICATION & PROGRESSIVE PROFILE PROMPT MODAL      */}
        {/* ================================================================= */}
        {contextualGatePrompt && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="contextual-gate-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm animate-fadeIn"
          >
            <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
              <div className="bg-gradient-to-r from-[#0A2E6E] via-[#134296] to-[#0A2E6E] px-5 py-4 text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5 text-amber-300" />
                  </div>
                  <div>
                    <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                      Acesso Contextual MozFácil
                    </span>
                    <h3 id="contextual-gate-title" className="text-sm sm:text-base font-extrabold leading-tight">
                      {contextualGatePrompt.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setContextualGatePrompt(null);
                    setPendingIntendedAction(null);
                  }}
                  aria-label="Fechar aviso contextual"
                  className="px-2.5 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
                >
                  Fechar
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-sm font-medium text-slate-700 leading-relaxed">
                  {contextualGatePrompt.contextualMessage}
                </p>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600">
                  Guardamos o teu destino pretendido para que continues exatamente onde estavas assim que concluíres este passo.
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setContextualGatePrompt(null);
                      navigateTo('utente_registration');
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-b from-[#FF8C1A] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{contextualGatePrompt.primaryActionLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setContextualGatePrompt(null);
                      setPendingIntendedAction(null);
                    }}
                    className="py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm transition-colors"
                  >
                    {contextualGatePrompt.secondaryActionLabel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================= */}
        {/* BOTTOM NAVIGATION BAR MATCHING REFERENCE PRINT                    */}
        {/* (Início, Empresas, Profissionais, Mais)                           */}
        {/* ================================================================= */}
        {activeView !== 'meeting' && (
          <nav
            aria-label="Navegação Inferior MozFácil"
            className="shrink-0 z-30 px-2 sm:px-5 lg:px-8 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5"
          >
          <div className="max-w-md sm:max-w-xl md:max-w-2xl mx-auto bg-gradient-to-b from-[#0A2E6E] to-[#04183D] text-white rounded-[20px] border border-[#1E4B9B]/90 shadow-[0_-4px_18px_rgba(0,0,0,0.35)] grid grid-cols-4 divide-x divide-white/15 overflow-hidden">
            {/* 1. Início */}
            <button
              type="button"
              onClick={() => navigateTo('home', { moduleId: null })}
              className={`relative py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
                activeView === 'home'
                  ? 'text-[#F97316]'
                  : 'text-white hover:text-orange-200'
              }`}
            >
              <Home className="w-6 h-6 shrink-0 fill-current" />
              <span className="truncate">Início</span>
              {activeView === 'home' && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 inset-x-4 h-1 rounded-full bg-[#F97316]"
                />
              )}
            </button>

            {/* 2. Empresas */}
            <button
              type="button"
              onClick={() =>
                navigateTo('companies_directory', { moduleId: 'companies_institutions' })
              }
              className={`relative py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                activeView === 'companies_directory' ||
                activeView === 'company_registration' ||
                activeView === 'company_detail' ||
                (activeView === 'explore' && selectedModuleId === 'companies_institutions') ||
                (activeView === 'module_info' && selectedModuleId === 'companies_institutions')
                  ? 'text-[#F97316]'
                  : 'text-white hover:text-orange-200'
              }`}
            >
              <Building2 className="w-6 h-6 shrink-0" />
              <span className="truncate">Empresas</span>
              {(activeView === 'companies_directory' ||
                activeView === 'company_registration' ||
                activeView === 'company_detail' ||
                (activeView === 'explore' && selectedModuleId === 'companies_institutions') ||
                (activeView === 'module_info' && selectedModuleId === 'companies_institutions')) && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 inset-x-4 h-1 rounded-full bg-[#F97316]"
                  />
                )}
            </button>

            {/* 3. Profissionais */}
            <button
              type="button"
              onClick={() =>
                navigateTo('directory', { moduleId: 'professionals_services' })
              }
              className={`relative py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors ${
                activeView === 'directory' ||
                activeView === 'detail' ||
                activeView === 'my_profiles' ||
                activeView === 'register_edit' ||
                (activeView === 'explore' && selectedModuleId === 'professionals_services')
                  ? 'text-[#F97316]'
                  : 'text-white hover:text-orange-200'
              }`}
            >
              <User className="w-6 h-6 shrink-0 fill-current" />
              <span className="truncate">Profissionais</span>
              {(activeView === 'directory' ||
                activeView === 'detail' ||
                activeView === 'my_profiles' ||
                activeView === 'register_edit' ||
                (activeView === 'explore' && selectedModuleId === 'professionals_services')) && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 inset-x-4 h-1 rounded-full bg-[#F97316]"
                />
              )}
            </button>

            {/* 4. Mais (Explore 5 Active Modules starting on Module 1: Profissionais) */}
            <button
              type="button"
              onClick={() => navigateTo('explore', { moduleId: 'professionals_services' })}
              className={`relative py-2.5 px-1 flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
                activeView === 'heartlink' ||
                activeView === 'onde_dormir' ||
                activeView === 'rent_a_car' ||
                activeView === 'imoveis' ||
                activeView === 'viagens' ||
                (activeView === 'explore' &&
                  selectedModuleId !== 'companies_institutions' &&
                  selectedModuleId !== 'professionals_services')
                  ? 'text-[#F97316]'
                  : 'text-white hover:text-orange-200'
              }`}
            >
              <LayoutGrid className="w-6 h-6 shrink-0 fill-current" />
              <span className="truncate">Mais</span>
              {(activeView === 'heartlink' ||
                activeView === 'onde_dormir' ||
                activeView === 'rent_a_car' ||
                activeView === 'imoveis' ||
                activeView === 'viagens' ||
                (activeView === 'explore' &&
                  selectedModuleId !== 'companies_institutions' &&
                  selectedModuleId !== 'professionals_services')) && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 inset-x-4 h-1 rounded-full bg-[#F97316]"
                />
              )}
            </button>
          </div>
        </nav>
      )}

        {/* Discreet Floating "Sala" Button Across Applicable Modules */}
        {currentFloatingRoomPreset && !activeInteractiveRoomConfig && (
          <FloatingRoomButton
            roomPreset={currentFloatingRoomPreset}
            position={
              activeView === 'explore'
                ? 'top-right'
                : activeView === 'directory' || activeView === 'heartlink'
                  ? 'left'
                  : 'right'
            }
            currentUserName={
              mozUser?.displayName || firebaseUser?.displayName || undefined
            }
            currentUserProvince={mozUser?.province || undefined}
            ownReferralCode={ownReferralLink?.code || undefined}
            onEnterRoom={(roomCfg) => setActiveInteractiveRoomConfig(roomCfg)}
          />
        )}

        {/* Independent Reusable Interactive Room (Adapted from HeartLink) */}
        {activeInteractiveRoomConfig && (
          <ReusableInteractiveRoom
            isOpen={Boolean(activeInteractiveRoomConfig)}
            config={activeInteractiveRoomConfig}
            currentUserName={
              mozUser?.displayName || firebaseUser?.displayName || undefined
            }
            currentUserPhone={mozUser?.phone || undefined}
            currentUserProvince={mozUser?.province || undefined}
            ownReferralCode={ownReferralLink?.code || undefined}
            isRegisteredUtente={Boolean(mozUser && mozUser.termsAccepted)}
            isPlatformAdmin={isAdmin}
            userCreditsBalance={mozUser?.creditsBalance ?? 0}
            onClose={() => {
              clearInteractiveRoomUrlParams();
              setActiveInteractiveRoomConfig(null);
            }}
            onUpdateRoomConfig={(nextCfg) => setActiveInteractiveRoomConfig(nextCfg)}
          />
        )}
      </div>
    </MozErrorBoundary>
  );
}
