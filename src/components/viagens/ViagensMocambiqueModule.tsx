import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bus,
  Calendar,
  Clock,
  MapPin,
  Search,
  Shield,
  Ticket,
  Users,
} from 'lucide-react';
import { getProvinces } from '../../data/mozambiqueLocations';
import { MozUser } from '../../types/mozfacil';
import {
  VIAGENS_DEFAULT_ADMIN_CONFIG,
  ViagensAdminConfig,
  ViagensAuditEntry,
  ViagensBoardingValidationLog,
  ViagensCarrier,
  ViagensDigitalTicket,
  ViagensFinancialTransaction,
  ViagensReservation,
  ViagensSearchFilters,
  ViagensTrip,
  ViagensUserTab,
  ViagensVehicle,
} from '../../types/viagens';
import {
  buildMzfPassengerDigitalId,
  computeTripAvailableSeats,
  filterAvailableTrips,
  formatViagensMzn,
} from '../../utils/viagensLogic';
import { StandardModuleSearchBar } from '../StandardModuleSearchBar';
import { useStandardModuleSearch } from '../../hooks/useStandardModuleSearch';
import { normalizeMfQueryCode } from '../../utils/standardizedSearchLogic';
import {
  subscribeActiveTrips,
  subscribeAllCarriersAdmin,
  subscribeAllReservationsAdmin,
  subscribeAllTicketsAdmin,
  subscribeAllTransactionsAdmin,
  subscribeAllTripsAdmin,
  subscribeApprovedCarriers,
  subscribeCarrierBoardingLogs,
  subscribeCarrierReservations,
  subscribeCarrierTickets,
  subscribeCarrierTrips,
  subscribeCarrierVehicles,
  subscribeOwnerCarriers,
  subscribePassengerReservations,
  subscribePassengerTickets,
  subscribeViagensAdminConfig,
  subscribeViagensAuditLogsAdmin,
} from '../../services/viagensService';
import { ViagensReservationFlowModal } from './ViagensReservationFlowModal';
import { ViagensMyTickets } from './ViagensMyTickets';
import { ViagensCarrierPanel } from './ViagensCarrierPanel';
import { ViagensAdminPanel } from './ViagensAdminPanel';
import { ViagensFloatingWhatsApp } from './ViagensFloatingWhatsApp';

interface ViagensMocambiqueModuleProps {
  currentUserId: string;
  currentUserName: string;
  currentUserEmail: string;
  currentUserPhone: string;
  mozUser: MozUser | null;
  isAdmin: boolean;
  onRequireAuth: () => void;
  onBackToExplore: () => void;
}

