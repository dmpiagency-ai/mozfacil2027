import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Building2,
  Camera,
  CheckCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Filter,
  Heart,
  Home,
  Info,
  KeyRound,
  Lock,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Sliders,
  Sparkles,
  Star,
  Truck,
  Upload,
  Users,
  Video,
  X,
  XCircle,
  Award,
  History,
} from 'lucide-react';
import {
  db,
  deleteObject,
  getDownloadURL,
  ref,
  storage,
  uploadBytes,
} from '../firebase';
import {
  doc,
  updateDoc,
} from 'firebase/firestore';
import {
  CargoCompany,
  CargoNotification,
  CargoProposal,
  CargoRequest,
  CargoService,
  CargoVehicle,
  CargoVehicleCategory,
  CargoVehicleSubscription,
  CARGO_PROPOSAL_STATES_LABELS,
  CARGO_REQUEST_STATUS_LABELS,
  CARGO_VEHICLE_CATEGORY_DEFAULTS,
  MAX_PROPOSALS_PER_REQUEST,
} from '../types/transporteMercadorias';
import * as S from '../services/transporteMercadoriasService';
import {
  uploadCargoRequestPhotos,
  uploadCargoVehiclePhotos,
  uploadCargoDeliveryPhotos,
  buildGoogleMapsUrl,
  buildGoogleMapsDirectionsUrl,
  isCargoVehicleEligible,
  subscribeCargoSubscriptions,
  subscribeAllCargoProposals,
} from '../services/transporteMercadoriasService';
import {
  normalizeMfCode,
  formatMfCodeForInput,
  mfCodeMatchesSearch,
} from '../utils/mfCodeNormalization';
import { MOZAMBIQUE_LOCATIONS } from '../data/mozambiqueLocations';

const NAVY = '#0A2F5A';
const ORANGE = '#FF6B00';
const WHATSAPP_NUMBER = '+258840000000';

// Mozambique provinces and districts derived from the project's canonical location data
const PROVINCE_DATA: Record<string, string[]> = {};
MOZAMBIQUE_LOCATIONS.forEach((prov) => {
  PROVINCE_DATA[prov.name] = prov.districts.map((d) => d.name);
});

const PROVINCE_LIST = Object.keys(PROVINCE_DATA).sort();

type ViewMode = 'search' | 'request' | 'company' | 'carrier' | 'proposals' | 'service' | 'notifications' | 'admin';

interface TransporteMercadoriasModuleProps {
  currentUserId: string;
  currentUserName: string;
  currentUserPhone: string;
  currentUserMfCode: string;
  isRegisteredUser: boolean;
  isAdmin: boolean;
  onRequireAuth: () => void;
  onBackToExplore: () => void;
}

