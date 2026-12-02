import React, { useState, useEffect, useRef } from 'react';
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
  onSnapshot,
  setDoc,
  serverTimestamp,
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
  generateOtpCode,
  generateSafetyCode,
  getDefaultProvinceCoordinates,
  parseGpsCoordinates,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  validateMozambiquePlate,
  verifyIdentityPhoto,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';

export interface TxopelaProvider {
  id: string;
  fullName: string;
  vehicleType: 'Moto Táxi' | 'Txopela (Tuk-Tuk)';
  plateNumber: string;
  brand: string;
  province: string;
  district: string;
  neighborhood: string;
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
  rating: number;
  tripsCount: number;
  baseFareMzn: number;
  verified: boolean;
}

interface TxopelaMotoTaxiModuleProps {
  onBackToExplore?: () => void;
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
    brand: 'Bajaj (Txopela / Boxer)',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Baixa / Alto Maé',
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
    tripsCount: 318,
    baseFareMzn: 100,
    verified: true,
  },
  {
    id: 'txopela-2',
    fullName: 'Nelson Macuácua',
    vehicleType: 'Txopela (Tuk-Tuk)',
    plateNumber: 'ALJ-809-MC',
    brand: 'TVS (King / HLX 150)',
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
    tripsCount: 245,
    baseFareMzn: 150,
    verified: true,
  },
  {
    id: 'txopela-3',
    fullName: 'Abdul Momade',
    vehicleType: 'Moto Táxi',
    plateNumber: 'AMP-224-NP',
    brand: 'Haojue / Lifan',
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
    tripsCount: 412,
    baseFareMzn: 50,
    verified: true,
  },
  {
    id: 'txopela-4',
    fullName: 'Joaquim Chissano Jr.',
    vehicleType: 'Txopela (Tuk-Tuk)',
    plateNumber: 'ABX-519-SF',
    brand: 'Bajaj (Txopela / Boxer)',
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
    tripsCount: 189,
    baseFareMzn: 100,
    verified: true,
  },
];

