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
  CheckCircle,
  Clock,
  Copy,
  FileText,
  MapPin,
  Menu,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Share2,
  ShieldCheck,
  Star,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  deleteObject,
  getDownloadURL,
  ref,
  storage,
  uploadBytes,
} from '../firebase';
import {
  CargoCompany,
  CargoNotification,
  CargoProposal,
  CargoRequest,
  CargoService,
  CargoVehicle,
  CargoVehicleCategory,
  CARGO_PROPOSAL_STATES_LABELS,
  CARGO_REQUEST_STATUS_LABELS,
  CARGO_VEHICLE_CATEGORY_DEFAULTS,
  MAX_PROPOSALS_PER_REQUEST,
} from '../types/transporteMercadorias';
import * as S from '../services/transporteMercadoriasService';

const NAVY = '#0A2F5A';
const ORANGE = '#FF6B00';
const WHATSAPP_NUMBER = '+258840000000';

type Tab =
  | 'search'
  | 'request'
  | 'company'
  | 'carrier'
  | 'proposals'
  | 'service'
  | 'notifications'
  | 'admin';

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
  const [tab, setTab] = useState<Tab>('search');
  const [viewCompanyId, setViewCompanyId] = useState<string | null>(null);
  const [viewServiceId, setViewServiceId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const [companies, setCompanies] = useState<CargoCompany[]>([]);
  const [vehicles, setVehicles] = useState<CargoVehicle[]>([]);
  const [requests, setRequests] = useState<CargoRequest[]>([]);
  const [proposals, setProposals] = useState<CargoProposal[]>([]);
  const [services, setServices] = useState<CargoService[]>([]);
  const [notifications, setNotifications] = useState<CargoNotification[]>([]);

  useEffect(() => {
    const u1 = S.subscribeCargoCompanies(setCompanies);
    const u2 = S.subscribeCargoVehicles(null, setVehicles);
    const u3 = S.subscribeCargoNotifications(
      currentUserMfCode || currentUserPhone,
      (list) => {
        setNotifications(list);
        setUnreadCount(list.filter((n) => !n.read).length);
      }
    );
    const u4 = S.subscribeCargoRequests(null, setRequests);
    const u5 = S.subscribeCargoServices(null, setServices);
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [currentUserMfCode, currentUserPhone]);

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

  const navigateToRequest = () => setTab('request');
  const navigateToCarrier = () => setTab('carrier');

  const tabs = useMemo(
    () =>
      [
        { id: 'search', label: 'Pesquisar' },
        { id: 'request', label: 'Solicitar' },
        { id: 'carrier', label: 'Transportador' },
        { id: 'proposals', label: 'Propostas' },
        { id: 'notifications', label: 'Notificações' },
        ...(isAdmin ? [{ id: 'admin', label: 'Admin' }] : []),
      ] as { id: Tab; label: string }[],
    [isAdmin]
  );

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0A2F5A]">
      {/* Header */}
      <header
        className="sticky top-0 z-30 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between shadow-sm"
      >
        <div className="flex items-center gap-3">
          <button
            className="text-[#0A2F5A] hover:text-[#FF6B00] transition-colors"
            onClick={onBackToExplore}
            aria-label="Voltar ao Explore"
          >
            ←
          </button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-[#0A2F5A] flex items-center justify-center text-white font-bold text-xs shadow-md">
              MF
            </div>
            <div>
              <div className="font-bold text-sm">MozFácil</div>
              <div className="text-xs text-gray-500">Conexões Rápidas</div>
            </div>
          </div>
          <span className="font-bold text-lg tracking-tight">
            Transporte de Mercadorias
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="relative p-2 text-[#0A2F5A] hover:bg-gray-100 rounded-full transition-colors"
            aria-label="Notificações"
            onClick={() => setNotificationsOpen(true)}
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-[#FF6B00] text-white text-[10px] rounded-full px-1">{unreadCount}</span>
            )}
          </button>
          <button className="p-2 text-[#0A2F5A] hover:bg-gray-100 rounded-full transition-colors" aria-label="Menu">
            <Menu size={20} />
          </button>
        </div>
      </header>

      {/* Floating WhatsApp support button */}
      <FloatingWhatsAppButton />

      {/* Tab navigation */}
      <nav className="flex gap-1 px-4 py-2 border-b border-gray-200 overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === item.id
                ? `bg-[#0A2F5A] text-white shadow-sm`
                : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <main className="p-4 max-w-5xl mx-auto space-y-4">
        {tab === 'search' && (
          <SearchView
            companies={companies}
            vehicles={vehicles}
            currentUserMfCode={currentUserMfCode}
            onSelectCompany={setViewCompanyId}
            onRequest={navigateToRequest}
          />
        )}
        {tab === 'request' && (
          <RequestView
            currentUserMfCode={currentUserMfCode}
            currentUserName={currentUserName}
            currentUserPhone={currentUserPhone}
            onCreated={() => setTab('search')}
            vehicles={vehicles}
          />
        )}
        {tab === 'company' && activeCompany && (
          <CompanyView
            company={activeCompany}
            vehicles={vehicles.filter((v) => v.companyId === activeCompany.id)}
            onBack={() => setViewCompanyId(null)}
            onRequest={navigateToRequest}
          />
        )}
        {tab === 'carrier' && (
          <CarrierView
            currentUserMfCode={currentUserMfCode}
            currentUserName={currentUserName}
            vehicles={vehicles.filter(
              (v) => v.companyMf === currentUserMfCode
            )}
            requests={requests}
            proposals={myProposals}
            services={myServices}
            onRequest={navigateToRequest}
            onViewService={setViewServiceId}
          />
        )}
        {tab === 'proposals' && (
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
        {tab === 'service' && viewServiceId && (
          <ServiceView
            service={services.find((s) => s.id === viewServiceId)}
            onBack={() => setViewServiceId(null)}
            onValidatePin={(id, pin) => S.validateCargoPin(id, pin)}
            onRegisterDelivery={(id, photos) => S.registerCargoDelivery(id, photos)}
            onConfirm={(id, by) => S.confirmCargoDelivery(id, by)}
            onReview={(review) => S.submitCargoReview(review)}
          />
        )}
        {tab === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkRead={S.markCargoNotificationRead}
            onClose={() => setNotificationsOpen(false)}
          />
        )}
        {tab === 'admin' && isAdmin && (
          <AdminView
            companies={companies}
            vehicles={vehicles}
            requests={requests}
            proposals={proposals}
            services={services}
          />
        )}
        {tab === 'admin' && !isAdmin && (
          <div className="p-8 text-center text-gray-500">
            <AlertTriangle size={32} className="mx-auto mb-2 text-gray-400" />
            <p className="text-sm">Acesso restrito a administradores.</p>
          </div>
        )}
      </main>

      {notificationsOpen && (
        <NotificationsDrawer
          notifications={notifications}
          unreadCount={unreadCount}
          onMarkRead={S.markCargoNotificationRead}
          onClose={() => setNotificationsOpen(false)}
        />
      )}
    </div>
  );
}