export const ViagensMocambiqueModule: React.FC<ViagensMocambiqueModuleProps> = ({
  currentUserId,
  currentUserName,
  currentUserEmail,
  currentUserPhone,
  mozUser,
  isAdmin,
  onRequireAuth,
  onBackToExplore,
}) => {
  const provinces = useMemo(() => getProvinces(), []);
  const passengerMzfId = useMemo(
    () => buildMzfPassengerDigitalId(mozUser, currentUserId),
    [mozUser, currentUserId]
  );

  const [activeTab, setActiveTab] = useState<ViagensUserTab>('search');
  const [adminConfig, setAdminConfig] = useState<ViagensAdminConfig>(
    VIAGENS_DEFAULT_ADMIN_CONFIG
  );
  const [approvedCarriers, setApprovedCarriers] = useState<ViagensCarrier[]>([]);
  const [activeTrips, setActiveTrips] = useState<ViagensTrip[]>([]);

  // Passenger state
  const [passengerReservations, setPassengerReservations] = useState<ViagensReservation[]>([]);
  const [passengerTickets, setPassengerTickets] = useState<ViagensDigitalTicket[]>([]);

  // Carrier owner state
  const [ownerCarriers, setOwnerCarriers] = useState<ViagensCarrier[]>([]);
  const [carrierVehicles, setCarrierVehicles] = useState<ViagensVehicle[]>([]);
  const [carrierTrips, setCarrierTrips] = useState<ViagensTrip[]>([]);
  const [carrierReservations, setCarrierReservations] = useState<ViagensReservation[]>([]);
  const [carrierTickets, setCarrierTickets] = useState<ViagensDigitalTicket[]>([]);
  const [carrierBoardingLogs, setCarrierBoardingLogs] = useState<
    ViagensBoardingValidationLog[]
  >([]);

  // Admin state
  const [adminCarriers, setAdminCarriers] = useState<ViagensCarrier[]>([]);
  const [adminTrips, setAdminTrips] = useState<ViagensTrip[]>([]);
  const [adminReservations, setAdminReservations] = useState<ViagensReservation[]>([]);
  const [adminTickets, setAdminTickets] = useState<ViagensDigitalTicket[]>([]);
  const [adminTransactions, setAdminTransactions] = useState<ViagensFinancialTransaction[]>([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState<ViagensAuditEntry[]>([]);

  // Search state (clean 4 initial fields + search button)
  const [searchFilters, setSearchFilters] = useState<ViagensSearchFilters>({
    originProvince: '',
    destinationProvince: '',
    departureDate: '',
    passengerCount: 1,
  });
  const [appliedFilters, setAppliedFilters] = useState<ViagensSearchFilters>({
    originProvince: '',
    destinationProvince: '',
    departureDate: '',
    passengerCount: 1,
  });
  const [hasSearched, setHasSearched] = useState(false);

  // StandardModuleSearchBar integration for MF code search
  const standardSearch = useStandardModuleSearch({
    items: [
      ...approvedCarriers.map(c => ({
        ...c,
        publicationStatus: 'published' as const,
        province: c.province,
        district: c.district,
        neighborhood: '',
      })),
      ...activeTrips.map(t => ({
        ...t,
        publicationStatus: 'published' as const,
        province: t.originProvince,
        district: '',
        neighborhood: '',
      })),
    ],
    itemType: 'viagens',
    currentUserId,
    currentUserMfCode: mozUser?.mfCode || '',
    onOpenDetail: (item) => {
      if ('tripId' in item || 'departureDate' in item) {
        setBookingModalTrip(item as ViagensTrip);
      }
    },
  });

  // Active Booking Modal
  const [bookingModalTrip, setBookingModalTrip] = useState<ViagensTrip | null>(null);
  const [bookingModalReservation, setBookingModalReservation] =
    useState<ViagensReservation | null>(null);

  useEffect(() => {
    const unsubs = [
      subscribeViagensAdminConfig(setAdminConfig),
      subscribeApprovedCarriers(setApprovedCarriers),
      subscribeActiveTrips(setActiveTrips),
    ];
    return () => unsubs.forEach((u) => u());
  }, []);

  useEffect(() => {
    if (!currentUserId) {
      setPassengerReservations([]);
      setPassengerTickets([]);
      setOwnerCarriers([]);
      setCarrierVehicles([]);
      setCarrierTrips([]);
      setCarrierReservations([]);
      setCarrierTickets([]);
      setCarrierBoardingLogs([]);
      return;
    }

    const unsubs = [
      subscribePassengerReservations(currentUserId, setPassengerReservations),
      subscribePassengerTickets(currentUserId, setPassengerTickets),
      subscribeOwnerCarriers(currentUserId, setOwnerCarriers),
      subscribeCarrierVehicles(currentUserId, setCarrierVehicles),
      subscribeCarrierTrips(currentUserId, setCarrierTrips),
      subscribeCarrierReservations(currentUserId, setCarrierReservations),
      subscribeCarrierTickets(currentUserId, setCarrierTickets),
      subscribeCarrierBoardingLogs(currentUserId, setCarrierBoardingLogs),
    ];
    return () => unsubs.forEach((u) => u());
  }, [currentUserId]);

  const reloadViagensAdminData = React.useCallback(() => {
    if (!isAdmin) return () => {};
    const unsubs = [
      subscribeAllCarriersAdmin(setAdminCarriers),
      subscribeAllTripsAdmin(setAdminTrips),
      subscribeAllReservationsAdmin(setAdminReservations),
      subscribeAllTicketsAdmin(setAdminTickets),
      subscribeAllTransactionsAdmin(setAdminTransactions),
      subscribeViagensAuditLogsAdmin(setAdminAuditLogs),
    ];
    return () => unsubs.forEach((u) => u());
  }, [isAdmin]);

  useEffect(() => reloadViagensAdminData(), [reloadViagensAdminData]);

  const carriersById = useMemo(() => {
    const map: Record<string, ViagensCarrier> = {};
    for (const c of approvedCarriers) map[c.id] = c;
    for (const c of ownerCarriers) map[c.id] = c;
    for (const c of adminCarriers) map[c.id] = c;
    return map;
  }, [approvedCarriers, ownerCarriers, adminCarriers]);

  const matchingTrips = useMemo(() => {
    return filterAvailableTrips(activeTrips, appliedFilters, carriersById);
  }, [activeTrips, appliedFilters, carriersById]);

  // Keep reservation modal live-synced with Firestore updates (e.g., Admin confirms Stage 1 or Carrier issues Ticket)
  const liveModalReservation = useMemo(() => {
    if (!bookingModalReservation) return null;
    return (
      passengerReservations.find((r) => r.id === bookingModalReservation.id) ||
      bookingModalReservation
    );
  }, [bookingModalReservation, passengerReservations]);

  const liveModalTicket = useMemo(() => {
    if (!liveModalReservation?.ticketId) return null;
    return passengerTickets.find((t) => t.id === liveModalReservation.ticketId) || null;
  }, [liveModalReservation, passengerTickets]);

  const activeSupportMfCode = useMemo(() => {
    const validTicket = passengerTickets.find((t) => t.status === 'valid');
    if (validTicket) return validTicket.mfCode;
    const activeRes = passengerReservations.find(
      (r) => r.mfCode || (r.stage !== 'cancelled' && r.stage !== 'expired')
    );
    return activeRes?.mfCode || activeRes?.id || null;
  }, [passengerTickets, passengerReservations]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedFilters({ ...searchFilters });
    setHasSearched(true);
  };

  return (
    <div className="min-h-[82vh] bg-[#F8FAFC] rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden pb-24 sm:pb-16">
      {/* Corporate Navy & Orange Header */}
      <header className="bg-[#0A2F5A] text-white px-4 sm:px-6 py-4 border-b-4 border-[#FF6B00]">
        <div className="max-w-5xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onBackToExplore}
                aria-label="Voltar ao Explore"
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Bus className="w-5 h-5 text-[#FF6B00] shrink-0" />
                  <h1 className="text-lg sm:text-xl font-black tracking-tight truncate">
                    VIAGENS MOÇAMBIQUE
                  </h1>
                </div>
                <p className="text-xs text-orange-300 font-semibold">
                  A sua viagem começa aqui.
                </p>
              </div>
            </div>

            {currentUserId && (
              <div className="hidden sm:flex flex-col items-end text-right text-xs">
                <span className="text-blue-200 font-semibold">Identidade Digital MZF</span>
                <span className="font-mono font-bold text-white">{passengerMzfId}</span>
              </div>
            )}
          </div>

          {/* Primary Module Navigation Tabs */}
          <nav
            aria-label="Navegação Viagens Moçambique"
            className="flex flex-wrap items-center gap-1.5"
          >
            {[
              { id: 'search' as const, label: 'Pesquisar', icon: Search },
              { id: 'my_trips' as const, label: 'Minhas Viagens', icon: Ticket },
              { id: 'carrier' as const, label: 'Transportadora', icon: Bus },
              ...(isAdmin
                ? [{ id: 'admin' as const, label: 'Administração', icon: Shield }]
                : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#FF6B00] text-white shadow-sm'
                      : 'bg-white/10 text-blue-100 hover:bg-white/20'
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

      {/* Main Content Container */}
      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-5 space-y-5">
        {/* TAB 1: SEARCH & DISCOVERY (CLEAN 4 FIELDS INITIAL INTERFACE) */}
        {activeTab === 'search' && (
          <div className="space-y-5">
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

            <form
              onSubmit={handleSearchSubmit}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Origem
                  </label>
                  <select
                    value={searchFilters.originProvince}
                    onChange={(e) =>
                      setSearchFilters((prev) => ({ ...prev, originProvince: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#FF6B00]"
                  >
                    <option value="">Todas as províncias</option>
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Destino
                  </label>
                  <select
                    value={searchFilters.destinationProvince}
                    onChange={(e) =>
                      setSearchFilters((prev) => ({
                        ...prev,
                        destinationProvince: e.target.value,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#FF6B00]"
                  >
                    <option value="">Todas as províncias</option>
                    {provinces.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Data
                  </label>
                  <input
                    type="date"
                    value={searchFilters.departureDate}
                    onChange={(e) =>
                      setSearchFilters((prev) => ({ ...prev, departureDate: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#FF6B00]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0A2F5A] mb-1">
                    Número de passageiros
                  </label>
                  <select
                    value={searchFilters.passengerCount}
                    onChange={(e) =>
                      setSearchFilters((prev) => ({
                        ...prev,
                        passengerCount: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:border-[#FF6B00]"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <option key={num} value={num}>
                        {num} {num === 1 ? 'passageiro' : 'passageiros'}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] px-6 py-3 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white font-black text-sm tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm"
              >
                <Search className="w-4 h-4" />
                <span>PESQUISAR VIAGENS</span>
              </button>
            </form>

            {/* Compact Trip Results List */}
            <div className="space-y-3">
              {matchingTrips.length > 0 ? (
                matchingTrips.map((trip) => {
                  const availSeats = computeTripAvailableSeats(trip);
                  return (
                    <article
                      key={trip.id}
                      className="bg-white rounded-2xl border border-slate-200 hover:border-[#FF6B00]/60 transition-colors p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs"
                    >
                      {/* Carrier + Route */}
                      <div className="flex items-start gap-3 min-w-0">
                        {trip.carrierLogoUrl ? (
                          <img
                            src={trip.carrierLogoUrl}
                            alt={trip.carrierName}
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#0A2F5A] text-white flex items-center justify-center shrink-0">
                            <Bus className="w-6 h-6 text-[#FF6B00]" />
                          </div>
                        )}

                        <div className="min-w-0 space-y-1">
                          <h3 className="text-sm font-black text-[#0A2F5A] truncate">
                            {trip.carrierName}
                          </h3>
                          <p className="text-sm font-bold text-slate-800">
                            {trip.originProvince} → {trip.destinationProvince}
                          </p>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                            <span className="flex items-center gap-1 tabular-nums">
                              <Clock className="w-3.5 h-3.5 text-[#FF6B00]" />
                              Partida {trip.departureTime} · Chegada {trip.estimatedArrivalTime}
                            </span>
                            <span className="flex items-center gap-1 tabular-nums">
                              <Calendar className="w-3.5 h-3.5 text-[#0A2F5A]" />
                              {trip.departureDate}
                            </span>
                            <span className="flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-slate-400" />
                              {trip.originTerminal}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Price + Seats + Reserve */}
                      <div className="flex items-center justify-between md:justify-end gap-4 border-t md:border-t-0 border-slate-100 pt-3 md:pt-0 shrink-0">
                        <div className="md:text-right">
                          <strong className="text-lg font-black text-[#0A2F5A] tabular-nums block leading-tight">
                            {formatViagensMzn(trip.pricePerSeatMzn)}
                          </strong>
                          <span className="text-xs font-bold text-emerald-700 flex items-center md:justify-end gap-1 tabular-nums">
                            <Users className="w-3.5 h-3.5" />
                            {availSeats} lugares disponíveis
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setBookingModalReservation(null);
                            setBookingModalTrip(trip);
                          }}
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FF6B00] hover:bg-[#E05D00] text-white font-black text-xs tracking-wide transition-colors cursor-pointer shrink-0"
                        >
                          RESERVAR
                        </button>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                  <Bus className="w-9 h-9 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-[#0A2F5A]">
                    {hasSearched
                      ? 'Nenhuma viagem encontrada para os filtros selecionados.'
                      : 'Sem viagens publicadas no momento.'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Ajuste a origem, destino ou data, ou aceda ao separador Transportadora para publicar viagens interprovinciais.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: MINHAS VIAGENS */}
        {activeTab === 'my_trips' && (
          <ViagensMyTickets
            isAuthenticated={Boolean(currentUserId)}
            passengerMzfId={passengerMzfId}
            reservations={passengerReservations}
            tickets={passengerTickets}
            onResumeReservation={(res) => {
              const matchedTrip =
                activeTrips.find((t) => t.id === res.tripId) || null;
              setBookingModalTrip(matchedTrip);
              setBookingModalReservation(res);
            }}
            onRequireAuth={onRequireAuth}
          />
        )}

        {/* TAB 3: PAINEL DA TRANSPORTADORA */}
        {activeTab === 'carrier' && (
          <ViagensCarrierPanel
            isAuthenticated={Boolean(currentUserId)}
            userId={currentUserId}
            userName={currentUserName}
            userEmail={currentUserEmail}
            userPhone={currentUserPhone}
            adminConfig={adminConfig}
            carrier={ownerCarriers[0] || null}
            vehicles={carrierVehicles}
            trips={carrierTrips}
            reservations={carrierReservations}
            tickets={carrierTickets}
            boardingLogs={carrierBoardingLogs}
            onRequireAuth={onRequireAuth}
          />
        )}

        {/* TAB 4: PAINEL ADMINISTRATIVO MOZFÁCIL */}
        {activeTab === 'admin' && isAdmin && (
          <ViagensAdminPanel
            adminName={currentUserName || 'Administrador MOZFÁCIL'}
            config={adminConfig}
            carriers={adminCarriers}
            trips={adminTrips}
            reservations={adminReservations}
            tickets={adminTickets}
            transactions={adminTransactions}
            auditLogs={adminAuditLogs}
            onRefresh={reloadViagensAdminData}
          />
        )}
      </main>

      {/* Two-Step Reservation & Payment Modal */}
      {(bookingModalTrip || bookingModalReservation) && (
        <ViagensReservationFlowModal
          trip={bookingModalTrip}
          carrier={
            carriersById[
              bookingModalTrip?.carrierId || liveModalReservation?.carrierId || ''
            ] || null
          }
          existingReservation={liveModalReservation}
          issuedTicket={liveModalTicket}
          adminConfig={adminConfig}
          initialPassengerCount={appliedFilters.passengerCount || 1}
          passengerUserId={currentUserId}
          passengerMzfId={passengerMzfId}
          passengerName={currentUserName}
          passengerPhone={currentUserPhone}
          userCreditsBalance={mozUser?.creditsBalance ?? 0}
          onRequireAuth={onRequireAuth}
          onClose={() => {
            setBookingModalTrip(null);
            setBookingModalReservation(null);
          }}
        />
      )}

      {/* Official Floating WhatsApp MF Button */}
      <ViagensFloatingWhatsApp
        config={adminConfig}
        isAuthenticated={Boolean(currentUserId)}
        activeMfCode={activeSupportMfCode}
      />
    </div>
  );
};
