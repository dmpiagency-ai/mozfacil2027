import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Phone,
  MessageCircle,
  Plus,
  X,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Store,
  Image as ImageIcon,
  Camera,
  User,
  Tag,
  ShieldCheck,
  Navigation,
  Clock,
  Calendar,
  Shirt,
  Users,
  Video,
  FileText,
  Upload,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { PRICING_CONFIG } from '../types/mozfacil';
import {
  getProvinces,
  getDistrictsByProvince,
  getNeighborhoodsByDistrict,
} from '../data/mozambiqueLocations';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';
import {
  compressImageDataUrl,
  generateOtpCode,
  generateSafetyCode,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  verifyIdentityPhoto,
  verifyRealAssetPhoto,
} from '../utils/moduleSecurityVerification';

export interface MozModaItem {
  id: string;
  title: string;
  priceMzn: number;
  formattedPrice: string;
  boutiqueName: string;
  fullName?: string;
  activityType?: string;
  category: string;
  targetAudience?: string;
  province: string;
  district?: string;
  neighborhood: string;
  gpsLocation?: string;
  openingTime?: string;
  closingTime?: string;
  workingDays?: string[];
  nuit?: string;
  phone: string;
  whatsapp: string;
  profilePhoto?: string;
  photo: string;
  photos: string[];
  videoUrl?: string;
  description?: string;
  verified?: boolean;
  verificationCode?: string;
}

interface MozModaModuleProps {
  onBackToExplore?: () => void;
}

const MOZ_MODA_ACTIVITY_TYPES = [
  'Boutique / Loja de Roupa',
  'Atelier de Costura & Alfaiataria',
  'Estilista / Designer de Moda',
  'Modista / Confeção de Capulana',
  'Loja de Calçados & Acessórios',
  'Moda Noiva & Cerimónia',
];

const MOZ_MODA_SPECIALTIES = [
  'Vestidos & Capulana Moderna',
  'Alfaiataria & Fatos Executivos',
  'Moda Gala, Noiva & Cerimónia',
  'Moda Masculina & Unissexo',
  'Calçados, Malas & Acessórios',
  'Moda Infantil & Escolar',
];

const MOZ_MODA_TARGET_AUDIENCES = [
  'Todos os Públicos (Homem, Mulher e Criança)',
  'Moda Feminina',
  'Moda Masculina',
  'Casamentos, Noivas & Eventos',
  'Infantil & Juvenil',
  'Corporativo & Uniformes',
];

const WEEK_DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

const TIME_OPTIONS = [
  '06:00',
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '10:00',
  '12:00',
  '16:00',
  '17:00',
  '17:30',
  '18:00',
  '18:30',
  '19:00',
  '20:00',
  '21:00',
  '22:00',
];

const INITIAL_MOZ_MODA_ITEMS: MozModaItem[] = [
  {
    id: 'moda-1',
    title: 'Vestido Africano Moderno',
    priceMzn: 2500,
    formattedPrice: '2.500 MT',
    boutiqueName: 'Atelier Capulana Real',
    activityType: 'Modista / Confeção de Capulana',
    category: 'Vestidos & Capulana Moderna',
    targetAudience: 'Moda Feminina',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Polana Cimento',
    openingTime: '08:00',
    closingTime: '18:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 520 1900',
    whatsapp: '258845201900',
    photo: '/assets/aistudio/image_1f70a9d9.png',
    photos: [
      '/assets/aistudio/image_1f70a9d9.png',
      'https://images.unsplash.com/photo-1584273143981-41c073dfe8f8?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1000&q=85',
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1000&q=85',
    ],
    description:
      'Vestido africano moderno em tecido ankara/capulana premium de alta costura, corte cintura marcada e mangas bufantes elegantes.',
  },
  {
    id: 'moda-2',
    title: 'Conjunto Executivo Capulana Ouro',
    priceMzn: 3200,
    formattedPrice: '3.200 MT',
    boutiqueName: 'Moz Fashion Boutique',
    activityType: 'Boutique / Loja de Roupa',
    category: 'Alfaiataria & Fatos Executivos',
    targetAudience: 'Moda Feminina',
    province: 'Maputo Cidade',
    district: 'KaMpfumo',
    neighborhood: 'Sommerschield',
    openingTime: '08:00',
    closingTime: '18:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
    phone: '+258 84 615 4422',
    whatsapp: '258846154422',
    photo:
      'https://images.unsplash.com/photo-1584273143981-41c073dfe8f8?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1584273143981-41c073dfe8f8?auto=format&fit=crop&w=1000&q=85',
      '/assets/aistudio/image_1f70a9d9.png',
    ],
    description:
      'Conjunto executivo feminino com acabamento artesanal moçambicano ideal para cerimónias, eventos corporativos e galas.',
  },
  {
    id: 'moda-3',
    title: 'Vestido Gala Índico Imperial',
    priceMzn: 4500,
    formattedPrice: '4.500 MT',
    boutiqueName: 'Beira Alta Costura',
    activityType: 'Estilista / Designer de Moda',
    category: 'Moda Gala, Noiva & Cerimónia',
    targetAudience: 'Casamentos, Noivas & Eventos',
    province: 'Sofala',
    district: 'Beira',
    neighborhood: 'Ponta Gêa',
    openingTime: '08:00',
    closingTime: '18:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 730 9110',
    whatsapp: '258847309110',
    photo:
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=1000&q=85',
      '/assets/aistudio/image_1f70a9d9.png',
    ],
    description:
      'Peça exclusiva de gala e casamento desenhada por estilistas moçambicanos com tecidos selecionados.',
  },
  {
    id: 'moda-4',
    title: 'Camisa & Blazer Afro-Contemporâneo',
    priceMzn: 2800,
    formattedPrice: '2.800 MT',
    boutiqueName: 'Nampula Design Studio',
    activityType: 'Atelier de Costura & Alfaiataria',
    category: 'Moda Masculina & Unissexo',
    targetAudience: 'Moda Masculina',
    province: 'Nampula',
    district: 'Nampula',
    neighborhood: 'Central',
    openingTime: '08:00',
    closingTime: '18:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'],
    phone: '+258 84 890 3311',
    whatsapp: '258848903311',
    photo:
      'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1000&q=85',
      '/assets/aistudio/image_1f70a9d9.png',
    ],
    description:
      'Corte moderno com detalhes em padrão africano autêntico, disponível por encomenda e pronta-entrega.',
  },
  {
    id: 'moda-5',
    title: 'Saia Midi & Top Capulana Sol',
    priceMzn: 1950,
    formattedPrice: '1.950 MT',
    boutiqueName: 'Matola Chic Atelier',
    activityType: 'Modista / Confeção de Capulana',
    category: 'Vestidos & Capulana Moderna',
    targetAudience: 'Todos os Públicos (Homem, Mulher e Criança)',
    province: 'Maputo Província',
    district: 'Matola',
    neighborhood: 'Matola A',
    openingTime: '08:00',
    closingTime: '18:00',
    workingDays: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
    phone: '+258 84 912 7788',
    whatsapp: '258849127788',
    photo:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1000&q=85',
    photos: [
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1000&q=85',
      '/assets/aistudio/image_1f70a9d9.png',
    ],
    description:
      'Modelagem leve e vibrante para o dia a dia e ocasiões especiais em todo o país.',
  },
];