/* ===================== Shared UI ===================== */

function FloatingWhatsAppButton() {
  return (
    <a
      href={`https://wa.me/${WHATSAPP_NUMBER.replace('+', '')}?text=Olá%20MOZF%C3%C1CIL,%20preciso%20de%20apoio%20no%20m%C3%B3dulo%20Transporte%20de%20Mercadorias.`}
      target="_blank"
      rel="noreferrer"
      className="fixed bottom-6 right-6 z-50"
      aria-label="Suporte MOZFÁCIL via WhatsApp"
    >
      <button
        className="flex items-center gap-2 px-4 py-2.5 bg-[#FF6B00] text-white rounded-full shadow-lg hover:bg-orange-600 transition-all group"
      >
        <Send size={20} />
        <span className="text-sm font-semibold group-hover:underline">
          Suporte MOZFácil
        </span>
      </button>
    </a>
  );
}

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

/* ===================== Search ===================== */

function SearchView({
  companies,
  vehicles,
  currentUserMfCode,
  onSelectCompany,
  onRequest,
}: {
  companies: CargoCompany[];
  vehicles: CargoVehicle[];
  currentUserMfCode: string;
  onSelectCompany: (id: string) => void;
  onRequest: () => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [province, setProvince] = useState('');
  const [category, setCategory] = useState<CargoVehicleCategory | 'all'>('all');
  const [minCapacity, setMinCapacity] = useState('');

  const filtered = useMemo(() => {
    return companies.filter((c) => {
      const matchText =
        !queryText ||
        c.companyName.toLowerCase().includes(queryText.toLowerCase()) ||
        c.province.toLowerCase().includes(queryText.toLowerCase()) ||
        c.district.toLowerCase().includes(queryText.toLowerCase());
      const matchProv = !province || c.province === province;
      const eligibleVehicles = vehicles.filter(
        (v) =>
          v.companyId === c.id &&
          v.operationalStatus === 'disponivel' &&
          (category === 'all' || v.category === category) &&
          (!minCapacity || v.capacityKg >= Number(minCapacity))
      );
      return matchText && matchProv && eligibleVehicles.length > 0;
    });
  }, [companies, vehicles, queryText, province, category, minCapacity]);

  const provinces = useMemo(
    () => [...new Set(companies.map((c) => c.province))].sort(),
    [companies]
  );

  return (
    <section className="space-y-4">
      <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
        <div className="flex flex-col sm:flex-row gap-3 items-end">
          <div className="flex-1">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Pesquisar empresas transportadoras
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Nome, província, distrito..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Província
            </label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              value={province}
              onChange={(e) => setProvince(e.target.value)}
            >
              <option value="">Todas</option>
              {provinces.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Categoria de viatura
            </label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              value={category}
              onChange={(e) => setCategory(e.target.value as CargoVehicleCategory)}
            >
              <option value="all">Todas</option>
              {CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-auto">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Capacidade mínima (kg)
            </label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="kg"
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white p-8 rounded-xl border border-gray-200 text-center text-gray-500">
            <Truck size={32} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm">Nenhuma transportadora disponível com os filtros selecionados.</p>
          </div>
        ) : (
          filtered.map((c) => {
            const eligibleVehicles = vehicles.filter(
              (v) =>
                v.companyId === c.id &&
                v.operationalStatus === 'disponivel' &&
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
                className="bg-white border border-gray-200 rounded-xl p-4 hover:shadow-md transition-shadow cursor-pointer group"
                onClick={() => onSelectCompany(c.id)}
              >
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
                    <Truck size={28} className="text-[#0A2F5A]" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-bold text-base">{c.companyName}</span>
                      {c.verified && (
                        <span className="flex items-center gap-1 text-green-600 text-xs font-semibold">
                          <CheckCircle size={12} /> Verificado
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mb-1">
                      <MapPin size={12} className="mr-1" /> {c.province}, {c.district}
                    </div>
                    <div className="flex items-center gap-3 text-sm mb-2">
                      <div className="flex items-center gap-1 text-yellow-500">
                        <Star size={14} fill="currentColor" />
                        {c.rating.toFixed(1)}
                      </div>
                      <span className="text-gray-400">({c.reviewsCount})</span>
                      <span className="text-gray-400">·</span>
                      <span className="text-[#0A2F5A] font-medium">{c.totalTrips} corridas</span>
                    </div>
                    {bestVehicle && (
                      <div className="text-xs text-gray-600 mb-2">
                        Viatura disponível: {bestVehicle.brand} {bestVehicle.model} ·
                        {bestVehicle.capacityKg} kg
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCompany(c.id);
                        }}
                        className="flex-1 bg-[#0A2F5A] text-white text-xs py-2 rounded-lg font-semibold hover:bg-[#0a3a80]"
                      >
                        Ver perfil
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onRequest();
                        }}
                        className="px-3 py-2 text-xs rounded-lg border border-[#FF6B00] text-[#FF6B00] font-semibold hover:bg-[#FF6B00] hover:text-white"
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
  onBack,
  onRequest,
}: {
  company: CargoCompany;
  vehicles: CargoVehicle[];
  onBack: () => void;
  onRequest: () => void;
}) {
  const eligibleVehicles = useMemo(
    () =>
      vehicles.filter(
        (v) => v.subscriptionStatus === 'ativa' && v.operationalStatus === 'disponivel'
      ),
    [vehicles]
  );

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <button
          className="text-[#0A2F5A] hover:text-[#FF6B00] text-sm font-medium"
          onClick={onBack}
          aria-label="Voltar"
        >
          ← Voltar
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-24 h-24 rounded-xl bg-gray-100 flex items-center justify-center shrink-0">
            <Truck size={36} className="text-[#0A2F5A]" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-bold text-lg">{company.companyName}</span>
              {company.verified && (
                <Pill className="bg-green-50 text-green-700 border-green-200">
                  <CheckCircle size={14} /> Verificado
                </Pill>
              )}
            </div>
            <div className="text-xs font-semibold text-[#0A2F5A] mb-1">
              Transporte de Mercadorias
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600 mb-3">
              <Star size={14} className="text-yellow-500" />
              {company.rating.toFixed(1)} ({company.reviewsCount}) ·
              {company.totalTrips} corridas ·
              {company.totalRecommendations} recomendações
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600 mb-1">
              <MapPin size={14} className="mr-1" />
              {company.province}, {company.district}
              {company.municipality && ` · ${company.municipality}`}
            </div>
            <div className="flex gap-2 mt-2">
      <button
        className="flex-1 bg-green-600 text-white text-sm font-semibold py-2.5 rounded-lg flex items-center gap-2 hover:bg-green-700"
        onClick={() =>
          window.open(`https://wa.me/${company.whatsapp.replace('+', '')}`, '_blank')
        }
      >
        <Send size={16} /> WhatsApp
      </button>
              <button
                className="px-3 py-2.5 bg-[#0A2F5A] text-white rounded-lg text-sm font-semibold hover:bg-[#0a3a80]"
                onClick={() => window.location.href = `tel:${company.phone}`}
              >
                <Phone size={16} /> Ligar
              </button>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-gray-100">
          <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
            <ShieldCheck size={16} className="text-[#0A2F5A]" /> Transporte Seguro
          </h3>
          <div className="grid md:grid-cols-2 gap-3 text-sm">
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <ShieldCheck size={16} className="text-blue-600 mt-0.5" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Validação por PIN</div>
                <div className="text-blue-700 text-[11px]">
                  O serviço só inicia após validação do PIN de 4 dígitos enviado ao cliente.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <MapPin size={16} className="text-blue-600 mt-0.5" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Acompanhamento do serviço</div>
                <div className="text-blue-700 text-[11px]">
                  Acompanhe a recolha, trânsito e entrega da sua mercadoria.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Share2 size={16} className="text-blue-600 mt-0.5" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Rede de confiança</div>
                <div className="text-blue-700 text-[11px]">
                  Transportadoras verificadas no Cadastro Geral MF.
                </div>
              </div>
            </div>
            <div className="flex items-start gap-2 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <Clock size={16} className="text-blue-600 mt-0.5" />
              <div>
                <div className="font-semibold text-blue-800 text-xs">Botão SOS</div>
                <div className="text-blue-700 text-[11px]">
                  Acione o suporte MOZFácil a qualquer momento.
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-gray-100">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-sm">Frota disponível</h3>
            <span className="text-xs text-gray-500">
              {eligibleVehicles.length} viatura(s) activa(s)
            </span>
          </div>
          {eligibleVehicles.length === 0 ? (
            <p className="text-sm text-gray-500">
              Nenhuma viatura com subscrição activa neste momento.
            </p>
          ) : (
            <div className="grid gap-3">
              {eligibleVehicles.map((v) => (
                <div
                  key={v.id}
                  className="border border-gray-200 rounded-lg p-3 bg-gray-50"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-sm">{v.brand} {v.model}</span>
                    <Pill className="bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20">
                      {v.category}
                    </Pill>
                  </div>
                  <div className="text-xs text-gray-600 space-y-1">
                    <div>Matrícula: {v.plateNumber}</div>
                    <div>Capacidade: {v.capacityKg} kg</div>
                    <div>Estado: <span className="text-green-600 font-medium">Disponível</span></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-5">
          <button
            className="w-full bg-[#FF6B00] text-white text-sm font-semibold py-3 rounded-lg shadow-lg hover:bg-orange-600 flex items-center justify-center gap-2"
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
  const [uploading, setUploading] = useState(false);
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

  const uploadPhotos = async (
    requestId: string
  ): Promise<{ url: string; name: string }[]> => {
    if (photos.length === 0) return [];
    const uploaded: { url: string; name: string }[] = [];
    for (const p of photos) {
      const storageRef = ref(
        storage,
        `cargo_requests/${requestId}/${Date.now()}_${p.file.name.replace(/\s+/g, '_')}`
      );
      await uploadBytes(storageRef, p.file);
      const url = await getDownloadURL(storageRef);
      uploaded.push({ url, name: p.file.name });
    }
    return uploaded;
  };

  const submit = async () => {
    if (!cargoType || !description || !pickup || !destination || !preferredDate) {
      setError('Preencha os campos obrigatórios: tipo, descrição, recolha, destino e data.');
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
      const uploaded = await uploadPhotos(created.id);
      if (uploaded.length > 0) {
        await updateDoc(doc(db, 'cargo_requests', created.id), {
          photos: uploaded,
          updatedAt: new Date().toISOString(),
        });
      }
      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
        onCreated();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'Erro ao publicar solicitação.');
    } finally {
      setSaving(false);
    }
  };

  if (success) {
    return (
      <section className="bg-white border border-green-200 rounded-xl p-8 text-center">
        <CheckCircle size={48} className="mx-auto mb-4 text-green-600" />
        <h3 className="font-bold text-[#0A2F5A] mb-2">Solicitação publicada com sucesso!</h3>
        <p className="text-sm text-gray-600 mb-6">
          As transportadoras elegíveis já podem apresentar propostas.
        </p>
        <button
          onClick={onCreated}
          className="bg-[#0A2F5A] text-white px-6 py-2 rounded-lg font-semibold hover:bg-[#0a3a80]"
        >
          Voltar à pesquisa
        </button>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Nova solicitação de transporte</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Tipo de mercadoria
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Ex: materiais de construção, produtos agrícolas..."
              value={cargoType}
              onChange={(e) => setCargoType(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Descrição dos bens
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              rows={3}
              placeholder="Detalhe os bens a transportar..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Quantidade
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Ex: 10 paletes"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Peso / tonelagem aproximada (kg)
            </label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="kg"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Local de recolha
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Província, distrito, bairro, rua..."
              value={pickup}
              onChange={(e) => setPickup(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Destino
            </label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Província, distrito, bairro, rua..."
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Data pretendida
            </label>
            <input
              type="date"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              value={preferredDate}
              onChange={(e) => setPreferredDate(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">
              Informações adicionais
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              rows={2}
              placeholder="Observações relevantes para o transportador..."
              value={additionalInfo}
              onChange={(e) => setAdditionalInfo(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1 flex items-center gap-2">
              <Upload size={14} className="text-[#0A2F5A]" /> Fotografias da mercadoria
              <span className="text-gray-400 text-xs font-normal">(opcional, pode adicionar várias)</span>
            </label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handlePhotoChange}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none"
            />
            <div className="mt-2 space-y-1">
              {photos.map((p, i) => (
                <div key={i} className="relative inline-block mr-2 mb-2">
                  <img
                    src={p.preview}
                    alt="preview"
                    className="w-20 h-20 rounded-lg object-cover border border-gray-200"
                  />
                  <button
                    onClick={() => removePhoto(i)}
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-[2px]"
                    aria-label="Remover fotografia"
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              {photos.length > 0 && (
                <p className="text-xs text-gray-500">
                  {photos.length} imagem(ns) selecionada(s)
                </p>
              )}
            </div>
          </div>
        </div>
        <p className="text-xs text-gray-500 mt-3">
          A publicação da solicitação não tem taxa adicional. Aplicam-se os créditos normais de
          utilização da plataforma, quando exigíveis.
        </p>
        <button
          onClick={submit}
          disabled={saving}
          className="w-full bg-[#FF6B00] text-white text-sm font-semibold py-3 rounded-lg shadow-lg disabled:opacity-60 hover:bg-orange-600 flex items-center justify-center gap-2"
        >
          {saving ? (
            <>
              <span className="animate-spin"></span> A publicar...
            </>
          ) : (
            <>Publicar solicitação</>
          )}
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
  requests,
  proposals,
  services,
  onRequest,
  onViewService,
}: {
  currentUserMfCode: string;
  currentUserName: string;
  vehicles: CargoVehicle[];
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

  const activeProposals = useMemo(
    () => proposals.filter((p) => p.state === 'ATIVA' || p.state === 'NOTIFICADA'),
    [proposals]
  );
  const activeServices = useMemo(
    () => services.filter((s) => s.status !== 'CONCLUIDO' && s.status !== 'CANCELADO'),
    [services]
  );

  const handleRegisterVehicle = async () => {
    if (
      !newVehicleCategory ||
      !newVehicleBrand ||
      !newVehicleModel ||
      !newVehiclePlate ||
      !newVehicleCapacity
    ) {
      alert('Preencha categoria, marca, modelo, matrícula e capacidade.');
      return;
    }
    setRegistering(true);
    try {
      await S.saveCargoVehicle({
        id: '',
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
      setNewVehicleCategory('');
      setNewVehicleBrand('');
      setNewVehicleModel('');
      setNewVehiclePlate('');
      setNewVehicleColor('');
      setNewVehicleCapacity('');
      setNewVehicleTonnage('');
      setNewVehicleDesc('');
    } finally {
      setRegistering(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Painel do transportador</h2>
        <div className="grid sm:grid-cols-3 gap-3 text-sm mb-4">
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Viaturas na frota</div>
            <div className="font-bold text-[#0A2F5A]">{vehicles.length}</div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Propostas activas</div>
            <div className="font-bold text-[#0A2F5A]">{activeProposals.length}</div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Serviços em curso</div>
            <div className="font-bold text-[#0A2F5A]">{activeServices.length}</div>
          </div>
        </div>

        <h3 className="font-bold text-sm mb-3">Registar nova viatura</h3>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              value={newVehicleCategory}
              onChange={(e) => setNewVehicleCategory(e.target.value as CargoVehicleCategory)}
            >
              <option value="">Escolher</option>
              {CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Marca</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Marca"
              value={newVehicleBrand}
              onChange={(e) => setNewVehicleBrand(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Modelo</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Modelo"
              value={newVehicleModel}
              onChange={(e) => setNewVehicleModel(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Matrícula</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Matrícula"
              value={newVehiclePlate}
              onChange={(e) => setNewVehiclePlate(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Cor</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Cor"
              value={newVehicleColor}
              onChange={(e) => setNewVehicleColor(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Capacidade (kg)</label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="kg"
              value={newVehicleCapacity}
              onChange={(e) => setNewVehicleCapacity(e.target.value)}
            />
          </div>
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mb-4">
          <div className="col-span-2">
            <label className="block text-xs font-medium text-gray-600 mb-1">Descrição</label>
            <input
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="Descrição da viatura"
              value={newVehicleDesc}
              onChange={(e) => setNewVehicleDesc(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Tonelagem</label>
            <input
              type="number"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="toneladas"
              value={newVehicleTonnage}
              onChange={(e) => setNewVehicleTonnage(e.target.value)}
            />
          </div>
        </div>
        <button
          onClick={handleRegisterVehicle}
          disabled={registering}
          className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80]"
        >
          {registering ? 'A registar...' : 'Registar viatura'}
        </button>
      </div>

      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-sm mb-3">Minhas viaturas</h3>
        {vehicles.length === 0 ? (
          <p className="text-sm text-gray-500">
            Ainda não registou nenhuma viatura. Registe acima para começar a receber propostas.
          </p>
        ) : (
          <div className="grid gap-3">
            {vehicles.map((v) => (
              <div key={v.id} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-sm">{v.brand} {v.model}</span>
                  <Pill
                    className={
                      v.subscriptionStatus === 'ativa' &&
                      v.operationalStatus === 'disponivel'
                        ? 'bg-green-50 text-green-700 border-green-200'
                        : 'bg-orange-50 text-orange-700 border-orange-200'
                    }
                  >
                    {v.subscriptionStatus === 'ativa' && v.operationalStatus === 'disponivel'
                      ? 'Disponível'
                      : 'Indisponível / Sem subscrição'}
                  </Pill>
                </div>
                <div className="text-xs text-gray-600 space-y-1">
                  <div>Matrícula: {v.plateNumber}</div>
                  <div>Categoria: {v.category}</div>
                  <div>Capacidade: {v.capacityKg} kg</div>
                  <div>Subscrição: {v.subscriptionStatus}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h3 className="font-bold text-sm mb-3 flex items-center justify-between">
          Propostas recebidas
          <button
            onClick={onRequest}
            className="text-xs text-[#FF6B00] font-medium hover:underline"
          >
            Fazer uma nova solicitação
          </button>
        </h3>
        {activeProposals.length === 0 ? (
          <p className="text-sm text-gray-500">Não tem propostas activas neste momento.</p>
        ) : (
          <div className="space-y-3">
            {activeProposals.map((p) => {
              const req = requests.find((r) => r.id === p.requestId);
              return (
                <div
                  key={p.id}
                  className="border border-gray-200 rounded-lg p-3 bg-white"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-semibold text-sm">{p.companyName}</span>
                    <Pill className="bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20">
                      {CARGO_PROPOSAL_STATES_LABELS[p.state]}
                    </Pill>
                  </div>
                  <div className="text-xs text-gray-600 space-y-1">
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
                    <button
                      onClick={() => S.acceptCargoProposal(p)}
                      className="flex-1 bg-green-600 text-white text-xs py-2 rounded-lg font-semibold hover:bg-green-700"
                    >
                      Aceitar proposta
                    </button>
                    <button
                      onClick={() =>
                        S.cancelCargoProposal({ proposal: p, by: 'transporter' })
                      }
                      className="px-3 py-2 text-xs border border-gray-300 rounded-lg font-semibold hover:bg-gray-50"
                    >
                      Cancelar
                    </button>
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
  const active = useMemo(
    () =>
      proposals.filter(
        (p) => p.state === 'ATIVA' || p.state === 'NOTIFICADA' || p.state === 'ACEITE'
      ),
    [proposals]
  );

  if (active.length === 0) {
    return (
      <section className="bg-white p-8 rounded-xl border border-gray-200 text-center text-gray-500">
        <Truck size={40} className="mx-auto mb-4 opacity-40" />
        <h3 className="font-bold text-[#0A2F5A] mb-2">Nenhuma proposta activa</h3>
        <p className="text-sm">
          As propostas das transportadoras aparecem aqui assim que forem activadas.
        </p>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <h2 className="font-bold text-lg">Propostas recebidas</h2>
      <div className="space-y-3">
        {active.map((p) => {
          const req = requests.find((r) => r.id === p.requestId);
          const company = companies.find((c) => c.mf === p.companyMf);
          const vehicle = vehicles.find((v) => v.id === p.vehicleId);
          const isAceite = p.state === 'ACEITE';
          return (
            <div key={p.id} className="border border-gray-200 rounded-xl p-4 bg-white">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <span className="font-bold text-base">{company?.companyName || p.companyName}</span>
                  <span className="ml-2 text-xs text-gray-500">MF: {p.companyMf}</span>
                </div>
                <Pill className={isAceite ? 'bg-green-50 text-green-700 border-green-200' : 'bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20'}>
                  {CARGO_PROPOSAL_STATES_LABELS[p.state]}
                </Pill>
              </div>
              <div className="grid sm:grid-cols-4 gap-3 text-xs mb-3">
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Viatura</div>
                  <div className="font-medium">{vehicle ? `${vehicle.brand} ${vehicle.model}` : '-'}</div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Categoria</div>
                  <div className="font-medium">{vehicle?.category || '-'}</div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Capacidade</div>
                  <div className="font-medium">{vehicle ? vehicle.capacityKg : '-'} kg</div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Preço</div>
                  <div className="font-bold text-[#0A2F5A]">
                    {p.price.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}
                  </div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Prazo</div>
                  <div className="font-medium">{p.estimatedDays} dia(s)</div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Nº sequencial</div>
                  <div className="font-medium">#{p.sequentialNumber}</div>
                </div>
                <div>
                  <div className="text-gray-500 text-[10px] uppercase">Submetida</div>
                  <div className="font-medium text-[11px]">{formatDate(p.submittedAt)}</div>
                </div>
              </div>
              {p.additionalConditions && (
                <div className="text-xs text-gray-600 mb-3">
                  Condições: {p.additionalConditions}
                </div>
              )}
              <div className="flex gap-2">
                {!isAceite && (
                  <button
                    onClick={() => onAccept(p)}
                    className="flex-1 bg-[#0A2F5A] text-white text-xs py-2 rounded-lg font-semibold hover:bg-[#0a3a80]"
                  >
                    ACEITAR PROPOSTA
                  </button>
                )}
                <button
                  onClick={() => onCancel(p)}
                  className="px-3 py-2 text-xs border border-gray-300 rounded-lg font-semibold hover:bg-gray-50"
                >
                  CANCELAR PROPOSTA
                </button>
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

  const isClient = service.clientMf; // current user would be client
  const isTransporter = service.companyMf;

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <button
          className="text-[#0A2F5A] hover:text-[#FF6B00] text-sm font-medium"
          onClick={onBack}
          aria-label="Voltar"
        >
          ← Voltar
        </button>
      </div>

      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Serviço de transporte</h2>
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div>
            <div className="text-xs text-gray-500">Empresa</div>
            <div className="font-medium">{service.companyName}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Cliente</div>
            <div className="font-medium">{service.clientName}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Viatura</div>
            <div className="font-medium">{service.vehicleLabel}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Preço acordado</div>
            <div className="font-bold text-[#0A2F5A]">
              {service.agreedPrice.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Origem</div>
            <div className="font-medium text-sm">{service.pickupLocation}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Destino</div>
            <div className="font-medium text-sm">{service.destination}</div>
          </div>
          <div>
            <div className="text-xs text-gray-500">Estado</div>
            <div className="font-medium text-sm">
              <Pill
                className={
                  service.status === 'CONCLUIDO'
                    ? 'bg-green-50 text-green-700 border-green-200'
                    : 'bg-[#0A2F5A]/10 text-[#0A2F5A] border-[#0A2F5A]/20'
                }
              >
                {service.status}
              </Pill>
            </div>
          </div>
        </div>

        {!service.pinValidated && service.status === 'GERADO' && (
          <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={16} className="text-orange-600" />
              <span className="font-bold text-orange-800 text-sm">Validação por PIN</span>
            </div>
            <p className="text-sm text-orange-700 mb-3">
              O cliente recebeu um PIN de 4 dígitos por SMS. No local de recolha, o cliente
              fornece o PIN e o transportador valida aqui para iniciar o serviço.
            </p>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={4}
                className="w-24 border border-gray-300 rounded-lg px-3 py-2 text-center text-lg font-mono focus:ring-2 focus:ring-[#0A2F5A] outline-none"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="PIN"
              />
              <button
                onClick={() => onValidatePin(service.id, pin)}
                disabled={validating || pin.length !== 4}
                className="flex-1 bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80]"
              >
                {validating ? 'Validando...' : 'Validar PIN'}
              </button>
            </div>
          </div>
        )}

        {service.pinValidated && service.status !== 'CONCLUIDO' && service.deliveryRegisteredAt === null && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <Truck size={16} className="text-blue-600" />
              <span className="font-bold text-blue-800 text-sm">Registo de entrega</span>
            </div>
            <p className="text-sm text-blue-700 mb-3">
              O PIN foi validado. Agora registre a entrega da mercadoria no destino.
            </p>
            <div className="space-y-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Fotografias da entrega (opcional)
              </label>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={(e) =>
                  setDeliveryPhotos(Array.from(e.target.files || []))
                }
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none"
              />
              {deliveryPhotos.length > 0 && (
                <p className="text-xs text-gray-500">{deliveryPhotos.length} imagem(ns)</p>
              )}
              <button
                onClick={async () => {
                  setRegisteringDelivery(true);
                  try {
                    const uploaded: string[] = [];
                    for (const f of deliveryPhotos) {
                      const storageRef = ref(
                        storage,
                        `cargo_deliveries/${service.id}/${Date.now()}_${f.name.replace(/\s+/g, '_')}`
                      );
                      await uploadBytes(storageRef, f);
                      uploaded.push(await getDownloadURL(storageRef));
                    }
                    await onRegisterDelivery(service.id, uploaded);
                  } finally {
                    setRegisteringDelivery(false);
                  }
                }}
                disabled={registeringDelivery}
                className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80]"
              >
                {registeringDelivery ? 'A registar entrega...' : 'Registrar entrega'}
              </button>
            </div>
          </div>
        )}

        {!service.clientConfirmedAt && service.deliveryRegisteredAt && service.status !== 'CONCLUIDO' && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle size={16} className="text-green-600" />
              <span className="font-bold text-green-800 text-sm">Confirmação de recepção</span>
            </div>
            <p className="text-sm text-green-700 mb-3">
              A entrega foi registada. Confirme que recebeu a mercadoria para concluir o serviço.
            </p>
            <button
              onClick={() => onConfirm(service.id, 'client')}
              className="w-full bg-green-600 text-white text-sm font-semibold py-2 rounded-lg hover:bg-green-700"
            >
              Confirmar recepção da mercadoria
            </button>
          </div>
        )}

        {!service.transporterConfirmedAt && service.clientConfirmedAt && service.status !== 'CONCLUIDO' && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
            <p className="text-sm text-blue-700 mb-3">
              O cliente confirmou a recepção. Confirme a conclusão do serviço do seu lado.
            </p>
            <button
              onClick={() => onConfirm(service.id, 'transporter')}
              className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg hover:bg-[#0a3a80]"
            >
              Confirmar conclusão do serviço
            </button>
          </div>
        )}

        {service.status === 'CONCLUIDO' && (
          <div className="bg-green-100 border border-green-200 rounded-lg p-4 mb-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle size={16} className="text-green-700" />
              <span className="font-bold text-green-800 text-sm">Serviço concluído</span>
            </div>
            <p className="text-sm text-green-700 mb-3">
              Serviço concluído com sucesso. Avalie a experiência.
            </p>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs text-gray-600">Classificação:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  onClick={() => setRating(n)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    rating >= n
                      ? 'bg-yellow-400 text-white'
                      : 'bg-gray-100 text-gray-400 hover:bg-yellow-300'
                  }`}
                >
                  {n}
                </button>
              ))}
              <label className="flex items-center gap-1 ml-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={recommend}
                  onChange={(e) => setRecommend(e.target.checked)}
                  className="rounded text-[#0A2F5A] focus:ring-[#0A2F5A]"
                />
                Recomendar empresa
              </label>
            </div>
            <button
              onClick={async () => {
                if (rating === 0) {
                  alert('Selecione uma classificação.');
                  return;
                }
                setReviewing(true);
                try {
                  await onReview({
                    serviceId: service.id,
                    companyMf: service.companyMf,
                    clientMf: service.clientMf,
                    rating,
                    recommendation: recommend,
                  });
                } finally {
                  setReviewing(false);
                }
              }}
              disabled={reviewing || rating === 0}
              className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2 rounded-lg disabled:opacity-60 hover:bg-[#0a3a80]"
            >
              {reviewing ? 'A avaliar...' : 'Enviar avaliação'}
            </button>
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
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-md h-full bg-white shadow-2xl flex flex-col">
        <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
          <h2 className="font-bold text-[#0A2F5A]">Notificações</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-900" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {notifications.length === 0 ? (
            <div className="text-center py-10 text-gray-500 text-sm">
              Sem notificações.
            </div>
          ) : (
            <div className="space-y-3">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onMarkRead(n.id)}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                    !n.read
                      ? 'bg-blue-50 border-blue-200'
                      : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                  }`}
                >
                  <div className="flex items-start gap-2 mb-1">
                    <div className={`flex-shrink-0 w-2 h-2 rounded-full ${!n.read ? 'bg-[#FF6B00]' : 'bg-gray-400'} mt-1`} />
                    <span className="text-xs font-semibold text-[#0A2F5A]">{n.type}</span>
                  </div>
                  <div className="text-sm text-gray-700 mb-1">{n.message}</div>
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-gray-500">{formatDate(n.createdAt)}</span>
                    {!n.read && <span className="text-[10px] text-[#0A2F5A] font-medium">Não lida</span>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="px-4 py-3 border-t border-gray-200 text-right">
          <button
            onClick={onClose}
            className="text-sm text-[#0A2F5A] font-medium hover:underline"
          >
            Fechar
          </button>
        </div>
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
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-bold text-lg">Minhas notificações</h2>
          <span className={`text-xs font-semibold px-2 py-1 rounded-full ${
            unreadCount > 0 ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-600'
          }`}>
            {unreadCount} não lida(s)
          </span>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            Sem notificações neste momento.
          </p>
        ) : (
          <div className="space-y-3">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => onMarkRead(n.id)}
                className={`p-3 rounded-lg border cursor-pointer transition-colors ${
                  !n.read
                    ? 'bg-blue-50 border-blue-200'
                    : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <div className="flex items-start gap-2 mb-1">
                  <span className="text-xs font-semibold text-[#0A2F5A]">{n.type}</span>
                  {!n.read && <span className="ml-auto text-[10px] bg-[#FF6B00] text-white px-1.5 rounded">Não lida</span>}
                </div>
                <div className="text-sm text-gray-700 mb-1">{n.message}</div>
                <div className="text-[10px] text-gray-500">{formatDate(n.createdAt)}</div>
              </div>
            ))}
          </div>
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
      <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="font-bold text-lg mb-4">Painel Administrativo — Transporte de Mercadorias</h2>
        <div className="grid sm:grid-cols-4 gap-3 text-sm mb-6">
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Empresas</div>
            <div className="font-bold text-[#0A2F5A]">{companies.length}</div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Viaturas</div>
            <div className="font-bold text-[#0A2F5A]">{vehicles.length}</div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Solicitações</div>
            <div className="font-bold text-[#0A2F5A]">{requests.length}</div>
          </div>
          <div className="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <div className="text-xs text-blue-600 font-semibold mb-1">Serviços concluídos</div>
            <div className="font-bold text-[#0A2F5A]">{concluidas}</div>
          </div>
        </div>

        <h3 className="font-bold text-sm mb-3">Configurar categorias de viatura (créditos/mês)</h3>
        <div className="grid sm:grid-cols-3 gap-3 mb-6">
          {CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
            <div key={c.key} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
              <div className="font-semibold text-sm">{c.name}</div>
              <div className="text-xs text-gray-600">{c.monthlyCredits} créditos/mês</div>
              <div className="text-[10px] text-gray-400 mt-1">{c.active ? 'Activa' : 'Desactivada'}</div>
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Categoria</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              value={configCategory}
              onChange={(e) => setConfigCategory(e.target.value as CargoVehicleCategory)}
            >
              <option value="">Escolher categoria</option>
              {CARGO_VEHICLE_CATEGORY_DEFAULTS.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Créditos/mês</label>
            <input
              type="number"
              min="250"
              max="2500"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-[#0A2F5A] outline-none"
              placeholder="250-2500"
              value={configCredits}
              onChange={(e) => setConfigCredits(e.target.value)}
            />
          </div>
        </div>
        <button
          className="w-full bg-[#0A2F5A] text-white text-sm font-semibold py-2.5 rounded-lg mt-3 hover:bg-[#0a3a80]"
          onClick={() => {
            alert('Configuração guardada (exemplo: usar saveCargoAdminConfig no serviço).');
          }}
        >
          Guardar configuração
        </button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <h3 className="font-bold text-sm mb-3">Últimas solicitações</h3>
          {requests.slice(0, 5).map((r) => (
            <div key={r.id} className="text-xs text-gray-600 mb-2">
              <div className="font-medium">{r.cargoType}</div>
              <div>{r.pickupLocation} → {r.destination}</div>
              <div className="text-[10px] text-gray-500">{CARGO_REQUEST_STATUS_LABELS[r.status]}</div>
            </div>
          ))}
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <h3 className="font-bold text-sm mb-3">Últimas propostas</h3>
          {proposals.slice(0, 5).map((p) => (
            <div key={p.id} className="text-xs text-gray-600 mb-2">
              <div className="font-medium">{p.companyName}</div>
              <div>{p.price.toLocaleString('pt-MZ', { style: 'currency', currency: 'MZN' })}</div>
              <div className="text-[10px] text-gray-500">{CARGO_PROPOSAL_STATES_LABELS[p.state]}</div>
            </div>
          ))}
        </div>
        <div className="bg-white p-4 rounded-xl border border-gray-200">
          <h3 className="font-bold text-sm mb-3">Serviços concluídos</h3>
          <div className="text-2xl font-bold text-[#0A2F5A]">{concluidas}</div>
          <div className="text-xs text-gray-500 mt-1">com validação de PIN e entrega confirmada</div>
        </div>
      </div>
    </section>
  );
}