export default function TransporteMercadoriasModule({
  currentUserId,
  currentUserName,
  currentUserPhone,
  currentUserMfCode,
  isRegisteredUser,
  isAdmin,
  onRequireAuth,
  onBackToExplore,
}: TransporteMercadoriasModuleProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('search');
  const [viewCompanyId, setViewCompanyId] = useState<string | null>(null);
  const [viewServiceId, setViewServiceId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showMenuDrawer, setShowMenuDrawer] = useState(false);

  const [companies, setCompanies] = useState<CargoCompany[]>([]);
  const [vehicles, setVehicles] = useState<CargoVehicle[]>([]);
  const [subscriptions, setSubscriptions] = useState<CargoVehicleSubscription[]>([]);
  const [requests, setRequests] = useState<CargoRequest[]>([]);
  const [proposals, setProposals] = useState<CargoProposal[]>([]);
  const [services, setServices] = useState<CargoService[]>([]);
  const [notifications, setNotifications] = useState<CargoNotification[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let loaded = false;
    const u1 = S.subscribeCargoCompanies(setCompanies);
    const u2 = S.subscribeCargoVehicles(null, setVehicles);
    const u3 = S.subscribeCargoSubscriptions(setSubscriptions, {
      companyMf: currentUserMfCode,
      isAdmin,
    });
    const u4 = S.subscribeAllCargoProposals(setProposals, {
      companyMf: currentUserMfCode,
      isAdmin,
    });
    const u5 = S.subscribeCargoNotifications(
      currentUserMfCode || currentUserPhone,
      (list) => {
        setNotifications(list);
        setUnreadCount(list.filter((n) => !n.read).length);
        if (!loaded) { setLoading(false); loaded = true; }
      }
    );
    const u6 = S.subscribeCargoRequests(null, setRequests);
    let companySvcs: CargoService[] = [];
    let clientSvcs: CargoService[] = [];
    const mergeServices = () => {
      const map = new Map<string, CargoService>();
      [...companySvcs, ...clientSvcs].forEach((s) => map.set(s.id, s));
      setServices(Array.from(map.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
    };
    const u7 = isAdmin
      ? S.subscribeCargoServices(null, setServices)
      : currentUserMfCode
      ? S.subscribeCargoServices(currentUserMfCode, (list) => {
          companySvcs = list;
          mergeServices();
        })
      : () => {};
    const u8 =
      !isAdmin && currentUserMfCode
        ? S.subscribeCargoServicesByClient(currentUserMfCode, (list) => {
            clientSvcs = list;
            mergeServices();
          })
        : () => {};
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      u7();
      u8();
    };
  }, [currentUserMfCode, currentUserPhone, isAdmin]);

  const myProposals = useMemo(
    () =>
      proposals.filter(
        (p) => p.companyMf === currentUserMfCode || p.companyId === currentUserId
      ),
    [proposals, currentUserMfCode, currentUserId]
  );

  const myRequests = useMemo(
    () => requests.filter((r) => r.clientMf === currentUserMfCode),
    [requests, currentUserMfCode]
  );

  const myServices = useMemo(
    () => services.filter((s) => s.clientMf === currentUserMfCode || s.companyMf === currentUserMfCode),
    [services, currentUserMfCode]
  );

  const activeCompany = useMemo(
    () => companies.find((c) => c.id === viewCompanyId),
    [companies, viewCompanyId]
  );

  const activeViewViews = useMemo(() => {
    const views: { id: ViewMode; label: string; icon: React.ComponentType<{ size?: number }>; count?: number }[] = [
      { id: 'search', label: 'Pesquisar', icon: Search },
      { id: 'request', label: 'Solicitar', icon: Plus },
      { id: 'proposals', label: 'Propostas', icon: FileText, count: myProposals.filter(p => ['ATIVA', 'NOTIFICADA', 'ACEITE'].includes(p.state)).length },
      { id: 'carrier', label: 'Transportador', icon: Truck },
      { id: 'notifications', label: 'Notificações', icon: Bell, count: unreadCount },
    ];
    if (isAdmin) {
      views.push({ id: 'admin', label: 'Admin', icon: Settings });
    }
    return views;
  }, [isAdmin, myProposals, unreadCount]);

  const handleOpenNotification = useCallback((notifId: string) => {
    setNotifications(prev => prev.map(n =>
      n.id === notifId ? { ...n, read: true } : n
    ));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-[env(safe-area-inset-bottom,0.75rem)] pt-[env(safe-area-inset-top)]">
      {/* Inline Back Button + Title (replaces duplicate header) */}
      <div className="sticky top-0 z-30 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 px-4 pt-[env(safe-area-inset-top)] pb-3">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToExplore}
              aria-label="Voltar ao Explore"
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-200 hover:text-[#0A2F5A] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <ArrowLeft size={24} />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#0A2F5A] flex items-center justify-center text-white font-bold text-xs shadow-md">
                <Truck size={14} />
              </div>
              <div>
                <div className="font-bold text-sm">Transporte de Mercadorias</div>
                <div className="text-xs text-slate-500">MozFácil</div>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Notificações${unreadCount > 0 ? ` (${unreadCount} não lidas)` : ''}`}
              className="relative p-2.5 rounded-xl text-slate-600 hover:bg-slate-200 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Bell size={22} />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-[#FF6B00] text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowMenuDrawer(!showMenuDrawer)}
              aria-label="Menu de opções"
              className="p-2.5 rounded-xl text-slate-600 hover:bg-slate-200 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
            >
              <Sliders size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* Segment Control Navigation (OndeDormir style) - replaces tab bar */}
      <nav
        aria-label="Navegação Transporte de Mercadorias"
        className="sticky top-[calc(env(safe-area-inset-top)+5rem)] z-20 bg-slate-50/95 backdrop-blur-sm border-b border-slate-200 px-4 py-2"
      >
        <div className="max-w-7xl mx-auto">
          <div className="overflow-x-auto flex gap-1 pb-4 -mb-2">
            <div className="absolute inset-y-0 right-0 w-4 bg-gradient-to-r from-slate-50/80 to-transparent pointer-events-none hidden sm:block"></div>
            {activeViewViews.map((view) => (
              <button
                key={view.id}
                type="button"
                onClick={() => setViewMode(view.id)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors min-h-[44px] ${
                  viewMode === view.id
                    ? 'bg-[#0A2F5A] text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <span className="shrink-0"><view.icon size={18} /></span>
                <span>{view.label}</span>
                {(view.count ?? 0) > 0 && (
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                    viewMode === view.id
                      ? 'bg-white/20 text-white'
                      : 'bg-[#FF6B00] text-white'
                  }`}>
                    {view.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-4 space-y-4">
        {viewMode === 'search' && (
          <SearchView
            companies={companies}
            vehicles={vehicles}
            subscriptions={subscriptions}
            currentUserMfCode={currentUserMfCode}
            onSelectCompany={setViewCompanyId}
            onRequest={() => setViewMode('request')}
            loading={loading}
            error={error}
          />
        )}
        {viewMode === 'request' && (
          <RequestView
            currentUserMfCode={currentUserMfCode}
            currentUserName={currentUserName}
            currentUserPhone={currentUserPhone}
            onCreated={() => setViewMode('search')}
            vehicles={vehicles}
          />
        )}
        {viewMode === 'company' && activeCompany && (
          <CompanyView
            company={activeCompany}
            vehicles={vehicles.filter((v) => v.companyId === activeCompany.id)}
            subscriptions={subscriptions}
            onBack={() => setViewCompanyId(null)}
            onRequest={() => setViewMode('request')}
          />
        )}
        {viewMode === 'carrier' && (
          <CarrierView
            currentUserMfCode={currentUserMfCode}
            currentUserName={currentUserName}
            vehicles={vehicles.filter((v) => v.companyMf === currentUserMfCode)}
            subscriptions={subscriptions}
            requests={requests}
            proposals={myProposals}
            services={myServices}
            onRequest={() => setViewMode('request')}
            onViewService={setViewServiceId}
          />
        )}
        {viewMode === 'proposals' && (
          <ProposalsView
            proposals={myProposals}
            requests={requests}
            companies={companies}
            vehicles={vehicles}
            currentUserMfCode={currentUserMfCode}
            onAccept={S.acceptCargoProposal}
            onCancel={(p) => S.cancelCargoProposal({ proposal: p, by: 'client' })}
          />
        )}
        {viewMode === 'service' && viewServiceId && (
          <ServiceView
            service={services.find((s) => s.id === viewServiceId)}
            onBack={() => setViewServiceId(null)}
            onValidatePin={(id, pin) => S.validateCargoPin(id, pin)}
            onRegisterDelivery={(id, photos) => S.registerCargoDelivery(id, photos)}
            onConfirm={(id, by) => S.confirmCargoDelivery(id, by)}
            onReview={(review) => S.submitCargoReview(review)}
          />
        )}
        {viewMode === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={S.markCargoNotificationRead}
            onClose={() => setNotificationsOpen(false)}
          />
        )}
        {viewMode === 'admin' && isAdmin && (
          <AdminView
            companies={companies}
            vehicles={vehicles}
            requests={requests}
            proposals={proposals}
            services={services}
          />
        )}
        {viewMode === 'admin' && !isAdmin && (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
            <AlertTriangle size={32} className="mx-auto mb-2 text-slate-400" />
            <p className="text-sm text-slate-500">Acesso restrito a administradores.</p>
          </div>
        )}
      </main>

      {/* Notifications Drawer */}
      {notificationsOpen && (
        <NotificationsDrawer
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={S.markCargoNotificationRead}
          onClose={() => setNotificationsOpen(false)}
        />
      )}

      {/* Menu Drawer */}
      {showMenuDrawer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex justify-end" onClick={() => setShowMenuDrawer(false)}>
          <div className="bg-white w-72 max-w-full h-full p-6 shadow-2xl flex flex-col justify-between" onClick={e => e.stopPropagation()}>
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <span className="font-bold text-[#0A2F5A]">Opções do Módulo</span>
                <button onClick={() => setShowMenuDrawer(false)}><X size={24} className="text-slate-500" /></button>
              </div>
              <div className="mt-4 space-y-2 text-sm">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs text-slate-500">Identidade Digital MF</p>
                  <p className="font-bold text-[#0A2F5A]">{currentUserMfCode}</p>
                </div>
                <button
                  onClick={() => { setNotificationsOpen(true); setShowMenuDrawer(false); }}
                  className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-slate-100 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2"><Bell size={18} /> Central de Notificações</span>
                  <span className="bg-[#FF6B00] text-white text-xs px-2 py-0.5 rounded-full font-bold">{unreadCount}</span>
                </button>
              </div>
            </div>
            <div className="text-xs text-slate-400 border-t pt-4">
              MOZFÁCIL • Transporte de Mercadorias
            </div>
          </div>
        </div>
      )}

      {/* Floating WhatsApp Support - repositioned to avoid conflicts */}
      <a
        href={`https://wa.me/${WHATSAPP_NUMBER.replace('+', '')}?text=Olá%20MOZF%C3%81CIL,%20preciso%20de%20apoio%20no%20m%C3%B3dulo%20Transporte%20de%20Mercadorias.`}
        target="_blank"
        rel="noreferrer"
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-40"
        aria-label="Suporte MOZFÁCIL via WhatsApp"
      >
        <button className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-full shadow-lg transition-all group">
          <MessageCircle size={20} />
          <span className="text-sm font-semibold group-hover:underline">Apoio MOZFácil</span>
        </button>
      </a>
    </div>
  );
}

/* ===================== Shared UI ===================== */