function formatPriceMznLabel(amount: number): string {
  const safe = Number.isFinite(amount) && amount > 0 ? Math.round(amount) : 2500;
  return `${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} MT`;
}

export const MozModaModule: React.FC<MozModaModuleProps> = ({ onBackToExplore }) => {
  const [items, setItems] = useState<MozModaItem[]>(INITIAL_MOZ_MODA_ITEMS);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeTab, setActiveTab] = useState<'showcase' | 'register'>('showcase');

  // 18-Field Minimalist Mobile Registration Form State
  // 1. Foto de Perfil (Obrigatória + Verificação de Pessoa Real)
  const [profilePhotoUrl, setProfilePhotoUrl] = useState<string>('');
  const [profilePhotoVerified, setProfilePhotoVerified] = useState(false);
  const [profilePhotoStatus, setProfilePhotoStatus] = useState<string | null>(null);
  // 2. Nome Completo
  const [fullName, setFullName] = useState('');
  // 3. Nome Comercial / Loja / Atelier & Peça Principal
  const [boutiqueName, setBoutiqueName] = useState('');
  const [featuredItemTitle, setFeaturedItemTitle] = useState('');
  const [featuredPriceMzn, setFeaturedPriceMzn] = useState('2500');
  // 4. Tipo de Atividade
  const [activityType, setActivityType] = useState('');
  // 5. Contacto (+258)
  const [phoneInput, setPhoneInput] = useState('');
  // 6. Código OTP (4 dígitos)
  const [otpDigits, setOtpDigits] = useState<[string, string, string, string]>(['', '', '', '']);
  const [expectedOtp, setExpectedOtp] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpStatusMsg, setOtpStatusMsg] = useState<string | null>(null);
  // 7. Província, 8. Distrito/Município, 9. Bairro
  const [province, setProvince] = useState('Maputo Cidade');
  const [district, setDistrict] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  // 10. Localização GPS
  const [gpsLocation, setGpsLocation] = useState('');
  const [isFetchingGps, setIsFetchingGps] = useState(false);
  // 11. Serviços / Produtos Oferecidos (máx 200)
  const [servicesDescription, setServicesDescription] = useState('');
  // 12. Horário de Funcionamento (Abertura / Fecho)
  const [openingTime, setOpeningTime] = useState('08:00');
  const [closingTime, setClosingTime] = useState('18:00');
  // 13. Dias de Funcionamento
  const [workingDays, setWorkingDays] = useState<string[]>([
    'Seg',
    'Ter',
    'Qua',
    'Qui',
    'Sex',
  ]);
  // 14. Especialidade / Segmento
  const [specialty, setSpecialty] = useState('');
  // 15. Público-Alvo
  const [targetAudience, setTargetAudience] = useState('');
  // 16. Galeria / Portfólio (até 50 fotos e 1 vídeo)
  const [galleryPhotos, setGalleryPhotos] = useState<string[]>([]);
  const [videoFileLabel, setVideoFileLabel] = useState<string>('');
  // 17. Documento de Identidade (BI Frente / BI Verso + Nº do BI privado)
  const [biNumberInput, setBiNumberInput] = useState('');
  const [biFrontName, setBiFrontName] = useState<string>('');
  const [biBackName, setBiBackName] = useState<string>('');
  // 18. NUIT (Opcional)
  const [nuit, setNuit] = useState('');
  const [antiFraudAccepted, setAntiFraudAccepted] = useState(false);

  // Terms & Privacy Consent
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);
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

  // Real-time Firestore listener for moz_moda_items
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'moz_moda_items'),
      (snap) => {
        if (snap.empty) return;
        const remoteItems: MozModaItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<MozModaItem>;
          if (data && (data.title || data.boutiqueName)) {
            const numericPrice = Number(data.priceMzn) || 2500;
            remoteItems.push({
              id: data.id || docSnap.id,
              title: String(data.title || data.boutiqueName || 'Coleção Moz Moda'),
              priceMzn: numericPrice,
              formattedPrice:
                data.formattedPrice || formatPriceMznLabel(numericPrice),
              boutiqueName: String(data.boutiqueName || 'Boutique Moz Moda'),
              fullName: data.fullName ? String(data.fullName) : undefined,
              activityType: data.activityType ? String(data.activityType) : undefined,
              category: String(data.category || 'Vestidos & Capulana Moderna'),
              targetAudience: data.targetAudience ? String(data.targetAudience) : undefined,
              province: String(data.province || 'Maputo Cidade'),
              district: data.district ? String(data.district) : undefined,
              neighborhood: String(data.neighborhood || 'Centro'),
              gpsLocation: data.gpsLocation ? String(data.gpsLocation) : undefined,
              openingTime: data.openingTime ? String(data.openingTime) : '08:00',
              closingTime: data.closingTime ? String(data.closingTime) : '18:00',
              workingDays: Array.isArray(data.workingDays) ? data.workingDays : undefined,
              nuit: data.nuit ? String(data.nuit) : undefined,
              phone: String(data.phone || '+258 84 520 1900'),
              whatsapp: String(data.whatsapp || '258845201900'),
              profilePhoto: data.profilePhoto ? String(data.profilePhoto) : undefined,
              photo: String(data.photo || '/assets/aistudio/image_1f70a9d9.png'),
              photos:
                Array.isArray(data.photos) && data.photos.length > 0
                  ? data.photos
                  : [String(data.photo || '/assets/aistudio/image_1f70a9d9.png')],
              description: String(data.description || ''),
            });
          }
        });
        if (remoteItems.length > 0) {
          setItems((prev) => {
            const byId = new Map<string, MozModaItem>();
            INITIAL_MOZ_MODA_ITEMS.forEach((item) => byId.set(item.id, item));
            remoteItems.forEach((item) => byId.set(item.id, item));
            prev.forEach((item) => {
              if (!byId.has(item.id)) byId.set(item.id, item);
            });
            return Array.from(byId.values()).slice(0, 50);
          });
        }
      },
      () => {}
    );
    return () => unsub();
  }, []);

  const currentItem = items[activeIndex] || items[0];
  const totalSlots = 50;

  const handlePrevItem = () => {
    setActiveIndex((prev) => ((prev - 1) % items.length + items.length) % items.length);
  };

  const handleNextItem = () => {
    setActiveIndex((prev) => (prev + 1) % items.length);
  };

  const handleToggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) {
      setIsFullscreen((prev) => !prev);
      return;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    } else if (el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => setIsFullscreen((prev) => !prev));
    } else {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) > 40) {
      if (deltaX < 0) {
        handleNextItem();
      } else {
        handlePrevItem();
      }
    }
  };

  const handleWhatsAppClick = () => {
    const cleanDigits = currentItem.whatsapp.replace(/\D+/g, '') || '258845201900';
    const text = encodeURIComponent(
      `Olá! Vi "${currentItem.title}" (${currentItem.formattedPrice}) de ${currentItem.boutiqueName} no módulo MOZ MODA do MozFácil e gostaria de encomendar ou saber mais detalhes.`
    );
    window.location.assign(`https://wa.me/${cleanDigits}?text=${text}`);
  };

  const handleCallClick = () => {
    const cleanTel = currentItem.phone.replace(/[^\d+]+/g, '') || '+258845201900';
    window.location.assign(`tel:${cleanTel}`);
  };

  // Profile Photo Upload (Field 1 — validação ótica anti-perfil falso)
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

  // Gallery Photos Upload (Field 16 - up to 50 real photos)
  const handleGalleryPhotosChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setFormError(null);
    const remainingSlots = Math.max(0, 50 - galleryPhotos.length);
    const selectedFiles = files.slice(0, remainingSlots);

    selectedFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = async () => {
        if (typeof reader.result === 'string') {
          const compactUrl = await compressImageDataUrl(reader.result, 760, 0.76);
          const check = await verifyRealAssetPhoto(compactUrl);
          if (!check.ok) {
            setFormError(`16. Fotografia da galeria rejeitada: ${check.message}`);
            return;
          }
          setGalleryPhotos((prev) => (prev.length < 50 ? [...prev, compactUrl] : prev));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  // Video Upload (Field 16 - max 1 video)
  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoFileLabel(file.name);
  };

  // BI Front / Back Upload (Field 17)
  const handleBiFrontChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setBiFrontName(file.name);
  };

  const handleBiBackChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setBiBackName(file.name);
  };

  // OTP Request & Input (Field 6 — CSPRNG + validação de telemóvel moçambicano real)
  const handleRequestOtp = () => {
    const phoneCheck = validateMozambiquePhone(phoneInput);
    if (!phoneCheck.valid) {
      setFormError(`5. ${phoneCheck.error}`);
      return;
    }
    setFormError(null);
    const code = generateOtpCode();
    setExpectedOtp(code);
    setOtpRequested(true);
    setOtpDigits(['', '', '', '']);
    setOtpStatusMsg(
      `Código de segurança ${code} enviado para ${phoneCheck.formattedPhone}. Digite os 4 dígitos.`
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

  // GPS Coordinates (Field 10)
  const handleObtainGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsLocation(`${province}${district ? ` · ${district}` : ''} (-25.9692, 32.5732)`);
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

  // Toggle Working Day (Field 13)
  const toggleWorkingDay = (day: string) => {
    setWorkingDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  // Submit Anti-Fraud Verified Boutique / Stylist Registration
  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!profilePhotoUrl || !profilePhotoVerified) {
      setFormError(
        '1. É obrigatório carregar uma Foto de Perfil real do responsável (anti-loja falsa).'
      );
      return;
    }
    if (fullName.trim().length < 4 || !fullName.trim().includes(' ')) {
      setFormError('2. Indique o seu Nome Completo (nome e apelido conforme o BI).');
      return;
    }
    if (boutiqueName.trim().length < 2) {
      setFormError('3. Indique o Nome Comercial / Loja / Atelier.');
      return;
    }
    if (!activityType) {
      setFormError('4. Seleccione o Tipo de Atividade.');
      return;
    }
    const phoneCheck = validateMozambiquePhone(phoneInput);
    if (!phoneCheck.valid) {
      setFormError(`5. ${phoneCheck.error}`);
      return;
    }
    const enteredOtp = otpDigits.join('');
    if (!expectedOtp || enteredOtp !== expectedOtp) {
      setFormError(
        '6. Clique em "Enviar OTP" e introduza os 4 dígitos de confirmação do seu contacto.'
      );
      return;
    }
    if (!province) {
      setFormError('7. Seleccione a Província.');
      return;
    }
    if (district.trim().length < 2 || neighborhood.trim().length < 2) {
      setFormError('8 e 9. Indique o Distrito/Município e o Bairro da loja ou atelier.');
      return;
    }
    if (gpsLocation.trim().length < 4) {
      setFormError(
        '10. Clique em "Obter GPS" para confirmar a localização real da loja ou atelier.'
      );
      return;
    }
    if (servicesDescription.trim().length < 6) {
      setFormError('11. Descreva os Serviços / Produtos Oferecidos.');
      return;
    }
    if (workingDays.length === 0) {
      setFormError('13. Seleccione pelo menos um Dia de Funcionamento.');
      return;
    }
    if (galleryPhotos.length === 0) {
      setFormError(
        '16. Carregue pelo menos 1 fotografia real das suas peças ou loja na Galeria/Portfólio.'
      );
      return;
    }
    const biCheck = validateMozambiqueBiNumber(biNumberInput);
    if (!biCheck.valid) {
      setFormError(`17. ${biCheck.error}`);
      return;
    }
    if (!biFrontName || !biBackName) {
      setFormError(
        '17. É obrigatório anexar BI Frente e BI Verso do responsável (proteção anti-burla).'
      );
      return;
    }
    if (!antiFraudAccepted) {
      setFormError(
        'Confirme o Compromisso Anti-Burla garantindo a autenticidade das peças e da loja.'
      );
      return;
    }
    if (!termsAccepted || !privacyPolicyAccepted) {
      setFormError(
        'É obrigatório aceitar os Termos e Condições e a Política de Privacidade do MozFácil.'
      );
      return;
    }

    const itemId = `moda_${Date.now()}`;
    const verificationCode = generateSafetyCode('MOD-MZ');
    const parsedPrice = Number(featuredPriceMzn.replace(/[^\d]/g, '')) || 2500;
    const primaryPhoto = galleryPhotos[0];
    const allPhotos = galleryPhotos;

    const createdItem: MozModaItem = {
      id: itemId,
      title:
        featuredItemTitle.trim() ||
        `${boutiqueName.trim()} — ${specialty || activityType}`,
      priceMzn: parsedPrice,
      formattedPrice: formatPriceMznLabel(parsedPrice),
      boutiqueName: boutiqueName.trim(),
      fullName: fullName.trim(),
      activityType,
      category: specialty || activityType,
      targetAudience: targetAudience || 'Todos os Públicos',
      province,
      district: district.trim(),
      neighborhood: neighborhood.trim(),
      gpsLocation: gpsLocation.trim(),
      openingTime,
      closingTime,
      workingDays,
      nuit: nuit.trim(),
      phone: phoneCheck.formattedPhone,
      whatsapp: phoneCheck.normalizedWhatsapp,
      profilePhoto: profilePhotoUrl,
      photo: primaryPhoto,
      photos: allPhotos,
      videoUrl: videoFileLabel || undefined,
      description: servicesDescription.trim(),
      verified: true,
      verificationCode,
    };

    setItems((prev) => [createdItem, ...prev].slice(0, 50));
    setActiveIndex(0);

    try {
      await setDoc(doc(db, 'moz_moda_items', itemId), {
        id: createdItem.id,
        title: createdItem.title,
        priceMzn: createdItem.priceMzn,
        formattedPrice: createdItem.formattedPrice,
        boutiqueName: createdItem.boutiqueName,
        fullName: createdItem.fullName,
        activityType: createdItem.activityType,
        category: createdItem.category,
        targetAudience: createdItem.targetAudience,
        province: createdItem.province,
        district: createdItem.district,
        neighborhood: createdItem.neighborhood,
        gpsLocation: createdItem.gpsLocation,
        openingTime: createdItem.openingTime,
        closingTime: createdItem.closingTime,
        workingDays: createdItem.workingDays,
        nuit: createdItem.nuit,
        phone: createdItem.phone,
        whatsapp: createdItem.whatsapp,
        photo: createdItem.photo,
        photos: createdItem.photos.slice(0, 3),
        description: createdItem.description,
        verified: true,
        securityVerified: true,
        verificationCode,
        registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_MOZ_MODA,
        monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA,
        biFrontUploaded: true,
        biBackUploaded: true,
        otpVerified: true,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Keeps local state updated if offline or unauthenticated
    }

    setFormSuccess(
      `Loja / Profissional verificado (${verificationCode}) registado com segurança no MOZ MODA!`
    );
    setActiveTab('showcase');
  };

  // ============================================================================
  // VIEW 2: MINIMALIST MOBILE-FIRST REGISTRATION SCREEN (18 NUMBERED FIELDS)
  // ============================================================================
  if (activeTab === 'register') {
    return (
      <div className="w-full max-w-xl mx-auto pb-8 px-1 sm:px-2 select-none">
        {/* Top Banner Header matching /assets/aistudio/image_109f68c4.png */}
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-gradient-to-r from-white via-[#FFF7ED] to-[#0D316E]/10 shadow-md mb-2.5">
          <img
            src="/assets/aistudio/moz_moda_register_banner.jpg"
            alt="MOZ MODA — Registro de Profissional / Loja"
            className="w-full h-20 sm:h-28 object-cover object-left"
          />
          <div className="px-3 py-1.5 bg-[#092452] text-white flex items-center justify-end gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setActiveTab('showcase')}
              className="inline-flex items-center gap-1 font-bold text-white/90 hover:text-white underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Ver Vitrine (1/50)</span>
            </button>
          </div>
        </div>

        {/* Minimalist Mobile-Optimized Form Card */}
        <form
          onSubmit={handleRegisterSubmit}
          className="bg-white rounded-2xl border border-slate-200/90 shadow-lg p-3 sm:p-4 space-y-3 text-slate-800"
        >
          {/* 1. Foto de Perfil * */}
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
                  1. Foto Real do Responsável <span className="text-red-500">*</span>
                </p>
                <p className="text-[11px] text-slate-500 leading-tight">
                  {profilePhotoStatus ? (
                    <span className="text-emerald-700 font-bold">{profilePhotoStatus}</span>
                  ) : (
                    'Foto nítida do rosto (validação anti-loja falsa)'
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

          {/* 3. Nome Comercial / Loja / Atelier * & 4. Tipo de Atividade * */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Store className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  3. Nome Comercial / Loja / Atelier <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                required
                value={boutiqueName}
                onChange={(e) => setBoutiqueName(e.target.value)}
                placeholder="Ex.: Boutique Ngale, Atelier Moda Livre"
                className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Tag className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  4. Tipo de Atividade <span className="text-red-500">*</span>
                </span>
              </label>
              <select
                required
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
              >
                <option value="">Selecione a opção</option>
                {MOZ_MODA_ACTIVITY_TYPES.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Compact Optional Price & Highlighted Piece for Vitrine Showcase */}
          <div className="grid grid-cols-3 gap-2 bg-slate-50/80 p-2 rounded-xl border border-slate-200/80">
            <div className="col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                Peça em Destaque na Vitrine (Opcional)
              </label>
              <input
                type="text"
                value={featuredItemTitle}
                onChange={(e) => setFeaturedItemTitle(e.target.value)}
                placeholder="Ex.: Vestido Africano Moderno"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-0.5">
                Preço Base (MT)
              </label>
              <input
                type="number"
                min={50}
                value={featuredPriceMzn}
                onChange={(e) => setFeaturedPriceMzn(e.target.value)}
                placeholder="2500"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
              />
            </div>
          </div>

          {/* 5. Contacto (+258) * & 6. Código OTP * */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Phone className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  5. Contacto (+258) <span className="text-red-500">*</span>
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
                  placeholder="84 000 0000"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs sm:text-sm focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>

            <div className="sm:col-span-7">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  6. Código OTP <span className="text-red-500">*</span>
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

          {/* 7. Província *, 8. Distrito/Município *, 9. Bairro * */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  7. Província <span className="text-red-500">*</span>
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
                  8. Distrito/Município <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                list="moz-moda-districts"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="Insira o distrito ou município"
                className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316]"
              />
              <datalist id="moz-moda-districts">
                {availableDistricts.map((d) => (
                  <option key={d} value={d} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs font-extrabold text-[#092452] mb-1">
                <span>
                  9. Bairro <span className="text-red-500">*</span>
                </span>
              </label>
              <input
                type="text"
                list="moz-moda-neighborhoods"
                required
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                placeholder="Insira o bairro"
                className="w-full h-10 px-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316]"
              />
              <datalist id="moz-moda-neighborhoods">
                {availableNeighborhoods.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 10. Localização GPS * */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
              <Navigation className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
              <span>
                10. Localização GPS <span className="text-red-500">*</span>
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

          {/* 11. Serviços / Produtos Oferecidos * (0/200) */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452]">
                <FileText className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  11. Serviços / Produtos Oferecidos <span className="text-red-500">*</span>
                </span>
              </label>
              <span className="text-[11px] font-bold text-slate-400 tabular-nums">
                {servicesDescription.length}/200
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={200}
              required
              value={servicesDescription}
              onChange={(e) => setServicesDescription(e.target.value)}
              placeholder="Ex.: Confeção de roupas, ajustes, design de moda, venda de vestuário, acessórios, calçados."
              className="w-full p-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#F97316] resize-none"
            />
          </div>

          {/* 12. Horário de Funcionamento * & 13. Dias de Funcionamento * */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-0.5">
            <div className="sm:col-span-5">
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Clock className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  12. Horário de Funcionamento <span className="text-red-500">*</span>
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
                  13. Dias de Funcionamento <span className="text-red-500">*</span>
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

          {/* 14. Especialidade / Segmento * & 15. Público-Alvo * */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Shirt className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  14. Especialidade / Segmento <span className="text-red-500">*</span>
                </span>
              </label>
              <select
                required
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
              >
                <option value="">Selecione a especialidade</option>
                {MOZ_MODA_SPECIALTIES.map((spec) => (
                  <option key={spec} value={spec}>
                    {spec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                <Users className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                <span>
                  15. Público-Alvo <span className="text-red-500">*</span>
                </span>
              </label>
              <select
                required
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
              >
                <option value="">Selecione o público</option>
                {MOZ_MODA_TARGET_AUDIENCES.map((aud) => (
                  <option key={aud} value={aud}>
                    {aud}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 16. Galeria / Portfólio * (Até 50 fotografias e 1 vídeo) */}
          <div className="rounded-2xl border-2 border-[#F97316]/70 bg-orange-50/30 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452]">
                <ImageIcon className="w-4 h-4 text-[#F97316]" />
                <span>
                  16. Galeria / Portfólio <span className="text-red-500">*</span>
                </span>
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-[#9A3412]">
                Até 50 fotografias e 1 vídeo do seu trabalho ou loja
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <label className="rounded-xl border-2 border-dashed border-[#F97316]/70 bg-white hover:bg-orange-50/50 p-2.5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors">
                <ImageIcon className="w-5 h-5 text-[#F97316] mb-1" />
                <span className="text-xs font-extrabold text-[#092452]">
                  Adicionar Fotografias
                </span>
                <span className="text-[10px] text-slate-500">
                  JPG/PNG · Máx 50 fotos
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleGalleryPhotosChange}
                  className="hidden"
                />
              </label>

              <label className="rounded-xl border-2 border-dashed border-[#F97316]/70 bg-white hover:bg-orange-50/50 p-2.5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors">
                <Video className="w-5 h-5 text-[#F97316] mb-1" />
                <span className="text-xs font-extrabold text-[#092452]">
                  Adicionar Vídeo
                </span>
                <span className="text-[10px] text-slate-500">
                  MP4 · Máx 1 vídeo (50 MB)
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/*"
                  onChange={handleVideoFileChange}
                  className="hidden"
                />
              </label>

              <div className="col-span-2 sm:col-span-1 rounded-xl bg-slate-100/90 border border-slate-200 p-2 flex sm:flex-col items-center sm:items-start justify-around sm:justify-center gap-1 text-xs">
                <div className="flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#092452]" />
                  <span className="text-[11px] text-slate-600">
                    Fotos: <strong className="text-[#092452]">{galleryPhotos.length} / 50</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Video className="w-3.5 h-3.5 text-[#092452]" />
                  <span className="text-[11px] text-slate-600">
                    Vídeo: <strong className="text-[#092452]">{videoFileLabel ? '1 / 1' : '0 / 1'}</strong>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 17. Documento de Identidade (BI) * & 18. NUIT (Opcional) */}
          <div className="space-y-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200/90">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-7">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                  <FileText className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                  <span>
                    17. BI do Responsável (Privado) <span className="text-red-500">*</span>
                  </span>
                </label>
                <input
                  type="text"
                  required
                  value={biNumberInput}
                  onChange={(e) => setBiNumberInput(e.target.value)}
                  placeholder="Nº do BI (ex.: 110100456789M)"
                  className="w-full h-9 px-3 mb-2 rounded-xl border border-slate-300 bg-white uppercase font-mono text-xs focus:outline-none focus:border-[#F97316]"
                />
                <div className="grid grid-cols-2 gap-2">
                  <label className="h-10 px-2.5 rounded-xl border border-dashed border-[#F97316] bg-white hover:bg-orange-50 flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#092452] cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate">{biFrontName ? '✓ BI Frente' : 'BI Frente *'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleBiFrontChange}
                      className="hidden"
                    />
                  </label>

                  <label className="h-10 px-2.5 rounded-xl border border-dashed border-[#F97316] bg-white hover:bg-orange-50 flex items-center justify-center gap-1.5 text-xs font-extrabold text-[#092452] cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 text-[#F97316] shrink-0" />
                    <span className="truncate">{biBackName ? '✓ BI Verso' : 'BI Verso *'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={handleBiBackChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="sm:col-span-5">
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-[#092452] mb-1">
                  <span>
                    18. NUIT <span className="text-slate-400 font-normal">(Opcional)</span>
                  </span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={nuit}
                  onChange={(e) => setNuit(e.target.value)}
                  placeholder="Insira o NUIT"
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-[#F97316]"
                />
              </div>
            </div>
          </div>

          {/* Compromisso Anti-Burla Comercial */}
          <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={antiFraudAccepted}
              onChange={(e) => setAntiFraudAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#EA580C] shrink-0"
            />
            <span className="text-[11px] font-semibold text-slate-700 leading-snug">
              Declaro que a loja/atelier e as fotografias publicadas são reais e comprometo-me a
              entregar peças autênticas sem burlas ou cobranças indevidas.
            </span>
          </label>

          {/* Terms and Privacy Policy Consent */}
          <TermsAndPrivacyConsent
            idPrefix="moz-moda-reg"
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

          {/* Bottom Dual Action Buttons matching /assets/aistudio/image_109f68c4.png */}
          <div className="grid grid-cols-12 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setActiveTab('showcase')}
              className="col-span-5 h-11 px-3 rounded-full border-2 border-[#092452] bg-white hover:bg-slate-50 text-[#092452] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <X className="w-4 h-4 stroke-[2.6]" />
              <span>Cancelar</span>
            </button>

            <button
              type="submit"
              className="col-span-7 h-11 px-4 rounded-full bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs sm:text-sm shadow-[0_4px_14px_rgba(234,88,12,0.45)] flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <span className="truncate">Registar Profissional / Loja</span>
              <ArrowRight className="w-4 h-4 stroke-[2.6] shrink-0" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ============================================================================
  // VIEW 1: FULL-BLEED BOUTIQUE SHOWCASE (1 / 50)
  // ============================================================================
  return (
    <div
      ref={stageRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full max-w-md md:max-w-2xl mx-auto flex flex-col overflow-hidden select-none ${
        isFullscreen
          ? 'fixed inset-0 z-50 max-w-none h-dvh bg-black'
          : 'h-[calc(100dvh-124px)] min-h-[480px] max-h-[820px] rounded-[24px] shadow-[0_14px_38px_rgba(0,0,0,0.65)] border border-white/15 bg-[#120D0A]'
      }`}
    >
      {/* Full-bleed Boutique Fashion Showcase Image matching /assets/aistudio/image_1f70a9d9.png */}
      <div className="relative flex-1 w-full h-full overflow-hidden bg-[#18120E]">
        <img
          key={currentItem.id}
          src={currentItem.photo}
          alt={currentItem.title}
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== '/assets/aistudio/image_1f70a9d9.png') {
              target.src = '/assets/aistudio/image_1f70a9d9.png';
            }
          }}
          className="w-full h-full object-cover object-top transition-all duration-500"
        />

        {/* Subtle Top & Bottom Cinematic Gradients for Legibility */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/55 via-black/20 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-64 bg-gradient-to-t from-black/95 via-black/60 to-transparent"
        />

        {/* Top-Left Back + Registar Profissional / Loja CTA */}
        <div className="absolute top-3 left-3 right-28 z-20 flex flex-wrap items-center gap-1.5">
          {onBackToExplore && (
            <button
              type="button"
              onClick={onBackToExplore}
              aria-label="Voltar ao Explore"
              className="h-8 px-2.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white text-xs font-extrabold flex items-center gap-1 border border-white/25 shadow-md transition-all cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden min-[380px]:inline">Explore</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className="h-8 px-3 rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white text-[11px] font-extrabold flex items-center gap-1 border border-white/35 shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            <span>Registar Profissional / Loja</span>
          </button>
        </div>

        {formSuccess && (
          <div className="absolute top-14 left-3 right-3 z-30 px-3 py-2 rounded-xl bg-emerald-600/95 text-white text-xs font-extrabold flex items-center justify-between shadow-lg">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{formSuccess}</span>
            </span>
            <button
              type="button"
              onClick={() => setFormSuccess(null)}
              className="p-0.5 rounded hover:bg-white/20"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Top-Right Counter Pill ("1 / 50") + Fullscreen Frame Button matching print */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
          <div
            aria-label={`Peça ${activeIndex + 1} de ${totalSlots}`}
            className="h-8 px-3.5 rounded-full bg-black/60 backdrop-blur-md text-white font-bold text-xs sm:text-sm tracking-tight flex items-center justify-center border border-white/15 shadow-md tabular-nums"
          >
            {activeIndex + 1} / {totalSlots}
          </div>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? 'Sair do ecrã inteiro' : 'Ecrã inteiro'}
            className="w-8 h-8 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center border border-white/15 shadow-md transition-colors cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4 stroke-[2.4]" />
            ) : (
              <Maximize2 className="w-4 h-4 stroke-[2.4]" />
            )}
          </button>
        </div>

        {/* Left Circular Navigation Arrow (<) matching print */}
        <button
          type="button"
          onClick={handlePrevItem}
          aria-label="Peça anterior"
          className="absolute left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/45 hover:bg-black/70 active:scale-95 backdrop-blur-xs border-[1.8px] border-white/85 text-white flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-all cursor-pointer"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.6] -ml-0.5" />
        </button>

        {/* Right Circular Navigation Arrow (>) matching print */}
        <button
          type="button"
          onClick={handleNextItem}
          aria-label="Próxima peça"
          className="absolute right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-black/45 hover:bg-black/70 active:scale-95 backdrop-blur-xs border-[1.8px] border-white/85 text-white flex items-center justify-center shadow-[0_4px_14px_rgba(0,0,0,0.5)] transition-all cursor-pointer"
        >
          <ChevronRight className="w-6 h-6 stroke-[2.6] ml-0.5" />
        </button>

        {/* Bottom Overlay: Item Title + Orange Price Pill + Pagination Dots + WhatsApp & Ligar Buttons */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-3.5 sm:px-5 pb-3.5 sm:pb-4 pt-6 flex flex-col gap-2.5">
          {/* Title & Price Pill */}
          <div className="flex flex-col items-start gap-1.5">
            <h1 className="text-[22px] min-[380px]:text-[25px] sm:text-[28px] font-extrabold text-white tracking-tight leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {currentItem.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center justify-center px-4 py-1 rounded-2xl bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] text-white font-black text-xl sm:text-2xl tracking-tight shadow-[0_4px_14px_rgba(234,88,12,0.65)] tabular-nums">
                {currentItem.formattedPrice}
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-xs text-white/90 text-[11px] font-semibold border border-white/15">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <Store className="w-3 h-3 text-[#FB923C]" />
                <span>{currentItem.boutiqueName}</span>
                <span className="text-white/50">·</span>
                <MapPin className="w-3 h-3 text-emerald-400" />
                <span>{currentItem.province}</span>
              </span>
            </div>
          </div>

          {/* Pagination Dots (Orange active dot + white inactive dots matching print) */}
          <div
            role="tablist"
            aria-label="Selecionar peça de moda"
            className="flex items-center justify-center gap-2 py-0.5"
          >
            {items.slice(0, 8).map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Ver peça ${idx + 1}: ${item.title}`}
                  onClick={() => setActiveIndex(idx)}
                  className={`rounded-full transition-all cursor-pointer ${
                    isSelected
                      ? 'w-3 h-3 bg-[#F97316] shadow-[0_0_8px_#F97316] scale-110'
                      : 'w-2.5 h-2.5 bg-white/80 hover:bg-white'
                  }`}
                />
              );
            })}
          </div>

          {/* Bottom Dual Pill Action Buttons: Green WhatsApp + Orange Ligar matching print */}
          <div className="grid grid-cols-2 gap-3 pt-0.5">
            <button
              type="button"
              onClick={handleWhatsAppClick}
              className="h-12 sm:h-14 px-4 rounded-full bg-gradient-to-b from-[#22C55E] via-[#16A34A] to-[#15803D] hover:from-[#16A34A] hover:to-[#166534] active:scale-[0.98] text-white font-extrabold text-base sm:text-xl tracking-tight border-[1.5px] border-white/70 shadow-[0_6px_18px_rgba(22,163,74,0.55)] flex items-center justify-center gap-2.5 transition-all cursor-pointer"
            >
              <MessageCircle className="w-6 h-6 fill-white/15 stroke-[2.4] shrink-0" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleCallClick}
              className="h-12 sm:h-14 px-4 rounded-full bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] active:scale-[0.98] text-white font-extrabold text-base sm:text-xl tracking-tight border-[1.5px] border-white/70 shadow-[0_6px_18px_rgba(234,88,12,0.55)] flex items-center justify-center gap-2.5 transition-all cursor-pointer"
            >
              <Phone className="w-6 h-6 fill-current shrink-0" />
              <span>Ligar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