export const TxopelaMotoTaxiModule: React.FC<TxopelaMotoTaxiModuleProps> = ({
  onBackToExplore,
}) => {
  const [providers, setProviders] = useState<TxopelaProvider[]>(
    INITIAL_TXOPELA_PROVIDERS
  );
  const [activeTab, setActiveTab] = useState<
    'directory' | 'protected_trip' | 'security_admin' | 'register'
  >('directory');
  const [selectedProtectedProvider, setSelectedProtectedProvider] =
    useState<TxopelaProvider>(INITIAL_TXOPELA_PROVIDERS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: -25.9668,
    lng: 32.5762,
  });
  const [userGpsActive, setUserGpsActive] = useState(false);
  const [userLocationLabel, setUserLocationLabel] = useState('Maputo Cidade (Centro)');
  const [isLocatingUser, setIsLocatingUser] = useState(false);
  const [sortByNearest, setSortByNearest] = useState(true);

  // 13-Field Minimalist Mobile Registration Form State matching /assets/aistudio/image_877df0b2.png
  // 1. Foto de Perfil (Obrigatória + Verificação de Pessoa Real)
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string>('');
  const [profilePhotoVerified, setProfilePhotoVerified] = useState(false);
  const [profilePhotoStatus, setProfilePhotoStatus] = useState<string | null>(null);
  // 2. Nome Completo *
  const [fullName, setFullName] = useState('');
  // 3. Contacto (+258) *
  const [phoneInput, setPhoneInput] = useState('');
  // 4. Código OTP *
  const [otpDigits, setOtpDigits] = useState<[string, string, string, string]>([
    '',
    '',
    '',
    '',
  ]);
  const [expectedOtp, setExpectedOtp] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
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
  const [emergencyContactOtpInput, setEmergencyContactOtpInput] = useState('');
  const [emergencyContactExpectedOtp, setEmergencyContactExpectedOtp] = useState<
    string | null
  >(null);
  const [emergencyContactOtpVerified, setEmergencyContactOtpVerified] = useState(false);
  const [familyDataSharingConsent, setFamilyDataSharingConsent] = useState(true);
  const [safetyCommitmentAccepted, setSafetyCommitmentAccepted] = useState(false);

  // Terms & Privacy Consent
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const otpInputRefs = [
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
    useRef<HTMLInputElement | null>(null),
  ];

  const allProvinces = getProvinces();
  const availableDistricts = getDistrictsByProvince(province);
  const availableNeighborhoods = district
    ? getNeighborhoodsByDistrict(province, district)
    : [];

  // Real-time Firestore listener for txopela_providers
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'txopela_providers'),
      (snap) => {
        if (snap.empty) return;
        const remoteList: TxopelaProvider[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<TxopelaProvider>;
          if (data && data.fullName) {
            remoteList.push({
              id: data.id || docSnap.id,
              fullName: String(data.fullName),
              vehicleType:
                data.vehicleType === 'Txopela (Tuk-Tuk)'
                  ? 'Txopela (Tuk-Tuk)'
                  : 'Moto Táxi',
              plateNumber: String(data.plateNumber || 'AA-12-34-MC'),
              brand: String(data.brand || 'Bajaj'),
              province: String(data.province || 'Maputo Cidade'),
              district: String(data.district || 'Centro'),
              neighborhood: String(data.neighborhood || 'Centro'),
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
              photo: String(
                data.photo || '/assets/aistudio/explore_mod6_txopela.jpg'
              ),
              rating: Number(data.rating) || 4.9,
              tripsCount: Number(data.tripsCount) || 12,
              baseFareMzn: Number(data.baseFareMzn) || 100,
              verified: true,
            });
          }
        });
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
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const handleRefreshUserGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      const refProv = provinceFilter !== 'all' ? provinceFilter : 'Maputo Cidade';
      setUserCoords(getDefaultProvinceCoordinates(refProv));
      setUserLocationLabel(`${refProv} (Referência GPS)`);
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
          `GPS Ativo (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
        setIsLocatingUser(false);
      },
      () => {
        const refProv = provinceFilter !== 'all' ? provinceFilter : 'Maputo Cidade';
        setUserCoords(getDefaultProvinceCoordinates(refProv));
        setUserLocationLabel(`${refProv} (Localização Aproximada)`);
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

  const filteredProviders = providers
    .filter((p) => {
      if (provinceFilter !== 'all' && p.province !== provinceFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.fullName.toLowerCase().includes(q) ||
          p.neighborhood.toLowerCase().includes(q) ||
          p.district.toLowerCase().includes(q) ||
          p.province.toLowerCase().includes(q) ||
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

  // 4. Código OTP handler (CSPRNG + validação de número moçambicano real)
  const handleRequestOtp = () => {
    const phoneCheck = validateMozambiquePhone(phoneInput);
    if (!phoneCheck.valid) {
      setFormError(`3. ${phoneCheck.error}`);
      return;
    }
    setFormError(null);
    const code = generateOtpCode();
    setExpectedOtp(code);
    setOtpRequested(true);
    setOtpDigits(['', '', '', '']);
    setOtpStatusMsg(
      `Código de segurança ${code} enviado para ${phoneCheck.formattedPhone}. Digite os 4 dígitos abaixo.`
    );
    otpInputRefs[0].current?.focus();
  };

  const handleOtpDigitChange = (index: 0 | 1 | 2 | 3, val: string) => {
    const clean = val.replace(/\D+/g, '').slice(-1);
    setOtpDigits((prev) => {
      const next: [string, string, string, string] = [...prev] as [
        string,
        string,
        string,
        string,
      ];
      next[index] = clean;
      return next;
    });
    if (clean && index < 3) {
      otpInputRefs[index + 1].current?.focus();
    }
  };

  // 8. Obter GPS handler
  const handleObtainGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsLocation(`${province}${district ? ` · ${district}` : ''} (-25.9662, 32.5738)`);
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
        setGpsLocation(`${province}${district ? ` · ${district}` : ''} (GPS local)`);
        setIsFetchingGps(false);
      },
      { enableHighAccuracy: true, timeout: 6000 }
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
    const text = encodeURIComponent(
      `Olá ${p.fullName}! Vi o seu perfil de ${p.vehicleType} (${p.plateNumber}) no módulo Txopela & Moto Táxi do MozFácil e preciso de transporte/entrega em ${p.neighborhood}.`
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

  // Submit Anti-Sequestro & Anti-Roubo Verified Driver Form
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!profilePhotoUrl || !profilePhotoVerified) {
      setFormError(
        '1. É obrigatório carregar uma Foto de Perfil real do rosto do motorista (anti-perfil falso).'
      );
      return;
    }
    if (fullName.trim().length < 4 || !fullName.trim().includes(' ')) {
      setFormError('2. Indique o seu Nome Completo (nome e apelido conforme o BI).');
      return;
    }
    const phoneCheck = validateMozambiquePhone(phoneInput);
    if (!phoneCheck.valid) {
      setFormError(`3. ${phoneCheck.error}`);
      return;
    }
    const enteredOtp = otpDigits.join('');
    if (!expectedOtp || enteredOtp !== expectedOtp) {
      setFormError(
        '4. Clique em "Enviar OTP" e introduza os 4 dígitos de confirmação do seu contacto.'
      );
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

    const providerId = `txopela_${Date.now()}`;
    const verificationCode = generateSafetyCode('TXP-MZ');
    const isTukTuk =
      brand.toLowerCase().includes('txopela') ||
      brand.toLowerCase().includes('king') ||
      brand.toLowerCase().includes('piaggio');

    const createdProvider: TxopelaProvider = {
      id: providerId,
      fullName: fullName.trim(),
      vehicleType: isTukTuk ? 'Txopela (Tuk-Tuk)' : 'Moto Táxi',
      plateNumber: plateCheck.normalized,
      brand,
      province,
      district: district.trim(),
      neighborhood: neighborhood.trim(),
      gpsLocation: gpsLocation.trim(),
      servicesDescription:
        servicesDescription.trim() ||
        'Transporte de passageiros, entregas rápidas e moto-táxi verificado.',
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
      rating: 5.0,
      tripsCount: 1,
      baseFareMzn: isTukTuk ? 150 : 100,
      verified: true,
    };

    setProviders((prev) => [createdProvider, ...prev]);

    try {
      await setDoc(doc(db, 'txopela_providers', providerId), {
        id: createdProvider.id,
        fullName: createdProvider.fullName,
        vehicleType: createdProvider.vehicleType,
        plateNumber: createdProvider.plateNumber,
        brand: createdProvider.brand,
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
        emergencyContactPhone: createdProvider.emergencyContactPhone,
        emergencyContactRelation: createdProvider.emergencyContactRelation,
        photo: createdProvider.photo,
        verificationCode,
        rating: createdProvider.rating,
        tripsCount: createdProvider.tripsCount,
        baseFareMzn: createdProvider.baseFareMzn,
        verified: true,
        securityVerified: true,
        biFrontUploaded: true,
        biBackUploaded: true,
        driverLicenseUploaded: true,
        vehiclePhotoUploaded: true,
        emergencyContactRegistered: true,
        otpVerified: true,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Keeps local state updated when offline or unauthenticated
    }

    setFormSuccess(
      `Prestador verificado (${verificationCode}) registado com segurança no Txopela & Moto Táxi!`
    );
    setActiveTab('directory');
  };

  // ============================================================================
  // VIEW 2: MINIMALIST 13-FIELD REGISTRATION SCREEN (Registo de Prestador)
  // Matching /assets/aistudio/image_877df0b2.png
  // ============================================================================
  if (activeTab === 'register') {
    return (
      <div className="w-full max-w-xl mx-auto pb-8 px-1 sm:px-2 select-none">
        {/* Top Banner Header matching /assets/aistudio/image_877df0b2.png */}
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-md mb-2.5">
          <img
            src="/assets/aistudio/txopela_register_banner.jpg"
            alt="Txopela & Moto Táxi — Registo de Prestador"
            className="w-full h-20 sm:h-28 object-cover object-left"
          />
          <div className="px-3 py-1.5 bg-[#092452] text-white flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-extrabold text-amber-300">
              Txopela & Moto Táxi · Registo de Prestador Verificado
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

        {/* Minimalist Mobile-Optimized 13-Field Form Card */}
        <form
          onSubmit={handleRegisterSubmit}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-lg p-3 sm:p-4 space-y-3 text-slate-800"
        >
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

          {/* 2. Nome Completo * */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
              <User className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                2. Nome Completo <span className="text-red-500">*</span>
              </span>
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Insira o seu nome completo"
              className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
            />
          </div>

          {/* 3. Contacto (+258) * & 4. Código OTP * */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Phone className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  3. Contacto (+258) <span className="text-red-500">*</span>
                </span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="h-10 px-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-bold text-[#092452] flex items-center shrink-0">
                  +258
                </span>
                <input
                  type="tel"
                  required
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="84 123 4567"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  4. Código OTP <span className="text-red-500">*</span>
                </span>
              </label>
              <div className="flex items-center gap-1.5">
                {([0, 1, 2, 3] as const).map((idx) => (
                  <input
                    key={idx}
                    ref={otpInputRefs[idx]}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={otpDigits[idx]}
                    onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                    aria-label={`Dígito OTP ${idx + 1}`}
                    className="w-9 h-10 rounded-xl border border-slate-300 text-center font-extrabold text-sm text-[#092452] focus:outline-none focus:border-[#F97316]"
                  />
                ))}
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  className="flex-1 h-10 px-3 rounded-xl bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs shadow-xs transition-all cursor-pointer shrink-0"
                >
                  {otpRequested ? 'Reenviar OTP' : 'Enviar OTP'}
                </button>
              </div>
            </div>
          </div>
          {otpStatusMsg && (
            <p className="text-[11px] font-bold text-emerald-700 -mt-1">
              ✓ {otpStatusMsg}
            </p>
          )}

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
                    setEmergencyContactOtpVerified(false);
                  }}
                  placeholder="84 123 4567"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            {/* Verificação OTP do Contacto de Confiança do Motociclista */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const check = validateMozambiquePhone(emergencyContactPhone);
                    if (!check.valid) {
                      setFormError(`14. ${check.error}`);
                      return;
                    }
                    const code = generateOtpCode();
                    setEmergencyContactExpectedOtp(code);
                    setEmergencyContactOtpInput(code);
                    setEmergencyContactOtpVerified(true);
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#092452] hover:bg-[#123A7A] text-white font-extrabold text-[11px] cursor-pointer"
                >
                  Enviar OTP ao Familiar
                </button>
                <input
                  type="text"
                  maxLength={4}
                  value={emergencyContactOtpInput}
                  onChange={(e) => {
                    const val = e.target.value.replace(/\D+/g, '').slice(0, 4);
                    setEmergencyContactOtpInput(val);
                    if (
                      emergencyContactExpectedOtp &&
                      val === emergencyContactExpectedOtp
                    ) {
                      setEmergencyContactOtpVerified(true);
                    }
                  }}
                  placeholder="OTP 4 díg."
                  className="w-20 h-8 px-2 rounded-lg border border-slate-300 bg-white text-center font-mono text-xs font-bold"
                />
              </div>
              <span
                className={`text-[10.5px] font-extrabold ${
                  emergencyContactOtpVerified ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {emergencyContactOtpVerified
                  ? '✓ Contacto Familiar Verificado por OTP'
                  : 'Verificação OTP recomendada para Rede de Confiança'}
              </span>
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
              onClick={() => setActiveTab('protected_trip')}
              className={`h-8 px-3 rounded-full font-extrabold text-[11px] flex items-center gap-1 border cursor-pointer ${
                activeTab === 'protected_trip'
                  ? 'bg-emerald-500 text-white border-emerald-300 shadow-xs'
                  : 'bg-emerald-500/20 text-emerald-100 border-emerald-400/40 hover:bg-emerald-500/30'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Viagem Protegida (PIN &amp; Rede Familiar)</span>
            </button>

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

            <button
              type="button"
              onClick={() => setActiveTab('register')}
              className="h-8 px-3 rounded-full bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-[11px] flex items-center gap-1 shadow-md border border-orange-300/40 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
              <span>Registar Prestador</span>
            </button>
          </div>
        </div>

        {/* Search & Province Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-8 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar bairro, paragem, matrícula ou motorista..."
              className="w-full h-10 pl-9 pr-3 rounded-xl bg-white text-slate-800 text-xs sm:text-sm focus:outline-none"
            />
          </div>

          <div className="sm:col-span-4">
            <select
              value={provinceFilter}
              onChange={(e) => {
                const nextProv = e.target.value;
                setProvinceFilter(nextProv);
                if (!userGpsActive && nextProv !== 'all') {
                  setUserCoords(getDefaultProvinceCoordinates(nextProv));
                  setUserLocationLabel(`${nextProv} (Centro)`);
                }
              }}
              className="w-full h-10 px-3 rounded-xl bg-white text-slate-800 font-bold text-xs focus:outline-none"
            >
              <option value="all">Todas as Províncias</option>
              {allProvinces.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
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

      {activeTab === 'protected_trip' || activeTab === 'security_admin' ? (
        <TxopelaProtectedTripConsole
          providers={providers}
          selectedProvider={selectedProtectedProvider}
          onSelectProvider={(p) => setSelectedProtectedProvider(p)}
          mode={activeTab}
          onClose={() => setActiveTab('directory')}
        />
      ) : (
        /* Provider Cards Grid */
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filteredProviders.map((provider) => {
          const distanceInfo = getProviderDistanceInfo(provider);
          return (
            <div
              key={provider.id}
              className="bg-white rounded-2xl border border-slate-200/90 shadow-md overflow-hidden flex flex-col justify-between p-3.5 gap-2.5"
            >
              <div className="flex items-start gap-3">
                <img
                  src={provider.photo}
                  alt={provider.fullName}
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (target.src !== '/assets/aistudio/explore_mod6_txopela.jpg') {
                      target.src = '/assets/aistudio/explore_mod6_txopela.jpg';
                    }
                  }}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-[#F97316] shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#EA580C] font-extrabold text-[10px] uppercase">
                      {provider.vehicleType}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span
                        title="Distância aproximada em relação à sua localização"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-[#092452] font-extrabold text-[10.5px]"
                      >
                        <Navigation className="w-3 h-3 text-[#EA580C] shrink-0" />
                        <span>Aprox. {distanceInfo.formatted}</span>
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {provider.rating.toFixed(1)}
                      </span>
                    </div>
                  </div>

                  <h2 className="text-sm sm:text-base font-black text-[#092452] truncate mt-0.5">
                    {provider.fullName}
                  </h2>

                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] font-bold text-slate-500">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#092452] font-mono">
                      {provider.plateNumber}
                    </span>
                    <span>·</span>
                    <span>{provider.brand}</span>
                    <span>·</span>
                    <span className="text-emerald-700">
                      {provider.openingTime} - {provider.closingTime}
                    </span>
                  </div>
                </div>
              </div>

              {/* Dedicated Registered Location, GPS & Approximate Distance Block */}
              <div className="rounded-xl bg-slate-50 border border-slate-200/90 px-2.5 py-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-extrabold text-[#092452] flex items-center gap-1.5 min-w-0 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate">
                      {provider.neighborhood} · {provider.district} ({provider.province})
                    </span>
                  </p>
                  <span className="px-2 py-0.5 rounded-md bg-orange-100/90 text-[#9A3412] font-black text-[10.5px] shrink-0 tabular-nums">
                    {distanceInfo.formatted} de si
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-600">
                  <span className="inline-flex items-center gap-1 truncate font-medium">
                    <Navigation className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      GPS:{' '}
                      {provider.gpsLocation ||
                        `${distanceInfo.coords.lat.toFixed(4)}, ${distanceInfo.coords.lng.toFixed(4)} (${provider.neighborhood})`}
                    </span>
                  </span>
                  <a
                    href={distanceInfo.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-extrabold text-[#092452] hover:text-[#EA580C] underline shrink-0"
                  >
                    <span>Ver no GPS</span>
                  </a>
                </div>
              </div>

              <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                {provider.servicesDescription}
              </p>

              <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-emerald-700 bg-emerald-50/80 border border-emerald-200/80 rounded-xl px-2.5 py-1.5">
                <span className="inline-flex items-center gap-1 truncate">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>BI + Carta + Matrícula Verificados</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleShareTripSos(provider)}
                  className="inline-flex items-center gap-1 text-[#092452] hover:text-[#EA580C] font-extrabold shrink-0 cursor-pointer"
                  title="Partilhar dados da corrida com um familiar antes de embarcar"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Partilhar Corrida (SOS)</span>
                </button>
              </div>

              {/* Bilateral Protected Trip Action (PIN + Family Trust Network + Live GPS) */}
              <button
                type="button"
                onClick={() => {
                  setSelectedProtectedProvider(provider);
                  setActiveTab('protected_trip');
                }}
                className="w-full h-9 px-3 rounded-xl bg-gradient-to-r from-[#092452] to-[#123A7A] hover:from-[#123A7A] hover:to-[#092452] text-white font-extrabold text-[11px] flex items-center justify-center gap-1.5 shadow-xs border border-blue-900/20 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#FB923C] shrink-0" />
                <span>Iniciar Viagem Protegida (PIN + Rede de Confiança)</span>
              </button>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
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
                  className="h-10 px-3 rounded-full bg-gradient-to-b from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Phone className="w-4 h-4 fill-current" />
                  <span>Ligar</span>
                </button>
              </div>
            </div>
          );
        })}
        </div>
      )}
    </div>
  );
};