function Pill({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${className}`}
    >
      {children}
    </span>
  );
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('pt-MZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

/* ===================== Search View ===================== */

function SearchView({
  companies,
  vehicles,
  subscriptions,
  currentUserMfCode,
  onSelectCompany,
  onRequest,
  loading,
  error,
}: {
  companies: CargoCompany[];
  vehicles: CargoVehicle[];
  subscriptions: CargoVehicleSubscription[];
  currentUserMfCode: string;
  onSelectCompany: (id: string) => void;
  onRequest: () => void;
  loading?: boolean;
  error?: string | null;
}) {
  const [queryText, setQueryText] = useState('');
  const [formattedQueryText, setFormattedQueryText] = useState('');
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [category, setCategory] = useState<CargoVehicleCategory | 'all'>('all');
  const [minCapacity, setMinCapacity] = useState('');

  const districts = useMemo(
    () => (province ? PROVINCE_DATA[province] || [] : []),
    [province]
  );

  const filtered = useMemo(() => {
    const normQuery = normalizeMfCode(queryText);
    return companies.filter((c) => {
      const matchText =
        !queryText ||
        c.companyName.toLowerCase().includes(queryText.toLowerCase()) ||
        c.province.toLowerCase().includes(queryText.toLowerCase()) ||
        c.district.toLowerCase().includes(queryText.toLowerCase()) ||
        c.neighborhood.toLowerCase().includes(neighborhood.toLowerCase()) ||
        mfCodeMatchesSearch(c.mf, queryText);
      const matchProv = !province || c.province === province;
      const matchDist = !district || c.district === district;
      const matchNeigh = !neighborhood || c.neighborhood.toLowerCase().includes(neighborhood.toLowerCase());
      const eligibleVehicles = vehicles.filter(
        (v) =>
          v.companyId === c.id &&
          isCargoVehicleEligible(
            v,
            subscriptions.find((s) => s.vehicleId === v.id)
          ) &&
          (category === 'all' || v.category === category) &&
          (!minCapacity || v.capacityKg >= Number(minCapacity))
      );
      return matchText && matchProv && matchDist && matchNeigh && eligibleVehicles.length > 0;
    });
  }, [companies, vehicles, subscriptions, queryText, province, district, neighborhood, category, minCapacity]);

  const handleProvinceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    setProvince(value);
    setDistrict(''); // Reset district when province changes
    setNeighborhood('');
  };

  return (
    <section className="space-y-4">
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-[#0A2F5A]">Pesquisar Transportadoras</h2>
            <p className="text-xs text-slate-500">Apenas empresas com viaturas operacionais e subscrição activa.</p>
          </div>
          <button
            type="button"
            onClick={onRequest}
            className="px-3 py-2 rounded-xl bg-[#FF6B00] hover:bg-orange-600 text-white text-sm font-bold shadow-xs flex items-center gap-2 transition"
          >
            <Plus size={18} /> SOLICITAR
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-[#0A2F5A] uppercase mb-1">1. Código MF / Empresa</label>
            <input
              type="text"
              placeholder="Ex: MF-TR-8010"
              value={formattedQueryText}
              onChange={(e) => {
                const raw = e.target.value;
                const formatted = formatMfCodeForInput(raw);
                setQueryText(raw);
                setFormattedQueryText(formatted);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2F5A]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0A2F5A] uppercase mb-1">2. Província</label>
            <select
              value={province}
              onChange={handleProvinceChange}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2F5A]"
            >
              <option value="">Todas</option>
              {PROVINCE_LIST.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0A2F5A] uppercase mb-1">3. Distrito</label>
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              disabled={!province}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2F5A] disabled:bg-slate-100"
            >
              <option value="">Todos</option>
              {districts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0A2F5A] uppercase mb-1">4. Bairro / Rua</label>
            <input
              type="text"
              placeholder="Ex: Alto Maé..."
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2F5A]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-[#0A2F5A] uppercase mb-1">5. Categoria / Capacidade</label>
            <div className="flex gap-2">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CargoVehicleCategory)}
                className="w-1/2 px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A2F5A]"
              >
                <option value="all">Todas</option>
                {CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
                  <option key={c.key} value={c.key}>{c.name}</option>
                ))}
              </select>
              <input
                type="number"
                placeholder="Mín. kg"
                value={minCapacity}
                onChange={(e) => setMinCapacity(e.target.value)}
                className="w-1/2 px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#0A2F5A]"
              />
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
            {error}
          </div>
        )}
        {loading ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center">
            <div className="flex items-center justify-center gap-2 text-slate-500 text-sm">
              <div className="w-4 h-4 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin"></div>
              <span>A carregar transportadoras…</span>
            </div>
          </div>
        ) : filtered.length === 0 ? (
        <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500">
          <Truck size={32} className="mx-auto mb-2 opacity-40" />
          <p className="text-sm">
            {!queryText && !province && !district && !neighborhood && category === 'all' && !minCapacity
              ? 'Ainda não há transportadoras cadastradas.'
              : 'Nenhuma transportadora disponível com os filtros seleccionados.'
            }
          </p>
        </div>
      ) : (
          filtered.map((c) => {
            const eligibleVehicles = vehicles.filter(
              (v) =>
                v.companyId === c.id &&
                isCargoVehicleEligible(
                  v,
                  subscriptions.find((s) => s.vehicleId === v.id)
                ) &&
                (category === 'all' || v.category === category) &&
                (!minCapacity || v.capacityKg >= Number(minCapacity))
            );
            const bestVehicle = eligibleVehicles.reduce(
              (best, v) => (!best || v.capacityKg > best.capacityKg ? v : best),
              null as CargoVehicle | null
            );
            return (
              <div
                key={c.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 hover:shadow-md transition-shadow cursor-pointer group relative overflow-hidden"
                onClick={() => onSelectCompany(c.id)}
              >
                <div className="absolute inset-0 opacity-10 pointer-events-none">
                  <img
                    src="https://res.cloudinary.com/dy88lqolq/image/upload/v1796892124/Gemini_Generated_Image_fz1u66fz1u66fz1u_y7suxh.jpg"
                    alt=""
                    aria-hidden="true"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex items-start gap-3 relative z-10">
                  <div className="w-14 h-14 rounded-xl bg-white/90 backdrop-blur-sm flex items-center justify-center shrink-0 border border-slate-200">
                    <Truck size={26} className="text-[#0A2F5A]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-base truncate">{c.companyName}</span>
                      {c.verified && (
                        <span className="flex items-center gap-1 text-emerald-600 text-xs font-semibold shrink-0">
                          <CheckCircle2 size={12} /> Verificada
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mb-1 flex items-center gap-1">
                      <MapPin size={12} className="shrink-0" /> {c.province}, {c.district}
                    </div>
                    <div className="flex items-center gap-3 text-sm mb-2">
                      <div className="flex items-center gap-1 text-amber-500">
                        <Star size={14} fill="currentColor" />
                        {c.rating.toFixed(1)}
                      </div>
                      <span className="text-slate-400">({c.reviewsCount})</span>
                      <span className="text-slate-400">·</span>
                      <span className="text-[#0A2F5A] font-medium">{c.totalTrips} corridas</span>
                    </div>
                    {bestVehicle && (
                      <div className="text-xs text-slate-600 mb-2">
                        Viatura: {bestVehicle.brand} {bestVehicle.model} · {bestVehicle.capacityKg} kg
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={(e) => { e.stopPropagation(); onSelectCompany(c.id); }}
                        className="flex-1 bg-[#0A2F5A] text-white text-xs py-2 rounded-lg font-semibold hover:bg-[#0a3a80] min-h-[44px]"
                      >
                        Ver Perfil
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); window.open(buildGoogleMapsUrl(`${c.neighborhood}, ${c.district}, ${c.province}, Moçambique`), '_blank'); }}
                        className="px-4 py-2 text-xs rounded-lg border border-slate-400 text-slate-600 font-semibold hover:bg-slate-100 min-h-[44px]"
                      >
                        <MapPin size={12} className="inline" /> Mapa
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); onRequest(); }}
                        className="px-4 py-2 text-xs rounded-lg border border-[#FF6B00] text-[#FF6B00] font-semibold hover:bg-[#FF6B00] hover:text-white min-h-[44px]"
                      >
                        Solicitar
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

/* ===================== Company Profile ===================== */

function CompanyView({
  company,
  vehicles,
  subscriptions,
  onBack,
  onRequest,
}: {
  company: CargoCompany;
  vehicles: CargoVehicle[];
  subscriptions: CargoVehicleSubscription[];
  onBack: () => void;
  onRequest: () => void;
}) {
  const eligibleVehicles = useMemo(
    () =>
      vehicles.filter(
        (v) =>
          isCargoVehicleEligible(
            v,
            subscriptions.find((s) => s.vehicleId === v.id)
          )
      ),
    [vehicles, subscriptions]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <button
          className="text-[#0A2F5A] hover:text-[#FF6B00] text-sm font-medium min-h-[44px] min-w-[44px] flex items-center"
          onClick={onBack}
          aria-label="Voltar"
        >
          <ArrowLeft size={20} /> Voltar
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-20 h-20 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
            <Truck size={32} className="text-[#0A2F5A]" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className="font-bold text-lg truncate">{company.companyName}</span>
              {company.verified && (
                <Pill className="bg-emerald-50 text-emerald-700 border-emerald-200">
                  <CheckCircle2 size={14} /> Verificada
                </Pill>
              )}
            </div>
            <div className="text-xs font-semibold text-[#0A2F5A] mb-1">Transporte de Mercadorias</div>
            <div className="flex items-center gap-2 text-sm text-slate-600 mb-3 flex-wrap">
              <Star size={14} className="text-amber-500" />
              {company.rating.toFixed(1)} ({company.reviewsCount}) ·
              {company.totalTrips} corridas ·
              {company.totalRecommendations} recomendações
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-600 mb-1 flex-wrap">
              <MapPin size={14} className="mr-1" />
              {company.province}, {company.district}
              {company.municipality && ` · ${company.municipality}`}
            </div>
            <div className="flex gap-2 mt-2 flex-wrap">
              <button
                className="flex-1 bg-emerald-600 text-white text-sm font-semibold py-2.5 rounded-lg flex items-center justify-center gap-2 hover:bg-emerald-700 min-h-[44px]"
                onClick={() => window.open(`https://wa.me/${company.whatsapp.replace('+', '')}`, '_blank')}
              >
                <MessageCircle size={16} /> WhatsApp
              </button>
              <button
                className="px-3 py-2.5 bg-[#0A2F5A] text-white rounded-lg text-sm font-semibold hover:bg-[#0a3a80] min-h-[44px]"
                onClick={() => window.location.href = `tel:${company.phone}`}
              >
                <Phone size={16} /> Ligar
              </button>
              <button
                className="px-3 py-2.5 bg-slate-600 text-white rounded-lg text-sm font-semibold hover:bg-slate-700 min-h-[44px]"
                onClick={() => window.open(buildGoogleMapsUrl(`${company.neighborhood}, ${company.district}, ${company.province}, Moçambique`), '_blank')}
              >
                <MapPin size={16} /> Ver no Mapa
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <Shield size={16} className="text-[#0A2F5A]" /> Transporte Seguro
          </h3>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Shield size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Validação por PIN</div>
                <div className="text-blue-700 text-[11px]">Serviço inicia apenas após PIN de 4 dígitos via SMS.</div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <MapPin size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Acompanhamento</div>
                <div className="text-blue-700 text-[11px]">Recolha, trânsito e entrega em tempo real.</div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Users size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Rede de Confiança MF</div>
                <div className="text-blue-700 text-[11px]">Transportadoras verificadas no Cadastro Geral.</div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <ShieldAlert size={16} className="text-blue-600 mt-0.5 shrink-0" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Botão SOS</div>
                <div className="text-blue-700 text-[11px]">Suporte MOZFácil disponível 24h.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm">Frota Disponível</h3>
            <span className="text-xs text-slate-500">{eligibleVehicles.length} viatura(s) activa(s)</span>
          </div>
          {eligibleVehicles.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma viatura com subscrição activa.</p>
          ) : (
            <div className="grid gap-3">
              {eligibleVehicles.map((v) => (
                <div key={v.id} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-sm">{v.brand} {v.model}</span>
                    <Pill className="bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20">{v.category}</Pill>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    <div>Matrícula: {v.plateNumber}</div>
                    <div>Capacidade: {v.capacityKg} kg</div>
                    <div>Estado: <span className="text-emerald-600 font-medium">Disponível</span></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5">
          <button
            className="w-full bg-[#FF6B00] text-white text-sm font-semibold py-3 rounded-lg shadow-lg hover:bg-orange-600 flex items-center justify-center gap-2 min-h-[48px]"
            onClick={onRequest}
          >
            <Truck size={18} /> SOLICITAR TRANSPORTE
          </button>
        </div>
      </div>
    </section>
  );
}

/* ===================== Request Form ===================== */

function RequestView({
  currentUserMfCode,
  currentUserName,
  currentUserPhone,
  onCreated,
  vehicles,
}: {
  currentUserMfCode: string;
  currentUserName: string;
  currentUserPhone: string;
  onCreated: () => void;
  vehicles: CargoVehicle[];
}) {
  const [cargoType, setCargoType] = useState('');
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState('');
  const [weight, setWeight] = useState('');
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [additionalInfo, setAdditionalInfo] = useState('');
  const [photos, setPhotos] = useState<{ file: File; preview: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const newItems = files.map((f) => ({
      file: f,
      preview: URL.createObjectURL(f),
    }));
    setPhotos((prev) => [...prev, ...newItems]);
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => {
      const item = prev[index];
      URL.revokeObjectURL(item.preview);
      return prev.filter((_, i) => i !== index);
    });
  };

  const validatePhotos = (files: File[]): string | null => {
    const maxSize = 5 * 1024 * 1024; // 5MB
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    for (const file of files) {
      if (!allowedTypes.includes(file.type)) {
        return `Tipo de ficheiro não suportado: ${file.name}. Use JPEG, PNG ou WebP.`;
      }
      if (file.size > maxSize) {
        return `Ficheiro demasiado grande: ${file.name} (máx. 5MB).`;
      }
    }
    return null;
  };

  const submit = async () => {
    if (!cargoType || !description || !pickup || !destination || !preferredDate) {
      setError('Preencha os campos obrigatórios: tipo, descrição, recolha, destino e data.');
      return;
    }
    const photoError = validatePhotos(photos.map(p => p.file));
    if (photoError) {
      setError(photoError);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const created = await S.createCargoRequest({
        clientMf: currentUserMfCode,
        clientName: currentUserName,
        clientPhone: currentUserPhone,
        cargoType,
        description,
        quantity,
        weightKg: Number(weight) || 0,
        pickupLocation: pickup,
        destination,
        preferredDate,
        additionalInfo,
        photos: [],
      });
      if (photos.length > 0) {
        const uploaded = await uploadCargoRequestPhotos(created.id, photos.map(p => p.file));
        await updateDoc(doc(db, 'cargo_requests', created.id), { photos: uploaded, updatedAt: new Date().toISOString() });
      }
      setSuccess(true);
      setTimeout(() => { setSuccess(false); onCreated(); }, 1500);
    } catch (err: any) {
      setError(err.message || 'Erro ao publicar solicitação.');
    } finally {
      setSaving(false);
    }
  };

  if (success) {
    return (
      <section className="bg-white border border-emerald-200 rounded-2xl p-8 text-center">
        <CheckCircle size={48} className="mx-auto mb-4 text-emerald-600" />
        <h3 className="font-bold text-[#0A2F5A] mb-2">Solicitação publicada com sucesso!</h3>
        <p className="text-sm text-slate-600 mb-6">As transportadoras elegíveis já podem apresentar propostas.</p>
        <button onClick={onCreated} className="bg-[#0A2F5A] text-white px-6 py-2 rounded-lg font-semibold hover:bg-[#0a3a80] min-h-[44px]">Voltar à pesquisa</button>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">{error}</div>
      )}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Nova solicitação de transporte</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Tipo de mercadoria</label>
            <input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Ex: materiais de construção, produtos agrícolas..." value={cargoType} onChange={(e) => setCargoType(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Descrição dos bens</label>
            <textarea className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" rows={3} placeholder="Detalhe os bens a transportar..." value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Quantidade</label>
            <input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Ex: 10 paletes" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Peso / tonelagem (kg)</label>
            <input type="number" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="kg" value={weight} onChange={(e) => setWeight(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Local de recolha</label>
            <input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Província, distrito, bairro, rua..." value={pickup} onChange={(e) => setPickup(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Destino</label>
            <input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Província, distrito, bairro, rua..." value={destination} onChange={(e) => setDestination(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Data pretendida</label>
            <input type="date" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" value={preferredDate} onChange={(e) => setPreferredDate(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Informações adicionais</label>
            <textarea className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" rows={2} placeholder="Observações relevantes para o transportador..." value={additionalInfo} onChange={(e) => setAdditionalInfo(e.target.value)} />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1 flex items-center gap-2">
              <Upload size={14} className="text-[#0A2F5A]" /> Fotografias da mercadoria
              <span className="text-slate-400 text-xs font-normal">(opcional, pode adicionar várias)</span>
            </label>
            <input type="file" multiple accept="image/*" onChange={handlePhotoChange} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none" />
            <div className="mt-2 space-y-1">
              {photos.map((p, i) => (
                <div key={i} className="relative inline-block mr-2 mb-2">
                  <img src={p.preview} alt="preview" className="w-20 h-20 rounded-lg object-cover border border-slate-200" />
                  <button onClick={() => removePhoto(i)} className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-[2px] min-h-[24px] min-w-[24px] flex items-center justify-center" aria-label="Remover fotografia"><X size={12} /></button>
                </div>
              ))}
              {photos.length > 0 && <p className="text-xs text-slate-500">{photos.length} imagem(ns) seleccionada(s)</p>}
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-500 mt-3">A publicação não tem taxa adicional. Aplicam-se créditos normais quando exigíveis.</p>
        <button onClick={submit} disabled={saving} className="w-full bg-[#FF6B00] text-white text-sm font-semibold py-3 rounded-lg shadow-lg disabled:opacity-60 hover:bg-orange-600 flex items-center justify-center gap-2 min-h-[48px]">
          {saving ? <> <span className="animate-spin">⏳</span> A publicar... </> : <>Publicar solicitação</> }
        </button>
      </div>
    </section>
  );
}

/* ===================== Carrier View ===================== */

function CarrierView({
  currentUserMfCode,
  currentUserName,
  vehicles,
  subscriptions,
  requests,
  proposals,
  services,
  onRequest,
  onViewService,
}: {
  currentUserMfCode: string;
  currentUserName: string;
  vehicles: CargoVehicle[];
  subscriptions: CargoVehicleSubscription[];
  requests: CargoRequest[];
  proposals: CargoProposal[];
  services: CargoService[];
  onRequest: () => void;
  onViewService: (id: string) => void;
}) {
  const [newVehicleCategory, setNewVehicleCategory] = useState<CargoVehicleCategory | ''>('');
  const [newVehicleBrand, setNewVehicleBrand] = useState('');
  const [newVehicleModel, setNewVehicleModel] = useState('');
  const [newVehiclePlate, setNewVehiclePlate] = useState('');
  const [newVehicleColor, setNewVehicleColor] = useState('');
  const [newVehicleCapacity, setNewVehicleCapacity] = useState('');
  const [newVehicleTonnage, setNewVehicleTonnage] = useState('');
  const [newVehicleDesc, setNewVehicleDesc] = useState('');
  const [registering, setRegistering] = useState(false);
  const [vehiclePhotos, setVehiclePhotos] = useState<{
    frontal?: File;
    lateral?: File;
    interior?: File;
    pneus?: File;
    video?: File;
  }>({});
  const [vehiclePhotoPreviews, setVehiclePhotoPreviews] = useState<{
    frontal?: string;
    lateral?: string;
    interior?: string;
    pneus?: string;
    video?: string;
  }>({});

  const activeProposals = useMemo(() => proposals.filter((p) => p.state === 'ATIVA' || p.state === 'NOTIFICADA'), [proposals]);
  const activeServices = useMemo(() => services.filter((s) => s.status !== 'CONCLUIDO' && s.status !== 'CANCELADO'), [services]);

  const handleVehiclePhotoChange = (field: keyof typeof vehiclePhotos, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (field !== 'video' && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      alert('Tipo de imagem não suportado. Use JPEG, PNG ou WebP.');
      return;
    }
    if (field === 'video' && !file.type.startsWith('video/')) {
      alert('Tipo de vídeo não suportado.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      alert('Ficheiro demasiado grande (máx. 10MB).');
      return;
    }
    const preview = URL.createObjectURL(file);
    setVehiclePhotos(prev => ({ ...prev, [field]: file }));
    setVehiclePhotoPreviews(prev => ({ ...prev, [field]: preview }));
  };

  const removeVehiclePhoto = (field: keyof typeof vehiclePhotos) => {
    setVehiclePhotos(prev => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setVehiclePhotoPreviews(prev => {
      if (prev[field]) URL.revokeObjectURL(prev[field]);
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleRegisterVehicle = async () => {
    if (!newVehicleCategory || !newVehicleBrand || !newVehicleModel || !newVehiclePlate || !newVehicleCapacity) {
      alert('Preencha categoria, marca, modelo, matrícula e capacidade.');
      return;
    }
    setRegistering(true);
    try {
      // First create vehicle without photos to get ID
      const vehicleId = `veh_${currentUserMfCode}_${Date.now()}`;
      await S.saveCargoVehicle({
        id: vehicleId,
        companyId: currentUserMfCode,
        companyMf: currentUserMfCode,
        category: newVehicleCategory,
        brand: newVehicleBrand,
        model: newVehicleModel,
        plateNumber: newVehiclePlate,
        color: newVehicleColor,
        capacityKg: Number(newVehicleCapacity) || 0,
        tonnage: Number(newVehicleTonnage) || 0,
        description: newVehicleDesc,
        photoFrontal: '',
        photoLateral: '',
        photoInterior: '',
        photoPneus: '',
        videoUrl: '',
        operationalStatus: 'disponivel',
        subscriptionStatus: 'pendente',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });

      // Upload photos if any
      const hasPhotos = Object.keys(vehiclePhotos).length > 0;
      if (hasPhotos) {
        const uploaded = await uploadCargoVehiclePhotos(vehicleId, vehiclePhotos);
        await updateDoc(doc(db, 'cargo_vehicles', vehicleId), {
          ...uploaded,
          updatedAt: new Date().toISOString(),
        });
      }

      // Clear form
      setNewVehicleCategory(''); setNewVehicleBrand(''); setNewVehicleModel(''); setNewVehiclePlate('');
      setNewVehicleColor(''); setNewVehicleCapacity(''); setNewVehicleTonnage(''); setNewVehicleDesc('');
      Object.keys(vehiclePhotoPreviews).forEach(key => {
        if (vehiclePhotoPreviews[key as keyof typeof vehiclePhotoPreviews]) {
          URL.revokeObjectURL(vehiclePhotoPreviews[key as keyof typeof vehiclePhotoPreviews]!);
        }
      });
      setVehiclePhotos({});
      setVehiclePhotoPreviews({});
    } catch (err: any) {
      alert(err.message || 'Erro ao registar viatura.');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Painel do Transportador</h2>
        <div className="grid sm:grid-cols-3 gap-3 text-sm mb-4">
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Viaturas na frota</div><div className="font-bold text-[#0A2F5A]">{vehicles.length}</div></div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Propostas activas</div><div className="font-bold text-[#0A2F5A]">{activeProposals.length}</div></div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Serviços em curso</div><div className="font-bold text-[#0A2F5A]">{activeServices.length}</div></div>
        </div>

        <h3 className="font-bold text-sm mb-3">Registar Nova Viatura</h3>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label>
            <select className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" value={newVehicleCategory} onChange={(e) => setNewVehicleCategory(e.target.value as CargoVehicleCategory)}>
              <option value="">Escolher</option>{CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (<option key={c.key} value={c.key}>{c.name}</option>))}
            </select>
          </div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Marca</label><input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Marca" value={newVehicleBrand} onChange={(e) => setNewVehicleBrand(e.target.value)} /></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Modelo</label><input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Modelo" value={newVehicleModel} onChange={(e) => setNewVehicleModel(e.target.value)} /></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Matrícula</label><input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Matrícula" value={newVehiclePlate} onChange={(e) => setNewVehiclePlate(e.target.value)} /></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Cor</label><input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Cor" value={newVehicleColor} onChange={(e) => setNewVehicleColor(e.target.value)} /></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Capacidade (kg)</label><input type="number" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="kg" value={newVehicleCapacity} onChange={(e) => setNewVehicleCapacity(e.target.value)} /></div>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div className="col-span-2"><label className="block text-xs font-medium text-slate-600 mb-1">Descrição</label><input className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="Descrição da viatura" value={newVehicleDesc} onChange={(e) => setNewVehicleDesc(e.target.value)} /></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Tonelagem</label><input type="number" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="toneladas" value={newVehicleTonnage} onChange={(e) => setNewVehicleTonnage(e.target.value)} /></div>
        </div>

        {/* Vehicle Photos Upload */}
        <div className="mb-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
          <label className="block text-xs font-medium text-slate-600 mb-2">Fotos e Vídeo da Viatura (opcional)</label>
          <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {(['frontal', 'lateral', 'interior', 'pneus', 'video'] as const).map((field) => (
              <div key={field} className="flex flex-col items-center gap-1">
                <label className="text-xs text-slate-500 capitalize">{field}</label>
                {vehiclePhotoPreviews[field] ? (
                  <div className="relative w-20 h-20 rounded-lg overflow-hidden border border-slate-200 bg-white">
                    {field === 'video' ? (
                      <video src={vehiclePhotoPreviews[field]} className="w-full h-full object-cover" muted />
                    ) : (
                      <img src={vehiclePhotoPreviews[field]} alt={field} className="w-full h-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => removeVehiclePhoto(field)}
                      className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full p-1 min-h-[20px] min-w-[20px] flex items-center justify-center"
                      aria-label={`Remover ${field}`}
                    >
                      <X size={10} />
                    </button>
                  </div>
                ) : (
                  <input
                    type="file"
                    accept={field === 'video' ? 'video/*' : 'image/*'}
                    onChange={(e) => handleVehiclePhotoChange(field, e)}
                    className="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 cursor-pointer opacity-0 absolute"
                    id={`vehicle-${field}`}
                  />
                )}
                {!vehiclePhotoPreviews[field] && (
                  <label
                    htmlFor={`vehicle-${field}`}
                    className="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 flex flex-col items-center justify-center cursor-pointer text-xs text-slate-400 hover:border-[#0A2F5A] hover:text-[#0A2F5A] transition-colors"
                  >
                    {field === 'video' ? <Video size={16} /> : <Camera size={16} />}
                    <span className="mt-1">{field === 'video' ? 'Vídeo' : 'Foto'}</span>
                  </label>
                )}
              </div>
            ))}
          </div>
        </div>

        <button onClick={handleRegisterVehicle} disabled={registering} className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80] min-h-[44px]">{registering ? 'A registar...' : 'Registar viatura'}</button>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-sm mb-3">Minhas Viaturas</h3>
        {vehicles.length === 0 ? (
          <p className="text-sm text-slate-500">Ainda não registou nenhuma viatura. Registe acima para começar a receber propostas.</p>
        ) : (
          <div className="grid gap-3">{vehicles.map((v) => (
            <div key={v.id} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-sm">{v.brand} {v.model}</span>
                <Pill className={isCargoVehicleEligible(v, subscriptions.find((s) => s.vehicleId === v.id)) ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-orange-50 text-orange-700 border-orange-200'}>
                  {isCargoVehicleEligible(v, subscriptions.find((s) => s.vehicleId === v.id)) ? 'Disponível' : 'Indisponível / Sem subscrição'}
                </Pill>
              </div>
              <div className="text-xs text-slate-600 space-y-1"><div>Matrícula: {v.plateNumber}</div><div>Categoria: {v.category}</div><div>Capacidade: {v.capacityKg} kg</div><div>Subscrição: {v.subscriptionStatus}</div></div>
            </div>
          ))}</div>
        )}
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h3 className="font-bold text-sm mb-3 flex items-center justify-between">Propostas Recebidas <button onClick={onRequest} className="text-xs text-[#FF6B00] font-medium hover:underline">Nova solicitação</button></h3>
        {activeProposals.length === 0 ? (
          <p className="text-sm text-slate-500">Não tem propostas activas neste momento.</p>
        ) : (
          <div className="space-y-3">
            {activeProposals.map((p) => {
              const req = requests.find((r) => r.id === p.requestId);
              return (
                <div key={p.id} className="border border-slate-200 rounded-lg p-3 bg-white">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-sm">{p.companyName}</span>
                    <Pill className="bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20">{CARGO_PROPOSAL_STATES_LABELS[p.state]}</Pill>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    {req && (
                      <>
                        <div>Mercadoria: {req.cargoType}</div>
                        <div>Origem: {req.pickupLocation}</div>
                        <div>Destino: {req.destination}</div>
                      </>
                    )}
                    <div>Preço: {p.price.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}</div>
                    <div>Prazo: {p.estimatedDays} dia(s)</div>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button onClick={() => S.acceptCargoProposal(p)} className="flex-1 bg-emerald-600 text-white text-xs py-2 rounded-lg font-semibold hover:bg-emerald-700 min-h-[44px]">Aceitar</button>
                    <button onClick={() => S.cancelCargoProposal({ proposal: p, by: 'transporter' })} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-semibold hover:bg-slate-100 min-h-[44px]">Cancelar</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ===================== Proposals View (client) ===================== */

function ProposalsView({
  proposals,
  requests,
  companies,
  vehicles,
  currentUserMfCode,
  onAccept,
  onCancel,
}: {
  proposals: CargoProposal[];
  requests: CargoRequest[];
  companies: CargoCompany[];
  vehicles: CargoVehicle[];
  currentUserMfCode: string;
  onAccept: (p: CargoProposal) => Promise<void>;
  onCancel: (p: CargoProposal) => Promise<void>;
}) {
  const active = useMemo(() => proposals.filter((p) => p.state === 'ATIVA' || p.state === 'NOTIFICADA' || p.state === 'ACEITE'), [proposals]);

  if (active.length === 0) {
    return (
      <section className="bg-white p-8 rounded-2xl border border-slate-200 text-center text-slate-500">
        <Truck size={40} className="mx-auto mb-4 opacity-40" />
        <h3 className="font-bold text-[#0A2F5A] mb-2">Nenhuma proposta activa</h3>
        <p className="text-sm">As propostas das transportadoras aparecem aqui assim que forem activadas.</p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="font-bold text-lg">Propostas Recebidas</h2>
      <div className="space-y-3">
        {active.map((p) => {
          const req = requests.find((r) => r.id === p.requestId);
          const company = companies.find((c) => c.mf === p.companyMf);
          const vehicle = vehicles.find((v) => v.id === p.vehicleId);
          const isAceite = p.state === 'ACEITE';
          return (
            <div key={p.id} className="border border-slate-200 rounded-2xl p-4 bg-white">
              <div className="flex items-center justify-between mb-2">
                <div><span className="font-bold text-base">{company?.companyName || p.companyName}</span><span className="ml-2 text-xs text-slate-500">MF: {p.companyMf}</span></div>
                <Pill className={isAceite ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20'}>{CARGO_PROPOSAL_STATES_LABELS[p.state]}</Pill>
              </div>
              <div className="grid sm:grid-cols-4 gap-3 text-xs mb-3">
                <div><div className="text-slate-500 text-[10px] uppercase">Viatura</div><div className="font-medium">{vehicle ? `${vehicle.brand} ${vehicle.model}` : '-'}</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Categoria</div><div className="font-medium">{vehicle?.category || '-'}</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Capacidade</div><div className="font-medium">{vehicle ? vehicle.capacityKg : '-'} kg</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Preço</div><div className="font-bold text-[#0A2F5A]">{p.price.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Prazo</div><div className="font-medium">{p.estimatedDays} dia(s)</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Nº seq.</div><div className="font-medium">#{p.sequentialNumber}</div></div>
                <div><div className="text-slate-500 text-[10px] uppercase">Submetida</div><div className="font-medium text-[11px]">{formatDate(p.submittedAt)}</div></div>
              </div>
              {p.additionalConditions && <div className="text-xs text-slate-600 mb-3">Condições: {p.additionalConditions}</div>}
              <div className="flex gap-2">
                {!isAceite && <button onClick={() => onAccept(p)} className="flex-1 bg-[#0A2F5A] text-white text-xs py-2 rounded-lg font-semibold hover:bg-[#0a3a80] min-h-[44px]">ACEITAR PROPOSTA</button>}
                <button onClick={() => onCancel(p)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg font-semibold hover:bg-slate-100 min-h-[44px]">CANCELAR</button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ===================== Service / PIN View ===================== */

function ServiceView({
  service,
  onBack,
  onValidatePin,
  onRegisterDelivery,
  onConfirm,
  onReview,
}: {
  service: CargoService | undefined;
  onBack: () => void;
  onValidatePin: (id: string, pin: string) => Promise<boolean>;
  onRegisterDelivery: (id: string, photos: string[]) => Promise<void>;
  onConfirm: (id: string, by: 'client' | 'transporter') => Promise<void>;
  onReview: (review: { serviceId: string; companyMf: string; clientMf: string; rating: number; recommendation: boolean }) => Promise<void>;
}) {
  if (!service) return null;
  const [pin, setPin] = useState('');
  const [validating, setValidating] = useState(false);
  const [pinValidated, setPinValidated] = useState(service.pinValidated);
  const [deliveryPhotos, setDeliveryPhotos] = useState<File[]>([]);
  const [registeringDelivery, setRegisteringDelivery] = useState(false);
  const [rating, setRating] = useState(0);
  const [recommend, setRecommend] = useState(false);
  const [reviewing, setReviewing] = useState(false);

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <button className="text-[#0A2F5A] hover:text-[#FF6B00] text-sm font-medium min-h-[44px] min-w-[44px] flex items-center" onClick={onBack} aria-label="Voltar"><ArrowLeft size={20} /> Voltar</button>
      </div>

      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Serviço de Transporte</h2>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div><div className="text-xs text-slate-500">Empresa</div><div className="font-medium">{service.companyName}</div></div>
          <div><div className="text-xs text-slate-500">Cliente</div><div className="font-medium">{service.clientName}</div></div>
          <div><div className="text-xs text-slate-500">Viatura</div><div className="font-medium">{service.vehicleLabel}</div></div>
          <div><div className="text-xs text-slate-500">Preço acordado</div><div className="font-bold text-[#0A2F5A]">{service.agreedPrice.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}</div></div>
          <div><div className="text-xs text-slate-500">Origem</div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">{service.pickupLocation}</span>
              <button
                onClick={() => window.open(buildGoogleMapsUrl(`${service.pickupLocation}, Moçambique`), '_blank')}
                className="text-xs text-[#0A2F5A] hover:underline flex items-center gap-1"
              >
                <MapPin size={12} /> Mapa
              </button>
            </div>
          </div>
          <div><div className="text-xs text-slate-500">Destino</div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-medium text-sm">{service.destination}</span>
              <button
                onClick={() => window.open(buildGoogleMapsDirectionsUrl(service.pickupLocation, service.destination), '_blank')}
                className="text-xs text-[#0A2F5A] hover:underline flex items-center gap-1"
              >
                <Navigation size={12} /> Rota
              </button>
            </div>
          </div>
          <div><div className="text-xs text-slate-500">Estado</div><div className="font-medium text-sm"><Pill className={service.status === 'CONCLUIDO' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20'}>{service.status}</Pill></div></div>
        </div>

        {!service.pinValidated && service.status === 'GERADO' && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2"><Clock size={16} className="text-orange-600" /><span className="font-bold text-orange-800 text-sm">Validação por PIN</span></div>
            <p className="text-sm text-orange-700 mb-3">PIN gerado e partilhado com o cliente. No local de recolha, o cliente fornece o PIN e o transportador valida para iniciar o serviço.</p>
            <div className="flex gap-2">
              <input type="text" maxLength={4} className="w-24 border border-slate-300 rounded-lg px-3 py-2 text-center text-lg font-mono focus:ring-2 focus:ring-[#0A2F5A] outline-none min-h-[44px]" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="PIN" />
              <button onClick={() => onValidatePin(service.id, pin)} disabled={validating || pin.length !== 4} className="flex-1 bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80] min-h-[44px]">{validating ? 'Validando...' : 'Validar PIN'}</button>
            </div>
          </div>
        )}

        {service.pinValidated && service.status !== 'CONCLUIDO' && service.deliveryRegisteredAt === null && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2"><Truck size={16} className="text-blue-600" /><span className="font-bold text-blue-800 text-sm">Registo de Entrega</span></div>
            <p className="text-sm text-blue-700 mb-3">PIN validado. Registe a entrega da mercadoria no destino.</p>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Fotografias da entrega (opcional)</label>
              <input type="file" multiple accept="image/*" onChange={(e) => setDeliveryPhotos(Array.from(e.target.files || []))} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none" />
              {deliveryPhotos.length > 0 && <p className="text-xs text-slate-500">{deliveryPhotos.length} imagem(ns)</p>}
              <button onClick={async () => {
                setRegisteringDelivery(true);
                try {
                  const uploaded = await uploadCargoDeliveryPhotos(service.id, deliveryPhotos);
                  await onRegisterDelivery(service.id, uploaded);
                  setDeliveryPhotos([]);
                } catch (err: any) {
                  alert(err.message || 'Erro ao carregar fotos de entrega.');
                } finally {
                  setRegisteringDelivery(false);
                }
              }} disabled={registeringDelivery} className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80] min-h-[44px]">{registeringDelivery ? 'A registar...' : 'Registrar Entrega'}</button>
            </div>
          </div>
        )}

        {!service.clientConfirmedAt && service.deliveryRegisteredAt && service.status !== 'CONCLUIDO' && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2"><CheckCircle size={16} className="text-emerald-600" /><span className="font-bold text-emerald-800 text-sm">Confirmação de Recepção</span></div>
            <p className="text-sm text-emerald-700 mb-3">A entrega foi registada. Confirme que recebeu a mercadoria para concluir.</p>
            <button onClick={() => onConfirm(service.id, 'client')} className="w-full bg-emerald-600 text-white text-sm font-semibold py-2 rounded-lg hover:bg-emerald-700 min-h-[44px]">Confirmar Recepção da Mercadoria</button>
          </div>
        )}

        {!service.transporterConfirmedAt && service.clientConfirmedAt && service.status !== 'CONCLUIDO' && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <p className="text-sm text-blue-700 mb-3">Cliente confirmou recepção. Confirme a conclusão do seu lado.</p>
            <button onClick={() => onConfirm(service.id, 'transporter')} className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg hover:bg-[#0a3a80] min-h-[44px]">Confirmar Conclusão do Serviço</button>
          </div>
        )}

        {service.status === 'CONCLUIDO' && (
          <div className="bg-emerald-100 border border-emerald-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2"><CheckCircle size={16} className="text-emerald-700" /><span className="font-bold text-emerald-800 text-sm">Serviço Concluído</span></div>
            <p className="text-sm text-emerald-700 mb-3">Serviço concluído com sucesso. Avalie a experiência.</p>
            <div className="flex items-center gap-2 mb-3 flex-wrap">
              <span className="text-xs text-slate-600">Classificação:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setRating(n)} className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors min-h-[44px] min-w-[44px] ${rating >= n ? 'bg-amber-400 text-white' : 'bg-slate-100 text-slate-400 hover:bg-amber-300'}`}>{n}</button>
              ))}
              <label className="flex items-center gap-1 ml-2 text-sm cursor-pointer"><input type="checkbox" checked={recommend} onChange={(e) => setRecommend(e.target.checked)} className="rounded text-[#0A2F5A] focus:ring-[#0A2F5A]" /><span className="px-2 py-0.5 rounded bg-[#FF6B00] text-white font-black italic">R</span> Recomendar empresa</label>
            </div>
            <button onClick={async () => { if (rating === 0) { alert('Selecione uma classificação.'); return; } setReviewing(true); try { await onReview({ serviceId: service.id, companyMf: service.companyMf, clientMf: service.clientMf, rating, recommendation: recommend }); } finally { setReviewing(false); } }} disabled={reviewing || rating === 0} className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80] min-h-[44px]">{reviewing ? 'A avaliar...' : 'Enviar Avaliação'}</button>
          </div>
        )}
      </div>
    </section>
  );
}

/* ===================== Notifications Drawer ===================== */

function NotificationsDrawer({
  notifications,
  unreadCount,
  onMarkRead,
  onClose,
}: {
  notifications: CargoNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md h-full bg-white shadow-2xl flex flex-col">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-bold text-[#0A2F5A]">Notificações</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-900 min-h-[44px] min-w-[44px] flex items-center" aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {notifications.length === 0 ? (
            <div className="text-center py-10 text-slate-500 text-sm">Sem notificações.</div>
          ) : (
            <div className="space-y-3">{notifications.map((n) => (
              <div key={n.id} onClick={() => onMarkRead(n.id)} className={`p-3 rounded-lg border cursor-pointer transition-colors ${!n.read ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
                <div className="flex items-start gap-2 mb-1"><div className={`flex-shrink-0 w-2 h-2 rounded-full ${!n.read ? 'bg-[#FF6B00]' : 'bg-slate-400'} mt-1`} /><span className="text-xs font-semibold text-[#0A2F5A]">{n.type}</span></div>
                <div className="text-sm text-slate-700 mb-1">{n.message}</div>
                <div className="flex justify-between items-center"><span className="text-[10px] text-slate-500">{formatDate(n.createdAt)}</span>{!n.read && <span className="text-[10px] text-[#0A2F5A] font-medium">Não lida</span>}</div>
              </div>
            ))}</div>
          )}
        </div>
        <div className="px-4 py-3 border-t border-slate-200 text-right"><button onClick={onClose} className="text-sm text-[#0A2F5A] font-medium hover:underline min-h-[44px]">Fechar</button></div>
      </div>
    </div>
  );
}

/* ===================== Notifications View (tab) ===================== */

function NotificationsView({
  notifications,
  unreadCount,
  onMarkRead,
  onClose,
}: {
  notifications: CargoNotification[];
  unreadCount: number;
  onMarkRead: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  return (
    <section className="space-y-4">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-lg">Minhas Notificações</h2>
          <span className={`text-xs font-semibold px-2 py-1 rounded-full ${unreadCount > 0 ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-600'}`}>{unreadCount} não lida(s)</span>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-8">Sem notificações neste momento.</p>
        ) : (
          <div className="space-y-3">{notifications.map((n) => (
            <div key={n.id} onClick={() => onMarkRead(n.id)} className={`p-3 rounded-lg border cursor-pointer transition-colors ${!n.read ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200 hover:bg-slate-100'}`}>
              <div className="flex items-start gap-2 mb-1"><span className="text-xs font-semibold text-[#0A2F5A]">{n.type}</span>{!n.read && <span className="ml-auto text-[10px] bg-[#FF6B00] text-white px-1.5 rounded">Não lida</span>}</div>
              <div className="text-sm text-slate-700 mb-1">{n.message}</div>
              <div className="text-[10px] text-slate-500">{formatDate(n.createdAt)}</div>
            </div>
          ))}</div>
        )}
      </div>
    </section>
  );
}

/* ===================== Admin View ===================== */

function AdminView({
  companies,
  vehicles,
  requests,
  proposals,
  services,
}: {
  companies: CargoCompany[];
  vehicles: CargoVehicle[];
  requests: CargoRequest[];
  proposals: CargoProposal[];
  services: CargoService[];
}) {
  const [configCategory, setConfigCategory] = useState<CargoVehicleCategory | ''>('');
  const [configCredits, setConfigCredits] = useState('');
  const concluidas = services.filter((s) => s.status === 'CONCLUIDO').length;

  return (
    <section className="space-y-4">
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Painel Administrativo — Transporte de Mercadorias</h2>
        <div className="grid sm:grid-cols-4 gap-3 text-sm mb-6">
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Empresas</div><div className="font-bold text-[#0A2F5A]">{companies.length}</div></div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Viaturas</div><div className="font-bold text-[#0A2F5A]">{vehicles.length}</div></div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Solicitações</div><div className="font-bold text-[#0A2F5A]">{requests.length}</div></div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100"><div className="text-xs text-blue-600 font-semibold mb-1">Serviços concluídos</div><div className="font-bold text-[#0A2F5A]">{concluidas}</div></div>
        </div>

        <h3 className="font-bold text-sm mb-3">Configurar Categorias (créditos/mês: 250–2500)</h3>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">{CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
          <div key={c.key} className="border border-slate-200 rounded-lg p-3 bg-slate-50">
            <div className="font-semibold text-sm">{c.name}</div><div className="text-xs text-slate-600">{c.monthlyCredits} créditos/mês</div>
            <div className="text-[10px] text-slate-400 mt-1">{c.active ? 'Activa' : 'Desactivada'}</div>
          </div>
        ))}</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Categoria</label><select className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" value={configCategory} onChange={(e) => setConfigCategory(e.target.value as CargoVehicleCategory)}><option value="">Escolher</option>{CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (<option key={c.key} value={c.key}>{c.name}</option>))}</select></div>
          <div><label className="block text-xs font-medium text-slate-600 mb-1">Créditos/mês</label><input type="number" min="250" max="2500" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none" placeholder="250-2500" value={configCredits} onChange={(e) => setConfigCredits(e.target.value)} /></div>
        </div>
        <button className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2.5 rounded-lg mt-3 hover:bg-[#0a3a80] min-h-[44px]" onClick={() => alert('Configuração guardada (usar saveCargoAdminConfig no serviço).')}>Guardar Configuração</button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200"><h3 className="font-bold text-sm mb-3">Últimas Solicitações</h3>{requests.slice(0, 5).map((r) => (<div key={r.id} className="text-xs text-slate-600 mb-2"><div className="font-medium">{r.cargoType}</div><div>{r.pickupLocation} → {r.destination}</div><div className="text-[10px] text-slate-500">{CARGO_REQUEST_STATUS_LABELS[r.status]}</div></div>))}</div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200"><h3 className="font-bold text-sm mb-3">Últimas Propostas</h3>{proposals.slice(0, 5).map((p) => (<div key={p.id} className="text-xs text-slate-600 mb-2"><div className="font-medium">{p.companyName}</div><div>{p.price.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}</div><div className="text-[10px] text-slate-500">{CARGO_PROPOSAL_STATES_LABELS[p.state]}</div></div>))}</div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200"><h3 className="font-bold text-sm mb-3">Serviços Concluídos</h3><div className="text-2xl font-bold text-[#0A2F5A]">{concluidas}</div><div className="text-xs text-slate-500 mt-1">com PIN e entrega confirmada</div></div>
      </div>
    </section>
  );
}