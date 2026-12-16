import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Phone,
  MessageCircle,
  Plus,
  X,
  CheckCircle2,
  MapPin,
  Camera,
  User,
  ShieldCheck,
  Navigation,
  Clock,
  Calendar,
  FileText,
  Upload,
  Search,
  Star,
  Bike,
  Share2,
  AlertTriangle,
} from 'lucide-react';
import {
  collection,
  doc,
  DocumentData,
  getDocs,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  setDoc,
  serverTimestamp,
  startAfter,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from '../data/mozambiqueLocations';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';
import { TxopelaProtectedTripConsole } from './TxopelaProtectedTripConsole';
import {
  buildGpsNavigationUrl,
  buildSafetyShareUrl,
  calculateDistanceMeters,
  compressImageDataUrl,
  formatApproximateDistance,
  generateSafetyCode,
  getDefaultProvinceCoordinates,
  parseGpsCoordinates,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  validateMozambiquePlate,
  verifyIdentityPhoto,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';

import type { ReferralLink } from '../types/mozfacil';
import {
  BareOrangeCheckmark,
  StylizedOrangeRIcon,
  TxopelaProfileModal,
} from './TxopelaProfileModal';
import {
  subscribeAllTxopelaRecommendations,
} from '../services/txopelaService';
import {
  computeDriverRecommendationsTotal,
  normalizeMozPhoneE164OrEmpty,
  type TxopelaRecommendationEntry,
  type TxopelaViewerIdentity,
} from '../utils/txopelaRecommendations';
import { DriverWorkspacePanel } from './moto_seguro/DriverWorkspacePanel';
import { PassengerTripWorkspace } from './moto_seguro/PassengerTripWorkspace';
import {
  calculateStarRatingAggregate,
  resolveDriverVerificationBreakdown,
  sanitizeDriverPublicProjection,
} from '../utils/motoSeguroMfLogic';
import type {
  DriverDocumentStatus,
  DriverPublicProjection,
  MotoSeguroRoundEntry,
  MotoSeguroSosIncident,
  MotoSeguroStarRating,
  MotoSeguroTrip,
} from '../types/motoSeguroMf';
import {
  subscribeDriverRounds,
  subscribeParticipantStarRatings,
  subscribePublicDriverStarRatings,
  subscribeTripSosIncidents,
  subscribeTripsForParticipant,
} from '../services/motoSeguroMfService';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import {
  findDirectMatchByMfCode,
  matchesHierarchicalLocation,
  normalizeMfQueryCode,
} from '../utils/standardizedSearchLogic';

export interface TxopelaProvider {
  id: string;
  ownerId?: string;
  ownerPhoneE164?: string;
  mfCode?: string;
  fullName: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  plateNumber: string;
  brand: string;
  vehicleModel?: string;
  province: string;
  district: string;
  neighborhood: string;
  streetOrAvenue?: string;
  gpsLocation?: string;
  servicesDescription: string;
  openingTime: string;
  closingTime: string;
  workingDays: string[];
  phone: string;
  whatsapp: string;
  photo: string;
  vehiclePhoto?: string;
  verificationCode?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  biStatus?: DriverDocumentStatus;
  licenseStatus?: DriverDocumentStatus;
  vehicleStatus?: DriverDocumentStatus;
  rating: number;
  ratingCount?: number;
  recommendationsCount?: number;
  roundsTotal?: number;
  tripsCount: number;
  baseFareMzn: number;
  verified: boolean;
}

interface TxopelaMotoTaxiModuleProps {
  currentUserId?: string;
  currentUserName?: string;
  currentUserPhone?: string;
  currentUserMfCode?: string;
  currentUserSafetySharingAutoEnabled?: boolean;
  isRegisteredUser?: boolean;
  isAdmin?: boolean;
  ownReferralLink?: ReferralLink | null;
  initialProviderId?: string | null;
  familyTrackingToken?: string | null;
  onClearFamilyTrackingToken?: () => void;
  onRequireAuth?: () => void;
  onBackToExplore?: () => void;
  onNavigateUtenteRegistration?: () => void;
  onOpenCreditTopUp?: () => void;
}

const MOTORCYCLE_BRANDS = [
  'Bajaj (Txopela / Boxer)',
  'TVS (King / HLX 150)',
  'Honda',
  'Yamaha',
  'Piaggio Ape (Txopela)',
  'Haojue / Lifan',
  'Dayun / Sanlg',
  'Outra Marca',
];

const WEEK_DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

const TIME_OPTIONS = [
  '05:00',
  '06:00',
  '07:00',
  '08:00',
  '09:00',
  '12:00',
  '17:00',
  '18:00',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
  '23:00',
  '24h',
];

const INITIAL_TXOPELA_PROVIDERS: TxopelaProvider[] = [
  {
    id: 'txopela-1',
    fullName: 'Mateus Bila',
    vehicleType: 'Moto Táxi',
    plateNumber: 'AKZ-412-MC',
    brand: 'Bajaj Boxer',
    vehicleModel: 'Bajaj Boxer 150',
    province: 'Maputo Cidade',
    district: 'Maputo',
    neighborhood: 'Alto Maé',
    gpsLocation: '-25.9662, 32.5738 (Maputo Cidade)',
    servicesDescription:
      'Transporte rápido de passageiros, entregas urgentes de encomendas e documentos em Maputo com capacete higienizado.',
    openingTime: '06:00',
    closingTime: '20:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 620 4410',
    whatsapp: '258846204410',
    emergencyContactName: 'Marta Bila',
    emergencyContactPhone: '+258 84 609 7711',
    emergencyContactRelation: 'Esposa',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    rating: 4.9,
    recommendationsCount: 240,
    tripsCount: 1560,
    baseFareMzn: 100,
    verified: true,
  },
  {
    id: 'txopela-2',
    fullName: 'Nelson Macuácua',
    vehicleType: 'Txopela (Tuk-Tuk)',
    plateNumber: 'ALJ-809-MC',
    brand: 'TVS (King / HLX 150)',
    vehicleModel: 'TVS King Deluxe',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Polana / Coop',
    gpsLocation: '-25.9585, 32.5912 (Maputo Cidade)',
    servicesDescription:
      'Txopela coberta para até 3 passageiros, corridas urbanas, compras de supermercado e deslocações familiares.',
    openingTime: '06:00',
    closingTime: '22:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
    phone: '+258 84 715 8830',
    whatsapp: '258847158830',
    emergencyContactName: 'Lúcia Macuácua',
    emergencyContactPhone: '+258 84 715 1120',
    emergencyContactRelation: 'Esposa',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    rating: 4.8,
    recommendationsCount: 184,
    tripsCount: 980,
    baseFareMzn: 150,
    verified: true,
  },
  {
    id: 'txopela-3',
    fullName: 'Abdul Momade',
    vehicleType: 'Moto Táxi',
    plateNumber: 'AMP-224-NP',
    brand: 'Haojue / Lifan',
    vehicleModel: 'Haojue 125',
    province: 'Nampula',
    district: 'Nampula',
    neighborhood: 'Muhala / Central',
    gpsLocation: '-15.1165, 39.2666 (Nampula)',
    servicesDescription:
      'Moto-táxi verificado em Nampula para transporte de passageiros, serviços bancários e entregas comerciais.',
    openingTime: '06:00',
    closingTime: '20:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 832 1955',
    whatsapp: '258848321955',
    emergencyContactName: 'Fátima Momade',
    emergencyContactPhone: '+258 84 832 4401',
    emergencyContactRelation: 'Irmã',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    rating: 4.9,
    recommendationsCount: 312,
    tripsCount: 1240,
    baseFareMzn: 50,
    verified: true,
  },
  {
    id: 'txopela-4',
    fullName: 'Joaquim Chissano Jr.',
    vehicleType: 'Txopela (Tuk-Tuk)',
    plateNumber: 'ABX-519-SF',
    brand: 'Bajaj (Txopela / Boxer)',
    vehicleModel: 'Bajaj RE',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Maquinino / Ponta Gêa',
    gpsLocation: '-19.8316, 34.8370 (Beira)',
    servicesDescription:
      'Transporte de passageiros em Txopela na cidade da Beira, terminal rodoviário, praias e mercados.',
    openingTime: '06:00',
    closingTime: '21:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 940 7721',
    whatsapp: '258849407721',
    emergencyContactName: 'Amélia Chissano',
    emergencyContactPhone: '+258 84 940 2289',
    emergencyContactRelation: 'Mãe',
    photo: '/assets/aistudio/explore_mod6_txopela.jpg',
    rating: 4.7,
    recommendationsCount: 146,
    tripsCount: 735,
    baseFareMzn: 100,
    verified: true,
  },
];

export const TxopelaMotoTaxiModule: React.FC<TxopelaMotoTaxiModuleProps> = ({
  currentUserId = '',
  currentUserName = '',
  currentUserPhone = '',
  currentUserMfCode = '',
  currentUserSafetySharingAutoEnabled = false,
  isRegisteredUser = false,
  isAdmin = false,
  ownReferralLink = null,
  initialProviderId = null,
  familyTrackingToken = null,
  onClearFamilyTrackingToken,
  onRequireAuth,
  onBackToExplore,
  onNavigateUtenteRegistration,
  onOpenCreditTopUp,
}) => {
  const [providers, setProviders] = useState<TxopelaProvider[]>(
    INITIAL_TXOPELA_PROVIDERS
  );
  const [dbRecommendations, setDbRecommendations] = useState<
    TxopelaRecommendationEntry[]
  >([]);
  const [participantTrips, setParticipantTrips] = useState<MotoSeguroTrip[]>([]);
  const [driverRoundEntries, setDriverRoundEntries] = useState<MotoSeguroRoundEntry[]>([]);
  const [publicDriverRatings, setPublicDriverRatings] = useState<MotoSeguroStarRating[]>([]);
  const [participantRatings, setParticipantRatings] = useState<MotoSeguroStarRating[]>([]);
  const [tripSosIncidents, setTripSosIncidents] = useState<MotoSeguroSosIncident[]>([]);
  const [selectedProfileProvider, setSelectedProfileProvider] =
    useState<TxopelaProvider | null>(null);
  const [activeTab, setActiveTab] = useState<
    | 'directory'
    | 'driver_workspace'
    | 'passenger_workspace'
    | 'protected_trip'
    | 'security_admin'
    | 'register'
  >('directory');
  const [selectedProtectedProvider, setSelectedProtectedProvider] =
    useState<TxopelaProvider>(INITIAL_TXOPELA_PROVIDERS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [mfCodeSearch, setMfCodeSearch] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [neighborhoodFilter, setNeighborhoodFilter] = useState<string>('');
  const [streetOrAvenueFilter, setStreetOrAvenueFilter] = useState<string>('');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: -25.9668,
    lng: 32.5762,
  });
  const [userGpsActive, setUserGpsActive] = useState(false);
  const [userLocationLabel, setUserLocationLabel] = useState('Maputo Cidade (Centro)');
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [sortByNearest, setSortByNearest] = useState(true);

  const viewerIdentity: TxopelaViewerIdentity = {
    userId: currentUserId || undefined,
    displayName: currentUserName || undefined,
    phone: currentUserPhone || undefined,
    isRegisteredUser,
  };

  // 13-Field Minimalist Mobile Registration Form State matching /assets/aistudio/image_877df0b2.png
  // 1. Foto de Perfil (Obrigatória + Verificação de Pessoa Real)
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string>('');
  const [profilePhotoVerified, setProfilePhotoVerified] = useState(false);
  const [profilePhotoStatus, setProfilePhotoStatus] = useState<string | null>(null);
  // 5. Província *, 6. Distrito/Município *, 7. Bairro *
  const [province, setProvince] = useState('Maputo Cidade');
  const [district, setDistrict] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  // 8. Localização GPS *
  const [gpsLocation, setGpsLocation] = useState('');
  const [isFetchingGps, setIsFetchingGps] = useState(false);
  // 9. Descrição dos Serviços (0/150)
  const [servicesDescription, setServicesDescription] = useState('');
  // 10. Horário de Funcionamento * (Abertura 06:00 / Fecho 20:00) & Dias de Trabalho *
  const [openingTime, setOpeningTime] = useState('06:00');
  const [closingTime, setClosingTime] = useState('20:00');
  const [workingDays, setWorkingDays] = useState<string[]>([
    'Seg',
    'Ter',
    'Qua',
    'Qui',
    'Sex',
  ]);
  // 11. Matrícula da Motorizada *, 12. Marca da Motorizada * & Foto Real da Motorizada
  const [plateNumber, setPlateNumber] = useState('');
  const [brand, setBrand] = useState('');
  const [vehiclePhotoUrl, setVehiclePhotoUrl] = useState<string>('');
  const [vehiclePhotoName, setVehiclePhotoName] = useState<string>('');
  // 13. Documentos & Rastreabilidade Anti-Sequestro (BI + Carta + Contacto de Emergência)
  const [biNumberInput, setBiNumberInput] = useState('');
  const [biFrontName, setBiFrontName] = useState<string>('');
  const [biBackName, setBiBackName] = useState<string>('');
  const [driverLicenseName, setDriverLicenseName] = useState<string>('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [emergencyContactRelation, setEmergencyContactRelation] =
    useState('Familiar de Confiança');
  const [familyDataSharingConsent, setFamilyDataSharingConsent] = useState(true);
  const [safetyCommitmentAccepted, setSafetyCommitmentAccepted] = useState(false);

  // Terms & Privacy Consent
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const allProvinces = getProvinces();
  const availableDistricts = getDistrictsByProvince(province);
  const availableNeighborhoods = district
    ? getNeighborhoodsByDistrict(province, district)
    : [];

  const TXOPELA_PAGE_SIZE = 24;
  const [lastProviderDoc, setLastProviderDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreProviders, setHasMoreProviders] = useState(false);
  const [loadingMoreProviders, setLoadingMoreProviders] = useState(false);

  const mapTxopelaDocs = (docs: QueryDocumentSnapshot<DocumentData>[]) => {
    const remoteList: TxopelaProvider[] = [];
    docs.forEach((docSnap) => {
      const data = docSnap.data() as Partial<TxopelaProvider>;
      if (data && data.fullName) {
        remoteList.push({
          id: data.id || docSnap.id,
          ownerId: data.ownerId ? String(data.ownerId) : undefined,
          ownerPhoneE164: data.ownerPhoneE164
            ? String(data.ownerPhoneE164)
            : undefined,
          mfCode: data.mfCode ? String(data.mfCode) : undefined,
          fullName: String(data.fullName),
          vehicleType:
            data.vehicleType === 'Txopela (Tuk-Tuk)'
              ? 'Txopela (Tuk-Tuk)'
              : 'Moto Táxi',
          plateNumber: String(data.plateNumber || 'AA-12-34-MC'),
          brand: String(data.brand || 'Bajaj'),
          vehicleModel: data.vehicleModel
            ? String(data.vehicleModel)
            : undefined,
          province: String(data.province || 'Maputo Cidade'),
          district: String(data.district || 'Centro'),
          neighborhood: String(data.neighborhood || 'Centro'),
          streetOrAvenue: (data as { streetOrAvenue?: string }).streetOrAvenue
            ? String((data as { streetOrAvenue?: string }).streetOrAvenue)
            : undefined,
          gpsLocation: data.gpsLocation ? String(data.gpsLocation) : undefined,
          servicesDescription: String(
            data.servicesDescription ||
              'Transporte de passageiros, entregas e moto-táxi.'
          ),
          openingTime: String(data.openingTime || '06:00'),
          closingTime: String(data.closingTime || '20:00'),
          workingDays: Array.isArray(data.workingDays)
            ? data.workingDays
            : ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
          phone: String(data.phone || '+258 84 620 4410'),
          whatsapp: String(data.whatsapp || '258846204410'),
          emergencyContactName: data.emergencyContactName
            ? String(data.emergencyContactName)
            : undefined,
          emergencyContactPhone: data.emergencyContactPhone
            ? String(data.emergencyContactPhone)
            : undefined,
          emergencyContactRelation: data.emergencyContactRelation
            ? String(data.emergencyContactRelation)
            : undefined,
          biStatus: data.biStatus,
          licenseStatus: data.licenseStatus,
          vehicleStatus: data.vehicleStatus,
          photo: String(
            data.photo || '/assets/aistudio/explore_mod6_txopela.jpg'
          ),
          vehiclePhoto: data.vehiclePhoto ? String(data.vehiclePhoto) : undefined,
          rating: Number(data.rating) || 4.9,
          ratingCount: typeof data.ratingCount === 'number' ? data.ratingCount : 0,
          recommendationsCount:
            typeof data.recommendationsCount === 'number'
              ? data.recommendationsCount
              : undefined,
          roundsTotal: typeof data.roundsTotal === 'number' ? data.roundsTotal : undefined,
          tripsCount: Number(data.tripsCount) || 0,
          baseFareMzn: Number(data.baseFareMzn) || 100,
          verified:
            typeof data.verified === 'boolean'
              ? data.verified
              : resolveDriverVerificationBreakdown({
                  hasBasicProfile: true,
                  mfCode: data.mfCode ? String(data.mfCode) : undefined,
                  biStatus: data.biStatus,
                  licenseStatus: data.licenseStatus,
                  vehicleStatus: data.vehicleStatus,
                  biUploaded: Boolean((data as Record<string, unknown>).biFrontUploaded),
                  licenseUploaded: Boolean((data as Record<string, unknown>).driverLicenseUploaded),
                  vehicleUploaded: Boolean((data as Record<string, unknown>).vehiclePhotoUploaded),
                }).overallTier === 'verified_full',
        });
      }
    });
    return remoteList;
  };

  // Paginated Firestore loader for txopela_providers
  useEffect(() => {
    let active = true;
    const loadInitialProviders = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'txopela_providers'),
            orderBy('createdAt', 'desc'),
            limit(TXOPELA_PAGE_SIZE)
          )
        );
        if (!active) return;
        const remoteList = mapTxopelaDocs(snap.docs);
        if (remoteList.length > 0) {
          setProviders((prev) => {
            const byId = new Map<string, TxopelaProvider>();
            remoteList.forEach((p) => byId.set(p.id, p));
            INITIAL_TXOPELA_PROVIDERS.forEach((p) => {
              if (!byId.has(p.id)) byId.set(p.id, p);
            });
            prev.forEach((p) => {
              if (!byId.has(p.id)) byId.set(p.id, p);
            });
            return Array.from(byId.values());
          });
        }
        setLastProviderDoc(snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null);
        setHasMoreProviders(snap.docs.length === TXOPELA_PAGE_SIZE);
      } catch {
        // Non-blocking fallback
      }
    };
    void loadInitialProviders();
    return () => {
      active = false;
    };
  }, []);

  const loadMoreTxopelaProviders = async () => {
    if (!lastProviderDoc || loadingMoreProviders) return;
    setLoadingMoreProviders(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'txopela_providers'),
          orderBy('createdAt', 'desc'),
          startAfter(lastProviderDoc),
          limit(TXOPELA_PAGE_SIZE)
        )
      );
      const nextList = mapTxopelaDocs(nextSnap.docs);
      if (nextList.length > 0) {
        setProviders((prev) => {
          const byId = new Map<string, TxopelaProvider>();
          prev.forEach((p) => byId.set(p.id, p));
          nextList.forEach((p) => byId.set(p.id, p));
          return Array.from(byId.values());
        });
      }
      setLastProviderDoc(
        nextSnap.docs.length > 0 ? nextSnap.docs[nextSnap.docs.length - 1] : null
      );
      setHasMoreProviders(nextSnap.docs.length === TXOPELA_PAGE_SIZE);
    } catch {
      // Non-blocking fallback
    } finally {
      setLoadingMoreProviders(false);
    }
  };

  // Real-time Firestore listener for verified driver recommendations
  useEffect(() => {
    const unsub = subscribeAllTxopelaRecommendations((entries) => {
      setDbRecommendations(entries);
    });
    return () => unsub();
  }, []);

  // Moto Seguro MF real-time operational listeners
  useEffect(() => {
    const unsubPublicRatings = subscribePublicDriverStarRatings(setPublicDriverRatings);
    return () => unsubPublicRatings();
  }, []);

  useEffect(() => {
    if (!currentUserId) {
      setParticipantTrips([]);
      setDriverRoundEntries([]);
      setParticipantRatings([]);
      setTripSosIncidents([]);
      return;
    }
    const uTrips = subscribeTripsForParticipant(currentUserId, setParticipantTrips);
    const uRounds = subscribeDriverRounds(currentUserId, setDriverRoundEntries);
    const uRatings = subscribeParticipantStarRatings(currentUserId, setParticipantRatings);
    const uSos = subscribeTripSosIncidents(currentUserId, setTripSosIncidents);
    return () => {
      uTrips();
      uRounds();
      uRatings();
      uSos();
    };
  }, [currentUserId]);

  const mergedStarRatings = useMemo(() => {
    const map = new Map<string, MotoSeguroStarRating>();
    publicDriverRatings.forEach((r) => map.set(r.id, r));
    participantRatings.forEach((r) => map.set(r.id, r));
    return Array.from(map.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [publicDriverRatings, participantRatings]);

  const driverPublicProjections: DriverPublicProjection[] = useMemo(() => {
    return providers.map((p) => {
      const starAgg = calculateStarRatingAggregate(
        mergedStarRatings,
        p.ownerId || p.id,
        'MOTOCICLISTA'
      );
      const breakdown = resolveDriverVerificationBreakdown({
        hasBasicProfile: true,
        mfCode: p.mfCode,
        biStatus: p.biStatus,
        licenseStatus: p.licenseStatus,
        vehicleStatus: p.vehicleStatus,
        legacyVerified: p.verified,
      });
      return sanitizeDriverPublicProjection({
        id: p.id,
        ownerId: p.ownerId,
        mfCode: p.mfCode,
        fullName: p.fullName,
        photo: p.photo,
        vehicleType: p.vehicleType,
        brand: p.brand,
        vehicleModel: p.vehicleModel,
        vehiclePhoto: p.vehiclePhoto,
        plateNumber: p.plateNumber,
        province: p.province,
        district: p.district,
        neighborhood: p.neighborhood,
        servicesDescription: p.servicesDescription,
        openingTime: p.openingTime,
        closingTime: p.closingTime,
        workingDays: p.workingDays,
        phone: p.phone,
        whatsapp: p.whatsapp,
        ratingAverage: starAgg.count > 0 ? starAgg.average : p.rating,
        ratingCount: starAgg.count > 0 ? starAgg.count : p.ratingCount || 0,
        completedTripsCount: p.tripsCount,
        roundsTotal: p.roundsTotal ?? 0,
        verification: breakdown,
      });
    });
  }, [providers, mergedStarRatings]);

  // Auto-open driver profile sheet when navigated via ?recomendar_motorista=<id>
  useEffect(() => {
    if (!initialProviderId) return;
    const matched = providers.find((p) => p.id === initialProviderId);
    if (matched) {
      setSelectedProfileProvider(matched);
    }
  }, [initialProviderId, providers]);

  const handleRefreshUserGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setUserGpsActive(false);
      setUserLocationLabel('GPS indisponível neste dispositivo/navegador');
      return;
    }
    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setUserGpsActive(true);
        setUserLocationLabel(
          `GPS real activo (±${Math.round(pos.coords.accuracy)}m)`
        );
        setIsLocatingUser(false);
      },
      () => {
        setUserGpsActive(false);
        setUserLocationLabel('GPS não autorizado ou sinal indisponível');
        setIsLocatingUser(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const getProviderDistanceInfo = (p: TxopelaProvider) => {
    const providerCoords = parseGpsCoordinates(
      p.gpsLocation,
      p.province,
      p.district,
      p.neighborhood
    );
    const effectiveUserCoords =
      !userGpsActive && provinceFilter !== 'all'
        ? getDefaultProvinceCoordinates(provinceFilter)
        : userCoords;
    const meters = calculateDistanceMeters(effectiveUserCoords, providerCoords);
    return {
      meters,
      formatted: formatApproximateDistance(meters),
      coords: providerCoords,
      mapsUrl: buildGpsNavigationUrl({
        gpsLocation: p.gpsLocation,
        neighborhood: p.neighborhood,
        district: p.district,
        province: p.province,
        label: `${p.fullName} - ${p.vehicleType}`,
      }),
    };
  };

  const handleToggleTxopelaNearMe = () => {
    handleRefreshUserGps();
    setSortByNearest(true);
    setActiveTab('directory');
  };

  const handleOpenProviderByMfCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const cleanCode = normalizeMfQueryCode(rawCode);
    if (!cleanCode) {
      return { ok: false, message: 'Introduza um código MF válido (ex.: MF-12).' };
    }
    const matched = findDirectMatchByMfCode({
      items: providers,
      rawMfCode: cleanCode,
      resolvedUserId: null,
    });
    if (!matched) {
      return {
        ok: false,
        message: `Nenhum mototaxista encontrado para o código ${cleanCode}.`,
      };
    }
    setSelectedProfileProvider(matched);
    return { ok: true };
  };

  const handleResetTxopelaSearch = () => {
    setMfCodeSearch('');
    setProvinceFilter('all');
    setDistrictFilter('');
    setNeighborhoodFilter('');
    setStreetOrAvenueFilter('');
    setSearchQuery('');
  };

  const filteredProviders = providers
    .filter((p) => {
      if (
        !matchesHierarchicalLocation({
          itemProvince: p.province,
          itemDistrict: p.district,
          itemNeighborhood: p.neighborhood,
          itemStreetTexts: [p.streetOrAvenue, p.gpsLocation, p.servicesDescription],
          province: provinceFilter === 'all' ? '' : provinceFilter,
          district: districtFilter,
          neighborhood: neighborhoodFilter,
          streetOrAvenue: streetOrAvenueFilter,
        })
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.fullName.toLowerCase().includes(q) ||
          p.neighborhood.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q) ||
          p.province.toLowerCase().includes(q) ||
          (p.streetOrAvenue || '').toLowerCase().includes(q) ||
          (p.gpsLocation || '').toLowerCase().includes(q) ||
          p.plateNumber.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.servicesDescription.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (!sortByNearest) return 0;
      return getProviderDistanceInfo(a).meters - getProviderDistanceInfo(b).meters;
    });

  // 1. Foto de Perfil handler (com verificação ótica de pessoa real anti-perfil falso)
  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    setProfilePhotoStatus('A verificar autenticidade da fotografia...');
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compactUrl = await compressImageDataUrl(reader.result, 640, 0.76);
        const check = await verifyIdentityPhoto(compactUrl, 'upload');
        if (!check.ok) {
          setProfilePhotoUrl('');
          setProfilePhotoVerified(false);
          setProfilePhotoStatus(null);
          setFormError(`1. Foto de Perfil rejeitada: ${check.message}`);
          return;
        }
        setProfilePhotoUrl(compactUrl);
        setProfilePhotoVerified(true);
        setProfilePhotoStatus(`${check.badgeLabel} · ${check.confidenceScore}%`);
      }
    };
    reader.readAsDataURL(file);
  };

  // Foto real da motorizada / txopela com matrícula visível
  const handleVehiclePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compactUrl = await compressImageDataUrl(reader.result, 720, 0.74);
        const check = await verifyRealAssetPhoto(compactUrl);
        if (!check.ok) {
          setVehiclePhotoUrl('');
          setVehiclePhotoName('');
          setFormError(`Foto da Motorizada rejeitada: ${check.message}`);
          return;
        }
        setVehiclePhotoUrl(compactUrl);
        setVehiclePhotoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  // 8. Obter GPS handler (somente leitura real; nunca inventar coordenadas)
  const handleObtainGps = () => {
    setFormError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFormError(
        'Geolocalização indisponível neste dispositivo. Active o GPS do navegador para registar a sua zona real.'
      );
      return;
    }
    setIsFetchingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        setGpsLocation(`${lat}, ${lng} (${province})`);
        setIsFetchingGps(false);
      },
      () => {
        setIsFetchingGps(false);
        setFormError(
          'Não foi possível obter a sua localização GPS real. Active a permissão de localização no navegador e tente novamente.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // 10. Dias de Trabalho toggle
  const toggleWorkingDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  // 13. BI Front / Back & Carta de Condução handlers
  const handleBiFrontChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setBiFrontName(file.name);
  };

  const handleBiBackChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setBiBackName(file.name);
  };

  const handleDriverLicenseChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setDriverLicenseName(file.name);
  };

  const handleWhatsAppProvider = (p: TxopelaProvider) => {
    const cleanDigits = p.whatsapp.replace(/\D+/g, '') || '258846204410';
    const mfSuffix = currentUserMfCode
      ? ` O meu código MF para registar a viagem segura é ${currentUserMfCode}.`
      : '';
    const text = encodeURIComponent(
      `Olá ${p.fullName}! Vi o seu perfil de ${p.vehicleType} (${p.plateNumber}) no módulo Moto Seguro MF / Txopela do MozFácil e preciso de transporte em ${p.neighborhood}.${mfSuffix}`
    );
    window.location.assign(`https://wa.me/${cleanDigits}?text=${text}`);
  };

  const handleCallProvider = (p: TxopelaProvider) => {
    const cleanTel = p.phone.replace(/[^\d+]+/g, '') || '+258846204410';
    window.location.assign(`tel:${cleanTel}`);
  };

  const handleShareTripSos = (p: TxopelaProvider) => {
    const url = buildSafetyShareUrl({
      moduleName: 'Txopela & Moto Táxi',
      subjectName: `${p.fullName} (${p.vehicleType})`,
      details: [
        `Matrícula: ${p.plateNumber}`,
        `Marca/Modelo: ${p.brand}`,
        `Contacto do motorista: ${p.phone}`,
      ],
      location: `${p.neighborhood}, ${p.district} (${p.province})`,
    });
    window.location.assign(url);
  };

  // Submit Complementary Moto Táxi Profile tied strictly to central Identidade Digital MF (Zero General Duplication)
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!currentUserId || !isRegisteredUser || !currentUserMfCode) {
      setFormError(
        'Conclua primeiro o Cadastro Geral no MOZFÁCIL para obter o seu código único MF antes de activar o perfil de motociclista.'
      );
      return;
    }

    const effectiveFullName = currentUserName.trim();
    const effectivePhoneRaw = currentUserPhone.trim();

    if (!profilePhotoUrl || !profilePhotoVerified) {
      setFormError(
        '1. É obrigatório carregar uma Foto de Perfil real do rosto do motorista (anti-perfil falso).'
      );
      return;
    }
    if (effectiveFullName.length < 4 || !effectiveFullName.includes(' ')) {
      setFormError('Nome completo da identidade MF inválido. Actualize o seu Cadastro Geral.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(effectivePhoneRaw);
    if (!phoneCheck.valid) {
      setFormError(`Contacto principal MF inválido: ${phoneCheck.error}`);
      return;
    }
    if (!province) {
      setFormError('5. Seleccione a Província.');
      return;
    }
    if (district.trim().length < 2) {
      setFormError('6. Indique o Distrito ou Município.');
      return;
    }
    if (neighborhood.trim().length < 2) {
      setFormError('7. Indique o Bairro.');
      return;
    }
    if (gpsLocation.trim().length < 4) {
      setFormError('8. Clique em "Obter GPS" para confirmar a sua paragem/zona de operação.');
      return;
    }
    if (workingDays.length === 0) {
      setFormError('10. Seleccione pelo menos um Dia de Trabalho.');
      return;
    }
    const plateCheck = validateMozambiquePlate(plateNumber);
    if (!plateCheck.valid) {
      setFormError(`11. ${plateCheck.error}`);
      return;
    }
    if (!brand) {
      setFormError('12. Seleccione a Marca da Motorizada.');
      return;
    }
    if (!vehiclePhotoUrl) {
      setFormError(
        '12. Anexe uma fotografia real da motorizada/txopela com a matrícula visível (segurança do passageiro).'
      );
      return;
    }
    const biCheck = validateMozambiqueBiNumber(biNumberInput);
    if (!biCheck.valid) {
      setFormError(`13. ${biCheck.error}`);
      return;
    }
    if (!biFrontName || !biBackName) {
      setFormError('13. É obrigatório anexar BI Frente e BI Verso do motorista.');
      return;
    }
    if (!driverLicenseName) {
      setFormError('13. É obrigatório anexar a Carta de Condução válida do motorista.');
      return;
    }
    if (emergencyContactName.trim().length < 3) {
      setFormError('14. Indique o nome de um familiar ou contacto de emergência.');
      return;
    }
    const emergPhoneCheck = validateMozambiquePhone(emergencyContactPhone);
    if (!emergPhoneCheck.valid) {
      setFormError(`14. Contacto de emergência inválido: ${emergPhoneCheck.error}`);
      return;
    }
    if (emergPhoneCheck.localDigits === phoneCheck.localDigits) {
      setFormError('14. O contacto de emergência deve ser diferente do seu número principal.');
      return;
    }
    if (!safetyCommitmentAccepted) {
      setFormError(
        'Confirme o Compromisso Anti-Sequestro e Responsabilidade Civil do motorista.'
      );
      return;
    }
    if (!termsAccepted || !privacyPolicyAccepted) {
      setFormError(
        'É obrigatório aceitar os Termos e Condições e a Política de Privacidade do MozFácil.'
      );
      return;
    }

    const normalizedMf = currentUserMfCode.trim().toUpperCase();
    const providerId = `txopela_${Date.now()}`;
    const verificationCode = generateSafetyCode('TXP-MZ');
    const isTukTuk =
      brand.toLowerCase().includes('txopela') ||
      brand.toLowerCase().includes('king') ||
      brand.toLowerCase().includes('piaggio');

    const ownerPhoneNormalized = normalizeMozPhoneE164OrEmpty(
      phoneCheck.formattedPhone
    );

    const createdProvider: TxopelaProvider = {
      id: providerId,
      ownerId: currentUserId,
      ownerPhoneE164: ownerPhoneNormalized || undefined,
      mfCode: normalizedMf,
      fullName: effectiveFullName,
      vehicleType: isTukTuk ? 'Txopela (Tuk-Tuk)' : 'Moto Táxi',
      plateNumber: plateCheck.normalized,
      brand,
      vehicleModel: brand,
      province,
      district: district.trim(),
      neighborhood: neighborhood.trim(),
      gpsLocation: gpsLocation.trim(),
      servicesDescription:
        servicesDescription.trim() ||
        'Transporte de passageiros, entregas rápidas e moto-táxi integrado no Moto Seguro MF.',
      openingTime,
      closingTime,
      workingDays,
      phone: phoneCheck.formattedPhone,
      whatsapp: phoneCheck.normalizedWhatsapp,
      emergencyContactName: emergencyContactName.trim(),
      emergencyContactPhone: emergPhoneCheck.formattedPhone,
      emergencyContactRelation: emergencyContactRelation.trim() || 'Familiar de Confiança',
      photo: profilePhotoUrl,
      vehiclePhoto: vehiclePhotoUrl,
      verificationCode,
      biStatus: 'pending',
      licenseStatus: 'pending',
      vehicleStatus: 'pending',
      rating: 0,
      ratingCount: 0,
      recommendationsCount: 0,
      roundsTotal: 0,
      tripsCount: 0,
      baseFareMzn: isTukTuk ? 150 : 100,
      verified: false,
    };

    setProviders((prev) => [createdProvider, ...prev]);

    try {
      await setDoc(doc(db, 'txopela_providers', providerId), {
        id: createdProvider.id,
        ownerId: currentUserId,
        ...(ownerPhoneNormalized ? { ownerPhoneE164: ownerPhoneNormalized } : {}),
        mfCode: normalizedMf,
        fullName: createdProvider.fullName,
        vehicleType: createdProvider.vehicleType,
        plateNumber: createdProvider.plateNumber,
        brand: createdProvider.brand,
        vehicleModel: createdProvider.vehicleModel,
        province: createdProvider.province,
        district: createdProvider.district,
        neighborhood: createdProvider.neighborhood,
        gpsLocation: createdProvider.gpsLocation,
        servicesDescription: createdProvider.servicesDescription,
        openingTime: createdProvider.openingTime,
        closingTime: createdProvider.closingTime,
        workingDays: createdProvider.workingDays,
        phone: createdProvider.phone,
        whatsapp: createdProvider.whatsapp,
        emergencyContactName: createdProvider.emergencyContactName,
        emergencyContactRelation: createdProvider.emergencyContactRelation,
        photo: createdProvider.photo,
        verificationCode,
        biStatus: 'pending',
        licenseStatus: 'pending',
        vehicleStatus: 'pending',
        rating: 0,
        ratingCount: 0,
        recommendationsCount: 0,
        roundsTotal: 0,
        tripsCount: 0,
        baseFareMzn: createdProvider.baseFareMzn,
        verified: false,
        securityVerified: true,
        biFrontUploaded: true,
        biBackUploaded: true,
        driverLicenseUploaded: true,
        vehiclePhotoUploaded: true,
        emergencyContactRegistered: true,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Keeps local state updated when offline
    }

    setFormSuccess(
      `Perfil complementar Moto Táxi associado ao ${normalizedMf} (${verificationCode}) submetido! Documentos profissionais e veículo aguardam revisão.`
    );
    setActiveTab('directory');
  };

  // ============================================================================
  // VIEW 0: PORTAL FAMILIAR SOMENTE LEITURA (?viagem_protegida=<token>)
  // ============================================================================
  if (familyTrackingToken) {
    return (
      <div className="w-full max-w-3xl mx-auto pb-8 px-1 sm:px-2 space-y-3 select-none">
        <div className="bg-gradient-to-r from-[#061A3E] via-[#092452] to-[#123A7A] rounded-2xl p-3 sm:p-4 text-white border-2 border-[#EA580C] shadow-lg flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className="w-6 h-6 text-[#FB923C] shrink-0" />
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black uppercase tracking-tight text-[#FB923C] truncate">
                Portal Familiar · Viagem Protegida
              </h1>
              <p className="text-[11px] text-blue-100 truncate">
                Acompanhamento seguro somente leitura (validado no servidor)
              </p>
            </div>
          </div>
          {onClearFamilyTrackingToken && (
            <button
              type="button"
              onClick={onClearFamilyTrackingToken}
              className="h-8 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold border border-white/25 cursor-pointer"
            >
              Voltar ao Directório
            </button>
          )}
        </div>
        <TxopelaProtectedTripConsole
          providers={providers}
          selectedProvider={selectedProtectedProvider}
          onSelectProvider={(p) => setSelectedProtectedProvider(p)}
          mode="family_portal"
          onClose={onClearFamilyTrackingToken}
          currentUserId={currentUserId}
          userName={currentUserName}
          userMfCode={currentUserMfCode}
          userPhone={currentUserPhone}
          isRegisteredUser={isRegisteredUser}
          isAdmin={isAdmin}
          trips={participantTrips}
          driverProjections={driverPublicProjections}
          sosIncidents={tripSosIncidents}
          familyTrackingToken={familyTrackingToken}
          onClearFamilyTrackingToken={onClearFamilyTrackingToken}
          onRequireAuth={onRequireAuth}
          onNavigateUtenteRegistration={onNavigateUtenteRegistration}
        />
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: COMPLEMENTARY MOTO TÁXI DRIVER ONBOARDING TIED TO IDENTIDADE DIGITAL MF
  // ============================================================================
  if (activeTab === 'register') {
    if (!currentUserId || !isRegisteredUser || !currentUserMfCode) {
      return (
        <div className="w-full max-w-xl mx-auto pb-8 px-1 sm:px-2 select-none space-y-3">
          <div className="bg-white rounded-3xl border-2 border-[#0A2F5A] p-6 shadow-md text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#0A2F5A] text-white mx-auto flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-[#FF6B00]" />
            </div>
            <h2 className="text-base sm:text-lg font-black text-[#0A2F5A]">
              Cadastro Geral MF Obrigatório (Sem Duplicação)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
              No MOZFÁCIL, cada cidadão tem apenas uma <strong>Identidade Digital MF</strong>. Antes de activar o seu perfil profissional de Motociclista / Txopela, conclua o Cadastro Geral central para gerar o seu código MF.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              {!currentUserId && onRequireAuth && (
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="h-10 px-5 rounded-full bg-[#0A2F5A] text-white font-extrabold text-xs cursor-pointer"
                >
                  Entrar / Autenticar
                </button>
              )}
              {onNavigateUtenteRegistration && (
                <button
                  type="button"
                  onClick={onNavigateUtenteRegistration}
                  className="h-10 px-5 rounded-full bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs cursor-pointer"
                >
                  Concluir Cadastro Geral (Gerar Código MF)
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className="h-10 px-4 rounded-full border border-slate-300 text-slate-700 font-extrabold text-xs cursor-pointer"
              >
                Voltar ao Directório
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full max-w-xl mx-auto pb-8 px-1 sm:px-2 select-none">
        {/* Top Banner Header matching /assets/aistudio/image_877df0b2.png */}
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-md mb-2.5">
          <img
            src="/assets/aistudio/txopela_register_banner.jpg"
            alt="Txopela & Moto Táxi — Perfil Profissional MF"
            className="w-full h-20 sm:h-28 object-cover object-left"
          />
          <div className="px-3 py-1.5 bg-[#092452] text-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-extrabold text-amber-300">
              Moto Seguro MF · Perfil Complementar de Motociclista ({currentUserMfCode})
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className="inline-flex items-center gap-1 font-bold text-white/90 hover:text-white underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ver Prestadores Disponíveis</span>
            </button>
          </div>
        </div>

        {/* Complementary Driver Onboarding Form (uses central MF identity) */}
        <form
          onSubmit={handleRegisterSubmit}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-lg p-3 sm:p-4 space-y-3 text-slate-800"
        >
          {/* Central MF Identity Bound Banner (Zero Duplication) */}
          <div className="p-3 rounded-2xl bg-[#092452] text-white flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase text-amber-300">
                Identidade Central Associada (Zero Duplicação)
              </p>
              <p className="text-xs sm:text-sm font-black">
                {currentUserName || 'Utilizador MOZFÁCIL'} · {currentUserPhone}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#FF6B00] text-white font-black text-xs">
              {currentUserMfCode}
            </span>
          </div>

          {/* 1. Foto de Perfil */}
          <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-3 min-w-0">
              <label className="relative w-16 h-16 rounded-2xl border-2 border-dashed border-[#F97316] bg-slate-50 flex items-center justify-center cursor-pointer overflow-hidden shrink-0 group">
                {profilePhotoUrl ? (
                  <img
                    src={profilePhotoUrl}
                    alt="Foto de Perfil"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-8 h-8 text-slate-400 group-hover:text-[#F97316] transition-colors" />
                )}
                <span className="absolute bottom-0.5 right-0.5 w-6 h-6 rounded-full bg-[#F97316] text-white flex items-center justify-center shadow-xs">
                  <Camera className="w-3.5 h-3.5" />
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleProfilePhotoChange}
                  className="hidden"
                />
              </label>

              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold text-[#092452]">
                  1. Foto Real do Motorista <span className="text-red-500">*</span>
                </p>
                <p className="text-[11px] text-slate-500 leading-tight">
                  {profilePhotoStatus ? (
                    <span className="text-emerald-700 font-bold">{profilePhotoStatus}</span>
                  ) : (
                    'Foto nítida do rosto (validação anti-perfil falso)'
                  )}
                </p>
              </div>
            </div>

            <label className="h-9 px-3 rounded-xl border border-[#F97316] bg-orange-50/60 hover:bg-orange-100/70 text-[#092452] font-extrabold text-xs flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors">
              <Upload className="w-3.5 h-3.5 text-[#F97316]" />
              <span>Escolher Foto</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleProfilePhotoChange}
                className="hidden"
              />
            </label>
          </div>

          {/* 5. Província *, 6. Distrito/Município *, 7. Bairro * */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  5. Província <span className="text-red-500">*</span>
                </span>
              </label>
              <select
                required
                value={province}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setDistrict('');
                  setNeighborhood('');
                }}
                className="w-full h-10 px-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
              >
                {allProvinces.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                <span>
                  6. Distrito/Município <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                list="txopela-districts"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Insira o distrito ou município"
                className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316]"
              />
              <datalist id="txopela-districts">
                {availableDistricts.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                <span>
                  7. Bairro <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                list="txopela-neighborhoods"
                required
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Insira o bairro"
                className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316]"
              />
              <datalist id="txopela-neighborhoods">
                {availableNeighborhoods.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 8. Localização GPS * */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
              <Navigation className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                8. Localização GPS <span className="text-red-500">*</span>
              </span>
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={gpsLocation}
                onChange={(e) => setGpsLocation(e.target.value)}
                placeholder="Obter a minha localização atual"
                className="flex-1 h-10 px-3 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316]"
              />
              <button
                type="button"
                onClick={handleObtainGps}
                disabled={isFetchingGps}
                className="h-10 px-3.5 rounded-xl bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{isFetchingGps ? 'A obter...' : 'Obter GPS'}</span>
              </button>
            </div>
          </div>

          {/* 9. Descrição dos Serviços (0/150) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452]">
                <FileText className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>9. Descrição dos Serviços</span>
              </label>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                {servicesDescription.length}/150
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={150}
              value={servicesDescription}
              onChange={(e) => setServicesDescription(e.target.value)}
              placeholder="Ex.: Transporte de passageiros, entregas, moto-táxi."
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316] resize-none"
            />
          </div>

          {/* 10. Horário de Funcionamento * & Dias de Trabalho * */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-0.5">
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Clock className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  10. Horário de Funcionamento <span className="text-red-500">*</span>
                </span>
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                    Abertura
                  </span>
                  <select
                    value={openingTime}
                    onChange={(e) => setOpeningTime(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#092452] focus:outline-none focus:border-[#F97316]"
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={`open-${t}`} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="block text-[10px] font-bold text-slate-500 mb-0.5">
                    Fecho
                  </span>
                  <select
                    value={closingTime}
                    onChange={(e) => setClosingTime(e.target.value)}
                    className="w-full h-9 px-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#092452] focus:outline-none focus:border-[#F97316]"
                  >
                    {TIME_OPTIONS.map((t) => (
                      <option key={`close-${t}`} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Calendar className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  Dias de Trabalho <span className="text-red-500">*</span>
                </span>
              </label>
              <div className="grid grid-cols-7 gap-1 pt-2">
                {WEEK_DAYS.map((day) => {
                  const active = workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleWorkingDay(day)}
                      className={`h-9 rounded-xl font-extrabold text-[11px] flex flex-col items-center justify-center border transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white border-[#EA580C] shadow-xs'
                          : 'bg-slate-50 text-slate-600 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      <span className="text-[9px] leading-none">
                        {active ? '✓' : '·'}
                      </span>
                      <span className="leading-tight">{day}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 11. Matrícula da Motorizada * & 12. Marca da Motorizada * */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <FileText className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  11. Matrícula da Motorizada <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                required
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="Ex.: AA-12-34-BC"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 uppercase text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Bike className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  12. Marca da Motorizada <span className="text-red-500">*</span>
                </span>
              </label>
              <select
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
              >
                <option value="">Selecionar marca</option>
                {MOTORCYCLE_BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Foto Real da Motorizada / Txopela com Matrícula Visível * */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
              <Camera className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                Foto Real da Motorizada/Txopela com Matrícula Visível{' '}
                <span className="text-red-500">*</span>
              </span>
            </label>
            <label className="h-11 px-3 rounded-xl border border-dashed border-[#F97316] bg-orange-50/40 hover:bg-orange-50 flex items-center justify-center gap-2 text-xs font-extrabold text-[#092452] cursor-pointer">
              <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span className="truncate">
                {vehiclePhotoName
                  ? `✓ ${vehiclePhotoName}`
                  : 'Carregar foto da motorizada / txopela com matrícula'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleVehiclePhotoChange}
                className="hidden"
              />
            </label>
          </div>

          {/* 13. Identidade & Carta de Condução (Anti-Sequestro & Anti-Roubo) * */}
          <div className="space-y-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/90">
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                13. BI &amp; Carta de Condução (Verificação Privada){' '}
                <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="text"
              required
              value={biNumberInput}
              onChange={(e) => setBiNumberInput(e.target.value)}
              placeholder="Nº do BI (ex.: 110100456789M) — nunca exibido ao público"
              className="w-full h-9 px-3 rounded-xl border border-slate-300 bg-white uppercase font-mono text-xs focus:outline-none focus:border-[#F97316]"
            />
            <div className="grid grid-cols-3 gap-2">
              <label className="h-11 px-2 rounded-xl border border-dashed border-[#F97316] bg-white hover:bg-orange-50 flex flex-col items-center justify-center text-[11px] font-extrabold text-[#092452] cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0 mb-0.5" />
                <span className="truncate max-w-full">
                  {biFrontName ? '✓ BI Frente' : 'BI Frente *'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleBiFrontChange}
                  className="hidden"
                />
              </label>

              <label className="h-11 px-2 rounded-xl border border-dashed border-[#F97316] bg-white hover:bg-orange-50 flex flex-col items-center justify-center text-[11px] font-extrabold text-[#092452] cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0 mb-0.5" />
                <span className="truncate max-w-full">
                  {biBackName ? '✓ BI Verso' : 'BI Verso *'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleBiBackChange}
                  className="hidden"
                />
              </label>

              <label className="h-11 px-2 rounded-xl border border-dashed border-[#F97316] bg-white hover:bg-orange-50 flex flex-col items-center justify-center text-[11px] font-extrabold text-[#092452] cursor-pointer truncate">
                <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0 mb-0.5" />
                <span className="truncate max-w-full">
                  {driverLicenseName ? '✓ Carta' : 'Carta Cond. *'}
                </span>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={handleDriverLicenseChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* 14. Contacto de Emergência / Familiar (Rede de Confiança & Rastreabilidade Anti-Sequestro) * */}
          <div className="space-y-2 p-2.5 rounded-2xl bg-orange-50/40 border border-orange-200/80">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>
                    14. Familiar / Emergência <span className="text-red-500">*</span>
                  </span>
                </label>
                <input
                  type="text"
                  required
                  value={emergencyContactName}
                  onChange={(e) => setEmergencyContactName(e.target.value)}
                  placeholder="Nome de familiar ou responsável"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                  <span>
                    Relação com o Motorista <span className="text-red-500">*</span>
                  </span>
                </label>
                <input
                  type="text"
                  required
                  value={emergencyContactRelation}
                  onChange={(e) => setEmergencyContactRelation(e.target.value)}
                  placeholder="Ex.: Esposa, Irmão, Pai"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                  <span>
                    Telemóvel de Emergência (+258) <span className="text-red-500">*</span>
                  </span>
                </label>
                <input
                  type="tel"
                  required
                  value={emergencyContactPhone}
                  onChange={(e) => {
                    setEmergencyContactPhone(e.target.value);
                  }}
                  placeholder="84 123 4567"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="p-2 rounded-lg bg-white border border-orange-200/80 text-[11px] text-slate-600 leading-snug">
              O contacto de emergência é registado na <strong>Identidade Digital MF</strong>.
              Notificações reais de viagem e alertas SOS dependem da configuração activa do
              fornecedor SMS ou partilha directa pelo utilizador.
            </div>

            <label className="flex items-start gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={familyDataSharingConsent}
                onChange={(e) => setFamilyDataSharingConsent(e.target.checked)}
                className="mt-0.5 w-3.5 h-3.5 accent-[#EA580C]"
              />
              <span className="text-[11px] font-semibold text-slate-700 leading-tight">
                Autorizo a partilha automática dos dados essenciais de segurança de cada viagem
                confirmada por PIN com o meu contacto familiar de confiança (Rede de Confiança
                MOZFÁCIL).
              </span>
            </label>
          </div>

          {/* Declaração Anti-Sequestro & Segurança do Passageiro */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={safetyCommitmentAccepted}
              onChange={(e) => setSafetyCommitmentAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#EA580C] shrink-0"
            />
            <span className="text-[11px] font-semibold text-slate-700 leading-snug">
              Declaro que a motorizada/txopela, a matrícula e a carta de condução são autênticas e
              autorizo o registo dos dados para proteção de passageiros contra fraudes, roubos e
              sequestros.
            </span>
          </label>

          {/* Terms and Privacy Consent */}
          <TermsAndPrivacyConsent
            idPrefix="txopela-reg"
            termsAccepted={termsAccepted}
            onTermsAcceptedChange={setTermsAccepted}
            privacyPolicyAccepted={privacyPolicyAccepted}
            onPrivacyPolicyAcceptedChange={setPrivacyPolicyAccepted}
          />

          {formError && (
            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {formError}
            </div>
          )}

          {/* Bottom Dual Action Buttons matching /assets/aistudio/image_877df0b2.png */}
          <div className="grid grid-cols-12 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className="col-span-5 h-11 px-3 rounded-full border-2 border-[#092452] bg-white hover:bg-slate-50 text-[#092452] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.6]" />
              <span>Cancelar</span>
            </button>

            <button
              type="submit"
              className="col-span-7 h-11 px-4 rounded-full bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs sm:text-sm shadow-[0_4px_14px_rgba(234,88,12,0.45)] flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span className="truncate">Registar Prestador</span>
              <ArrowRight className="w-4 h-4 stroke-[2.6] shrink-0" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ============================================================================
  // VIEW 1: TXOPELA & MOTO TÁXI DIRECTORY & QUICK DISPATCH
  // ============================================================================
  return (
    <div className="w-full max-w-3xl mx-auto pb-8 px-1 sm:px-2 space-y-3 select-none">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#061A3E] via-[#092452] to-[#123A7A] rounded-2xl p-3 sm:p-4 text-white border-2 border-[#EA580C] shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {onBackToExplore && (
              <button
                type="button"
                onClick={onBackToExplore}
                className="h-9 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold flex items-center gap-1 border border-white/20 shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden xs:inline">Explore</span>
              </button>
            )}
            <span className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-lg flex items-center justify-center shrink-0 shadow-sm">
              6
            </span>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-black uppercase tracking-tight text-[#FB923C] truncate">
                TXOPELA & MOTO TÁXI
              </h1>
              <p className="text-[11px] text-blue-100 truncate">
                Txopela, moto táxi e clientes, todos na palma da mão
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {currentUserMfCode && (
              <span className="h-8 px-2.5 rounded-full bg-white/15 border border-white/25 text-amber-300 font-black text-[11px] inline-flex items-center">
                {currentUserMfCode}
              </span>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className={`h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                activeTab === 'directory'
                  ? 'bg-white text-[#092452] border-white shadow-xs'
                  : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
              }`}
            >
              <Bike className="w-3.5 h-3.5 text-[#EA580C]" />
              <span>Motociclistas ({filteredProviders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('driver_workspace')}
              className={`h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                activeTab === 'driver_workspace'
                  ? 'bg-[#FF6B00] text-white border-orange-300 shadow-xs'
                  : 'bg-orange-500/20 text-orange-100 border-orange-400/40 hover:bg-orange-500/30'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Painel do Motociclista</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('passenger_workspace')}
              className={`h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                activeTab === 'passenger_workspace'
                  ? 'bg-emerald-500 text-white border-emerald-300 shadow-xs'
                  : 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Minhas Viagens (Passageiro)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('protected_trip')}
              className={`h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                activeTab === 'protected_trip'
                  ? 'bg-sky-500 text-white border-sky-300 shadow-xs'
                  : 'bg-white/10 text-blue-100 border-white/20 hover:bg-white/20'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Viagem Protegida</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('security_admin')}
                className={`h-8 px-2.5 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                  activeTab === 'security_admin'
                    ? 'bg-amber-400 text-[#092452] border-amber-300 shadow-xs'
                    : 'bg-white/10 text-amber-200 border-amber-300/30 hover:bg-white/20'
                }`}
              >
                <span>Painel de Segurança</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className="h-8 px-3 rounded-full bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-[11px] flex items-center gap-1 shadow-md border border-orange-300/40 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
              <span>Activar Perfil Motorista</span>
            </button>
          </div>
        </div>

        {/* Sequência Padronizada: 1. MF | 2. Perto de mim | 3. Província | 4. Distrito/Município | 5. Bairro | 6. Rua/Avenida */}
        <StandardModuleSearchBar
          variant="dark"
          value={{
            mfCode: mfCodeSearch,
            nearMeOnly: userGpsActive && sortByNearest,
            province: provinceFilter === 'all' ? '' : provinceFilter,
            district: districtFilter,
            neighborhood: neighborhoodFilter,
            streetOrAvenue: streetOrAvenueFilter,
          }}
          onChange={(next) => {
            setMfCodeSearch(next.mfCode);
            const nextProv = next.province || 'all';
            setProvinceFilter(nextProv);
            setDistrictFilter(next.district);
            setNeighborhoodFilter(next.neighborhood);
            setStreetOrAvenueFilter(next.streetOrAvenue);
            if (!userGpsActive && nextProv !== 'all') {
              setUserCoords(getDefaultProvinceCoordinates(nextProv));
              setUserLocationLabel(`${nextProv} (Centro)`);
            }
          }}
          onOpenByMfCode={handleOpenProviderByMfCode}
          onToggleNearMe={handleToggleTxopelaNearMe}
          nearMeActive={userGpsActive && sortByNearest}
          isLocatingNearMe={isLocatingUser}
          nearMeResultCount={filteredProviders.length}
          currentUserId={currentUserId}
          extraKnownBairros={Array.from(
            new Set(providers.map((p) => p.neighborhood).filter(Boolean))
          )}
          onResetAll={handleResetTxopelaSearch}
        />

        {/* Pesquisa livre complementar (nome, matrícula, paragem) */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Pesquisar por motorista, matrícula, marca ou paragem..."
            className="w-full h-9 pl-9 pr-3 rounded-xl bg-white text-slate-800 text-xs sm:text-sm focus:outline-none"
          />
        </div>

        {/* User GPS Reference & Proximity Sorting Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/15 text-[11px]">
          <div className="flex items-center gap-1.5 text-blue-100 min-w-0">
            <Navigation className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
            <span className="truncate">
              Sua referência: <strong className="text-white">{userLocationLabel}</strong>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRefreshUserGps}
              disabled={isLocatingUser}
              className="h-7 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-extrabold text-[11px] flex items-center gap-1 border border-white/20 cursor-pointer"
            >
              <Navigation className="w-3 h-3 text-[#FB923C]" />
              <span>{isLocatingUser ? 'A localizar...' : 'Usar Meu GPS'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSortByNearest((prev) => !prev)}
              className={`h-7 px-2.5 rounded-lg font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                sortByNearest
                  ? 'bg-emerald-500/25 border-emerald-300/50 text-emerald-100'
                  : 'bg-white/10 border-white/15 text-white/80'
              }`}
            >
              <MapPin className="w-3 h-3" />
              <span>{sortByNearest ? 'Mais Próximos ✓' : 'Ordenar Distância'}</span>
            </button>
          </div>
        </div>
      </div>

      {formSuccess && (
        <div className="p-3 rounded-xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-between shadow-md">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{formSuccess}</span>
          </span>
          <button
            type="button"
            onClick={() => setFormSuccess(null)}
            className="p-1 rounded hover:bg-white/20"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeTab === 'driver_workspace' ? (
        <DriverWorkspacePanel
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserMfCode={currentUserMfCode}
          currentUserSafetySharingAutoEnabled={currentUserSafetySharingAutoEnabled}
          isRegisteredUser={isRegisteredUser}
          driverProfiles={driverPublicProjections}
          allTrips={participantTrips}
          roundEntries={driverRoundEntries}
          allRatings={mergedStarRatings}
          sosIncidents={tripSosIncidents}
          onNavigateUtenteRegistration={onNavigateUtenteRegistration}
          onOpenCreditTopUp={onOpenCreditTopUp}
          onRequireAuth={onRequireAuth}
        />
      ) : activeTab === 'passenger_workspace' ? (
        <PassengerTripWorkspace
          currentUserId={currentUserId}
          currentUserName={currentUserName}
          currentUserMfCode={currentUserMfCode}
          currentUserSafetySharingAutoEnabled={currentUserSafetySharingAutoEnabled}
          isRegisteredUser={isRegisteredUser}
          allTrips={participantTrips}
          allRatings={mergedStarRatings}
          sosIncidents={tripSosIncidents}
          onNavigateUtenteRegistration={onNavigateUtenteRegistration}
          onRequireAuth={onRequireAuth}
        />
      ) : activeTab === 'protected_trip' || (activeTab === 'security_admin' && isAdmin) ? (
        <TxopelaProtectedTripConsole
          providers={providers}
          selectedProvider={selectedProtectedProvider}
          onSelectProvider={(p) => setSelectedProtectedProvider(p)}
          mode={activeTab === 'security_admin' && isAdmin ? 'security_admin' : 'protected_trip'}
          onClose={() => setActiveTab('directory')}
          currentUserId={currentUserId}
          userName={currentUserName || ''}
          userMfCode={currentUserMfCode || ''}
          userPhone={currentUserPhone || ''}
          isRegisteredUser={isRegisteredUser || false}
          isAdmin={isAdmin}
          trips={participantTrips}
          driverProjections={driverPublicProjections}
          sosIncidents={tripSosIncidents}
          familyTrackingToken={familyTrackingToken}
          onClearFamilyTrackingToken={onClearFamilyTrackingToken}
          onRequireAuth={onRequireAuth}
          onNavigateUtenteRegistration={onNavigateUtenteRegistration}
        />
      ) : (
        /* Provider Cards Grid — Layout Renovado (#0A2F5A & #FF6B00) */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredProviders.map((provider) => {
            const distanceInfo = getProviderDistanceInfo(provider);
            const totalRecommendations = computeDriverRecommendationsTotal({
              baseCount: provider.recommendationsCount,
              verifiedDbEntries: dbRecommendations,
              providerId: provider.id,
            });
            const displayVehicleModel =
              provider.vehicleModel || provider.brand;
            const verification = resolveDriverVerificationBreakdown({
              hasBasicProfile: true,
              mfCode: provider.mfCode,
              biStatus: provider.biStatus,
              licenseStatus: provider.licenseStatus,
              vehicleStatus: provider.vehicleStatus,
              legacyVerified: provider.verified,
            });
            const starAgg = calculateStarRatingAggregate(
              mergedStarRatings,
              provider.ownerId || provider.id,
              'MOTOCICLISTA'
            );
            const displayRating = starAgg.count > 0 ? starAgg.average : provider.rating;
            const displayRatingCount =
              starAgg.count > 0 ? starAgg.count : provider.ratingCount || 0;

            return (
              <div
                key={provider.id}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-md overflow-hidden flex flex-col justify-between p-3 gap-2.5"
              >
                {/* Fotografia principal clicável com Faixa Premium Inferior e visto laranja (#FF6B00) sem círculo */}
                <button
                  type="button"
                  onClick={() => setSelectedProfileProvider(provider)}
                  className="relative w-full h-40 sm:h-44 rounded-2xl overflow-hidden border border-slate-200 block group cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#FF6B00]"
                  title={`Abrir perfil completo de ${provider.fullName}`}
                >
                  <img
                    src={provider.photo}
                    alt={provider.fullName}
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (
                        target.src !== '/assets/aistudio/explore_mod6_txopela.jpg'
                      ) {
                        target.src = '/assets/aistudio/explore_mod6_txopela.jpg';
                      }
                    }}
                    className="w-full h-full object-cover object-top group-hover:scale-[1.02] transition-transform duration-300"
                  />

                </button>

                {/* Nome, Código MF e Nível Real de Verificação (4 níveis) */}
                <div className="px-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-black text-sm sm:text-base text-[#0A2F5A] tracking-tight truncate">
                      {provider.fullName}
                    </span>
                    {provider.mfCode && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0A2F5A] font-black text-[10px] shrink-0">
                        {provider.mfCode}
                      </span>
                    )}
                  </div>
                  {verification.overallTier === 'verified_full' ? (
                    <BareOrangeCheckmark className="w-4 h-4" />
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-[9.5px] shrink-0">
                      {!verification.mfIdentityValidated ? 'MF pendente' : 'Docs pendentes'}
                    </span>
                  )}
                </div>

                {/* Tipo de serviço + Estrelas | R estilizado recomendações | Corridas */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF3EA] border border-[#FF6B00]/25 text-[#FF6B00] font-extrabold text-[11px]">
                      <Bike className="w-3.5 h-3.5 shrink-0" />
                      <span>{provider.vehicleType}</span>
                    </span>

                    <span className="text-[10.5px] font-bold text-emerald-700">
                      {provider.openingTime} – {provider.closingTime}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 py-1.5 px-2 rounded-2xl bg-slate-50 border border-slate-200/80 text-center">
                    <div className="flex flex-col items-center justify-center font-black text-xs sm:text-sm text-[#0A2F5A]">
                      <span className="inline-flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500 shrink-0" />
                        <span>{displayRating.toFixed(1).replace('.', ',')}</span>
                      </span>
                      {displayRatingCount > 0 && (
                        <span className="text-[9px] font-bold text-slate-500 leading-none">
                          ({displayRatingCount})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col items-center justify-center border-x border-slate-200 px-1">
                      <div className="inline-flex items-center gap-1 font-black text-xs sm:text-sm text-[#FF6B00] tabular-nums">
                        <StylizedOrangeRIcon className="w-3.5 h-3.5" />
                        <span>{totalRecommendations}</span>
                      </div>
                      <span className="text-[9.5px] font-bold text-slate-500 leading-none">
                        recomendações
                      </span>
                    </div>

                    <div className="flex flex-col items-center justify-center">
                      <span className="font-black text-xs sm:text-sm text-[#0A2F5A] tabular-nums leading-tight">
                        {provider.tripsCount.toLocaleString('pt-PT')}
                      </span>
                      <span className="text-[9.5px] font-bold text-slate-500 leading-none">
                        corridas
                      </span>
                    </div>
                  </div>
                </div>

                {/* Marca/Modelo & Matrícula */}
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#0A2F5A] bg-slate-50/80 rounded-xl px-2.5 py-1.5 border border-slate-200/80">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Bike className="w-3.5 h-3.5 text-[#0A2F5A] shrink-0" />
                    <span className="truncate">{displayVehicleModel}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 font-mono font-extrabold text-[#0A2F5A] shrink-0">
                    {provider.plateNumber}
                  </span>
                </div>

                {/* Localização & Distância Aproximada */}
                <div className="flex items-center justify-between gap-2 text-[11px] px-1">
                  <div className="flex items-center gap-1.5 text-[#0A2F5A] font-bold min-w-0 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#FF6B00] shrink-0" />
                    <span className="truncate">
                      {provider.neighborhood} – {provider.district}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#0A2F5A] font-extrabold text-[10.5px] tabular-nums">
                      <Navigation className="w-3 h-3 text-[#FF6B00] shrink-0" />
                      <span>{distanceInfo.formatted}</span>
                    </span>
                    <a
                      href={distanceInfo.mapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10.5px] font-extrabold text-[#0A2F5A] hover:text-[#FF6B00] underline"
                    >
                      GPS
                    </a>
                  </div>
                </div>

                {/* Contactos Diretos: WhatsApp & Ligar */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleWhatsAppProvider(provider)}
                    className="h-10 px-3 rounded-full bg-gradient-to-b from-[#22C55E] to-[#15803D] hover:from-[#16A34A] hover:to-[#166534] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCallProvider(provider)}
                    className="h-10 px-3 rounded-full bg-[#FF6B00] hover:bg-[#E05E00] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Phone className="w-4 h-4 fill-current" />
                    <span>Ligar</span>
                  </button>
                </div>

                {/* Barra Viagem Protegida (PIN + GPS + Rede de Confiança) + SOS */}
                <div className="rounded-2xl bg-[#0A2F5A] p-2 flex items-center justify-between gap-2 text-white shadow-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProtectedProvider(provider);
                      setActiveTab('protected_trip');
                    }}
                    className="flex-1 flex items-center gap-2 text-left min-w-0 cursor-pointer hover:opacity-90"
                  >
                    <ShieldCheck className="w-5 h-5 text-[#FF6B00] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-black leading-tight">
                        Viagem Protegida
                      </p>
                      <p className="text-[9.5px] text-blue-100 truncate">
                        PIN + GPS + Rede de Confiança
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShareTripSos(provider)}
                    title="Partilhar dados da corrida e alerta SOS com familiar de confiança"
                    className="w-10 h-10 rounded-full bg-red-600 hover:bg-red-700 text-white font-black text-[10px] flex flex-col items-center justify-center shadow-sm shrink-0 cursor-pointer"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span className="leading-none">SOS</span>
                  </button>
                </div>

                {/* Mais informações */}
                <button
                  type="button"
                  onClick={() => setSelectedProfileProvider(provider)}
                  className="w-full h-8 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0A2F5A] font-extrabold text-[11px] flex items-center justify-between cursor-pointer"
                >
                  <span>Mais informações e recomendações</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#FF6B00]" />
                </button>
              </div>
            );
          })}
        </div>
      )}
      {hasMoreProviders && (
        <div className="pt-2 flex justify-center">
          <button
            type="button"
            disabled={loadingMoreProviders}
            onClick={() => void loadMoreTxopelaProviders()}
            className="px-5 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#0A2F5A] font-extrabold text-xs shadow-xs cursor-pointer disabled:opacity-60"
          >
            {loadingMoreProviders ? 'A carregar...' : 'Carregar mais motoristas'}
          </button>
        </div>
      )}

      {/* Modal de Perfil Individual (Aberto sem substituir a página principal) */}
      {selectedProfileProvider && (() => {
        const distInfo = getProviderDistanceInfo(selectedProfileProvider);
        const totalRecs = computeDriverRecommendationsTotal({
          baseCount: selectedProfileProvider.recommendationsCount,
          verifiedDbEntries: dbRecommendations,
          providerId: selectedProfileProvider.id,
        });
        const providerRecs = dbRecommendations.filter(
          (r) =>
            r.providerId === selectedProfileProvider.id && r.status === 'valid'
        );
        return (
          <TxopelaProfileModal
            provider={selectedProfileProvider}
            recommendationsCount={totalRecs}
            providerRecommendations={providerRecs}
            allRecommendations={dbRecommendations}
            distanceFormatted={distInfo.formatted}
            mapsUrl={distInfo.mapsUrl}
            viewer={viewerIdentity}
            ownReferralLink={ownReferralLink}
            onRequireAuth={onRequireAuth}
            onRecommendationCreated={(newEntry) => {
              setDbRecommendations((prev) => [
                newEntry,
                ...prev.filter((r) => r.id !== newEntry.id),
              ]);
            }}
            onWhatsApp={handleWhatsAppProvider}
            onCall={handleCallProvider}
            onShareSos={handleShareTripSos}
            onClose={() => setSelectedProfileProvider(null)}
          />
        );
      })()}
    </div>
  );
};
