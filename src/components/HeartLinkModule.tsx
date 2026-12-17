import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ArrowLeft,
  Send,
  X,
  Plus,
  Eye,
  ShieldCheck,
  Search,
  MapPin,
  Users,
  Check,
  Video,
  VideoOff,
  Mic,
  MicOff,
  PhoneOff,
  Clock,
  Coins,
  Heart,
  MessageCircle,
  Bell,
  Briefcase,
  Zap,
  Gem,
  Image as ImageIcon,
  Film,
  Play,
  Upload,
  Camera,
  RefreshCw,
  Maximize2,
  Minimize2,
  ChevronUp,
  ChevronDown,
  Gift,
  Handshake,
  MoreHorizontal,
  MoreVertical,
  Pencil,
  MonitorUp,
  ArrowRight,
  Lock,
  BadgeCheck,
  Copy,
  Trash2,
  Share2,
  Forward,
  Reply,
  CheckCheck,
  CheckSquare,
  Square,
  RotateCcw,
  Link2,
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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
  buildInteractiveRoomInviteUrl,
  generateInteractiveRoomId,
} from '../types/interactiveRoom';
import { createOrPersistInteractiveRoomInDb } from '../services/interactiveRoomService';
import {
  buildSafetyShareUrl,
  compressImageDataUrl,
  generateOtpCode,
  generateSafetyCode,
  validateMozambiqueBiNumber,
  validateMozambiquePhone,
  verifyIdentityPhoto,
} from '../utils/moduleSecurityVerification';
import { StandardModuleSearchBar } from './StandardModuleSearchBar';
import { useStandardModuleSearch } from '../hooks/useStandardModuleSearch';

type HeartLinkIntention = 'amizade' | 'namoro' | 'matrimonio';
type HeartLinkObjective = 'all' | HeartLinkIntention;
type BondCategory = 'all' | 'amizade' | 'namoro' | 'casamento';
type PayMethod = 'mpesa' | 'emola';

const ALL_HEARTLINK_INTENTIONS: HeartLinkIntention[] = ['amizade', 'namoro', 'matrimonio'];

// Regra Oficial de Preço Único e Créditos HeartLink:
// - Inscrição Mensal VIP Única: 100 MT = 100 Créditos (Duração: 30 Dias)
// - Sala de Namoro (Meeting): 0.5 Créditos por minuto (1 hora / 60 min = 30 Créditos)
const MONTHLY_SUBSCRIPTION_PRICE_MT = 100;
const MONTHLY_SUBSCRIPTION_CREDITS = 100;
const MONTHLY_SUBSCRIPTION_DAYS = 30;
const DATING_ROOM_CREDITS_PER_MINUTE = 0.5;

interface HeartLinkProfile {
  id: string;
  name: string;
  age: number;
  gender: 'feminino' | 'masculino';
  city: string;
  province: string;
  memberSince: string;
  intentions: ('amizade' | 'namoro' | 'matrimonio')[];
  verified: boolean;
  isVipHighlight?: boolean;
  isOnline: boolean;
  profession: string;
  bio: string;
  availability: string;
  photo: string;
}

interface ConfirmedBond {
  id: string;
  category: 'amizade' | 'namoro' | 'casamento';
  type: string;
  user1: string;
  user2: string;
  city: string;
  date: string;
}

interface GalleryMediaItem {
  id: string;
  type: 'photo' | 'video';
  category: 'foto' | 'item' | 'video';
  title: string;
  url: string;
  isLocalObjectUrl?: boolean;
}

interface ChatMessage {
  id: string;
  sender: 'other' | 'me';
  senderName?: string;
  text: string;
  time?: string;
  media?: GalleryMediaItem;
  replyTo?: {
    id: string;
    senderName: string;
    text: string;
  };
  reaction?: string;
  forwarded?: boolean;
  edited?: boolean;
}

const DELETED_MESSAGE_RECOVERY_DAYS = 30;
const DELETED_MESSAGE_RECOVERY_MS = DELETED_MESSAGE_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

interface DeletedChatMessageRecord {
  message: ChatMessage;
  deletedAt: number;
}

const isDeletedMessageRecoverable = (
  record: DeletedChatMessageRecord,
  nowMs: number = Date.now()
): boolean => nowMs - record.deletedAt <= DELETED_MESSAGE_RECOVERY_MS;

const getRemainingRecoveryDays = (deletedAt: number, nowMs: number = Date.now()): number => {
  const remainingMs = DELETED_MESSAGE_RECOVERY_MS - (nowMs - deletedAt);
  if (remainingMs <= 0) return 0;
  return Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
};

const WHATSAPP_QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

const DEFAULT_GALLERY_MEDIA_ITEMS: GalleryMediaItem[] = [
  {
    id: 'gal-vid-1',
    type: 'video',
    category: 'video',
    title: 'Pôr do Sol na Praia',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
  },
  {
    id: 'gal-vid-2',
    type: 'video',
    category: 'video',
    title: 'Passeio Costeiro',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
  },
  {
    id: 'gal-vid-3',
    type: 'video',
    category: 'video',
    title: 'Momentos & Viagem',
    url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
  },
  {
    id: 'gal-photo-1',
    type: 'photo',
    category: 'foto',
    title: 'Baía de Maputo',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'gal-photo-2',
    type: 'photo',
    category: 'item',
    title: 'Café & Encontro',
    url: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'gal-photo-3',
    type: 'photo',
    category: 'item',
    title: 'Jantar Especial',
    url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
  },
];

interface ContactNotification {
  id: string;
  profileId: string;
  senderName: string;
  senderCity: string;
  senderPhoto: string;
  previewText: string;
  time: string;
  read: boolean;
}

type ChatContext =
  | { type: 'direct'; profile: HeartLinkProfile }
  | { type: 'p2p'; roomName: string };

interface HeartLinkModuleProps {
  onBackToExplore?: () => void;
  currentUserName?: string;
  currentUserProvince?: string;
  ownReferralCode?: string;
  currentUserMfCode?: string;
}

const INITIAL_PROFILES: HeartLinkProfile[] = [
  {
    id: 'hl-1',
    name: 'Ana Sofia',
    age: 26,
    gender: 'feminino',
    city: 'Maputo',
    province: 'Maputo Cidade',
    memberSince: 'Membro há 6m',
    intentions: ['amizade', 'namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    isOnline: true,
    profession: 'Arquitecta',
    bio: 'Arquitecta em Maputo. Procuro conexões genuínas, respeito e boas conversas.',
    availability: '08:00 - 20:00',
    photo:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-2',
    name: 'Carlos Macamo',
    age: 31,
    gender: 'masculino',
    city: 'Maputo',
    province: 'Maputo Cidade',
    memberSince: 'Membro há 1a',
    intentions: ['amizade', 'namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: false,
    isOnline: false,
    profession: 'Engenheiro Civil',
    bio: 'Engenheiro civil. Valorizo família, viagens e conversas produtivas.',
    availability: 'Disponível 24h',
    photo:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-3',
    name: 'Teresa Cossa',
    age: 28,
    gender: 'feminino',
    city: 'Vilankulo',
    province: 'Inhambane',
    memberSince: 'Membro há 8m',
    intentions: ['amizade', 'namoro'],
    verified: true,
    isVipHighlight: true,
    isOnline: true,
    profession: 'Gestora Hoteleira',
    bio: 'Adoro viagens, gastronomia costeira e conhecer novas amizades pelo país.',
    availability: '09:00 - 19:00',
    photo:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-4',
    name: 'Paulo Manhique',
    age: 34,
    gender: 'masculino',
    city: 'Beira',
    province: 'Sofala',
    memberSince: 'Membro há 2a',
    intentions: ['namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: false,
    isOnline: false,
    profession: 'Empresário Logístico',
    bio: 'Focado no trabalho e pronto para construir uma relação sólida baseada em confiança.',
    availability: 'Seg-Sáb: 12:00 - 21:00',
    photo:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-5',
    name: 'Neusa Chissano',
    age: 25,
    gender: 'feminino',
    city: 'Maxixe',
    province: 'Inhambane',
    memberSince: 'Membro há 4m',
    intentions: ['amizade', 'namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    isOnline: true,
    profession: 'Contabilista',
    bio: 'Aprecio sinceridade, passeios na baía de Inhambane e pessoas com objectivos claros.',
    availability: '17:30 - 22:00',
    photo:
      'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-6',
    name: 'Dércio Sitoe',
    age: 29,
    gender: 'masculino',
    city: 'Tofo',
    province: 'Inhambane',
    memberSince: 'Membro há 9m',
    intentions: ['amizade', 'namoro'],
    verified: true,
    isVipHighlight: false,
    isOnline: false,
    profession: 'Médico Clínico',
    bio: 'Apaixonado por medicina, música moçambicana e amizades verdadeiras que duram para a vida.',
    availability: '18:00 - 22:00',
    photo:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-7',
    name: 'Márcia Langa',
    age: 27,
    gender: 'feminino',
    city: 'Xai-Xai',
    province: 'Gaza',
    memberSince: 'Membro há 5m',
    intentions: ['namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    isOnline: true,
    profession: 'Docente Universitária',
    bio: 'Procuro um parceiro de vida com valores familiares fortes, diálogo aberto e cumplicidade.',
    availability: '14:00 - 21:00',
    photo:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-8',
    name: 'Hélder Mondlane',
    age: 33,
    gender: 'masculino',
    city: 'Matola',
    province: 'Maputo Província',
    memberSince: 'Membro há 1a',
    intentions: ['amizade', 'namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    isOnline: true,
    profession: 'Consultor Financeiro',
    bio: 'Empreendedor na Matola. Gosto de viajar, desporto e partilhar bons momentos a dois.',
    availability: 'Disponível 24h',
    photo:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
  },
];

const INITIAL_CONTACT_NOTIFICATIONS: ContactNotification[] = [
  {
    id: 'notif-1',
    profileId: 'hl-1',
    senderName: 'Ana Sofia',
    senderCity: 'Maputo',
    senderPhoto:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80',
    previewText: 'Olá! Vi o teu perfil e gostava de conversar contigo.',
    time: 'Agora',
    read: false,
  },
  {
    id: 'notif-2',
    profileId: 'hl-3',
    senderName: 'Teresa Cossa',
    senderCity: 'Vilankulo',
    senderPhoto:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=600&q=80',
    previewText: 'Iniciou uma conversa consigo no chat.',
    time: 'Há 3 min',
    read: false,
  },
];

const INITIAL_BONDS: ConfirmedBond[] = [
  {
    id: 'bond-1',
    category: 'casamento',
    type: 'Casamento Confirmado 💍',
    user1: 'Teresa Cossa',
    user2: 'Paulo Manhique',
    city: 'Inhambane',
    date: '04/09/2026',
  },
  {
    id: 'bond-2',
    category: 'amizade',
    type: 'Amizade Confirmada 🤝',
    user1: 'Ana Sofia',
    user2: 'Carlos Macamo',
    city: 'Maputo',
    date: '12/08/2026',
  },
  {
    id: 'bond-3',
    category: 'amizade',
    type: 'Amizade Confirmada 🤝',
    user1: 'Neusa Chissano',
    user2: 'Dércio Sitoe',
    city: 'Inhambane',
    date: '18/09/2026',
  },
  {
    id: 'bond-4',
    category: 'amizade',
    type: 'Amizade Confirmada 🤝',
    user1: 'Márcia Langa',
    user2: 'Hélder Mondlane',
    city: 'Matola',
    date: '02/10/2026',
  },
  {
    id: 'bond-5',
    category: 'namoro',
    type: 'Namoro Confirmado 💞',
    user1: 'Neusa Chissano',
    user2: 'Hélder Mondlane',
    city: 'Matola',
    date: '19/10/2026',
  },
];

const MOZAMBIQUE_PROVINCES = [
  'Maputo Cidade',
  'Maputo Província',
  'Inhambane',
  'Gaza',
  'Sofala',
  'Manica',
  'Tete',
  'Zambézia',
  'Nampula',
  'Cabo Delgado',
  'Niassa',
];

export const HeartLinkModule: React.FC<HeartLinkModuleProps> = ({
  onBackToExplore,
  currentUserName,
  currentUserProvince,
  ownReferralCode,
  currentUserMfCode = '',
}) => {
  const [profiles, setProfiles] = useState<HeartLinkProfile[]>(INITIAL_PROFILES);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [objectiveFilter, setObjectiveFilter] = useState<HeartLinkObjective>('all');
  const [visitsCount, setVisitsCount] = useState<number>(2);

  // StandardModuleSearchBar integration for MF code + geographic search
  const standardSearch = useStandardModuleSearch({
    items: profiles.map(p => ({
      ...p,
      publicationStatus: 'published',
      province: p.province,
      district: '',
      neighborhood: p.city,
      streetOrReference: '',
      locality: p.city,
    })),
    itemType: 'heartlink',
    currentUserMfCode,
    onOpenDetail: (profile) => {
      // Profile detail is shown inline in the list
    },
  });

  // Sync standard search filters with local filters
  useEffect(() => {
    const nextProvince = standardSearch.filters.province || 'all';
    const nextNeighborhood = standardSearch.filters.neighborhood || '';
    setProvinceFilter((prev) => (prev === nextProvince ? prev : nextProvince));
    setSearchQuery((prev) => (prev === nextNeighborhood ? prev : nextNeighborhood));
  }, [standardSearch.filters.province, standardSearch.filters.neighborhood]);

  // Favorites & Floating Hearts Widget State
  const [likedIds, setLikedIds] = useState<string[]>(['hl-1']);
  const [heartsFloatingOn, setHeartsFloatingOn] = useState(true);
  const [expandedQyfProfileIds, setExpandedQyfProfileIds] = useState<string[]>([]);
  const [chatQyfOpen, setChatQyfOpen] = useState(false);
  const [datingRoomQyfOpen, setDatingRoomQyfOpen] = useState(false);

  const toggleCardQyf = (profileId: string) => {
    setExpandedQyfProfileIds((prev) =>
      prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId]
    );
  };

  const formatIntentionLabel = (intent: HeartLinkIntention): string => {
    if (intent === 'amizade') return '🤝 Amizade';
    if (intent === 'namoro') return '💞 Namoro';
    return '💍 Matrimônio';
  };

  const formatIntentionName = (intent: HeartLinkIntention): string => {
    if (intent === 'amizade') return 'Amizade';
    if (intent === 'namoro') return 'Namoro';
    return 'Matrimônio';
  };

  const formatProfileInterestsSummary = (intentions: HeartLinkIntention[]): string => {
    const ordered = ALL_HEARTLINK_INTENTIONS.filter((i) => intentions.includes(i));
    const list = (ordered.length > 0 ? ordered : ALL_HEARTLINK_INTENTIONS).map(formatIntentionName);
    return list.join(' · ');
  };

  // Confirmed Connections Counter & Modal State
  const [confirmedBonds, setConfirmedBonds] = useState<ConfirmedBond[]>(INITIAL_BONDS);
  const [showBondsModal, setShowBondsModal] = useState(false);
  const [activeBondCategory, setActiveBondCategory] = useState<BondCategory>('all');
  const [newBondPartner, setNewBondPartner] = useState('Ana Sofia');
  const [newBondCategory, setNewBondCategory] = useState<'amizade' | 'namoro' | 'casamento'>(
    'amizade'
  );
  const [newBondCity, setNewBondCity] = useState('Maputo');

  // Create Profile Modal State (Verificação Anti-Catfishing & +18 Privada)
  const [showCreateProfileModal, setShowCreateProfileModal] = useState(false);
  const [newProfName, setNewProfName] = useState(currentUserName || '');
  const [newProfAge, setNewProfAge] = useState('27');
  const [newProfGender, setNewProfGender] = useState<'feminino' | 'masculino'>('feminino');
  const [newProfCity, setNewProfCity] = useState('Maputo');
  const [newProfProvince, setNewProfProvince] = useState('Maputo Cidade');
  const [newProfProfession, setNewProfProfession] = useState('');
  const [newProfBio, setNewProfBio] = useState('');
  const [newProfIntentions, setNewProfIntentions] = useState<HeartLinkIntention[]>([
    'amizade',
    'namoro',
    'matrimonio',
  ]);
  const [newProfSelfieUrl, setNewProfSelfieUrl] = useState('');
  const [newProfSelfieVerified, setNewProfSelfieVerified] = useState(false);
  const [newProfSelfieStatus, setNewProfSelfieStatus] = useState<string | null>(null);
  const [newProfPhotoSourceLabel, setNewProfPhotoSourceLabel] = useState<string | null>(null);
  const [showProfileCameraCapture, setShowProfileCameraCapture] = useState(false);
  const [profileCameraError, setProfileCameraError] = useState<string | null>(null);
  const [profileCamPhase, setProfileCamPhase] = useState<'live' | 'countdown' | 'preview'>('live');
  const [profileCountdown, setProfileCountdown] = useState<number | null>(null);
  const [profileDraftPhotoUrl, setProfileDraftPhotoUrl] = useState<string | null>(null);
  const [profileCamFacing, setProfileCamFacing] = useState<'user' | 'environment'>('user');
  const profileCameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const profileCameraStreamRef = useRef<MediaStream | null>(null);
  const profileCountdownTimerRef = useRef<number | null>(null);
  const profileCameraFileInputRef = useRef<HTMLInputElement | null>(null);
  const profileGalleryFileInputRef = useRef<HTMLInputElement | null>(null);
  const [newProfPrivatePhone, setNewProfPrivatePhone] = useState('');
  const [newProfOtpExpected, setNewProfOtpExpected] = useState<string | null>(null);
  const [newProfOtpInput, setNewProfOtpInput] = useState('');
  const [newProfOtpHint, setNewProfOtpHint] = useState<string | null>(null);
  const [newProfPrivateBi, setNewProfPrivateBi] = useState('');
  const [newProfBiFileName, setNewProfBiFileName] = useState('');
  const [newProfSafetyAccepted, setNewProfSafetyAccepted] = useState(false);
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);
  const [publishedProfileBanner, setPublishedProfileBanner] = useState<string | null>(null);

  // =========================================================================
  // SISTEMA ÚNICO DE INSCRIÇÃO MENSAL: 100 MT = 100 CRÉDITOS (DURAÇÃO 30 DIAS)
  // =========================================================================
  const [hasMonthlySubscription, setHasMonthlySubscription] = useState<boolean>(true);
  const [creditsBalance, setCreditsBalance] = useState<number>(MONTHLY_SUBSCRIPTION_CREDITS);
  const [subscriptionDaysLeft, setSubscriptionDaysLeft] = useState<number>(
    MONTHLY_SUBSCRIPTION_DAYS
  );

  // Payment Modal State (Apenas 100 MT = 100 Créditos / 30 Dias)
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPayMethod, setSelectedPayMethod] = useState<PayMethod>('mpesa');
  const [payPhoneInput, setPayPhoneInput] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pendingActionAfterPay, setPendingActionAfterPay] = useState<
    | { type: 'chat'; profile: HeartLinkProfile }
    | { type: 'p2p'; roomName: string }
    | { type: 'dating_room'; profile: HeartLinkProfile }
    | null
  >(null);

  // Chat Modal & Notifications State (Efêmero — sem retenção persistente de histórico)
  const [activeChatContext, setActiveChatContext] = useState<ChatContext | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({});
  const [deletedChatHistories, setDeletedChatHistories] = useState<
    Record<string, DeletedChatMessageRecord[]>
  >({});
  const [deletedRoomMessagesByPartner, setDeletedRoomMessagesByPartner] = useState<
    Record<string, DeletedChatMessageRecord[]>
  >({});
  const [showChatDeletedRecovery, setShowChatDeletedRecovery] = useState<boolean>(false);
  const [showRoomDeletedRecovery, setShowRoomDeletedRecovery] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState('');
  const [chatShowGallery, setChatShowGallery] = useState<boolean>(false);
  const [activeMessageMenuId, setActiveMessageMenuId] = useState<string | null>(null);
  const [selectedChatMessageIds, setSelectedChatMessageIds] = useState<string[]>([]);
  const [chatMultiSelectMode, setChatMultiSelectMode] = useState<boolean>(false);
  const [chatActionFeedback, setChatActionFeedback] = useState<string | null>(null);
  const [activeRoomMessageMenuId, setActiveRoomMessageMenuId] = useState<string | null>(null);
  const [selectedRoomMessageIds, setSelectedRoomMessageIds] = useState<string[]>([]);
  const [roomMultiSelectMode, setRoomMultiSelectMode] = useState<boolean>(false);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [replyingToMessage, setReplyingToMessage] = useState<ChatMessage | null>(null);
  const [replyingToRoomMessage, setReplyingToRoomMessage] = useState<ChatMessage | null>(null);
  const [editingChatMessage, setEditingChatMessage] = useState<ChatMessage | null>(null);
  const [editingRoomMessage, setEditingRoomMessage] = useState<ChatMessage | null>(null);
  const [showChatDotsMenu, setShowChatDotsMenu] = useState<boolean>(false);
  const [showRoomDotsMenu, setShowRoomDotsMenu] = useState<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const roomInputRef = useRef<HTMLInputElement | null>(null);
  const chatGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const [contactNotifications, setContactNotifications] = useState<ContactNotification[]>(
    INITIAL_CONTACT_NOTIFICATIONS
  );
  const [showNotificationsModal, setShowNotificationsModal] = useState<boolean>(false);

  const unreadNotificationsCount = useMemo(
    () => contactNotifications.filter((n) => !n.read).length,
    [contactNotifications]
  );

  // =========================================================================
  // SALA DE NAMORO (MEETING AO VIVO) — 0.5 CRÉDITOS / MINUTO (1H = 30 CRÉD)
  // =========================================================================
  const [activeDatingRoomPartner, setActiveDatingRoomPartner] = useState<HeartLinkProfile | null>(
    null
  );
  const [datingRoomElapsedSeconds, setDatingRoomElapsedSeconds] = useState<number>(0);
  const [datingRoomCreditsUsed, setDatingRoomCreditsUsed] = useState<number>(0);
  const [datingRoomMicOn, setDatingRoomMicOn] = useState<boolean>(true);
  const [datingRoomCamOn, setDatingRoomCamOn] = useState<boolean>(true);
  const [localCameraReady, setLocalCameraReady] = useState<boolean>(false);
  const [localCameraStatus, setLocalCameraStatus] = useState<
    'initializing' | 'live' | 'no_signal' | 'off'
  >('initializing');
  const [cameraRetryCount, setCameraRetryCount] = useState<number>(0);
  const [cameraFacingMode, setCameraFacingMode] = useState<'user' | 'environment'>('user');
  const [stageFocus, setStageFocus] = useState<'partner' | 'local' | 'media'>('partner');
  const [localPipHidden, setLocalPipHidden] = useState<boolean>(false);
  const [localPipBox, setLocalPipBox] = useState<{
    x: number | null;
    y: number;
    w: number;
    h: number;
  }>({ x: null, y: 10, w: 96, h: 130 });
  const [partnerPipBox, setPartnerPipBox] = useState<{
    x: number | null;
    y: number;
    w: number;
    h: number;
  }>({ x: 10, y: 10, w: 96, h: 130 });
  const [activePipInteraction, setActivePipInteraction] = useState<'local' | 'partner' | null>(
    null
  );
  const [datingRoomShowCameraPanel, setDatingRoomShowCameraPanel] = useState<boolean>(false);
  const [roomCaptureMode, setRoomCaptureMode] = useState<'photo' | 'video' | null>(null);
  const [roomCapturePhase, setRoomCapturePhase] = useState<
    'idle' | 'countdown' | 'recording' | 'preview'
  >('idle');
  const [roomCountdown, setRoomCountdown] = useState<number | null>(null);
  const [roomRecordingSeconds, setRoomRecordingSeconds] = useState<number>(0);
  const [roomCaptureError, setRoomCaptureError] = useState<string | null>(null);
  const [roomDraftMedia, setRoomDraftMedia] = useState<{
    type: 'photo' | 'video';
    url: string;
    title: string;
    isObjectUrl?: boolean;
  } | null>(null);
  const roomCountdownTimerRef = useRef<number | null>(null);
  const roomRecordingTimerRef = useRef<number | null>(null);
  const roomMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const roomRecordedChunksRef = useRef<Blob[]>([]);
  const roomCaptureCancelledRef = useRef<boolean>(false);
  const [datingRoomShortcutsMenuOpen, setDatingRoomShortcutsMenuOpen] = useState<boolean>(true);
  const [datingRoomShowGifts, setDatingRoomShowGifts] = useState<boolean>(false);
  const [datingRoomShowMore, setDatingRoomShowMore] = useState<boolean>(false);
  const [datingRoomShowParticipants, setDatingRoomShowParticipants] = useState<boolean>(false);
  const [datingRoomShowInvite, setDatingRoomShowInvite] = useState<boolean>(false);
  const [datingRoomInviteId, setDatingRoomInviteId] = useState<string>(() =>
    generateInteractiveRoomId('heartlink')
  );
  const [datingRoomInviteCopied, setDatingRoomInviteCopied] = useState<boolean>(false);
  const [activeRoomGiftBanner, setActiveRoomGiftBanner] = useState<{
    emoji: string;
    label: string;
    sender: string;
  } | null>(null);
  const [myVoiceLevel, setMyVoiceLevel] = useState<number>(0);
  const [datingRoomShowChat, setDatingRoomShowChat] = useState<boolean>(false);
  const [datingRoomShowGallery, setDatingRoomShowGallery] = useState<boolean>(false);
  const [galleryFilterTab, setGalleryFilterTab] = useState<'all' | 'photo' | 'video'>('all');
  const [galleryItems, setGalleryItems] = useState<GalleryMediaItem[]>(DEFAULT_GALLERY_MEDIA_ITEMS);
  const [sharedRoomMedia, setSharedRoomMedia] = useState<GalleryMediaItem | null>(null);

  const activeStageFocus: 'partner' | 'local' | 'media' =
    stageFocus === 'media' && !sharedRoomMedia ? 'partner' : stageFocus;
  const cameraOnMainStage = activeStageFocus === 'local';
  const [unreadDatingChatCount, setUnreadDatingChatCount] = useState<number>(0);
  const [showMobileReactionsMenu, setShowMobileReactionsMenu] = useState<boolean>(false);
  const [datingRoomMessages, setDatingRoomMessages] = useState<ChatMessage[]>([]);
  const [datingRoomInput, setDatingRoomInput] = useState<string>('');
  const [datingRoomReaction, setDatingRoomReaction] = useState<string>('💞');
  const [datingRoomMatchConfirmed, setDatingRoomMatchConfirmed] = useState<boolean>(false);
  const [datingRoomConfirmedType, setDatingRoomConfirmedType] = useState<
    'amizade' | 'namoro' | 'casamento' | null
  >(null);
  const [showConfirmOptionsMenu, setShowConfirmOptionsMenu] = useState<boolean>(false);
  const [datingRoomPausedForCredits, setDatingRoomPausedForCredits] = useState<boolean>(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const videoStageContainerRef = useRef<HTMLDivElement | null>(null);
  const pipGestureRef = useRef<{
    card: 'local' | 'partner';
    mode: 'drag' | 'resize';
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
    stageW: number;
    stageH: number;
    moved: boolean;
  } | null>(null);
  const datingChatEndRef = useRef<HTMLDivElement | null>(null);
  const roomGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const roomCameraCaptureInputRef = useRef<HTMLInputElement | null>(null);
  const roomCameraVideoInputRef = useRef<HTMLInputElement | null>(null);
  const sharedVideoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const ephemeralRoomChannelRef = useRef<BroadcastChannel | null>(null);
  const isSyncingVideoPlaybackRef = useRef<boolean>(false);
  const localObjectUrlsRef = useRef<string[]>([]);
  const profilesExploreRef = useRef<HTMLDivElement | null>(null);

  const hasValidCredits =
    hasMonthlySubscription &&
    creditsBalance >= DATING_ROOM_CREDITS_PER_MINUTE &&
    subscriptionDaysLeft > 0;

  // Dynamic Confirmed Counts matching reference design baseline (136 Amizades, 56 Namoros, 18 Casamentos)
  const bondCounts = useMemo(() => {
    const extraAmizades = Math.max(
      0,
      confirmedBonds.filter((b) => b.category === 'amizade').length - 2
    );
    const extraNamoros = Math.max(
      0,
      confirmedBonds.filter((b) => b.category === 'namoro').length - 1
    );
    const extraCasamentos = Math.max(
      0,
      confirmedBonds.filter((b) => b.category === 'casamento').length - 1
    );
    return {
      amizades: 136 + extraAmizades,
      namoros: 56 + extraNamoros,
      casamentos: 18 + extraCasamentos,
    };
  }, [confirmedBonds]);

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      if (provinceFilter !== 'all' && p.province !== provinceFilter) return false;
      if (genderFilter !== 'all' && p.gender !== genderFilter) return false;
      if (objectiveFilter !== 'all' && !p.intentions.includes(objectiveFilter)) return false;
      if (q) {
        const haystack = `${p.name} ${p.city} ${p.province} ${p.profession} ${p.bio}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [profiles, provinceFilter, genderFilter, objectiveFilter, searchQuery]);

  const filteredBonds = useMemo(() => {
    if (activeBondCategory === 'all') return confirmedBonds;
    return confirmedBonds.filter((b) => b.category === activeBondCategory);
  }, [confirmedBonds, activeBondCategory]);

  const toggleLike = (profileId: string) => {
    setLikedIds((prev) =>
      prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId]
    );
  };

  const getChatKey = (ctx: ChatContext): string =>
    ctx.type === 'direct' ? `direct_${ctx.profile.id}` : `p2p_${ctx.roomName}`;

  const currentChatMessages = useMemo(() => {
    if (!activeChatContext) return [];
    const key = getChatKey(activeChatContext);
    return chatHistories[key] || [];
  }, [activeChatContext, chatHistories]);

  const currentRecoverableChatMessages = useMemo(() => {
    if (!activeChatContext) return [];
    const key = getChatKey(activeChatContext);
    const nowMs = Date.now();
    return (deletedChatHistories[key] || []).filter((entry) =>
      isDeletedMessageRecoverable(entry, nowMs)
    );
  }, [activeChatContext, deletedChatHistories]);

  const currentRecoverableRoomMessages = useMemo(() => {
    if (!activeDatingRoomPartner) return [];
    const nowMs = Date.now();
    return (deletedRoomMessagesByPartner[activeDatingRoomPartner.id] || []).filter((entry) =>
      isDeletedMessageRecoverable(entry, nowMs)
    );
  }, [activeDatingRoomPartner, deletedRoomMessagesByPartner]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentChatMessages.length, activeChatContext]);

  const HEARTLINK_PROFILES_PAGE_SIZE = 24;
  const [lastHeartLinkProfileDoc, setLastHeartLinkProfileDoc] =
    useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreHeartLinkProfiles, setHasMoreHeartLinkProfiles] = useState(false);
  const [loadingMoreHeartLinkProfiles, setLoadingMoreHeartLinkProfiles] = useState(false);

  const mapHeartLinkProfileDocs = (docs: QueryDocumentSnapshot<DocumentData>[]) => {
    const remoteProfiles: HeartLinkProfile[] = [];
    docs.forEach((docSnap) => {
      const data = docSnap.data() as Partial<HeartLinkProfile>;
      if (data && data.name) {
        remoteProfiles.push({
          id: data.id || docSnap.id,
          name: String(data.name),
          age: Number(data.age) || 25,
          gender: data.gender === 'masculino' ? 'masculino' : 'feminino',
          city: String(data.city || 'Maputo'),
          province: String(data.province || 'Maputo Cidade'),
          memberSince: String(data.memberSince || 'Membro verificado'),
          intentions:
            Array.isArray(data.intentions) && data.intentions.length > 0
              ? (data.intentions as HeartLinkIntention[])
              : ['amizade', 'namoro', 'matrimonio'],
          verified: data.verified !== false,
          isVipHighlight: Boolean(data.isVipHighlight),
          isOnline: data.isOnline !== false,
          profession: String(data.profession || 'Profissional'),
          bio: String(data.bio || ''),
          availability: String(data.availability || 'Disponível'),
          photo: String(
            data.photo ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80'
          ),
        });
      }
    });
    return remoteProfiles;
  };

  const loadMoreHeartLinkProfiles = async () => {
    if (!lastHeartLinkProfileDoc || loadingMoreHeartLinkProfiles) return;
    setLoadingMoreHeartLinkProfiles(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'heartlink_profiles'),
          orderBy('createdAt', 'desc'),
          startAfter(lastHeartLinkProfileDoc),
          limit(HEARTLINK_PROFILES_PAGE_SIZE)
        )
      );
      const nextProfiles = mapHeartLinkProfileDocs(nextSnap.docs);
      if (nextProfiles.length > 0) {
        setProfiles((prev) => {
          const byId = new Map<string, HeartLinkProfile>();
          prev.forEach((p) => byId.set(p.id, p));
          nextProfiles.forEach((p) => byId.set(p.id, p));
          return Array.from(byId.values());
        });
      }
      setLastHeartLinkProfileDoc(
        nextSnap.docs.length > 0 ? nextSnap.docs[nextSnap.docs.length - 1] : null
      );
      setHasMoreHeartLinkProfiles(nextSnap.docs.length === HEARTLINK_PROFILES_PAGE_SIZE);
    } catch {
      // Non-blocking fallback
    } finally {
      setLoadingMoreHeartLinkProfiles(false);
    }
  };

  // =========================================================================
  // PERSISTÊNCIA PAGINADA (FIRESTORE) — PERFIS, CONEXÕES E NOTIFICAÇÕES
  // =========================================================================
  useEffect(() => {
    let active = true;
    const loadHeartLinkInitialData = async () => {
      try {
        const profilesSnap = await getDocs(
          query(
            collection(db, 'heartlink_profiles'),
            orderBy('createdAt', 'desc'),
            limit(HEARTLINK_PROFILES_PAGE_SIZE)
          )
        );
        if (!active) return;

        const remoteProfiles = mapHeartLinkProfileDocs(profilesSnap.docs);
        if (remoteProfiles.length > 0) {
          setProfiles((prev) => {
            const byId = new Map<string, HeartLinkProfile>();
            remoteProfiles.forEach((p) => byId.set(p.id, p));
            prev.forEach((p) => {
              if (!byId.has(p.id)) byId.set(p.id, p);
            });
            INITIAL_PROFILES.forEach((p) => {
              if (!byId.has(p.id)) byId.set(p.id, p);
            });
            return Array.from(byId.values());
          });
        }
        setLastHeartLinkProfileDoc(
          profilesSnap.docs.length > 0 ? profilesSnap.docs[profilesSnap.docs.length - 1] : null
        );
        setHasMoreHeartLinkProfiles(profilesSnap.docs.length === HEARTLINK_PROFILES_PAGE_SIZE);
      } catch {
        // Mantém perfis verificados caso leitura esteja restrita
      }

      const uid = auth.currentUser?.uid;
      if (!uid) return;

      try {
        const [bondsSnap, notifsSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'heartlink_bonds'),
              where('ownerId', '==', uid),
              limit(30)
            )
          ).catch(() => null),
          getDocs(
            query(
              collection(db, 'heartlink_notifications'),
              where('ownerId', '==', uid),
              limit(30)
            )
          ).catch(() => null),
        ]);
        if (!active) return;

        if (bondsSnap && !bondsSnap.empty) {
          const remoteBonds: ConfirmedBond[] = [];
          bondsSnap.forEach((docSnap) => {
            const data = docSnap.data() as Partial<ConfirmedBond>;
            if (data && data.user1 && data.user2) {
              remoteBonds.push({
                id: data.id || docSnap.id,
                category:
                  data.category === 'casamento' || data.category === 'namoro'
                    ? data.category
                    : 'amizade',
                type: String(data.type || 'Amizade Confirmada 🤝'),
                user1: String(data.user1),
                user2: String(data.user2),
                city: String(data.city || 'Maputo'),
                date: String(data.date || new Date().toLocaleDateString('pt-MZ')),
              });
            }
          });
          if (remoteBonds.length > 0) {
            setConfirmedBonds((prev) => {
              const byId = new Map<string, ConfirmedBond>();
              remoteBonds.forEach((b) => byId.set(b.id, b));
              prev.forEach((b) => {
                if (!byId.has(b.id)) byId.set(b.id, b);
              });
              INITIAL_BONDS.forEach((b) => {
                if (!byId.has(b.id)) byId.set(b.id, b);
              });
              return Array.from(byId.values());
            });
          }
        }

        if (notifsSnap && !notifsSnap.empty) {
          const remoteNotifs: ContactNotification[] = [];
          notifsSnap.forEach((docSnap) => {
            const data = docSnap.data() as Partial<ContactNotification>;
            if (data && data.profileId && data.senderName) {
              remoteNotifs.push({
                id: data.id || docSnap.id,
                profileId: String(data.profileId),
                senderName: String(data.senderName),
                senderCity: String(data.senderCity || 'Maputo'),
                senderPhoto: String(data.senderPhoto || ''),
                previewText: String(data.previewText || 'Nova mensagem no chat.'),
                time: String(data.time || 'Agora'),
                read: Boolean(data.read),
              });
            }
          });
          if (remoteNotifs.length > 0) {
            setContactNotifications((prev) => {
              const byId = new Map<string, ContactNotification>();
              remoteNotifs.forEach((n) => byId.set(n.id, n));
              prev.forEach((n) => {
                if (!byId.has(n.id)) byId.set(n.id, n);
              });
              return Array.from(byId.values());
            });
          }
        }
      } catch {
        // Non-blocking fallback
      }
    };

    void loadHeartLinkInitialData();
    return () => {
      active = false;
    };
  }, []);

  // Canal Efêmero em Tempo Real para a Sala de Vídeo e Conversas (Sem retenção de histórico na base de dados)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel('heartlink_ephemeral_room');
    ephemeralRoomChannelRef.current = channel;

    channel.onmessage = (event) => {
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;

      if (payload.type === 'room_media_share') {
        const nextMedia = payload.media || null;
        setSharedRoomMedia(nextMedia);
        if (nextMedia) setStageFocus('media');
      } else if (payload.type === 'room_media_close') {
        setSharedRoomMedia(null);
        setStageFocus((prev) => (prev === 'media' ? 'partner' : prev));
      } else if (payload.type === 'room_video_sync' && sharedVideoPlayerRef.current) {
        const videoEl = sharedVideoPlayerRef.current;
        isSyncingVideoPlaybackRef.current = true;
        if (
          typeof payload.currentTime === 'number' &&
          Math.abs(videoEl.currentTime - payload.currentTime) > 0.8
        ) {
          videoEl.currentTime = payload.currentTime;
        }
        if (payload.action === 'play') {
          videoEl.play().catch(() => {});
        } else if (payload.action === 'pause') {
          videoEl.pause();
        }
        isSyncingVideoPlaybackRef.current = false;
      } else if (payload.type === 'room_ephemeral_msg' && payload.message) {
        setDatingRoomMessages((prev) => [
          ...prev,
          { ...payload.message, sender: 'other' as const },
        ]);
        if (!datingRoomShowChat) {
          setUnreadDatingChatCount((c) => c + 1);
        }
      } else if (payload.type === 'room_gift_event' && payload.gift) {
        setActiveRoomGiftBanner(payload.gift);
      } else if (payload.type === 'chat_ephemeral_msg' && payload.key && payload.message) {
        setChatHistories((prev) => ({
          ...prev,
          [payload.key]: [
            ...(prev[payload.key] || []),
            { ...payload.message, sender: 'other' as const },
          ],
        }));
      } else if (
        payload.type === 'chat_ephemeral_delete' &&
        payload.key &&
        Array.isArray(payload.messageIds)
      ) {
        const idsToRemove = new Set<string>(payload.messageIds);
        setChatHistories((prev) => ({
          ...prev,
          [payload.key]: (prev[payload.key] || []).filter((m) => !idsToRemove.has(m.id)),
        }));
      } else if (
        payload.type === 'room_ephemeral_delete' &&
        Array.isArray(payload.messageIds)
      ) {
        const idsToRemove = new Set<string>(payload.messageIds);
        setDatingRoomMessages((prev) => prev.filter((m) => !idsToRemove.has(m.id)));
      }
    };

    return () => {
      channel.close();
      ephemeralRoomChannelRef.current = null;
    };
  }, [datingRoomShowChat]);

  // Limpeza automática de ObjectURLs locais ao desmontar o componente
  useEffect(() => {
    return () => {
      localObjectUrlsRef.current.forEach((url) => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
      });
      localObjectUrlsRef.current = [];
      if (profileCountdownTimerRef.current) {
        window.clearInterval(profileCountdownTimerRef.current);
        profileCountdownTimerRef.current = null;
      }
      if (roomCountdownTimerRef.current) {
        window.clearInterval(roomCountdownTimerRef.current);
        roomCountdownTimerRef.current = null;
      }
      if (roomRecordingTimerRef.current) {
        window.clearInterval(roomRecordingTimerRef.current);
        roomRecordingTimerRef.current = null;
      }
      if (roomMediaRecorderRef.current && roomMediaRecorderRef.current.state !== 'inactive') {
        roomCaptureCancelledRef.current = true;
        try {
          roomMediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (profileCameraStreamRef.current) {
        profileCameraStreamRef.current.getTracks().forEach((t) => t.stop());
        profileCameraStreamRef.current = null;
      }
    };
  }, []);

  // WebRTC Camera + Real Microphone Lifecycle for Sala de Namoro (Meeting)
  useEffect(() => {
    let mounted = true;
    const previousDeviceId = localStreamRef.current
      ?.getVideoTracks()?.[0]
      ?.getSettings?.()?.deviceId;

    const stopStream = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setLocalCameraReady(false);
    };

    if (!activeDatingRoomPartner) {
      stopStream();
      setLocalCameraStatus('off');
      return;
    }

    const acquireCameraStream = async (
      targetFacing: 'user' | 'environment',
      prevDevId?: string
    ): Promise<MediaStream> => {
      const md = navigator.mediaDevices;

      // 1. Exact facingMode guarantees Android/iOS switches physical lens (Frontal <-> Exterior/Traseira)
      try {
        return await md.getUserMedia({
          video: { facingMode: { exact: targetFacing } },
          audio: true,
        });
      } catch {
        // Retry exact facingMode without audio in case mic is busy/denied
        try {
          return await md.getUserMedia({
            video: { facingMode: { exact: targetFacing } },
            audio: false,
          });
        } catch {
          // 2. Enumerate devices to explicitly select rear/exterior or front lens by label / different deviceId
          try {
            const devices = await md.enumerateDevices();
            const videoInputs = devices.filter((d) => d.kind === 'videoinput');
            const matchedDevice =
              targetFacing === 'environment'
                ? videoInputs.find((d) =>
                    /back|rear|traseira|extern|environment|wide|camera2 0/i.test(d.label)
                  ) ||
                  videoInputs.find((d) => Boolean(prevDevId) && d.deviceId !== prevDevId) ||
                  (videoInputs.length > 1 ? videoInputs[videoInputs.length - 1] : undefined)
                : videoInputs.find((d) =>
                    /front|frontal|user|selfie|facetime|camera2 1/i.test(d.label)
                  ) ||
                  videoInputs.find((d) => Boolean(prevDevId) && d.deviceId !== prevDevId) ||
                  videoInputs[0];

            if (matchedDevice?.deviceId) {
              try {
                return await md.getUserMedia({
                  video: { deviceId: { exact: matchedDevice.deviceId } },
                  audio: true,
                });
              } catch {
                return await md.getUserMedia({
                  video: { deviceId: { exact: matchedDevice.deviceId } },
                  audio: false,
                });
              }
            }
          } catch {
            // Continue to ideal/generic fallbacks
          }

          // 3. Ideal facingMode fallback
          try {
            return await md.getUserMedia({
              video: { facingMode: { ideal: targetFacing } },
              audio: true,
            });
          } catch {
            try {
              return await md.getUserMedia({
                video: { facingMode: { ideal: targetFacing } },
                audio: false,
              });
            } catch {
              // 4. Generic video fallback (single-webcam desktops)
              try {
                return await md.getUserMedia({ video: true, audio: true });
              } catch {
                return await md.getUserMedia({ video: true, audio: false });
              }
            }
          }
        }
      }
    };

    if (datingRoomCamOn) {
      setLocalCameraStatus('initializing');
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        // Release previous hardware sensor before acquiring the opposite lens
        stopStream();
        acquireCameraStream(cameraFacingMode, previousDeviceId)
          .then(async (stream) => {
            if (!mounted) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            if (stream.getAudioTracks().length === 0) {
              try {
                const audioOnly = await navigator.mediaDevices.getUserMedia({
                  video: false,
                  audio: true,
                });
                if (!mounted) {
                  audioOnly.getTracks().forEach((t) => t.stop());
                  stream.getTracks().forEach((t) => t.stop());
                  return;
                }
                audioOnly.getAudioTracks().forEach((track) => stream.addTrack(track));
              } catch {
                // Continue with camera video even if mic isn't available
              }
            }

            stream.getAudioTracks().forEach((track) => {
              track.enabled = datingRoomMicOn;
            });
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
              localVideoRef.current.play().catch(() => {});
            }
            const hasActiveVideoTrack = stream
              .getVideoTracks()
              .some((t) => t.readyState === 'live' && t.enabled);
            setLocalCameraReady(hasActiveVideoTrack);
            setLocalCameraStatus(hasActiveVideoTrack ? 'live' : 'no_signal');
          })
          .catch(() => {
            if (!mounted) return;
            setLocalCameraReady(false);
            setLocalCameraStatus('no_signal');
            // Fallback para capturar áudio real mesmo sem webcam física
            navigator.mediaDevices
              .getUserMedia({ video: false, audio: true })
              .then((audioOnlyStream) => {
                if (!mounted) {
                  audioOnlyStream.getTracks().forEach((t) => t.stop());
                  return;
                }
                audioOnlyStream.getAudioTracks().forEach((track) => {
                  track.enabled = datingRoomMicOn;
                });
                localStreamRef.current = audioOnlyStream;
              })
              .catch(() => {
                // Sem microfone físico disponível
              });
          });
      } else {
        setLocalCameraReady(false);
        setLocalCameraStatus('no_signal');
      }
    } else {
      stopStream();
      setLocalCameraStatus('off');
    }

    return () => {
      mounted = false;
      stopStream();
    };
  }, [activeDatingRoomPartner, datingRoomCamOn, cameraRetryCount, cameraFacingMode]);

  // Mantém o stream da câmara sincronizado com o elemento de vídeo ao alternar entre Palco, PiP, câmara frontal/traseira e ocultar/reexibir
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current && datingRoomCamOn) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
  }, [
    activeStageFocus,
    sharedRoomMedia,
    datingRoomCamOn,
    localCameraStatus,
    localPipHidden,
    cameraFacingMode,
  ]);

  // Toggle audio tracks without restarting camera video stream
  useEffect(() => {
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = datingRoomMicOn;
      });
    }
    if (!datingRoomMicOn) {
      setMyVoiceLevel(0);
    }
  }, [datingRoomMicOn]);

  // Deteção de Voz Real (Web Audio API AnalyserNode)
  useEffect(() => {
    if (!activeDatingRoomPartner || !datingRoomMicOn) {
      setMyVoiceLevel(0);
      return;
    }

    let audioCtx: AudioContext | null = null;
    let analyser: AnalyserNode | null = null;
    let dataArray: Uint8Array<ArrayBuffer> | null = null;

    const stream = localStreamRef.current;
    const AudioContextClass =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;

    if (stream && stream.getAudioTracks().length > 0 && AudioContextClass) {
      try {
        audioCtx = new AudioContextClass();
        const source = audioCtx.createMediaStreamSource(stream);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        dataArray = new Uint8Array(analyser.frequencyBinCount);
      } catch {
        analyser = null;
      }
    }

    const meterInterval = window.setInterval(() => {
      if (analyser && dataArray) {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i += 1) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 110) * 100));
        setMyVoiceLevel(normalized);
      } else {
        setMyVoiceLevel(0);
      }
    }, 150);

    return () => {
      window.clearInterval(meterInterval);
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => {});
      }
    };
  }, [activeDatingRoomPartner, datingRoomMicOn, localCameraStatus]);

  useEffect(() => {
    datingChatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    if (datingRoomShowChat) {
      setUnreadDatingChatCount(0);
    }
  }, [datingRoomMessages.length, datingRoomShowChat]);

  // Temporizador e Tarifação da Sala de Namoro: 0.5 créditos / min
  useEffect(() => {
    if (!activeDatingRoomPartner || datingRoomPausedForCredits) return;

    const timer = window.setInterval(() => {
      setDatingRoomElapsedSeconds((prevSec) => {
        const nextSec = prevSec + 1;
        if (nextSec > 0 && nextSec % 60 === 0) {
          setCreditsBalance((prevBal) => {
            const nextBal = Number(
              Math.max(0, prevBal - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1)
            );
            if (nextBal < DATING_ROOM_CREDITS_PER_MINUTE) {
              setDatingRoomPausedForCredits(true);
            }
            return nextBal;
          });
          setDatingRoomCreditsUsed((prevUsed) =>
            Number((prevUsed + DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1))
          );
        }
        return nextSec;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeDatingRoomPartner, datingRoomPausedForCredits]);

  const formatDuration = (totalSeconds: number): string => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(secs).padStart(2, '0');
    if (hrs > 0) {
      return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
  };

  const clearEphemeralObjectUrls = () => {
    localObjectUrlsRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    });
    localObjectUrlsRef.current = [];
  };

  const clearRoomEphemeralSession = () => {
    setDatingRoomMessages([]);
    setDatingRoomInput('');
    setSharedRoomMedia(null);
    setDatingRoomShowGallery(false);
    setDatingRoomShowCameraPanel(false);
    setDatingRoomShowGifts(false);
    setDatingRoomShowMore(false);
    setDatingRoomShowParticipants(false);
    setActiveRoomGiftBanner(null);
    setStageFocus('partner');
    setLocalPipHidden(false);
    setLocalPipBox({ x: null, y: 10, w: 96, h: 130 });
    setPartnerPipBox({ x: 10, y: 10, w: 96, h: 130 });
    setActivePipInteraction(null);
    pipGestureRef.current = null;
    setDatingRoomShowChat(false);
    setShowRoomDeletedRecovery(false);
    setDatingRoomQyfOpen(false);
    setUnreadDatingChatCount(0);
    setShowMobileReactionsMenu(false);
    setShowConfirmOptionsMenu(false);
    setActiveRoomMessageMenuId(null);
    setSelectedRoomMessageIds([]);
    setRoomMultiSelectMode(false);
  };

  // =========================================================================
  // FÍSICA & LÓGICA DE ARRASTAR (DRAG) E REDIMENSIONAR (RESIZE) DO CARD PIP
  // =========================================================================
  const PIP_ASPECT_RATIO = 130 / 96;
  const PIP_MIN_WIDTH = 72;
  const PIP_EDGE_PADDING = 8;

  const clampPipDimensionsAndPosition = (
    box: { x: number | null; y: number; w: number; h: number },
    defaultAnchor: 'right' | 'left'
  ) => {
    const stageEl = videoStageContainerRef.current;
    const stageW = stageEl?.clientWidth || 360;
    const stageH = stageEl?.clientHeight || 480;
    const maxW = Math.max(PIP_MIN_WIDTH, Math.min(240, Math.floor(stageW * 0.62)));
    const w = Math.min(maxW, Math.max(PIP_MIN_WIDTH, Math.round(box.w)));
    const h = Math.round(w * PIP_ASPECT_RATIO);
    const resolvedX =
      box.x === null
        ? defaultAnchor === 'right'
          ? Math.max(PIP_EDGE_PADDING, stageW - w - 10)
          : 10
        : box.x;
    const maxX = Math.max(PIP_EDGE_PADDING, stageW - w - PIP_EDGE_PADDING);
    const maxY = Math.max(PIP_EDGE_PADDING, stageH - h - PIP_EDGE_PADDING);
    const x = Math.min(maxX, Math.max(PIP_EDGE_PADDING, Math.round(resolvedX)));
    const y = Math.min(maxY, Math.max(PIP_EDGE_PADDING, Math.round(box.y)));
    return { x, y, w, h, stageW, stageH };
  };

  useEffect(() => {
    if (!activeDatingRoomPartner || typeof window === 'undefined') return;
    const handleViewportResize = () => {
      setLocalPipBox((prev) => {
        if (prev.x === null) return prev;
        const clamped = clampPipDimensionsAndPosition(prev, 'right');
        return { x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h };
      });
      setPartnerPipBox((prev) => {
        const clamped = clampPipDimensionsAndPosition(prev, 'left');
        return { x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h };
      });
    };
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, [activeDatingRoomPartner]);

  const handlePipPointerDown = (
    card: 'local' | 'partner',
    mode: 'drag' | 'resize',
    e: React.PointerEvent<HTMLElement>
  ) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    const currentBox = card === 'local' ? localPipBox : partnerPipBox;
    const defaultAnchor = card === 'local' ? 'right' : 'left';
    const clamped = clampPipDimensionsAndPosition(currentBox, defaultAnchor);

    pipGestureRef.current = {
      card,
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: clamped.x,
      startY: clamped.y,
      startW: clamped.w,
      startH: clamped.h,
      stageW: clamped.stageW,
      stageH: clamped.stageH,
      moved: false,
    };
    setActivePipInteraction(card);

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if synthetic event
    }
  };

  const handlePipPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const g = pipGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    const dx = e.clientX - g.startClientX;
    const dy = e.clientY - g.startClientY;

    if (!g.moved && Math.hypot(dx, dy) > 8) {
      g.moved = true;
    }
    if (!g.moved) return;

    const stageEl = videoStageContainerRef.current;
    const stageW = stageEl?.clientWidth || g.stageW || 360;
    const stageH = stageEl?.clientHeight || g.stageH || 480;

    if (g.mode === 'drag') {
      const maxX = Math.max(PIP_EDGE_PADDING, stageW - g.startW - PIP_EDGE_PADDING);
      const maxY = Math.max(PIP_EDGE_PADDING, stageH - g.startH - PIP_EDGE_PADDING);
      const nextX = Math.round(Math.min(maxX, Math.max(PIP_EDGE_PADDING, g.startX + dx)));
      const nextY = Math.round(Math.min(maxY, Math.max(PIP_EDGE_PADDING, g.startY + dy)));

      if (g.card === 'local') {
        setLocalPipBox((prev) => ({ ...prev, x: nextX, y: nextY }));
      } else {
        setPartnerPipBox((prev) => ({ ...prev, x: nextX, y: nextY }));
      }
    } else {
      // Redimensionamento contínuo preservando proporção e limites do palco
      const deltaSize = Math.abs(dx) >= Math.abs(dy) ? dx : dy / PIP_ASPECT_RATIO;
      const maxAllowedWByStage = Math.min(
        240,
        Math.floor(stageW * 0.62),
        stageW - g.startX - PIP_EDGE_PADDING,
        Math.floor((stageH - g.startY - PIP_EDGE_PADDING) / PIP_ASPECT_RATIO)
      );
      const upperW = Math.max(PIP_MIN_WIDTH, maxAllowedWByStage);
      const nextW = Math.round(Math.min(upperW, Math.max(PIP_MIN_WIDTH, g.startW + deltaSize)));
      const nextH = Math.round(nextW * PIP_ASPECT_RATIO);

      if (g.card === 'local') {
        setLocalPipBox({ x: g.startX, y: g.startY, w: nextW, h: nextH });
      } else {
        setPartnerPipBox({ x: g.startX, y: g.startY, w: nextW, h: nextH });
      }
    }
  };

  const handlePipPointerUpOrCancel = (
    card: 'local' | 'partner',
    onTapAction: () => void,
    e: React.PointerEvent<HTMLElement>
  ) => {
    const g = pipGestureRef.current;
    if (!g || g.pointerId !== e.pointerId) return;
    e.stopPropagation();

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const wasTap = !g.moved && g.mode === 'drag' && e.type === 'pointerup';

    // Snap suave para a margem esquerda ou direita se o utilizador soltar muito perto da borda
    if (g.moved && g.mode === 'drag') {
      const stageEl = videoStageContainerRef.current;
      const stageW = stageEl?.clientWidth || g.stageW || 360;
      const snapThreshold = 18;
      if (card === 'local') {
        setLocalPipBox((prev) => {
          const cur = clampPipDimensionsAndPosition(prev, 'right');
          const rightEdgeX = Math.max(PIP_EDGE_PADDING, stageW - cur.w - 10);
          const snappedX =
            cur.x <= PIP_EDGE_PADDING + snapThreshold
              ? 10
              : cur.x >= rightEdgeX - snapThreshold
                ? rightEdgeX
                : cur.x;
          return { ...cur, x: snappedX };
        });
      } else {
        setPartnerPipBox((prev) => {
          const cur = clampPipDimensionsAndPosition(prev, 'left');
          const rightEdgeX = Math.max(PIP_EDGE_PADDING, stageW - cur.w - 10);
          const snappedX =
            cur.x <= PIP_EDGE_PADDING + snapThreshold
              ? 10
              : cur.x >= rightEdgeX - snapThreshold
                ? rightEdgeX
                : cur.x;
          return { ...cur, x: snappedX };
        });
      }
    }

    pipGestureRef.current = null;
    setActivePipInteraction(null);

    if (wasTap) {
      onTapAction();
    }
  };

  const handleCyclePipSize = (card: 'local' | 'partner', e: React.MouseEvent) => {
    e.stopPropagation();
    const presets = [
      { w: 78, h: 106 },
      { w: 102, h: 138 },
      { w: 136, h: 184 },
      { w: 170, h: 230 },
    ];
    if (card === 'local') {
      setLocalPipBox((prev) => {
        const nextPreset = presets.find((p) => p.w > prev.w + 8) || presets[0];
        const clamped = clampPipDimensionsAndPosition(
          { ...prev, w: nextPreset.w, h: nextPreset.h },
          'right'
        );
        return { x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h };
      });
    } else {
      setPartnerPipBox((prev) => {
        const nextPreset = presets.find((p) => p.w > prev.w + 8) || presets[0];
        const clamped = clampPipDimensionsAndPosition(
          { ...prev, w: nextPreset.w, h: nextPreset.h },
          'left'
        );
        return { x: clamped.x, y: clamped.y, w: clamped.w, h: clamped.h };
      });
    }
  };

  const closeAllRoomDrawers = () => {
    setDatingRoomShowChat(false);
    setDatingRoomShowCameraPanel(false);
    setDatingRoomShowGallery(false);
    setDatingRoomQyfOpen(false);
    setShowConfirmOptionsMenu(false);
    setDatingRoomShowGifts(false);
    setDatingRoomShowMore(false);
    setDatingRoomShowParticipants(false);
    setDatingRoomShowInvite(false);
    setShowMobileReactionsMenu(false);
    setActiveRoomGiftBanner(null);
    setActiveRoomMessageMenuId(null);
    setRoomMultiSelectMode(false);
    setForwardingMessage(null);
    setReplyingToRoomMessage(null);
    setEditingRoomMessage(null);
    setShowRoomDotsMenu(false);
    setShowRoomDeletedRecovery(false);
  };

  const resetChatSelectionState = () => {
    setActiveMessageMenuId(null);
    setSelectedChatMessageIds([]);
    setChatMultiSelectMode(false);
    setChatActionFeedback(null);
    setForwardingMessage(null);
    setReplyingToMessage(null);
    setEditingChatMessage(null);
    setShowChatDotsMenu(false);
    setShowChatDeletedRecovery(false);
  };

  const loadRecoverableDeletedMessagesForConversation = async (conversationKey: string) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    try {
      const q = query(
        collection(db, 'heartlink_messages'),
        where('conversationKey', '==', conversationKey),
        where('ownerId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(q);
      const nowMs = Date.now();
      const loaded: DeletedChatMessageRecord[] = [];
      snap.forEach((docSnap) => {
        const data = docSnap.data() as Record<string, unknown>;
        const deletedAtMs = Number(data.deletedAtMs || 0);
        if (
          data.isDeleted === true &&
          (data.ownerUid === uid || !data.ownerUid) &&
          deletedAtMs > 0 &&
          nowMs - deletedAtMs <= DELETED_MESSAGE_RECOVERY_MS
        ) {
          loaded.push({
            deletedAt: deletedAtMs,
            message: {
              id: String(data.originalMessageId || data.id || docSnap.id),
              sender: data.sender === 'other' ? 'other' : 'me',
              senderName: typeof data.senderName === 'string' ? data.senderName : undefined,
              text: String(data.text || ''),
              time: typeof data.time === 'string' ? data.time : undefined,
              forwarded: Boolean(data.forwarded),
              edited: Boolean(data.edited),
            },
          });
        }
      });
      if (loaded.length > 0) {
        setDeletedChatHistories((prev) => {
          const existing = (prev[conversationKey] || []).filter((entry) =>
            isDeletedMessageRecoverable(entry, nowMs)
          );
          const byId = new Map<string, DeletedChatMessageRecord>();
          existing.forEach((entry) => byId.set(entry.message.id, entry));
          loaded.forEach((entry) => {
            if (!byId.has(entry.message.id)) {
              byId.set(entry.message.id, entry);
            }
          });
          return {
            ...prev,
            [conversationKey]: Array.from(byId.values()).sort(
              (a, b) => b.deletedAt - a.deletedAt
            ),
          };
        });
      }
    } catch {
      // Mantém estado local se consulta não estiver disponível
    }
  };

  const openDirectChat = (profile: HeartLinkProfile) => {
    setVisitsCount((v) => v + 1);
    const ctx: ChatContext = { type: 'direct', profile };
    const key = getChatKey(ctx);
    // Inicia sessão limpa sem histórico retido de sessões anteriores
    setChatHistories((prev) => ({
      ...prev,
      [key]: [],
    }));
    setContactNotifications((prev) =>
      prev.map((n) => (n.profileId === profile.id ? { ...n, read: true } : n))
    );
    setShowNotificationsModal(false);
    setChatQyfOpen(false);
    setChatShowGallery(false);
    resetChatSelectionState();
    setActiveChatContext(ctx);
    void loadRecoverableDeletedMessagesForConversation(key);
  };

  const openP2PChat = (roomName: string) => {
    const ctx: ChatContext = { type: 'p2p', roomName };
    const key = getChatKey(ctx);
    // Sala sem retenção de histórico persistente
    setChatHistories((prev) => ({
      ...prev,
      [key]: [],
    }));
    setChatShowGallery(false);
    resetChatSelectionState();
    setActiveChatContext(ctx);
    void loadRecoverableDeletedMessagesForConversation(key);
  };

  const closeChatSession = () => {
    if (activeChatContext) {
      const key = getChatKey(activeChatContext);
      setChatHistories((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
    setChatInput('');
    setChatShowGallery(false);
    setChatQyfOpen(false);
    resetChatSelectionState();
    setActiveChatContext(null);
  };

  const startDatingRoomMeeting = (
    profile: HeartLinkProfile,
    initialSharedMedia: GalleryMediaItem | null = null
  ) => {
    if (!hasValidCredits) {
      openSubscriptionModal({ type: 'dating_room', profile });
      return;
    }
    setVisitsCount((v) => v + 1);
    setCreditsBalance((prev) =>
      Number(Math.max(0, prev - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1))
    );
    setDatingRoomCreditsUsed(DATING_ROOM_CREDITS_PER_MINUTE);
    setDatingRoomElapsedSeconds(0);
    setDatingRoomPausedForCredits(false);
    setDatingRoomMatchConfirmed(false);
    setDatingRoomConfirmedType(null);
    setDatingRoomReaction('💞');
    setDatingRoomShortcutsMenuOpen(false);
    clearRoomEphemeralSession();
    if (initialSharedMedia) {
      setSharedRoomMedia(initialSharedMedia);
      setStageFocus('media');
      ephemeralRoomChannelRef.current?.postMessage({
        type: 'room_media_share',
        media: initialSharedMedia,
      });
    }
    setActiveDatingRoomPartner(profile);
  };

  const handleSwitchDatingPartner = (nextPartner: HeartLinkProfile) => {
    clearRoomEphemeralSession();
    setActiveDatingRoomPartner(nextPartner);
    setDatingRoomMatchConfirmed(false);
    setDatingRoomConfirmedType(null);
    setDatingRoomReaction('💞');
    setDatingRoomElapsedSeconds(0);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_media_close',
    });
  };

  const handleShareMediaToRoom = (item: GalleryMediaItem) => {
    setSharedRoomMedia(item);
    setStageFocus('media');
    setDatingRoomShowGallery(false);
    setDatingRoomShortcutsMenuOpen(false);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_media_share',
      media: item,
    });
    const mediaMsg: ChatMessage = {
      id: `dr-media-${Date.now()}`,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: item.type === 'video' ? `🎬 ${item.title}` : `📷 ${item.title}`,
      media: item,
    };
    setDatingRoomMessages((prev) => [...prev, mediaMsg]);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_msg',
      message: mediaMsg,
    });
  };

  const handleCloseSharedRoomMedia = () => {
    setSharedRoomMedia(null);
    setStageFocus((prev) => (prev === 'media' ? 'partner' : prev));
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_media_close',
    });
  };

  const handleSharedVideoPlaybackEvent = (action: 'play' | 'pause' | 'seek') => {
    if (isSyncingVideoPlaybackRef.current || !sharedVideoPlayerRef.current) return;
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_video_sync',
      action,
      currentTime: sharedVideoPlayerRef.current.currentTime,
    });
  };

  const clearRoomCaptureTimers = () => {
    if (roomCountdownTimerRef.current) {
      window.clearInterval(roomCountdownTimerRef.current);
      roomCountdownTimerRef.current = null;
    }
    if (roomRecordingTimerRef.current) {
      window.clearInterval(roomRecordingTimerRef.current);
      roomRecordingTimerRef.current = null;
    }
  };

  const revokeRoomDraftIfObjectUrl = (
    draft: { url: string; isObjectUrl?: boolean } | null
  ) => {
    if (draft?.isObjectUrl && draft.url) {
      try {
        URL.revokeObjectURL(draft.url);
      } catch {
        // ignore
      }
    }
  };

  const resetRoomCaptureSession = (keepCameraPanelOpen = false) => {
    clearRoomCaptureTimers();
    roomCaptureCancelledRef.current = true;
    if (roomMediaRecorderRef.current && roomMediaRecorderRef.current.state !== 'inactive') {
      try {
        roomMediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    roomMediaRecorderRef.current = null;
    roomRecordedChunksRef.current = [];
    setRoomDraftMedia((prev) => {
      revokeRoomDraftIfObjectUrl(prev);
      return null;
    });
    setRoomCaptureMode(null);
    setRoomCapturePhase('idle');
    setRoomCountdown(null);
    setRoomRecordingSeconds(0);
    setRoomCaptureError(null);
    if (keepCameraPanelOpen) {
      setDatingRoomShowCameraPanel(true);
    }
  };

  const handleRoomGalleryFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    requirePreview = false
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const objectUrl = URL.createObjectURL(file);
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');
    if (requirePreview) {
      setRoomDraftMedia((prev) => {
        revokeRoomDraftIfObjectUrl(prev);
        return {
          type: isVideo ? 'video' : 'photo',
          url: objectUrl,
          title: cleanTitle,
          isObjectUrl: true,
        };
      });
      setRoomCaptureMode(isVideo ? 'video' : 'photo');
      setRoomCapturePhase('preview');
      setDatingRoomShowCameraPanel(false);
      e.target.value = '';
      return;
    }
    localObjectUrlsRef.current.push(objectUrl);
    const newItem: GalleryMediaItem = {
      id: `local-room-${Date.now()}`,
      type: isVideo ? 'video' : 'photo',
      category: isVideo ? 'video' : 'foto',
      title: cleanTitle,
      url: objectUrl,
      isLocalObjectUrl: true,
    };
    setGalleryItems((prev) => [newItem, ...prev]);
    handleShareMediaToRoom(newItem);
    setDatingRoomShowCameraPanel(false);
    e.target.value = '';
  };

  const handleSwitchCameraFacingMode = () => {
    setDatingRoomCamOn(true);
    setLocalPipHidden(false);
    setCameraFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'));
  };

  const executeRoomPhotoSnap = () => {
    const videoEl = localVideoRef.current;
    if (
      datingRoomCamOn &&
      localCameraReady &&
      localCameraStatus === 'live' &&
      videoEl &&
      videoEl.videoWidth > 0 &&
      videoEl.videoHeight > 0
    ) {
      const canvas = document.createElement('canvas');
      canvas.width = videoEl.videoWidth;
      canvas.height = videoEl.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (cameraFacingMode === 'user') {
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        setRoomDraftMedia((prev) => {
          revokeRoomDraftIfObjectUrl(prev);
          return {
            type: 'photo',
            url: dataUrl,
            title: 'Foto da Câmara',
          };
        });
        setRoomCapturePhase('preview');
        return;
      }
    }
    setRoomCapturePhase('idle');
    setRoomCaptureMode(null);
    roomCameraCaptureInputRef.current?.click();
  };

  const executeRoomVideoRecordingStart = () => {
    const stream = localStreamRef.current;
    if (!stream || typeof MediaRecorder === 'undefined') {
      setRoomCapturePhase('idle');
      setRoomCaptureMode(null);
      roomCameraVideoInputRef.current?.click();
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
      'video/mp4',
    ];
    const supportedMime =
      typeof MediaRecorder.isTypeSupported === 'function'
        ? mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m))
        : undefined;

    try {
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);
      roomRecordedChunksRef.current = [];
      roomCaptureCancelledRef.current = false;
      roomMediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          roomRecordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (roomRecordingTimerRef.current) {
          window.clearInterval(roomRecordingTimerRef.current);
          roomRecordingTimerRef.current = null;
        }
        if (roomCaptureCancelledRef.current) {
          roomRecordedChunksRef.current = [];
          return;
        }
        const blobType = recorder.mimeType || supportedMime || 'video/webm';
        const blob = new Blob(roomRecordedChunksRef.current, { type: blobType });
        roomRecordedChunksRef.current = [];
        if (blob.size === 0) {
          setRoomCaptureError('A gravação ficou vazia. Tente gravar novamente.');
          setRoomCapturePhase('idle');
          setRoomCaptureMode(null);
          return;
        }
        const videoUrl = URL.createObjectURL(blob);
        setRoomDraftMedia((prev) => {
          revokeRoomDraftIfObjectUrl(prev);
          return {
            type: 'video',
            url: videoUrl,
            title: 'Vídeo da Câmara',
            isObjectUrl: true,
          };
        });
        setRoomCapturePhase('preview');
      };

      recorder.onerror = () => {
        clearRoomCaptureTimers();
        setRoomCaptureError('Não foi possível gravar o vídeo ao vivo. Tente novamente.');
        setRoomCapturePhase('idle');
        setRoomCaptureMode(null);
      };

      recorder.start(250);
      setRoomRecordingSeconds(0);
      setRoomCapturePhase('recording');
      roomRecordingTimerRef.current = window.setInterval(() => {
        setRoomRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setRoomCapturePhase('idle');
      setRoomCaptureMode(null);
      roomCameraVideoInputRef.current?.click();
    }
  };

  const startRoomCaptureWithCountdown = (mode: 'photo' | 'video') => {
    setRoomCaptureError(null);
    clearRoomCaptureTimers();
    const videoEl = localVideoRef.current;
    const hasLiveCamera =
      datingRoomCamOn &&
      localCameraReady &&
      localCameraStatus === 'live' &&
      Boolean(videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0);

    if (mode === 'photo' && !hasLiveCamera) {
      roomCameraCaptureInputRef.current?.click();
      return;
    }
    if (
      mode === 'video' &&
      (!hasLiveCamera || !localStreamRef.current || typeof MediaRecorder === 'undefined')
    ) {
      roomCameraVideoInputRef.current?.click();
      return;
    }

    setRoomDraftMedia((prev) => {
      revokeRoomDraftIfObjectUrl(prev);
      return null;
    });
    setDatingRoomShowCameraPanel(false);
    setLocalPipHidden(false);
    setStageFocus('local');
    setRoomCaptureMode(mode);
    setRoomCapturePhase('countdown');
    setRoomCountdown(3);

    let remaining = 3;
    roomCountdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setRoomCountdown(remaining);
      } else {
        clearRoomCaptureTimers();
        setRoomCountdown(null);
        if (mode === 'photo') {
          executeRoomPhotoSnap();
        } else {
          executeRoomVideoRecordingStart();
        }
      }
    }, 1000);
  };

  const handleCapturePhotoFromRoomCamera = () => {
    startRoomCaptureWithCountdown('photo');
  };

  const handleStartVideoFromRoomCamera = () => {
    startRoomCaptureWithCountdown('video');
  };

  const handleStopRoomVideoRecording = () => {
    if (roomRecordingTimerRef.current) {
      window.clearInterval(roomRecordingTimerRef.current);
      roomRecordingTimerRef.current = null;
    }
    const recorder = roomMediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      roomCaptureCancelledRef.current = false;
      try {
        recorder.stop();
      } catch {
        setRoomCapturePhase('idle');
        setRoomCaptureMode(null);
      }
    }
  };

  const handleRetakeRoomCapture = () => {
    const modeToRepeat = roomCaptureMode || roomDraftMedia?.type || 'photo';
    setRoomDraftMedia((prev) => {
      revokeRoomDraftIfObjectUrl(prev);
      return null;
    });
    startRoomCaptureWithCountdown(modeToRepeat);
  };

  const handleConfirmRoomDraftMedia = () => {
    if (!roomDraftMedia) return;
    if (roomDraftMedia.isObjectUrl) {
      localObjectUrlsRef.current.push(roomDraftMedia.url);
    }
    const confirmedItem: GalleryMediaItem = {
      id: `cam-${roomDraftMedia.type}-${Date.now()}`,
      type: roomDraftMedia.type,
      category: roomDraftMedia.type === 'video' ? 'video' : 'foto',
      title: roomDraftMedia.title,
      url: roomDraftMedia.url,
      ...(roomDraftMedia.isObjectUrl ? { isLocalObjectUrl: true } : {}),
    };
    setGalleryItems((prev) => [confirmedItem, ...prev]);
    handleShareMediaToRoom(confirmedItem);
    setRoomDraftMedia(null);
    setRoomCaptureMode(null);
    setRoomCapturePhase('idle');
    setRoomRecordingSeconds(0);
  };

  const handleShareMediaInChat = (item: GalleryMediaItem) => {
    if (!activeChatContext) return;
    const key = getChatKey(activeChatContext);
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const mediaMsg: ChatMessage = {
      id: `chat-media-${Date.now()}`,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: item.type === 'video' ? `🎬 ${item.title}` : `📷 ${item.title}`,
      time: nowTime,
      media: item,
    };
    setChatHistories((prev) => ({
      ...prev,
      [key]: [...(prev[key] || []), mediaMsg],
    }));
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'chat_ephemeral_msg',
      key,
      message: mediaMsg,
    });
    setChatShowGallery(false);
  };

  const handleChatGalleryFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const objectUrl = URL.createObjectURL(file);
    localObjectUrlsRef.current.push(objectUrl);
    const cleanTitle = file.name.replace(/\.[^/.]+$/, '') || (isVideo ? 'Vídeo' : 'Foto');
    const newItem: GalleryMediaItem = {
      id: `local-chat-${Date.now()}`,
      type: isVideo ? 'video' : 'photo',
      category: isVideo ? 'video' : 'foto',
      title: cleanTitle,
      url: objectUrl,
      isLocalObjectUrl: true,
    };
    setGalleryItems((prev) => [newItem, ...prev]);
    handleShareMediaInChat(newItem);
    e.target.value = '';
  };

  const filteredGalleryItems = useMemo(() => {
    if (galleryFilterTab === 'all') return galleryItems;
    return galleryItems.filter((item) => item.type === galleryFilterTab);
  }, [galleryItems, galleryFilterTab]);

  const handleSendReactionInDatingRoom = (emoji: string) => {
    setDatingRoomReaction(emoji);
    setShowMobileReactionsMenu(false);
    if (!activeDatingRoomPartner) return;
    const banner = {
      emoji,
      label: emoji === '❤️' ? 'Coração' : 'Reação',
      sender: currentUserName?.trim() || 'Meu Perfil',
    };
    setActiveRoomGiftBanner(banner);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_gift_event',
      gift: banner,
    });
    const msgId = `dr-react-me-${Date.now()}`;
    const newMsg: ChatMessage = {
      id: msgId,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: `${emoji}`,
    };
    setDatingRoomMessages((prev) => [...prev, newMsg]);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_msg',
      message: newMsg,
    });
    if (!datingRoomShowChat) {
      setUnreadDatingChatCount((c) => c + 1);
    }
  };

  const handleSendGiftInDatingRoom = (gift: { emoji: string; label: string }) => {
    if (!activeDatingRoomPartner) return;
    const banner = {
      emoji: gift.emoji,
      label: gift.label,
      sender: currentUserName?.trim() || 'Meu Perfil',
    };
    setActiveRoomGiftBanner(banner);
    setDatingRoomShowGifts(false);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_gift_event',
      gift: banner,
    });
    const msgId = `dr-gift-me-${Date.now()}`;
    const newMsg: ChatMessage = {
      id: msgId,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: `${gift.emoji} Presente: ${gift.label}`,
    };
    setDatingRoomMessages((prev) => [...prev, newMsg]);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_msg',
      message: newMsg,
    });
    if (!datingRoomShowChat) {
      setUnreadDatingChatCount((c) => c + 1);
    }
  };

  const handleConfirmMatchInDatingRoom = (
    category: 'amizade' | 'namoro' | 'casamento'
  ) => {
    if (!activeDatingRoomPartner) return;
    const typeLabel =
      category === 'casamento'
        ? 'Casamento Confirmado 💍'
        : category === 'namoro'
        ? 'Namoro Confirmado 💞'
        : 'Amizade Confirmada 🤝';
    const emoji =
      category === 'casamento' ? '💍' : category === 'namoro' ? '💞' : '🤝';
    const noun =
      category === 'casamento'
        ? 'Casamento'
        : category === 'namoro'
        ? 'Namoro'
        : 'Amizade';

    const created: ConfirmedBond = {
      id: `bond-${Date.now()}`,
      category,
      type: typeLabel,
      user1: currentUserName?.trim() || 'Meu Perfil',
      user2: activeDatingRoomPartner.name,
      city: activeDatingRoomPartner.city,
      date: new Date().toLocaleDateString('pt-MZ'),
    };
    setConfirmedBonds((prev) => [created, ...prev]);
    setDoc(
      doc(db, 'heartlink_bonds', created.id),
      {
        ...created,
        ownerId: auth.currentUser?.uid || 'public',
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setDatingRoomMatchConfirmed(true);
    setDatingRoomConfirmedType(category);
    setShowConfirmOptionsMenu(false);
    setDatingRoomMessages((prev) => [
      ...prev,
      {
        id: `dr-match-${Date.now()}`,
        sender: 'other',
        senderName: activeDatingRoomPartner.name,
        text: `${emoji} ${noun} · ${activeDatingRoomPartner.city}`,
      },
    ]);
    if (!datingRoomShowChat) {
      setUnreadDatingChatCount((c) => c + 1);
    }
  };

  const closeDatingRoomMeeting = () => {
    resetRoomCaptureSession(false);
    clearRoomEphemeralSession();
    clearEphemeralObjectUrls();
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_media_close',
    });
    setActiveDatingRoomPartner(null);
    setDatingRoomPausedForCredits(false);
  };

  const openSubscriptionModal = (
    pendingAction:
      | { type: 'chat'; profile: HeartLinkProfile }
      | { type: 'p2p'; roomName: string }
      | { type: 'dating_room'; profile: HeartLinkProfile }
      | null = null
  ) => {
    setPendingActionAfterPay(pendingAction);
    setPaymentError(null);
    setShowPaymentModal(true);
  };

  const closePaymentModal = () => {
    setShowPaymentModal(false);
    setPaymentError(null);
  };

  const handleContactClick = (profile: HeartLinkProfile) => {
    if (hasMonthlySubscription && subscriptionDaysLeft > 0) {
      openDirectChat(profile);
    } else {
      openSubscriptionModal({ type: 'chat', profile });
    }
  };

  const handleOpenP2PRoom = (roomName: string) => {
    if (!hasMonthlySubscription || subscriptionDaysLeft <= 0) {
      openSubscriptionModal({ type: 'p2p', roomName });
      return;
    }
    openP2PChat(roomName);
  };

  const handleConfirmPayment = () => {
    const digits = payPhoneInput.replace(/\D/g, '');
    if (digits.length < 8) {
      setPaymentError('Insira um número M-Pesa / e-Mola válido (ex: 84 123 4567).');
      return;
    }

    // Ativa ou recarrega +100 Créditos de Inscrição Mensal (100 MT) válidos por 30 dias
    setHasMonthlySubscription(true);
    setCreditsBalance((prev) => Number((prev + MONTHLY_SUBSCRIPTION_CREDITS).toFixed(1)));
    setSubscriptionDaysLeft(MONTHLY_SUBSCRIPTION_DAYS);
    setDatingRoomPausedForCredits(false);

    closePaymentModal();

    const action = pendingActionAfterPay;
    setPendingActionAfterPay(null);

    if (action?.type === 'chat') {
      openDirectChat(action.profile);
    } else if (action?.type === 'p2p') {
      openP2PChat(action.roomName);
    } else if (action?.type === 'dating_room') {
      setVisitsCount((v) => v + 1);
      setCreditsBalance((prev) =>
        Number(Math.max(0, prev - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1))
      );
      setDatingRoomCreditsUsed(DATING_ROOM_CREDITS_PER_MINUTE);
      setDatingRoomElapsedSeconds(0);
      clearRoomEphemeralSession();
      setActiveDatingRoomPartner(action.profile);
    }
  };

  const handleOpenBondsCategory = (category: BondCategory) => {
    setActiveBondCategory(category);
    setShowBondsModal(true);
  };

  const handleAddConfirmedBond = (e: React.FormEvent) => {
    e.preventDefault();
    const typeLabel =
      newBondCategory === 'casamento'
        ? 'Casamento Confirmado 💍'
        : newBondCategory === 'namoro'
        ? 'Namoro Confirmado 💞'
        : 'Amizade Confirmada 🤝';

    const created: ConfirmedBond = {
      id: `bond-${Date.now()}`,
      category: newBondCategory,
      type: typeLabel,
      user1: currentUserName?.trim() || 'Meu Perfil',
      user2: newBondPartner.trim() || 'Ana Sofia',
      city: newBondCity.trim() || 'Maputo',
      date: new Date().toLocaleDateString('pt-MZ'),
    };
    setConfirmedBonds((prev) => [created, ...prev]);
    setDoc(
      doc(db, 'heartlink_bonds', created.id),
      {
        ...created,
        ownerId: auth.currentUser?.uid || 'public',
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setActiveBondCategory(newBondCategory);
  };

  const handleToggleNewProfileIntention = (intent: 'amizade' | 'namoro' | 'matrimonio') => {
    setNewProfIntentions((prev) =>
      prev.includes(intent)
        ? prev.length > 1
          ? prev.filter((i) => i !== intent)
          : prev
        : [...prev, intent]
    );
  };

  const processProfilePhotoDataUrl = async (
    rawDataUrl: string,
    mode: 'camera' | 'upload',
    sourceLabel: string
  ) => {
    setCreateProfileError(null);
    setNewProfSelfieStatus('A validar foto de perfil...');
    const compact = await compressImageDataUrl(rawDataUrl, 640, 0.78);
    const check = await verifyIdentityPhoto(compact, mode);
    if (!check.ok) {
      setNewProfSelfieUrl('');
      setNewProfSelfieVerified(false);
      setNewProfSelfieStatus(null);
      setNewProfPhotoSourceLabel(null);
      setCreateProfileError(`Foto de perfil rejeitada: ${check.message}`);
      return;
    }
    setNewProfSelfieUrl(compact);
    setNewProfSelfieVerified(true);
    setNewProfPhotoSourceLabel(sourceLabel);
    setNewProfSelfieStatus(`✓ ${check.badgeLabel} (${check.confidenceScore}%)`);
  };

  const handleNewProfileSelfieUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    sourceType: 'camera' | 'gallery' = 'gallery'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await processProfilePhotoDataUrl(
          reader.result,
          sourceType === 'camera' ? 'camera' : 'upload',
          sourceType === 'camera' ? 'Foto tirada pela câmara' : `Foto selecionada (${file.name})`
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const clearProfileCountdown = () => {
    if (profileCountdownTimerRef.current) {
      window.clearInterval(profileCountdownTimerRef.current);
      profileCountdownTimerRef.current = null;
    }
    setProfileCountdown(null);
  };

  const stopProfileCameraStream = () => {
    clearProfileCountdown();
    if (profileCameraStreamRef.current) {
      profileCameraStreamRef.current.getTracks().forEach((t) => t.stop());
      profileCameraStreamRef.current = null;
    }
  };

  const handleOpenProfileLiveCamera = async (targetFacing?: 'user' | 'environment') => {
    const facing = targetFacing ?? profileCamFacing;
    setProfileCameraError(null);
    setCreateProfileError(null);
    stopProfileCameraStream();
    setProfileDraftPhotoUrl(null);
    setProfileCamPhase('live');
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 640 }, height: { ideal: 640 } },
          audio: false,
        });
        profileCameraStreamRef.current = stream;
        setProfileCamFacing(facing);
        setShowProfileCameraCapture(true);
        window.requestAnimationFrame(() => {
          if (profileCameraVideoRef.current) {
            profileCameraVideoRef.current.srcObject = stream;
            profileCameraVideoRef.current.play().catch(() => {});
          }
        });
        return;
      } catch {
        // Fallback to native file camera input if webcam permission denied or unavailable
      }
    }
    profileCameraFileInputRef.current?.click();
  };

  const executeProfilePhotoSnap = () => {
    const videoEl = profileCameraVideoRef.current;
    if (!videoEl) {
      setProfileCamPhase('live');
      return;
    }
    const canvas = document.createElement('canvas');
    const w = videoEl.videoWidth || 640;
    const h = videoEl.videoHeight || 640;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      if (profileCamFacing === 'user') {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(videoEl, 0, 0, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      setProfileDraftPhotoUrl(dataUrl);
      setProfileCamPhase('preview');
    } else {
      setProfileCamPhase('live');
    }
  };

  const handleCapturePhotoFromLiveCamera = () => {
    if (profileCamPhase === 'countdown') return;
    setProfileCameraError(null);
    clearProfileCountdown();
    setProfileCamPhase('countdown');
    setProfileCountdown(3);
    let remaining = 3;
    profileCountdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setProfileCountdown(remaining);
      } else {
        clearProfileCountdown();
        executeProfilePhotoSnap();
      }
    }, 1000);
  };

  const handleCancelProfileCountdown = () => {
    clearProfileCountdown();
    setProfileCamPhase('live');
  };

  const handleRetakeProfilePhoto = () => {
    setProfileDraftPhotoUrl(null);
    setProfileCamPhase('live');
    if (profileCameraStreamRef.current && profileCameraVideoRef.current) {
      profileCameraVideoRef.current.srcObject = profileCameraStreamRef.current;
      profileCameraVideoRef.current.play().catch(() => {});
    } else {
      void handleOpenProfileLiveCamera(profileCamFacing);
    }
  };

  const handleConfirmProfilePhoto = async () => {
    if (!profileDraftPhotoUrl) return;
    const confirmedDataUrl = profileDraftPhotoUrl;
    stopProfileCameraStream();
    setProfileDraftPhotoUrl(null);
    setProfileCamPhase('live');
    setShowProfileCameraCapture(false);
    await processProfilePhotoDataUrl(confirmedDataUrl, 'camera', 'Selfie capturada ao vivo');
  };

  const handleCloseProfileLiveCamera = () => {
    stopProfileCameraStream();
    setProfileDraftPhotoUrl(null);
    setProfileCamPhase('live');
    setShowProfileCameraCapture(false);
  };

  const handleSendProfileSecurityOtp = () => {
    setCreateProfileError(null);
    const phoneCheck = validateMozambiquePhone(newProfPrivatePhone);
    if (!phoneCheck.valid) {
      setCreateProfileError(
        phoneCheck.error || 'Insira um número moçambicano (+258) válido para receber o código OTP.'
      );
      return;
    }
    const code = generateOtpCode();
    setNewProfOtpExpected(code);
    setNewProfOtpInput(code);
    setNewProfOtpHint(`✓ Código de segurança ${code} gerado para ${phoneCheck.formattedPhone}`);
  };

  const handleCreateProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfSelfieUrl || !newProfSelfieVerified) {
      setCreateProfileError(
        'Etapa 1 (Foto de Perfil): Tire uma foto ou selecione/puxe uma fotografia nítida do seu rosto antes de publicar.'
      );
      return;
    }
    if (newProfName.trim().length < 2) {
      setCreateProfileError('Informe o seu nome completo ou artístico para criar o perfil.');
      return;
    }
    const rawAge = Number(newProfAge);
    if (!Number.isFinite(rawAge) || rawAge < 18 || rawAge > 85) {
      setCreateProfileError('O HeartLink é exclusivo para adultos verificados (+18 anos).');
      return;
    }
    const phoneCheck = validateMozambiquePhone(newProfPrivatePhone);
    if (!phoneCheck.valid) {
      setCreateProfileError(
        `Verificação de Segurança: ${phoneCheck.error} (contacto privado, nunca exibido publicamente).`
      );
      return;
    }
    if (!newProfOtpExpected || newProfOtpInput.trim() !== newProfOtpExpected) {
      setCreateProfileError(
        'Verificação de Segurança: Clique em "Verificar OTP" para validar o seu contacto privado (+258).'
      );
      return;
    }
    const biCheck = validateMozambiqueBiNumber(newProfPrivateBi);
    if (!biCheck.valid) {
      setCreateProfileError(
        `Verificação de Segurança (+18): ${biCheck.error} (dados privados, nunca exibidos no perfil).`
      );
      return;
    }
    if (!newProfBiFileName) {
      setCreateProfileError(
        'Verificação de Segurança: Anexe a foto do BI ou Documento (+18) para validação anti-perfil falso.'
      );
      return;
    }
    if (newProfBio.trim().length < 8) {
      setCreateProfileError('Escreva uma breve apresentação na biografia.');
      return;
    }
    if (!newProfSafetyAccepted) {
      setCreateProfileError(
        'Confirme a declaração de segurança (+18 anos e autenticidade do perfil) para publicar.'
      );
      return;
    }

    const parsedAge = Math.max(18, Math.min(85, Math.round(rawAge)));
    const verificationCode = generateSafetyCode('HLK-MZ');

    const createdProfile: HeartLinkProfile = {
      id: `hl-user-${Date.now()}`,
      name: newProfName.trim(),
      age: parsedAge,
      gender: newProfGender,
      city: newProfCity.trim() || 'Maputo',
      province: newProfProvince,
      memberSince: `Verificado (${verificationCode})`,
      intentions: newProfIntentions,
      verified: true,
      isVipHighlight: true,
      isOnline: true,
      profession: newProfProfession.trim() || 'Profissional',
      bio: newProfBio.trim(),
      availability: 'Disponível',
      photo: newProfSelfieUrl,
    };

    setProfiles((prev) => [createdProfile, ...prev]);
    // Privacidade estrita: NÃO enviar nº de BI nem telefone privado para o documento público!
    setDoc(
      doc(db, 'heartlink_profiles', createdProfile.id),
      {
        ...createdProfile,
        ownerId: auth.currentUser?.uid || 'public',
        securityVerified: true,
        selfieVerified: true,
        age18Confirmed: true,
        biPrivateVerified: true,
        otpVerified: true,
        verificationCode,
        createdAt: serverTimestamp(),
      },
      { merge: true }
    ).catch(() => {});
    setVisitsCount((v) => v + 1);
    setCreateProfileError(null);
    setPublishedProfileBanner(
      `Perfil de ${createdProfile.name} publicado com Foto de Perfil e Verificação de Segurança (${verificationCode})!`
    );
    stopProfileCameraStream();
    setShowProfileCameraCapture(false);
    setNewProfSelfieUrl('');
    setNewProfSelfieVerified(false);
    setNewProfSelfieStatus(null);
    setNewProfPhotoSourceLabel(null);
    setNewProfPrivatePhone('');
    setNewProfOtpExpected(null);
    setNewProfOtpInput('');
    setNewProfOtpHint(null);
    setNewProfPrivateBi('');
    setNewProfBiFileName('');
    setNewProfSafetyAccepted(false);
    setShowCreateProfileModal(false);
    profilesExploreRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSendChatMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeChatContext) return;
    const text = chatInput.trim();
    if (!text) return;
    const key = getChatKey(activeChatContext);

    if (editingChatMessage) {
      setChatHistories((prev) => ({
        ...prev,
        [key]: (prev[key] || []).map((m) =>
          m.id === editingChatMessage.id ? { ...m, text, edited: true } : m
        ),
      }));
      setEditingChatMessage(null);
      setChatInput('');
      setChatActionFeedback('Mensagem editada.');
      return;
    }

    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const myMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text,
      time: nowTime,
      ...(replyingToMessage
        ? {
            replyTo: {
              id: replyingToMessage.id,
              senderName:
                replyingToMessage.sender === 'me'
                  ? 'Você'
                  : replyingToMessage.senderName ||
                    (activeChatContext.type === 'direct'
                      ? activeChatContext.profile.name
                      : 'Participante'),
              text: replyingToMessage.text,
            },
          }
        : {}),
    };

    setChatHistories((prev) => ({
      ...prev,
      [key]: [...(prev[key] || []), myMsg],
    }));
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'chat_ephemeral_msg',
      key,
      message: myMsg,
    });
    setChatInput('');
    setReplyingToMessage(null);
  };

  const handleSendDatingRoomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = datingRoomInput.trim();
    if (!text || !activeDatingRoomPartner) return;

    if (editingRoomMessage) {
      setDatingRoomMessages((prev) =>
        prev.map((m) => (m.id === editingRoomMessage.id ? { ...m, text, edited: true } : m))
      );
      setEditingRoomMessage(null);
      setDatingRoomInput('');
      return;
    }

    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const msgId = `drm-me-${Date.now()}`;
    const myMsg: ChatMessage = {
      id: msgId,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text,
      time: nowTime,
      ...(replyingToRoomMessage
        ? {
            replyTo: {
              id: replyingToRoomMessage.id,
              senderName:
                replyingToRoomMessage.sender === 'me'
                  ? 'Você'
                  : replyingToRoomMessage.senderName || activeDatingRoomPartner.name,
              text: replyingToRoomMessage.text,
            },
          }
        : {}),
    };
    setDatingRoomMessages((prev) => [...prev, myMsg]);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_msg',
      message: myMsg,
    });
    setDatingRoomInput('');
    setReplyingToRoomMessage(null);
  };

  // =========================================================================
  // AÇÕES DE MENSAGEM E MÍDIA NO CHAT: COPY | DELETE | SHARE + MULTI-SELEÇÃO
  // =========================================================================
  const handleCopyChatMessage = async (msg: ChatMessage) => {
    const contentToCopy = msg.media
      ? `${msg.text} (${msg.media.url})`
      : msg.text;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(contentToCopy);
      }
      setChatActionFeedback('Copiado!');
    } catch {
      setChatActionFeedback('Texto pronto para copiar.');
    }
    setActiveMessageMenuId(null);
    setActiveRoomMessageMenuId(null);
  };

  const handleShareChatMessageItem = async (msg: ChatMessage) => {
    const shareTitle = msg.media ? msg.media.title : 'Mensagem HeartLink';
    const shareText = msg.text;
    const shareUrl =
      msg.media && !msg.media.url.startsWith('blob:') && !msg.media.url.startsWith('data:')
        ? msg.media.url
        : typeof window !== 'undefined'
        ? window.location.origin
        : '';

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          ...(shareUrl ? { url: shareUrl } : {}),
        });
        setChatActionFeedback('Partilhado!');
      } else if (msg.media) {
        // Permite partilhar também diretamente para a Sala de Vídeo ou copiar link
        if (activeChatContext?.type === 'direct') {
          const prof = activeChatContext.profile;
          const mediaToShare = msg.media;
          closeChatSession();
          startDatingRoomMeeting(prof, mediaToShare);
          return;
        } else if (activeDatingRoomPartner) {
          handleShareMediaToRoom(msg.media);
          setChatActionFeedback('Partilhado na Sala!');
        } else if (navigator.clipboard) {
          await navigator.clipboard.writeText(`${shareText} ${shareUrl}`.trim());
          setChatActionFeedback('Link copiado para partilhar!');
        }
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setChatActionFeedback('Copiado para partilhar!');
      }
    } catch {
      // Utilizador cancelou partilha nativa
    }
    setActiveMessageMenuId(null);
    setActiveRoomMessageMenuId(null);
  };

  const handleOpenForwardMessage = (msg: ChatMessage) => {
    setForwardingMessage(msg);
    setActiveMessageMenuId(null);
    setActiveRoomMessageMenuId(null);
    setChatActionFeedback(null);
  };

  const handleConfirmForwardToProfile = (targetProfile: HeartLinkProfile) => {
    if (!forwardingMessage) return;
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const forwardedMsg: ChatMessage = {
      id: `msg-fwd-${Date.now()}`,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: forwardingMessage.text,
      time: nowTime,
      forwarded: true,
      ...(forwardingMessage.media ? { media: forwardingMessage.media } : {}),
    };
    const targetKey = getChatKey({ type: 'direct', profile: targetProfile });
    setChatHistories((prev) => ({
      ...prev,
      [targetKey]: [...(prev[targetKey] || []), forwardedMsg],
    }));
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'chat_ephemeral_msg',
      key: targetKey,
      message: forwardedMsg,
    });
    setForwardingMessage(null);
    setChatActionFeedback(`Encaminhada para ${targetProfile.name}.`);
  };

  const handleConfirmForwardToDatingRoom = () => {
    if (!forwardingMessage || !activeDatingRoomPartner) return;
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const forwardedMsg: ChatMessage = {
      id: `drm-fwd-${Date.now()}`,
      sender: 'me',
      senderName: currentUserName?.trim() || 'Meu Perfil',
      text: forwardingMessage.text,
      time: nowTime,
      forwarded: true,
      ...(forwardingMessage.media ? { media: forwardingMessage.media } : {}),
    };
    setDatingRoomMessages((prev) => [...prev, forwardedMsg]);
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_msg',
      message: forwardedMsg,
    });
    setForwardingMessage(null);
    setChatActionFeedback('Mensagem encaminhada na sala.');
  };

  const handleReplyChatMessage = (msg: ChatMessage) => {
    setEditingChatMessage(null);
    setReplyingToMessage(msg);
    setActiveMessageMenuId(null);
    setChatMultiSelectMode(false);
    setSelectedChatMessageIds([]);
    setShowChatDotsMenu(false);
    chatInputRef.current?.focus();
  };

  const handleEditChatMessage = (msg: ChatMessage) => {
    setReplyingToMessage(null);
    setEditingChatMessage(msg);
    setChatInput(msg.text);
    setActiveMessageMenuId(null);
    setChatMultiSelectMode(false);
    setSelectedChatMessageIds([]);
    setShowChatDotsMenu(false);
    chatInputRef.current?.focus();
  };

  const archiveDeletedChatMessages = (conversationKey: string, messages: ChatMessage[]) => {
    if (messages.length === 0) return;
    const deletedAtMs = Date.now();
    setDeletedChatHistories((prev) => {
      const validExisting = (prev[conversationKey] || []).filter((entry) =>
        isDeletedMessageRecoverable(entry, deletedAtMs)
      );
      const byId = new Map<string, DeletedChatMessageRecord>();
      validExisting.forEach((entry) => byId.set(entry.message.id, entry));
      messages.forEach((msg) => {
        byId.set(msg.id, { message: msg, deletedAt: deletedAtMs });
      });
      return {
        ...prev,
        [conversationKey]: Array.from(byId.values()).sort((a, b) => b.deletedAt - a.deletedAt),
      };
    });

    const uid = auth.currentUser?.uid;
    if (uid && messages.length > 0) {
      const batch = writeBatch(db);
      messages.slice(0, 200).forEach((msg) => {
        const safeId = `del_${uid}_${msg.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
        batch.set(doc(db, 'heartlink_messages', safeId), {
          id: safeId,
          originalMessageId: msg.id,
          conversationKey,
          ownerId: uid,
          ownerUid: uid,
          senderUid: uid,
          sender: msg.sender,
          senderName: msg.senderName || '',
          text: (msg.text || msg.media?.title || 'Mensagem').slice(0, 2000),
          time: msg.time || '',
          forwarded: Boolean(msg.forwarded),
          edited: Boolean(msg.edited),
          isDeleted: true,
          deletedAtMs,
          expiresAtMs: deletedAtMs + DELETED_MESSAGE_RECOVERY_MS,
          updatedAt: serverTimestamp(),
        });
      });
      batch.commit().catch(() => {});
    }
  };

  const archiveDeletedRoomMessages = (partnerId: string, messages: ChatMessage[]) => {
    if (!partnerId || messages.length === 0) return;
    const deletedAtMs = Date.now();
    setDeletedRoomMessagesByPartner((prev) => {
      const validExisting = (prev[partnerId] || []).filter((entry) =>
        isDeletedMessageRecoverable(entry, deletedAtMs)
      );
      const byId = new Map<string, DeletedChatMessageRecord>();
      validExisting.forEach((entry) => byId.set(entry.message.id, entry));
      messages.forEach((msg) => {
        byId.set(msg.id, { message: msg, deletedAt: deletedAtMs });
      });
      return {
        ...prev,
        [partnerId]: Array.from(byId.values()).sort((a, b) => b.deletedAt - a.deletedAt),
      };
    });
  };

  const handleClearCurrentChat = () => {
    if (!activeChatContext) return;
    const key = getChatKey(activeChatContext);
    const msgsToArchive = chatHistories[key] || [];
    archiveDeletedChatMessages(key, msgsToArchive);
    setChatHistories((prev) => ({
      ...prev,
      [key]: [],
    }));
    resetChatSelectionState();
    setChatActionFeedback('Conversa limpa.');
  };

  const handleReactToChatMessage = (msgId: string, emoji: string) => {
    if (!activeChatContext) return;
    const key = getChatKey(activeChatContext);
    setChatHistories((prev) => ({
      ...prev,
      [key]: (prev[key] || []).map((m) =>
        m.id === msgId
          ? { ...m, reaction: m.reaction === emoji ? undefined : emoji }
          : m
      ),
    }));
    setActiveMessageMenuId(null);
    setShowChatDotsMenu(false);
  };

  const handleReplyRoomMessage = (msg: ChatMessage) => {
    setEditingRoomMessage(null);
    setReplyingToRoomMessage(msg);
    setActiveRoomMessageMenuId(null);
    setRoomMultiSelectMode(false);
    setSelectedRoomMessageIds([]);
    setShowRoomDotsMenu(false);
    roomInputRef.current?.focus();
  };

  const handleEditRoomMessage = (msg: ChatMessage) => {
    setReplyingToRoomMessage(null);
    setEditingRoomMessage(msg);
    setDatingRoomInput(msg.text);
    setActiveRoomMessageMenuId(null);
    setRoomMultiSelectMode(false);
    setSelectedRoomMessageIds([]);
    setShowRoomDotsMenu(false);
    roomInputRef.current?.focus();
  };

  const handleReactToRoomMessage = (msgId: string, emoji: string) => {
    setDatingRoomMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? { ...m, reaction: m.reaction === emoji ? undefined : emoji }
          : m
      )
    );
    setActiveRoomMessageMenuId(null);
    setShowRoomDotsMenu(false);
  };

  const handleDeleteChatMessagesByIds = (messageIds: string[]) => {
    if (!activeChatContext || messageIds.length === 0) return;
    const key = getChatKey(activeChatContext);
    const idsSet = new Set(messageIds);
    const deletedItems = (chatHistories[key] || []).filter((m) => idsSet.has(m.id));
    archiveDeletedChatMessages(key, deletedItems);
    setChatHistories((prev) => ({
      ...prev,
      [key]: (prev[key] || []).filter((m) => !idsSet.has(m.id)),
    }));
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'chat_ephemeral_delete',
      key,
      messageIds,
    });
    setSelectedChatMessageIds((prev) => prev.filter((id) => !idsSet.has(id)));
    setActiveMessageMenuId(null);
    if (selectedChatMessageIds.length <= messageIds.length) {
      setChatMultiSelectMode(false);
    }
    setChatActionFeedback(
      messageIds.length > 1
        ? `${messageIds.length} mensagens apagadas.`
        : 'Mensagem apagada.'
    );
  };

  const handleRecoverDeletedChatMessages = (targetMessageIds?: string[]) => {
    if (!activeChatContext) return;
    const key = getChatKey(activeChatContext);
    const nowMs = Date.now();
    const entries = deletedChatHistories[key] || [];
    const targetSet = targetMessageIds ? new Set(targetMessageIds) : null;
    const recoverable = entries.filter(
      (entry) =>
        isDeletedMessageRecoverable(entry, nowMs) &&
        (!targetSet || targetSet.has(entry.message.id))
    );
    if (recoverable.length === 0) {
      setDeletedChatHistories((prev) => ({
        ...prev,
        [key]: (prev[key] || []).filter((entry) => isDeletedMessageRecoverable(entry, nowMs)),
      }));
      setChatActionFeedback('Prazo de 30 dias expirado para estas mensagens.');
      return;
    }

    const recoveredIds = new Set(recoverable.map((entry) => entry.message.id));
    setChatHistories((prev) => {
      const existing = prev[key] || [];
      const existingIds = new Set(existing.map((m) => m.id));
      const restored = recoverable
        .map((entry) => entry.message)
        .filter((msg) => !existingIds.has(msg.id));
      return {
        ...prev,
        [key]: [...existing, ...restored],
      };
    });

    const remainingCount = entries.filter(
      (entry) => isDeletedMessageRecoverable(entry, nowMs) && !recoveredIds.has(entry.message.id)
    ).length;

    setDeletedChatHistories((prev) => ({
      ...prev,
      [key]: (prev[key] || []).filter(
        (entry) =>
          isDeletedMessageRecoverable(entry, nowMs) && !recoveredIds.has(entry.message.id)
      ),
    }));

    const uid = auth.currentUser?.uid;
    if (uid && recoverable.length > 0) {
      const batch = writeBatch(db);
      recoverable.slice(0, 200).forEach(({ message }) => {
        const safeId = `del_${uid}_${message.id}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
        batch.set(doc(db, 'heartlink_messages', safeId), {
          id: safeId,
          conversationKey: key,
          ownerId: uid,
          ownerUid: uid,
          senderUid: uid,
          text: (message.text || message.media?.title || 'Mensagem').slice(0, 2000),
          isDeleted: false,
          recoveredAtMs: nowMs,
          updatedAt: serverTimestamp(),
        });
      });
      batch.commit().catch(() => {});
    }

    if (remainingCount === 0) {
      setShowChatDeletedRecovery(false);
    }
    setChatActionFeedback(
      recoverable.length > 1
        ? `${recoverable.length} mensagens recuperadas!`
        : 'Mensagem recuperada!'
    );
  };

  const handleToggleSelectChatMessage = (msgId: string) => {
    setChatActionFeedback(null);
    setSelectedChatMessageIds((prev) =>
      prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId]
    );
  };

  const handleSelectAllChatMessages = () => {
    if (selectedChatMessageIds.length === currentChatMessages.length) {
      setSelectedChatMessageIds([]);
    } else {
      setSelectedChatMessageIds(currentChatMessages.map((m) => m.id));
    }
  };

  const handleDeleteRoomMessagesByIds = (messageIds: string[]) => {
    if (messageIds.length === 0) return;
    const idsSet = new Set(messageIds);
    const deletedItems = datingRoomMessages.filter((m) => idsSet.has(m.id));
    if (activeDatingRoomPartner) {
      archiveDeletedRoomMessages(activeDatingRoomPartner.id, deletedItems);
    }
    setDatingRoomMessages((prev) =>
      prev.filter((m) => {
        if (idsSet.has(m.id) && m.media && sharedRoomMedia?.id === m.media.id) {
          handleCloseSharedRoomMedia();
        }
        return !idsSet.has(m.id);
      })
    );
    ephemeralRoomChannelRef.current?.postMessage({
      type: 'room_ephemeral_delete',
      messageIds,
    });
    setSelectedRoomMessageIds((prev) => prev.filter((id) => !idsSet.has(id)));
    setActiveRoomMessageMenuId(null);
    if (selectedRoomMessageIds.length <= messageIds.length) {
      setRoomMultiSelectMode(false);
    }
  };

  const handleClearRoomMessages = () => {
    if (activeDatingRoomPartner && datingRoomMessages.length > 0) {
      archiveDeletedRoomMessages(activeDatingRoomPartner.id, datingRoomMessages);
    }
    setDatingRoomMessages([]);
    setActiveRoomMessageMenuId(null);
    setRoomMultiSelectMode(false);
    setSelectedRoomMessageIds([]);
    setShowRoomDotsMenu(false);
  };

  const handleRecoverDeletedRoomMessages = (targetMessageIds?: string[]) => {
    if (!activeDatingRoomPartner) return;
    const partnerId = activeDatingRoomPartner.id;
    const nowMs = Date.now();
    const entries = deletedRoomMessagesByPartner[partnerId] || [];
    const targetSet = targetMessageIds ? new Set(targetMessageIds) : null;
    const recoverable = entries.filter(
      (entry) =>
        isDeletedMessageRecoverable(entry, nowMs) &&
        (!targetSet || targetSet.has(entry.message.id))
    );
    if (recoverable.length === 0) {
      setDeletedRoomMessagesByPartner((prev) => ({
        ...prev,
        [partnerId]: (prev[partnerId] || []).filter((entry) =>
          isDeletedMessageRecoverable(entry, nowMs)
        ),
      }));
      return;
    }

    const recoveredIds = new Set(recoverable.map((entry) => entry.message.id));
    setDatingRoomMessages((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const restored = recoverable
        .map((entry) => entry.message)
        .filter((msg) => !existingIds.has(msg.id));
      return [...prev, ...restored];
    });

    const remainingCount = entries.filter(
      (entry) => isDeletedMessageRecoverable(entry, nowMs) && !recoveredIds.has(entry.message.id)
    ).length;

    setDeletedRoomMessagesByPartner((prev) => ({
      ...prev,
      [partnerId]: (prev[partnerId] || []).filter(
        (entry) =>
          isDeletedMessageRecoverable(entry, nowMs) && !recoveredIds.has(entry.message.id)
      ),
    }));

    if (remainingCount === 0) {
      setShowRoomDeletedRecovery(false);
    }
  };

  const handleToggleSelectRoomMessage = (msgId: string) => {
    setSelectedRoomMessageIds((prev) =>
      prev.includes(msgId) ? prev.filter((id) => id !== msgId) : [...prev, msgId]
    );
  };

  return (
    <div className="relative bg-[#fdeef4] text-[#171717] rounded-[30px] overflow-hidden shadow-xl border border-pink-200/80 max-w-5xl w-full mx-auto mb-6 pb-8">
      <style>{`
        @keyframes heart-bubble-float {
          0% { transform: translateY(0) scale(0.55) rotate(-10deg); opacity: 0; }
          18% { opacity: 0.95; }
          80% { opacity: 0.85; }
          100% { transform: translateY(-105px) scale(1.18) rotate(14deg); opacity: 0; }
        }
        @keyframes heart-pulse-glow {
          0%, 100% { transform: scale(1); filter: drop-shadow(0 3px 10px rgba(244, 63, 94, 0.45)); }
          50% { transform: scale(1.06); filter: drop-shadow(0 5px 18px rgba(244, 63, 94, 0.8)); }
        }
        .animate-heart-pulse-glow {
          animation: heart-pulse-glow 2.2s ease-in-out infinite;
        }
        @keyframes heart-toast-fade {
          0% { opacity: 0; transform: translate(-50%, -6px) scale(0.92); }
          14% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          82% { opacity: 1; transform: translate(-50%, 0) scale(1); }
          100% { opacity: 0; transform: translate(-50%, -6px) scale(0.95); }
        }
        .animate-heart-toast-fade {
          animation: heart-toast-fade 2.1s ease-in-out forwards;
        }
      `}</style>

      {/* ===================================================================== */}
      {/* 1. HERO BANNER HEARTLINK COM SILHUETA PÔR-DO-SOL E LINHA CORAÇÃO      */}
      {/* ===================================================================== */}
      <div className="relative w-full min-h-[235px] sm:min-h-[260px] bg-gradient-to-r from-[#0a0f2c] via-[#3b1245] to-[#b51a4e] text-white overflow-hidden">
        {/* Imagem de Fundo Pôr-do-Sol Romântico com Silhueta à Direita */}
        <img
          src="https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1200&q=85"
          alt="HeartLink Conexões Autênticas"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-right opacity-55 mix-blend-luminosity pointer-events-none"
        />
        {/* Gradientes Atmosféricos (Azul-Noite à Esquerda, Pôr-do-Sol Magenta/Dourado à Direita) */}
        <div className="absolute inset-0 pointer-events-none bg-[linear-gradient(95deg,rgba(10,14,42,0.96)_0%,rgba(28,14,56,0.88)_46%,rgba(168,24,78,0.55)_76%,rgba(245,98,72,0.35)_100%)]" />
        {/* Brilho Solar Suave à Direita */}
        <div className="absolute right-[14%] top-[38%] w-32 h-32 rounded-full pointer-events-none blur-2xl bg-[radial-gradient(circle,rgba(255,210,110,0.85)_0%,rgba(255,65,120,0)_72%)]" />

        {/* Arco Rosa Superior Esquerdo */}
        <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-gradient-to-br from-[#ff1e6d] to-[#c8004b] opacity-85 pointer-events-none blur-[1px]" />

        {/* Silhueta Artística do Casal ao Pôr-do-Sol + Fita Luminosa em Forma de Coração */}
        <svg
          viewBox="0 0 500 240"
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          preserveAspectRatio="xMaxYMid slice"
        >
          <defs>
            <linearGradient id="hlRibbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff4785" stopOpacity="0.2" />
              <stop offset="50%" stopColor="#ff7aa8" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.95" />
            </linearGradient>
            <radialGradient id="hlSunGlow" cx="76%" cy="56%" r="22%">
              <stop offset="0%" stopColor="#fff3b0" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#ff8c42" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#9b0f48" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* Sol no horizonte entre o casal */}
          <circle cx="385" cy="138" r="52" fill="url(#hlSunGlow)" />
          {/* Silhueta estilizada do casal frente a frente */}
          <path
            d="M312 240 L315 162 C317 142 332 132 350 130 C344 118 344 98 353 86 C363 73 382 75 388 90 C391 98 389 107 386 114 C383 122 374 128 368 134 C381 139 390 156 392 182 L395 240 Z"
            fill="#140613"
            opacity="0.92"
          />
          <path
            d="M396 240 L400 174 C402 152 414 142 428 139 C418 131 410 116 413 101 C416 86 432 80 445 88 C458 96 466 118 462 142 C459 158 452 174 454 240 Z"
            fill="#140613"
            opacity="0.92"
          />
          {/* Linha luminosa com laço de coração na base direita */}
          <path
            d="M 275 232 Q 338 190 398 206 T 450 194 C 442 182 436 168 446 160 C 455 153 464 162 464 170 C 464 162 474 154 482 162 C 490 170 482 186 464 198 C 478 202 492 192 500 184"
            fill="none"
            stroke="url(#hlRibbonGrad)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>

        {/* Conteúdo Principal do Hero Banner */}
        <div className="relative z-10 px-4 sm:px-6 pt-3.5 pb-9 flex flex-col items-start">
          {/* Botão Voltar Rosa no Canto Superior Esquerdo */}
          <div className="w-full flex items-center justify-between">
            {onBackToExplore ? (
              <button
                type="button"
                onClick={onBackToExplore}
                aria-label="Voltar ao Explore"
                className="w-11 h-9 rounded-xl bg-gradient-to-b from-[#ff2e74] to-[#d90452] hover:from-[#ff4785] hover:to-[#e6005c] border-[1.5px] border-white/85 text-white flex items-center justify-center shadow-[0_4px_12px_rgba(217,4,82,0.5)] cursor-pointer transition"
              >
                <ArrowLeft className="w-5 h-5 stroke-[2.6]" />
              </button>
            ) : (
              <div className="h-9" />
            )}

            {/* Saldo de Créditos & Identidade MF no Topo Direito */}
            <div className="flex items-center gap-1.5">
              {currentUserMfCode && (
                <span className="h-8 px-2.5 rounded-full bg-black/35 backdrop-blur-md border border-white/25 text-white text-[11px] font-black inline-flex items-center">
                  {currentUserMfCode}
                </span>
              )}
              <button
                type="button"
                onClick={() => openSubscriptionModal(null)}
                className="h-8 px-3 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-md border border-white/25 text-amber-300 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition tabular-nums"
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>{creditsBalance.toFixed(1)} Cr</span>
              </button>
            </div>
          </div>

          {/* Logótipo Duplo Coração + HeartLink + Subtítulo */}
          <div className="mt-2 flex items-center gap-2.5 sm:gap-3.5 max-w-[78%] sm:max-w-[65%]">
            {/* Ícone Coração Estilizado Branco e Rosa */}
            <svg
              viewBox="0 0 64 60"
              className="w-14 h-14 sm:w-16 sm:h-16 shrink-0 drop-shadow-[0_4px_10px_rgba(255,20,100,0.45)]"
            >
              <path
                d="M32 52 C32 52 10 38 10 21 C10 12 17 6 25 6 C29 6 33 8 35 12 C37 8 41 6 45 6 C53 6 58 13 56 22 C54 32 39 44 32 52 Z"
                fill="none"
                stroke="#ffffff"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M27 54 C35 47 50 36 53 24 C54 18 51 13 46 13 C42 13 38 16 36 20"
                fill="none"
                stroke="#ff1668"
                strokeWidth="4.8"
                strokeLinecap="round"
              />
            </svg>

            <div>
              <h1 className="text-3xl sm:text-4xl font-black italic tracking-tight leading-none drop-shadow-sm">
                <span className="text-white">Heart</span>
                <span className="text-[#ff1e6d]">Link</span>
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm font-medium text-white/95 leading-snug drop-shadow-xs">
                Conexões autênticas para
                <br />
                amizade, namoro e casamento.
              </p>
            </div>
          </div>

          {/* Botão Call-to-Action: Explorar Agora → */}
          <button
            type="button"
            onClick={() =>
              profilesExploreRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="mt-4 ml-4 sm:ml-6 h-10 px-6 rounded-full bg-gradient-to-r from-[#ff4d88] via-[#ff1668] to-[#e6005c] hover:brightness-110 active:scale-95 border border-pink-200/65 text-white font-extrabold text-sm inline-flex items-center gap-2 shadow-[0_6px_18px_rgba(255,22,104,0.55)] cursor-pointer transition"
          >
            <span>Explorar Agora</span>
            <ArrowRight className="w-4 h-4 stroke-[2.6]" />
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* CORPO SUPERIOR COM CARTÕES DE ATALHO, CONEXÕES CONFIRMADAS E SELOS    */}
      {/* ===================================================================== */}
      <div className="relative z-20 -mt-5 bg-[#fdeef4] rounded-t-[28px] px-2.5 sm:px-4 pt-3.5 space-y-3">
        {/* 1. FAIXA DE 4 CARTÕES DE ATALHO (Conversas | Sala de Namoro | Chat P2P | Criar Perfil) */}
        <div className="bg-[#fff7fa] p-2.5 rounded-[26px] border border-pink-100 shadow-[0_8px_22px_rgba(214,6,70,0.08)] grid grid-cols-4 gap-2 sm:gap-3">
          {/* Conversas */}
          <button
            type="button"
            onClick={() => setShowNotificationsModal(true)}
            className="relative bg-gradient-to-b from-white to-[#fff0f5] hover:to-[#ffe4ee] border border-pink-200/70 rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-xs cursor-pointer transition group"
          >
            <span className="absolute -top-1.5 right-1.5 sm:right-2.5 min-w-[22px] h-[22px] px-1 rounded-full bg-[#e6192e] text-white text-[11px] font-black flex items-center justify-center shadow-sm">
              {Math.max(2, unreadNotificationsCount)}
            </span>
            <MessageCircle className="w-6 h-6 text-[#c91248] stroke-[2] group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#1c0b12] leading-tight text-center">
              Conversas
            </span>
          </button>

          {/* Sala de Namoro */}
          <button
            type="button"
            onClick={() => startDatingRoomMeeting(profiles[0])}
            className="bg-gradient-to-b from-white to-[#fff0f5] hover:to-[#ffe4ee] border border-pink-200/70 rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-xs cursor-pointer transition group"
          >
            <Video className="w-6 h-6 text-[#c91248] stroke-[2] group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#1c0b12] leading-tight text-center">
              Sala de Namoro
            </span>
          </button>

          {/* Chat P2P */}
          <button
            type="button"
            onClick={() => handleOpenP2PRoom('Sala Chat P2P Coração 💚')}
            className="bg-gradient-to-b from-white to-[#fff0f5] hover:to-[#ffe4ee] border border-pink-200/70 rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-xs cursor-pointer transition group"
          >
            <Users className="w-6 h-6 text-[#5e1127] stroke-[2] group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#1c0b12] leading-tight text-center">
              Chat P2P
            </span>
          </button>

          {/* Criar Perfil */}
          <button
            type="button"
            onClick={() => setShowCreateProfileModal(true)}
            className="bg-gradient-to-b from-[#ff3b7f] via-[#f50d60] to-[#d4044e] hover:brightness-105 border border-pink-300/60 rounded-2xl py-3 px-1.5 flex flex-col items-center justify-center gap-1.5 shadow-[0_6px_16px_rgba(235,10,85,0.35)] text-white cursor-pointer transition group"
          >
            <Plus className="w-6 h-6 text-white stroke-[2.5] group-hover:scale-105 transition-transform" />
            <span className="text-[11px] sm:text-xs font-extrabold text-white leading-tight text-center">
              Criar Perfil
            </span>
          </button>
        </div>

        {/* 2. CARTÃO CONEXÕES CONFIRMADAS (136 Amizades | 56 Namoros | 18 Casamentos) */}
        <div className="relative rounded-[26px] p-3.5 sm:p-4 text-white shadow-[0_10px_26px_rgba(160,10,75,0.25)] overflow-hidden bg-[linear-gradient(125deg,#0b1336_0%,#261139_42%,#8e0c4e_76%,#ff0f6b_100%)]">
          {/* Arco luminoso rosa no canto direito */}
          <div className="absolute -right-10 -bottom-10 w-52 h-52 rounded-full bg-gradient-to-tl from-[#ff2a7a] to-transparent opacity-60 pointer-events-none" />

          <div className="relative z-10 flex items-center gap-3 mb-3">
            <button
              type="button"
              onClick={() => handleOpenBondsCategory('all')}
              aria-label="Ver conexões confirmadas"
              className="w-11 h-11 rounded-2xl bg-gradient-to-b from-[#ff3b7f] to-[#d90452] border border-pink-200/70 flex items-center justify-center shadow-[0_0_16px_rgba(255,40,115,0.65)] shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-6 h-6 text-white" />
            </button>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white tracking-tight leading-tight">
                Conexões Confirmadas
              </h2>
              <p className="text-xs text-pink-100/90 font-medium">
                Pessoas reais, conexões seguras
              </p>
            </div>
          </div>

          <div className="relative z-10 grid grid-cols-3 gap-2.5 sm:gap-3">
            {/* Amizades (136) */}
            <button
              type="button"
              onClick={() => handleOpenBondsCategory('amizade')}
              className="bg-[#e3f9f1] hover:bg-[#d3f5e8] rounded-[20px] py-3 px-2 flex flex-col items-center justify-center shadow-md cursor-pointer transition group"
            >
              <div className="w-11 h-11 rounded-full bg-[#09b86b] text-white flex items-center justify-center shadow-xs mb-1.5 group-hover:scale-105 transition-transform">
                <Users className="w-5 h-5" />
              </div>
              <div className="font-black text-2xl sm:text-3xl text-[#111827] leading-none tabular-nums">
                {bondCounts.amizades}
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1">
                <span className="text-[11px] sm:text-xs font-extrabold text-[#111827]">
                  Amizades
                </span>
                <span className="w-4 h-4 rounded-full bg-[#09b86b] text-white flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                </span>
              </div>
            </button>

            {/* Namoros (56) */}
            <button
              type="button"
              onClick={() => handleOpenBondsCategory('namoro')}
              className="bg-[#fceaf0] hover:bg-[#fadce6] rounded-[20px] py-3 px-2 flex flex-col items-center justify-center shadow-md cursor-pointer transition group"
            >
              <div className="w-11 h-11 rounded-full bg-[#f50d60] text-white flex items-center justify-center shadow-xs mb-1.5 group-hover:scale-105 transition-transform">
                <Heart className="w-5 h-5 stroke-[2.4]" />
              </div>
              <div className="font-black text-2xl sm:text-3xl text-[#111827] leading-none tabular-nums">
                {bondCounts.namoros}
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1">
                <span className="text-[11px] sm:text-xs font-extrabold text-[#111827]">
                  Namoros
                </span>
                <span className="w-4 h-4 rounded-full bg-[#f50d60] text-white flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                </span>
              </div>
            </button>

            {/* Casamentos (18) */}
            <button
              type="button"
              onClick={() => handleOpenBondsCategory('casamento')}
              className="bg-[#fdf2f4] hover:bg-[#fbe4e8] rounded-[20px] py-3 px-2 flex flex-col items-center justify-center shadow-md cursor-pointer transition group"
            >
              <div className="w-11 h-11 rounded-full bg-[#f50d60] text-white flex items-center justify-center shadow-xs mb-1.5 group-hover:scale-105 transition-transform">
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5 text-white"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M9 4h6l2 3-5 3-5-3 2-3z" />
                  <circle cx="12" cy="15" r="5" />
                </svg>
              </div>
              <div className="font-black text-2xl sm:text-3xl text-[#111827] leading-none tabular-nums">
                {bondCounts.casamentos}
              </div>
              <div className="mt-1.5 flex items-center justify-center gap-1">
                <span className="text-[11px] sm:text-xs font-extrabold text-[#111827]">
                  Casamentos
                </span>
                <span className="w-4 h-4 rounded-full bg-[#f50d60] text-white flex items-center justify-center shrink-0">
                  <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* 3. FAIXA DE CONFIANÇA (Perfis Verificados | Privacidade e Segurança | Pessoas Reais) */}
        <div className="bg-[#fff7fa] border border-pink-100 rounded-[24px] py-3.5 px-2 shadow-[0_6px_18px_rgba(214,6,70,0.06)] grid grid-cols-3 divide-x divide-pink-200/80">
          <div className="px-2 flex flex-col items-center justify-center text-center gap-1.5">
            <ShieldCheck className="w-6 h-6 text-[#f50d60] stroke-[2.2]" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#111827] leading-tight">
              Perfis Verificados
            </span>
          </div>

          <div className="px-2 flex flex-col items-center justify-center text-center gap-1.5">
            <Lock className="w-6 h-6 text-[#f50d60] stroke-[2.2]" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#111827] leading-tight">
              Privacidade
              <br />e Segurança
            </span>
          </div>

          <div className="px-2 flex flex-col items-center justify-center text-center gap-1.5">
            <BadgeCheck className="w-6 h-6 text-[#f50d60] stroke-[2.2]" />
            <span className="text-[11px] sm:text-xs font-extrabold text-[#111827] leading-tight">
              Pessoas
              <br />
              Reais
            </span>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 4. BARRA COMPACTA DE PESQUISA E FILTROS (UMA SÓ SECÇÃO)               */}
        {/* ===================================================================== */}
        <div
          ref={profilesExploreRef}
          className="bg-white p-2.5 sm:p-3 rounded-[22px] border border-pink-100 shadow-2xs space-y-2"
        >
          {/* StandardModuleSearchBar: MF Code + Geographic Search (Universal) */}
          <StandardModuleSearchBar
            value={standardSearch.filters}
            onChange={standardSearch.setFilters}
            onOpenByMfCode={standardSearch.handleOpenByMfCode}
            onToggleNearMe={standardSearch.handleToggleNearMe}
            nearMeActive={standardSearch.filters.nearMeOnly}
            isLocatingNearMe={standardSearch.isLocatingNearMe}
            nearMeResultCount={standardSearch.nearMeResultCount}
            currentUserId={null}
            onResetAll={standardSearch.handleResetAll}
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative sm:col-span-1">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Pesquisar nome ou cidade..."
                className="w-full h-9 pl-8.5 pr-3 bg-[#f8f9fa] rounded-xl text-xs text-neutral-800 placeholder:text-neutral-400 border border-neutral-200/90 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-1.5 sm:col-span-2">
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                aria-label="Filtrar por Género"
                className="h-9 px-2.5 bg-[#f8f9fa] rounded-xl text-xs font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="all">Género</option>
                <option value="feminino">Feminino</option>
                <option value="masculino">Masculino</option>
              </select>

              <select
                value={provinceFilter}
                onChange={(e) => setProvinceFilter(e.target.value)}
                aria-label="Filtrar por Província"
                className="h-9 px-2.5 bg-[#f8f9fa] rounded-xl text-xs font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="all">Província</option>
                {MOZAMBIQUE_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>

              <select
                value={objectiveFilter}
                onChange={(e) => setObjectiveFilter(e.target.value as HeartLinkObjective)}
                aria-label="Filtrar por Amizade, Namoro ou Matrimônio"
                className="h-9 px-2.5 bg-[#f8f9fa] rounded-xl text-xs font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="all">Todos</option>
                <option value="amizade">🤝 Amizade</option>
                <option value="namoro">💞 Namoro</option>
                <option value="matrimonio">💍 Matrimônio</option>
              </select>
            </div>
          </div>
        </div>

        {publishedProfileBanner && (
          <div className="p-3 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-between gap-2 shadow-md">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{publishedProfileBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setPublishedProfileBanner(null)}
              className="px-2 py-0.5 rounded-lg bg-black/20 hover:bg-black/30 text-white font-bold cursor-pointer shrink-0"
            >
              ✕
            </button>
          </div>
        )}

        {/* ===================================================================== */}
        {/* 3. LISTA VERTICAL DE PERFIS (1 CARD POR LINHA ATÉ ROLAR EM BAIXO)     */}
        {/* ===================================================================== */}
        <div className="grid grid-cols-1 gap-6">
          {filteredProfiles.length > 0 ? (
            filteredProfiles.map((p) => {
              const isLiked = likedIds.includes(p.id);
              const isQyfOpen = expandedQyfProfileIds.includes(p.id);
              const primaryIntention: HeartLinkIntention =
                objectiveFilter !== 'all' && p.intentions.includes(objectiveFilter)
                  ? objectiveFilter
                  : p.intentions[0] || 'amizade';

              return (
                <div
                  key={p.id}
                  className="group bg-gradient-to-b from-[#1a2442] via-[#10172b] to-[#0b1020] rounded-[30px] border-[1.5px] border-white/25 overflow-hidden shadow-[0_14px_34px_rgba(11,16,32,0.34)] hover:shadow-[0_18px_40px_rgba(11,16,32,0.46)] transition-all flex flex-col"
                >
                  {/* Topo: Fotografia Limpa com Borda Inferior Arredondada */}
                  <div className="relative aspect-[4/3.85] w-full bg-[#151e36] rounded-b-[28px] overflow-hidden border-b border-white/15 shrink-0">
                    <img
                      src={p.photo}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Ponto de estado no canto superior esquerdo (sem texto) */}
                    <div className="absolute top-4 left-4 z-10">
                      <span
                        className={`block w-4 h-4 rounded-full ${
                          p.isOnline
                            ? 'bg-[#00e640] shadow-[0_0_10px_#00e640]'
                            : 'bg-neutral-400/85 border border-white/40'
                        }`}
                      />
                    </div>

                    {/* Botão circular de favorito no canto superior direito */}
                    <button
                      type="button"
                      onClick={() => toggleLike(p.id)}
                      aria-label={`Marcar ${p.name} como favorito`}
                      className="absolute top-3.5 right-3.5 z-10 w-11 h-11 rounded-full bg-[#10172b]/55 hover:bg-[#10172b]/80 active:scale-90 backdrop-blur-xs border-[1.5px] border-white/60 text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <Heart
                        className={`w-5 h-5 ${
                          isLiked ? 'fill-rose-500 text-rose-500' : 'text-white stroke-[2.2]'
                        }`}
                      />
                    </button>

                    {/* Painel KYF (Know Your Friend) sob clique — recolhível */}
                    {isQyfOpen && (
                      <div className="absolute inset-0 z-20 bg-[#0d1224]/92 backdrop-blur-md p-4 flex flex-col justify-between text-white animate-fadeIn">
                        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-neutral-950 text-[11px] font-black tracking-wide inline-flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 fill-neutral-950" />
                            <span>KYF · Perfil</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCardQyf(p.id)}
                            aria-label="Fechar descrição KYF"
                            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-xs cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="my-auto py-2 space-y-2 overflow-y-auto no-scrollbar">
                          <div className="font-black text-sm sm:text-base text-white leading-tight">
                            {p.name}, {p.age} anos
                          </div>
                          <div className="text-xs text-amber-300 font-bold">
                            {p.profession} · {p.city}
                          </div>
                          <p className="text-xs text-white/90 leading-relaxed">
                            {p.bio}
                          </p>
                          <div className="pt-1 flex flex-wrap gap-1.5">
                            {ALL_HEARTLINK_INTENTIONS.map((intent) => {
                              const isActive = p.intentions.includes(intent);
                              return (
                                <span
                                  key={intent}
                                  className={`px-2.5 py-1 rounded-full text-[10.5px] font-extrabold border inline-flex items-center gap-1 ${
                                    isActive
                                      ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                                      : 'bg-white/10 border-white/15 text-white/60'
                                  }`}
                                >
                                  <span>{formatIntentionLabel(intent)}</span>
                                  {isActive && <span>✓</span>}
                                </span>
                              );
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={buildSafetyShareUrl({
                              moduleName: 'HeartLink',
                              subjectName: `${p.name}, ${p.age} anos`,
                              details: [
                                `Profissão: ${p.profession}`,
                                `Perfil Verificado: ${p.verified ? 'Sim' : 'Em verificação'}`,
                                'Encontro em local público recomendado',
                              ],
                              location: `${p.city} (${p.province})`,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Partilhar dados do encontro com amigo/familiar (SOS)"
                            className="flex-1 h-8 px-2.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/50 text-[11px] font-extrabold text-amber-200 flex items-center justify-center gap-1 cursor-pointer transition"
                          >
                            <Share2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Encontro SOS</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => toggleCardQyf(p.id)}
                            className="flex-1 h-8 rounded-full bg-white/15 hover:bg-white/25 text-xs font-extrabold text-white cursor-pointer transition"
                          >
                            Recolher KYF
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Base Escura do Card: Espaçamento, Tipografia e Padding Idênticos à Referência */}
                  <div className="px-5 pt-4 pb-5 flex flex-col gap-3.5 text-white flex-1 justify-between">
                    <div className="space-y-2.5">
                      {/* Linha 1: Nome, Idade | Badge do Interesse */}
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="font-extrabold text-[22px] sm:text-xl text-white tracking-tight leading-none truncate">
                          {p.name}, {p.age}
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="h-6 w-px bg-white/25 shrink-0" />
                          <button
                            type="button"
                            onClick={() => toggleCardQyf(p.id)}
                            title={formatProfileInterestsSummary(p.intentions)}
                            className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#2c1d11] to-[#3f2811] border-[1.5px] border-[#f59e0b] shadow-[0_0_12px_rgba(245,158,11,0.26)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {primaryIntention === 'amizade' ? (
                              <Users className="w-4 h-4 text-[#f59e0b] shrink-0" />
                            ) : primaryIntention === 'namoro' ? (
                              <Heart className="w-4 h-4 text-[#f59e0b] shrink-0" />
                            ) : (
                              <Gem className="w-4 h-4 text-[#f59e0b] shrink-0" />
                            )}
                            <span className="text-[13px] font-bold text-white leading-none">
                              {formatIntentionName(primaryIntention)}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Linha 2: Cidade | Profissão */}
                      <div className="flex items-center gap-3 text-[15px] sm:text-sm text-white/95 min-w-0">
                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          <MapPin className="w-4 h-4 text-[#f97316] shrink-0" />
                          <span className="font-medium">{p.city}</span>
                        </div>
                        <span className="h-4 w-px bg-white/30 shrink-0" />
                        <div className="inline-flex items-center gap-1.5 min-w-0">
                          <Briefcase className="w-4 h-4 text-[#94a3b8] shrink-0" />
                          <span className="font-medium truncate">{p.profession}</span>
                        </div>
                      </div>
                    </div>

                    {/* Linha 3: Botões Pill Chat e KYF com Padding Generoso */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => handleContactClick(p)}
                        className="h-12 px-5 active:scale-95 rounded-full bg-gradient-to-r from-[#f21b54] to-[#d90b42] hover:from-[#ff255e] hover:to-[#e50e48] text-white text-[15px] font-extrabold border border-rose-400/40 shadow-[0_6px_18px_rgba(240,25,81,0.42)] cursor-pointer transition flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-5 h-5 stroke-[2.4] shrink-0" />
                        <span>Chat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCardQyf(p.id)}
                        aria-expanded={isQyfOpen}
                        className={`h-12 px-5 active:scale-95 rounded-full text-[15px] font-black cursor-pointer transition flex items-center justify-center gap-2 border-[1.5px] ${
                          isQyfOpen
                            ? 'bg-[#f59e0b] text-neutral-950 border-amber-300 shadow-[0_0_18px_rgba(245,158,11,0.55)]'
                            : 'bg-gradient-to-r from-[#1c1926] via-[#2d2217] to-[#1c1926] hover:from-[#26202b] hover:to-[#382919] text-[#fbbf24] border-[#f59e0b] shadow-[0_0_16px_rgba(245,158,11,0.32)]'
                        }`}
                      >
                        <Zap
                          className={`w-4.5 h-4.5 shrink-0 ${
                            isQyfOpen
                              ? 'text-neutral-950 fill-neutral-950'
                              : 'text-[#fbbf24] fill-[#fbbf24]'
                          }`}
                        />
                        <span>KYF</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full bg-white rounded-2xl border border-neutral-200 p-6 text-center space-y-2">
              <p className="text-xs font-black text-neutral-800">
                Nenhum perfil encontrado.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setProvinceFilter('all');
                  setGenderFilter('all');
                  setObjectiveFilter('all');
                }}
                className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                Limpar Filtros
              </button>
            </div>
          )}
          {hasMoreHeartLinkProfiles && (
            <div className="col-span-full pt-2 flex justify-center">
              <button
                type="button"
                disabled={loadingMoreHeartLinkProfiles}
                onClick={() => void loadMoreHeartLinkProfiles()}
                className="px-5 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 font-extrabold text-xs shadow-xs cursor-pointer disabled:opacity-60"
              >
                {loadingMoreHeartLinkProfiles ? 'A carregar...' : 'Carregar mais perfis'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 5. WIDGET FLUTUANTE: CORAÇÕES ON / OFF (MATCHING TABLET/MOBILE PRINT) */}
      {/* ===================================================================== */}
      <div className="fixed bottom-24 right-3 sm:right-5 z-30 flex flex-col items-center select-none">
        <div className="relative flex flex-col items-center">
          {heartsFloatingOn && (
            <div className="absolute -top-24 -left-3 -right-3 h-28 pointer-events-none">
              <span
                className="absolute bottom-2 left-[10%] text-lg"
                style={{ animation: 'heart-bubble-float 2.4s ease-in-out infinite' }}
              >
                💗
              </span>
              <span
                className="absolute bottom-4 left-[55%] text-2xl"
                style={{ animation: 'heart-bubble-float 2.7s ease-in-out 0.4s infinite' }}
              >
                ❤️
              </span>
              <span
                className="absolute bottom-0 left-[30%] text-base"
                style={{ animation: 'heart-bubble-float 2.1s ease-in-out 0.9s infinite' }}
              >
                ✨
              </span>
              <span
                className="absolute bottom-6 left-[72%] text-xl"
                style={{ animation: 'heart-bubble-float 2.9s ease-in-out 1.3s infinite' }}
              >
                💖
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setHeartsFloatingOn((prev) => !prev)}
            aria-label={
              heartsFloatingOn ? 'Desativar animação de corações' : 'Ativar animação de corações'
            }
            className="relative w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-gradient-to-b from-[#ff4d8d] via-[#f01468] to-[#d60646] text-white flex items-center justify-center shadow-[0_6px_18px_rgba(220,6,70,0.45)] border-[2.5px] border-white animate-heart-pulse-glow cursor-pointer"
          >
            <svg viewBox="0 0 24 24" fill="white" className="w-6 h-6">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
            <span
              className={`absolute bottom-0 right-0 w-3.5 h-3.5 border-2 border-white rounded-full ${
                heartsFloatingOn ? 'bg-emerald-500' : 'bg-neutral-400'
              }`}
            />
          </button>
          <span className="mt-1 text-[8.5px] font-black uppercase tracking-wide text-[#c8004b] bg-white px-2.5 py-0.5 rounded-full shadow-xs border border-rose-200">
            {heartsFloatingOn ? 'CORAÇÕES ON' : 'CORAÇÕES OFF'}
          </span>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODAL: CONEXÕES CONFIRMADAS (AMIZADES, NAMOROS, CASAMENTOS)           */}
      {/* ===================================================================== */}
      {showBondsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conexões Confirmadas HeartLink"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl border border-pink-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="font-black text-base text-neutral-900">
                  📊 Conexões Confirmadas no HeartLink
                </h3>
                <p className="text-xs text-neutral-500">
                  Vínculos validados por confirmação bilateral entre membros verificados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBondsModal(false)}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category filter tabs */}
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'amizade', label: `👥 Amizades (${bondCounts.amizades})` },
                  { id: 'namoro', label: `💞 Namoros (${bondCounts.namoros})` },
                  { id: 'casamento', label: `💍 Casamentos (${bondCounts.casamentos})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveBondCategory(tab.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition ${
                    activeBondCategory === tab.id
                      ? 'bg-rose-600 text-white'
                      : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* List of confirmed bonds */}
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {filteredBonds.map((b) => (
                <div
                  key={b.id}
                  className="p-3.5 rounded-2xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="text-[10px] font-black uppercase text-rose-700 bg-white px-2 py-0.5 rounded-md border border-rose-200">
                      {b.type}
                    </span>
                    <h4 className="font-black text-sm text-neutral-900 mt-1">
                      {b.user1} &amp; {b.user2}
                    </h4>
                    <p className="text-[11px] text-neutral-500">
                      📍 {b.city} • Confirmado em {b.date}
                    </p>
                  </div>
                  <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-xl shrink-0">
                    100% Mútuo ✓
                  </span>
                </div>
              ))}
            </div>

            {/* Form to confirm new bond */}
            <form
              onSubmit={handleAddConfirmedBond}
              className="p-3.5 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-2.5"
            >
              <div className="text-xs font-black text-neutral-800">
                + Registar Nova Conexão Confirmada
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={newBondCategory}
                  onChange={(e) =>
                    setNewBondCategory(e.target.value as 'amizade' | 'namoro' | 'casamento')
                  }
                  className="h-9 px-2.5 rounded-xl bg-white border border-neutral-300 text-xs font-bold"
                >
                  <option value="amizade">👥 Amizade</option>
                  <option value="namoro">💞 Namoro</option>
                  <option value="casamento">💍 Casamento</option>
                </select>
                <input
                  type="text"
                  value={newBondPartner}
                  onChange={(e) => setNewBondPartner(e.target.value)}
                  placeholder="Nome do(a) parceiro(a)"
                  className="h-9 px-2.5 rounded-xl bg-white border border-neutral-300 text-xs font-semibold"
                />
                <input
                  type="text"
                  value={newBondCity}
                  onChange={(e) => setNewBondCity(e.target.value)}
                  placeholder="Cidade"
                  className="h-9 px-2.5 rounded-xl bg-white border border-neutral-300 text-xs font-semibold"
                />
              </div>
              <button
                type="submit"
                className="w-full h-9 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer transition"
              >
                Confirmar Vínculo Bilateral
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CRIAR PERFIL HEARTLINK (FOTO DE PERFIL + VERIFICAÇÃO SEGURANÇA)*/}
      {/* ===================================================================== */}
      {showCreateProfileModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Perfil HeartLink"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <form
            onSubmit={handleCreateProfileSubmit}
            className="bg-white rounded-3xl max-w-md w-full p-4 sm:p-5 space-y-3.5 shadow-2xl border border-pink-100 max-h-[92vh] overflow-y-auto"
          >
            {/* Header + Resumo de Progresso até à Publicação */}
            <div className="flex items-center justify-between border-b border-pink-100 pb-3">
              <div>
                <h3 className="font-black text-base text-neutral-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>Cadastro de Perfil HeartLink</span>
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Complete a Foto de Perfil e a Verificação de Segurança para publicar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  handleCloseProfileLiveCamera();
                  setShowCreateProfileModal(false);
                }}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Indicador Visual das 3 Etapas até à Publicação */}
            <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-extrabold">
              <div
                className={`px-2 py-1.5 rounded-xl border flex items-center justify-center gap-1 ${
                  newProfSelfieUrl && newProfSelfieVerified
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                <Camera className="w-3.5 h-3.5 shrink-0" />
                <span>1. Foto Perfil {newProfSelfieVerified ? '✓' : '*'}</span>
              </div>
              <div
                className={`px-2 py-1.5 rounded-xl border flex items-center justify-center gap-1 ${
                  newProfName.trim().length >= 2 && newProfBio.trim().length >= 8
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-neutral-50 border-neutral-200 text-neutral-700'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>
                  2. Dados {newProfName.trim().length >= 2 && newProfBio.trim().length >= 8 ? '✓' : '*'}
                </span>
              </div>
              <div
                className={`px-2 py-1.5 rounded-xl border flex items-center justify-center gap-1 ${
                  Boolean(newProfOtpExpected && newProfOtpInput.trim() === newProfOtpExpected) &&
                  Boolean(newProfBiFileName) &&
                  newProfSafetyAccepted
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>
                  3. Segurança{' '}
                  {Boolean(newProfOtpExpected && newProfOtpInput.trim() === newProfOtpExpected) &&
                  Boolean(newProfBiFileName) &&
                  newProfSafetyAccepted
                    ? '✓'
                    : '*'}
                </span>
              </div>
            </div>

            {/* =============================================================== */}
            {/* ETAPA 1: FOTO DE PERFIL (TIRAR FOTO OU SELECIONAR / PUXAR FOTO) */}
            {/* =============================================================== */}
            <div className="p-3 rounded-2xl bg-rose-50/75 border border-rose-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-rose-950 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>1. Foto de Perfil *</span>
                </span>
                {newProfSelfieVerified && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                    Foto Verificada ✓
                  </span>
                )}
              </div>

              {/* Hidden file inputs for Camera and Gallery */}
              <input
                ref={profileCameraFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="user"
                onChange={(e) => handleNewProfileSelfieUpload(e, 'camera')}
                className="hidden"
              />
              <input
                ref={profileGalleryFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => handleNewProfileSelfieUpload(e, 'gallery')}
                className="hidden"
              />

              {/* Live WebRTC Camera Capture Box with 3-2-1 Countdown & Preview/Retake */}
              {showProfileCameraCapture ? (
                <div className="rounded-2xl overflow-hidden bg-neutral-950 border border-rose-300 p-3 space-y-2.5">
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-black">
                    <video
                      ref={profileCameraVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${
                        profileCamFacing === 'user' ? 'scale-x-[-1]' : ''
                      } ${profileCamPhase === 'preview' ? 'hidden' : ''}`}
                    />
                    {profileCamPhase === 'preview' && profileDraftPhotoUrl && (
                      <img
                        src={profileDraftPhotoUrl}
                        alt="Pré-visualização da foto capturada"
                        className="w-full h-full object-cover"
                      />
                    )}

                    {/* Contagem regressiva 3-2-1 sobre o visor */}
                    {profileCamPhase === 'countdown' && profileCountdown !== null && (
                      <div
                        aria-live="assertive"
                        className="absolute inset-0 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white"
                      >
                        <span className="text-xs font-bold tracking-wide text-amber-200">
                          Prepare-se...
                        </span>
                        <span className="text-7xl font-black tabular-nums leading-none drop-shadow-lg motion-safe:transition-transform motion-safe:duration-150">
                          {profileCountdown}
                        </span>
                      </div>
                    )}

                    {/* Rótulo discreto no modo pré-visualização */}
                    {profileCamPhase === 'preview' && (
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 py-2 text-white text-[11px] font-bold">
                        Gostou da foto? Pode usar agora ou voltar a tirar.
                      </div>
                    )}

                    {/* Botão alternar câmara (Frontal / Exterior) durante visualização ao vivo */}
                    {profileCamPhase === 'live' && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleOpenProfileLiveCamera(
                            profileCamFacing === 'user' ? 'environment' : 'user'
                          )
                        }
                        aria-label="Alternar câmara frontal ou traseira"
                        className="absolute top-2 right-2 min-h-[36px] px-2.5 rounded-xl bg-black/65 hover:bg-black/80 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{profileCamFacing === 'user' ? 'Frontal' : 'Exterior'}</span>
                      </button>
                    )}
                  </div>

                  {profileCameraError && (
                    <p className="text-[11px] text-rose-300 font-bold">{profileCameraError}</p>
                  )}

                  {profileCamPhase === 'preview' ? (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleRetakeProfilePhoto}
                        className="min-h-[44px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Voltar a tirar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleConfirmProfilePhoto()}
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>Usar esta foto</span>
                      </button>
                    </div>
                  ) : profileCamPhase === 'countdown' ? (
                    <button
                      type="button"
                      onClick={handleCancelProfileCountdown}
                      className="w-full min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancelar contagem</span>
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCapturePhotoFromLiveCamera}
                        className="min-h-[44px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>Tirar Foto (3s)</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCloseProfileLiveCamera}
                        className="min-h-[44px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white border-2 border-dashed border-rose-400 flex items-center justify-center shrink-0 shadow-2xs">
                    {newProfSelfieUrl ? (
                      <img
                        src={newProfSelfieUrl}
                        alt="Pré-visualização da Foto de Perfil"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Camera className="w-6 h-6 text-rose-400" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-[11px] text-neutral-700 font-semibold leading-snug">
                      {newProfSelfieStatus ? (
                        <span className="text-emerald-700 font-extrabold block">
                          {newProfSelfieStatus}
                        </span>
                      ) : (
                        'Tire uma selfie agora ou selecione/puxe uma foto da sua galeria.'
                      )}
                      {newProfPhotoSourceLabel && (
                        <span className="text-[10px] text-neutral-500 block truncate">
                          {newProfPhotoSourceLabel}
                        </span>
                      )}
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleOpenProfileLiveCamera()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-2xs transition"
                      >
                        <Camera className="w-3.5 h-3.5 shrink-0" />
                        <span>Tirar Foto</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => profileGalleryFileInputRef.current?.click()}
                        className="h-8.5 px-3 rounded-xl bg-white hover:bg-rose-100/60 text-rose-900 border border-rose-300 font-extrabold text-[11px] inline-flex items-center gap-1.5 cursor-pointer transition"
                      >
                        <Upload className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                        <span>Puxar da Galeria</span>
                      </button>

                      {newProfSelfieUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setNewProfSelfieUrl('');
                            setNewProfSelfieVerified(false);
                            setNewProfSelfieStatus(null);
                            setNewProfPhotoSourceLabel(null);
                          }}
                          className="h-8.5 px-2.5 rounded-xl bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold text-[10.5px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Trocar</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* =============================================================== */}
            {/* ETAPA 2: DADOS PÚBLICOS DO PERFIL                               */}
            {/* =============================================================== */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Nome *
                  </label>
                  <input
                    type="text"
                    value={newProfName}
                    onChange={(e) => setNewProfName(e.target.value)}
                    placeholder="Ex: Marta Mondlane"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Idade (+18) *
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={85}
                    value={newProfAge}
                    onChange={(e) => setNewProfAge(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Género
                  </label>
                  <select
                    value={newProfGender}
                    onChange={(e) => setNewProfGender(e.target.value as 'feminino' | 'masculino')}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  >
                    <option value="feminino">Feminino</option>
                    <option value="masculino">Masculino</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Província
                  </label>
                  <select
                    value={newProfProvince}
                    onChange={(e) => setNewProfProvince(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  >
                    {MOZAMBIQUE_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Cidade
                  </label>
                  <input
                    type="text"
                    value={newProfCity}
                    onChange={(e) => setNewProfCity(e.target.value)}
                    placeholder="Ex: Maputo"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                    Profissão
                  </label>
                  <input
                    type="text"
                    value={newProfProfession}
                    onChange={(e) => setNewProfProfession(e.target.value)}
                    placeholder="Ex: Arquitecta"
                    className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                  Interesse no HeartLink (Amizade, Namoro ou Matrimônio)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'amizade', label: '🤝 Amizade' },
                      { id: 'namoro', label: '💞 Namoro' },
                      { id: 'matrimonio', label: '💍 Matrimônio' },
                    ] as const
                  ).map((item) => {
                    const selected = newProfIntentions.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleToggleNewProfileIntention(item.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
                          selected
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-neutral-50 text-neutral-700 border-neutral-200'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                  Biografia &amp; Interesses *
                </label>
                <textarea
                  rows={2}
                  value={newProfBio}
                  onChange={(e) => setNewProfBio(e.target.value)}
                  placeholder="Fale um pouco sobre si, o que valoriza e o que procura..."
                  className="w-full p-2.5 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                />
              </div>
            </div>

            {/* =============================================================== */}
            {/* ETAPA 3: VERIFICAÇÃO DE SEGURANÇA (+18, OTP & ANTI-PERFIL FALSO)*/}
            {/* =============================================================== */}
            <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-neutral-900">
                  <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>3. Etapa de Verificação de Segurança *</span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-extrabold inline-flex items-center gap-1">
                  <Lock className="w-2.5 h-2.5 text-rose-600" />
                  <span>100% Privado</span>
                </span>
              </div>

              <p className="text-[10.5px] text-neutral-600 leading-snug">
                Proteção contra perfis falsos, burlas e sequestros. Os seus documentos e telefone{' '}
                <strong>nunca são exibidos publicamente</strong> no perfil.
              </p>

              {/* Contacto Privado + Validação OTP */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-bold text-neutral-700 block">
                  Telemóvel Privado (+258) &amp; Código OTP *
                </label>
                <div className="grid grid-cols-12 gap-1.5">
                  <input
                    type="tel"
                    value={newProfPrivatePhone}
                    onChange={(e) => setNewProfPrivatePhone(e.target.value)}
                    placeholder="84 / 85 / 86 / 87..."
                    className="col-span-6 h-9 px-2.5 rounded-xl bg-white border border-neutral-300 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={handleSendProfileSecurityOtp}
                    className="col-span-3 h-9 px-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10.5px] font-extrabold cursor-pointer transition"
                  >
                    Verificar OTP
                  </button>
                  <input
                    type="text"
                    maxLength={4}
                    value={newProfOtpInput}
                    onChange={(e) => setNewProfOtpInput(e.target.value)}
                    placeholder="OTP"
                    className="col-span-3 h-9 px-2 rounded-xl bg-white border border-neutral-300 text-center font-mono text-xs font-black"
                  />
                </div>
                {newProfOtpHint && (
                  <p className="text-[10.5px] font-extrabold text-emerald-700">{newProfOtpHint}</p>
                )}
              </div>

              {/* Documento de Identidade (+18) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="text-[10.5px] font-bold text-neutral-700 block mb-1">
                    Nº de BI / Passaporte (+18) *
                  </label>
                  <input
                    type="text"
                    value={newProfPrivateBi}
                    onChange={(e) => setNewProfPrivateBi(e.target.value)}
                    placeholder="Ex: 110100456789M"
                    className="w-full h-9 px-2.5 rounded-xl bg-white border border-neutral-300 text-xs font-mono uppercase font-bold"
                  />
                </div>

                <div>
                  <label className="text-[10.5px] font-bold text-neutral-700 block mb-1">
                    Foto do Documento (BI Frente) *
                  </label>
                  <label className="h-9 px-2.5 rounded-xl border border-dashed border-rose-400 bg-white hover:bg-rose-50/50 flex items-center justify-center gap-1.5 text-[11px] font-bold text-neutral-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span className="truncate">
                      {newProfBiFileName ? `✓ ${newProfBiFileName}` : 'Anexar BI Frente *'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      onChange={(e) => setNewProfBiFileName(e.target.files?.[0]?.name || '')}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Compromisso de Segurança */}
              <label className="flex items-start gap-2 p-2 rounded-xl bg-white border border-rose-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newProfSafetyAccepted}
                  onChange={(e) => setNewProfSafetyAccepted(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-rose-600 shrink-0"
                />
                <span className="text-[10.5px] font-semibold text-neutral-700 leading-snug">
                  Confirmo ser maior de 18 anos, que a foto de perfil é minha e comprometo-me com
                  encontros respeitosos e seguros sem perfis falsos ou burlas. *
                </span>
              </label>
            </div>

            {createProfileError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {createProfileError}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md cursor-pointer transition flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Publicar Perfil Verificado</span>
            </button>
          </form>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: ATIVAR / RECARREGAR 100 CRÉDITOS (100 MT) — SEM TEXTOS LONGOS  */}
      {/* ===================================================================== */}
      {showPaymentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inscrição Mensal HeartLink 100 Créditos"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-neutral-100">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-neutral-900">
                👑 HeartLink VIP ({MONTHLY_SUBSCRIPTION_PRICE_MT} MT)
              </h3>
              <button
                type="button"
                onClick={closePaymentModal}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* MOBILE MONEY INPUT DIRETO (ZERO TEXTOS DESCRITIVOS LONGOS) */}
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPayMethod('mpesa')}
                  className={`py-2.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    selectedPayMethod === 'mpesa'
                      ? 'bg-red-600 text-white'
                      : 'bg-neutral-100 text-neutral-800'
                  }`}
                >
                  M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPayMethod('emola')}
                  className={`py-2.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    selectedPayMethod === 'emola'
                      ? 'bg-orange-500 text-white'
                      : 'bg-neutral-100 text-neutral-800'
                  }`}
                >
                  e-Mola
                </button>
              </div>
              <input
                type="tel"
                value={payPhoneInput}
                onChange={(e) => setPayPhoneInput(e.target.value)}
                placeholder="84 / 85 / 86 / 87 123 4567"
                className="w-full h-11 px-3.5 rounded-xl bg-neutral-50 border border-neutral-300 text-sm font-bold text-neutral-900 outline-none focus:border-rose-500"
              />
            </div>

            {paymentError && (
              <div className="p-3 rounded-xl text-xs font-bold bg-red-50 text-red-800 border border-red-200">
                {paymentError}
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirmPayment}
              className="w-full h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md cursor-pointer transition-colors"
            >
              Confirmar {MONTHLY_SUBSCRIPTION_PRICE_MT} MT
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: SALA DE NAMORO EM VÍDEO (DESIGN MOBILE LIMPO & SEM REPETIÇÕES) */}
      {/* ===================================================================== */}
      {activeDatingRoomPartner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sala de Namoro HeartLink Meeting"
          className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-0 sm:p-3"
        >
          <div className="bg-[#0e0509] text-white sm:rounded-3xl max-w-4xl w-full h-[100dvh] sm:h-[88vh] overflow-hidden shadow-2xl border-0 sm:border border-rose-500/35 flex flex-col relative">
            <input
              ref={roomGalleryInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={(e) => handleRoomGalleryFileUpload(e, false)}
              className="hidden"
            />
            <input
              ref={roomCameraCaptureInputRef}
              type="file"
              accept="image/*"
              capture={cameraFacingMode}
              onChange={(e) => handleRoomGalleryFileUpload(e, true)}
              className="hidden"
            />
            <input
              ref={roomCameraVideoInputRef}
              type="file"
              accept="video/*"
              capture={cameraFacingMode}
              onChange={(e) => handleRoomGalleryFileUpload(e, true)}
              className="hidden"
            />

            {/* Top Bar da Sala de Namoro: Botão Menu Atalhos | Seletor de Par | Tempo | Participantes/Sala | Fechar */}
            <div className="h-12 sm:h-14 px-2 sm:px-4 bg-[#22070d] border-b border-white/10 flex items-center justify-between gap-1 sm:gap-2.5 shrink-0 z-30 overflow-hidden">
              <div className="flex items-center gap-1 sm:gap-2 min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !datingRoomShortcutsMenuOpen;
                    if (nextOpen) {
                      closeAllRoomDrawers();
                    }
                    setDatingRoomShortcutsMenuOpen(nextOpen);
                  }}
                  aria-label="Menu de atalhos da Sala de Namoro"
                  aria-expanded={datingRoomShortcutsMenuOpen}
                  className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full border-2 border-amber-400 flex items-center justify-center cursor-pointer transition shrink-0 shadow-[0_0_12px_rgba(245,158,11,0.35)] ${
                    datingRoomShortcutsMenuOpen
                      ? 'bg-[#351018] text-amber-400'
                      : 'bg-[#280b11] hover:bg-[#351018] text-amber-400'
                  }`}
                >
                  {datingRoomShortcutsMenuOpen ? (
                    <ChevronUp className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                  ) : (
                    <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
                  )}
                </button>

                <select
                  value={activeDatingRoomPartner.id}
                  onChange={(e) => {
                    const nextPartner = profiles.find((p) => p.id === e.target.value);
                    if (nextPartner) handleSwitchDatingPartner(nextPartner);
                  }}
                  aria-label="Escolher par na Sala de Namoro"
                  className="h-8 sm:h-10 px-2.5 sm:px-3.5 rounded-full bg-[#381820]/90 border border-white/15 text-[11px] sm:text-sm font-bold text-white outline-none cursor-pointer min-w-0 flex-1 max-w-[128px] sm:max-w-[240px] truncate"
                >
                  {profiles.map((prof) => (
                    <option key={prof.id} value={prof.id} className="text-neutral-900">
                      {prof.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
                <div className="h-8 sm:h-10 px-2 sm:px-3 rounded-full bg-[#381820]/90 border border-white/15 text-[11px] sm:text-xs font-extrabold text-white tabular-nums inline-flex items-center gap-1 sm:gap-1.5 shrink-0">
                  <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full bg-emerald-400 shrink-0" />
                  <span>{formatDuration(datingRoomElapsedSeconds)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextState = !datingRoomShowInvite;
                    closeAllRoomDrawers();
                    setDatingRoomShortcutsMenuOpen(false);
                    setDatingRoomInviteCopied(false);
                    setDatingRoomShowInvite(nextState);
                    if (nextState) {
                      void createOrPersistInteractiveRoomInDb({
                        roomId: datingRoomInviteId,
                        moduleKey: 'heartlink',
                        moduleLabel: 'HeartLink',
                        roomTitle: `HeartLink · ${activeDatingRoomPartner.name}`,
                        accentTheme: 'heartlink',
                        hostName: activeDatingRoomPartner.name,
                        hostAvatarUrl: activeDatingRoomPartner.photo,
                        initialItems: [
                          {
                            id: `hl_partner_${activeDatingRoomPartner.id}`,
                            type: 'photo',
                            title: activeDatingRoomPartner.name,
                            url: activeDatingRoomPartner.photo,
                          },
                        ],
                      }).catch(() => {});
                    }
                  }}
                  aria-label="Convidar para a sala"
                  className={`h-8 sm:h-10 px-2 sm:px-2.5 rounded-full border text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer transition shrink-0 ${
                    datingRoomShowInvite
                      ? 'bg-amber-500 text-neutral-950 border-amber-300'
                      : 'bg-[#381820]/90 hover:bg-[#461e28] border-white/15 text-amber-300'
                  }`}
                >
                  <Link2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="hidden sm:inline">Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextState = !datingRoomShowParticipants;
                    closeAllRoomDrawers();
                    setDatingRoomShortcutsMenuOpen(false);
                    setDatingRoomShowParticipants(nextState);
                  }}
                  aria-label="Participantes na sala"
                  className={`h-8 sm:h-10 px-2 sm:px-3 rounded-full border-[1.5px] text-[11px] sm:text-xs font-extrabold text-white tabular-nums inline-flex items-center gap-1 sm:gap-1.5 cursor-pointer transition shadow-[0_0_10px_rgba(245,158,11,0.25)] shrink-0 ${
                    datingRoomShowParticipants
                      ? 'bg-amber-500 text-neutral-950 border-amber-300'
                      : 'bg-[#381820]/90 hover:bg-[#461e28] border-amber-400'
                  }`}
                >
                  <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span>{Math.max(12, profiles.filter((p) => p.isOnline).length)}</span>
                </button>

                <button
                  type="button"
                  onClick={closeDatingRoomMeeting}
                  aria-label="Sair da Sala de Namoro"
                  className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#381820]/90 hover:bg-white/20 border border-white/10 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Palco Principal de Vídeo & Área de Visualização Compartilhada */}
            <div className="relative flex-1 overflow-hidden bg-black flex">
              <div
                ref={videoStageContainerRef}
                className="relative flex-1 h-full overflow-hidden flex items-center justify-center"
              >
                {activeStageFocus === 'media' && sharedRoomMedia ? (
                  /* ÁREA DE VISUALIZAÇÃO COMPARTILHADA NO PALCO PRINCIPAL (FOTOS / ITENS / VÍDEOS) */
                  <div className="relative w-full h-full bg-[#090306] flex flex-col items-center justify-center">
                    {sharedRoomMedia.type === 'video' ? (
                      <video
                        ref={sharedVideoPlayerRef}
                        key={sharedRoomMedia.url}
                        src={sharedRoomMedia.url}
                        controls
                        autoPlay
                        playsInline
                        onPlay={() => handleSharedVideoPlaybackEvent('play')}
                        onPause={() => handleSharedVideoPlaybackEvent('pause')}
                        onSeeked={() => handleSharedVideoPlaybackEvent('seek')}
                        className="w-full h-full max-h-full object-contain bg-black"
                      />
                    ) : (
                      <img
                        src={sharedRoomMedia.url}
                        alt={sharedRoomMedia.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain bg-black"
                      />
                    )}

                    {/* Barra Compacta da Mídia Partilhada posicionada em baixo para nunca sobrepor os quadrados superiores */}
                    <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 bg-black/75 backdrop-blur-md border border-white/20 rounded-xl px-2.5 py-1 shadow-lg max-w-[92%]">
                      <span className="text-[11px] sm:text-xs font-black text-white truncate max-w-[130px] sm:max-w-[220px]">
                        {sharedRoomMedia.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => setDatingRoomShowGallery(true)}
                        className="h-6 sm:h-7 px-2 rounded-lg bg-white/15 hover:bg-white/25 text-[10.5px] sm:text-[11px] font-black text-amber-300 cursor-pointer transition shrink-0"
                      >
                        Galeria
                      </button>
                      <button
                        type="button"
                        onClick={handleCloseSharedRoomMedia}
                        aria-label="Fechar mídia compartilhada"
                        className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center cursor-pointer transition shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ) : activeStageFocus === 'local' ? (
                  /* CÂMARA DO UTILIZADOR EM DESTAQUE NO PALCO PRINCIPAL (APÓS TROCA ATIVADA) */
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setStageFocus(sharedRoomMedia ? 'media' : 'partner')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setStageFocus(sharedRoomMedia ? 'media' : 'partner');
                      }
                    }}
                    aria-label="Voltar ao vídeo principal"
                    className="relative w-full h-full bg-[#090306] flex items-center justify-center overflow-hidden cursor-pointer"
                  >
                    {datingRoomCamOn && (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        onLoadedMetadata={() => {
                          setLocalCameraReady(true);
                          setLocalCameraStatus('live');
                        }}
                        onCanPlay={() => {
                          setLocalCameraReady(true);
                          setLocalCameraStatus('live');
                        }}
                        className={`absolute inset-0 w-full h-full object-cover ${
                          cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                        } ${
                          localCameraReady && localCameraStatus === 'live'
                            ? 'opacity-100'
                            : 'opacity-0 pointer-events-none'
                        }`}
                      />
                    )}
                    {datingRoomCamOn && !datingRoomShortcutsMenuOpen && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSwitchCameraFacingMode();
                        }}
                        aria-label={
                          cameraFacingMode === 'user'
                            ? 'Mudar para câmara exterior (traseira)'
                            : 'Mudar para câmara frontal'
                        }
                        title={
                          cameraFacingMode === 'user'
                            ? 'Mudar para câmara exterior (traseira)'
                            : 'Mudar para câmara frontal'
                        }
                        className="absolute top-2.5 left-2.5 z-20 w-8 h-8 rounded-full bg-black/65 hover:bg-amber-500 hover:text-neutral-950 text-white border border-white/25 flex items-center justify-center cursor-pointer transition shadow-md"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(!datingRoomCamOn || !localCameraReady || localCameraStatus !== 'live') && (
                      <div
                        className={`relative z-10 flex flex-col items-center justify-center gap-2.5 px-3 max-w-full transition-all ${
                          datingRoomShortcutsMenuOpen ? 'pl-36 sm:pl-0' : ''
                        }`}
                      >
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-gradient-to-br from-rose-500 to-pink-700 border-2 border-white/40 flex items-center justify-center text-lg sm:text-xl font-black text-white shadow-xl shrink-0">
                          {(currentUserName || 'E').slice(0, 1).toUpperCase()}
                        </div>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleCapturePhotoFromRoomCamera();
                          }}
                          className="h-8 sm:h-9 px-3 sm:px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[11px] sm:text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition shadow-lg shrink-0"
                        >
                          <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                          <span>Fotografar</span>
                        </button>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none" />
                  </div>
                ) : (
                  /* PALCO PRINCIPAL PADRÃO: OUTRA PARTICIPANTE EM DESTAQUE */
                  <>
                    <img
                      src={activeDatingRoomPartner.photo}
                      alt={activeDatingRoomPartner.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />
                  </>
                )}

                {/* Quadrado Secundário Arrastável e Redimensionável (Par ou Mídia Partilhada — arraste para mover, alça inferior para redimensionar, toque troca o destaque) */}
                {sharedRoomMedia && (
                  <div
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => handlePipPointerDown('partner', 'drag', e)}
                    onPointerMove={handlePipPointerMove}
                    onPointerUp={(e) =>
                      handlePipPointerUpOrCancel(
                        'partner',
                        () => setStageFocus(activeStageFocus === 'media' ? 'partner' : 'media'),
                        e
                      )
                    }
                    onPointerCancel={(e) =>
                      handlePipPointerUpOrCancel('partner', () => {}, e)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setStageFocus(activeStageFocus === 'media' ? 'partner' : 'media');
                      }
                    }}
                    title="Arraste para mover, puxe o canto para redimensionar ou toque para alternar destaque"
                    style={{
                      left: partnerPipBox.x === null ? 10 : `${partnerPipBox.x}px`,
                      top: `${partnerPipBox.y}px`,
                      width: `${partnerPipBox.w}px`,
                      height: `${partnerPipBox.h}px`,
                    }}
                    className={`absolute z-20 rounded-2xl overflow-hidden border-2 bg-black/85 select-none touch-none cursor-grab active:cursor-grabbing ${
                      activePipInteraction === 'partner'
                        ? 'border-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.55)] scale-[1.02]'
                        : 'border-white/40 hover:border-amber-400 shadow-xl transition-[box-shadow,border-color] duration-150'
                    }`}
                  >
                    {/* Botão rápido de redimensionar tamanho */}
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => handleCyclePipSize('partner', e)}
                      aria-label="Alternar tamanho do quadrado secundário"
                      title="Alternar tamanho (Pequeno / Médio / Grande)"
                      className="absolute top-1 right-1 z-20 w-5 h-5 rounded-full bg-black/75 hover:bg-amber-500 hover:text-neutral-950 text-amber-300 border border-white/30 flex items-center justify-center cursor-pointer transition shadow-sm"
                    >
                      <Maximize2 className="w-2.5 h-2.5 stroke-[2.5]" />
                    </button>

                    {activeStageFocus === 'media' ? (
                      <>
                        <img
                          src={activeDatingRoomPartner.photo}
                          alt={activeDatingRoomPartner.name}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          className="w-full h-full object-cover pointer-events-none"
                        />
                        <div className="absolute inset-x-0 bottom-0 pl-1.5 pr-6 py-0.5 bg-black/70 text-[10px] font-black text-white truncate pointer-events-none">
                          {activeDatingRoomPartner.name.split(' ')[0]}
                        </div>
                      </>
                    ) : (
                      <>
                        {sharedRoomMedia.type === 'video' ? (
                          <video
                            src={sharedRoomMedia.url}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        ) : (
                          <img
                            src={sharedRoomMedia.url}
                            alt={sharedRoomMedia.title}
                            referrerPolicy="no-referrer"
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                        )}
                        <span className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-black/70 text-amber-300 flex items-center justify-center pointer-events-none">
                          {sharedRoomMedia.type === 'video' ? (
                            <Play className="w-2.5 h-2.5 fill-current" />
                          ) : (
                            <ImageIcon className="w-2.5 h-2.5" />
                          )}
                        </span>
                        <div className="absolute inset-x-0 bottom-0 pl-1.5 pr-6 py-0.5 bg-black/70 text-[9.5px] font-black text-amber-200 truncate pointer-events-none">
                          {sharedRoomMedia.title}
                        </div>
                      </>
                    )}

                    {/* Alça de Redimensionamento Contínuo (Canto Inferior Direito) */}
                    <div
                      role="presentation"
                      onPointerDown={(e) => handlePipPointerDown('partner', 'resize', e)}
                      onPointerMove={handlePipPointerMove}
                      onPointerUp={(e) =>
                        handlePipPointerUpOrCancel('partner', () => {}, e)
                      }
                      onPointerCancel={(e) =>
                        handlePipPointerUpOrCancel('partner', () => {}, e)
                      }
                      title="Arraste para redimensionar"
                      className="absolute bottom-0 right-0 z-30 w-6 h-6 flex items-end justify-end p-1 cursor-nwse-resize touch-none"
                    >
                      <span className="w-3 h-3 border-r-2 border-b-2 border-amber-300 rounded-br-xs opacity-95" />
                    </div>
                  </div>
                )}

                {/* Menu Flutuante Compacto de Atalhos em Grelha 2 Colunas (Nunca vaza na base nem sobrepõe o PiP) */}
                {datingRoomShortcutsMenuOpen && (
                  <div className="absolute top-2 left-2 z-30 w-[206px] sm:w-[236px] rounded-2xl bg-[#240910]/95 backdrop-blur-xl border-[1.5px] border-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.35)] p-1.5 sm:p-2 grid grid-cols-2 gap-1.5">
                    {/* 1. Chat */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomShowChat;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomShowChat(next);
                        if (next) setUnreadDatingChatCount(0);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-between gap-1 cursor-pointer transition ${
                        datingRoomShowChat
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white shadow-inner'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <MessageCircle className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20 shrink-0" />
                        <span className="truncate">Chat</span>
                      </span>
                      {unreadDatingChatCount > 0 && (
                        <span className="w-4 h-4 rounded-full bg-amber-400 text-neutral-950 text-[9px] font-black flex items-center justify-center shrink-0">
                          {unreadDatingChatCount}
                        </span>
                      )}
                    </button>

                    {/* 2. Coração */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !showMobileReactionsMenu;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        handleSendReactionInDatingRoom('❤️');
                        setShowMobileReactionsMenu(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        showMobileReactionsMenu
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Coração</span>
                    </button>

                    {/* 3. Câmara */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomShowCameraPanel;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomShowCameraPanel(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        datingRoomShowCameraPanel || cameraOnMainStage
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <Camera className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Câmara</span>
                    </button>

                    {/* 4. Galeria */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomShowGallery;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomShowGallery(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        datingRoomShowGallery || Boolean(sharedRoomMedia)
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Galeria</span>
                    </button>

                    {/* 5. KYF */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomQyfOpen;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomQyfOpen(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        datingRoomQyfOpen
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">KYF</span>
                    </button>

                    {/* 6. Confirmar */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !showConfirmOptionsMenu;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setShowConfirmOptionsMenu(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center justify-between gap-1 cursor-pointer transition ${
                        showConfirmOptionsMenu || datingRoomMatchConfirmed
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Handshake className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">Confirmar</span>
                      </span>
                      {datingRoomConfirmedType && (
                        <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                      )}
                    </button>

                    {/* 7. Presentes */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomShowGifts;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomShowGifts(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        datingRoomShowGifts
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <Gift className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Presentes</span>
                    </button>

                    {/* 8. Mais */}
                    <button
                      type="button"
                      onClick={() => {
                        const next = !datingRoomShowMore;
                        closeAllRoomDrawers();
                        setDatingRoomShortcutsMenuOpen(false);
                        setDatingRoomShowMore(next);
                      }}
                      className={`h-8.5 sm:h-9 px-2.5 rounded-xl text-[11px] sm:text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                        datingRoomShowMore
                          ? 'bg-gradient-to-r from-amber-500/40 via-amber-600/25 to-amber-700/15 border border-amber-400/70 text-white'
                          : 'bg-[#2f0d15]/90 hover:bg-amber-500/20 border border-white/10 text-white'
                      }`}
                    >
                      <MoreHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span className="truncate">Mais</span>
                    </button>
                  </div>
                )}

                {/* Banner Flutuante Efêmero de Presente / Coração na Sala (Auto-desaparece suavemente sem ficar suspenso) */}
                {activeRoomGiftBanner && !datingRoomShortcutsMenuOpen && (
                  <button
                    key={`${activeRoomGiftBanner.emoji}-${activeRoomGiftBanner.label}`}
                    type="button"
                    onClick={() => setActiveRoomGiftBanner(null)}
                    onAnimationEnd={() => setActiveRoomGiftBanner(null)}
                    className="animate-heart-toast-fade absolute top-2.5 left-1/2 z-20 px-3 py-1 rounded-full bg-[#240910]/90 backdrop-blur-md border border-amber-400 shadow-[0_0_16px_rgba(245,158,11,0.35)] flex items-center gap-1.5 cursor-pointer max-w-[60%] truncate"
                  >
                    <span className="text-sm sm:text-base shrink-0">{activeRoomGiftBanner.emoji}</span>
                    <span className="text-[11px] font-black text-amber-300 truncate">
                      {activeRoomGiftBanner.label}
                    </span>
                  </button>
                )}

                {/* Quadrado Picture-in-Picture (PiP) Arrastável — Suporta Toque/Arrasto Livre, Alternar Câmara e Swap entre Ecrãs */}
                {activeStageFocus === 'local' ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => handlePipPointerDown('local', 'drag', e)}
                    onPointerMove={handlePipPointerMove}
                    onPointerUp={(e) =>
                      handlePipPointerUpOrCancel(
                        'local',
                        () => setStageFocus(sharedRoomMedia ? 'media' : 'partner'),
                        e
                      )
                    }
                    onPointerCancel={(e) =>
                      handlePipPointerUpOrCancel('local', () => {}, e)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setStageFocus(sharedRoomMedia ? 'media' : 'partner');
                      }
                    }}
                    title="Arraste para mover ou toque para restaurar destaque"
                    style={{
                      ...(localPipBox.x === null
                        ? { right: 10 }
                        : { left: `${localPipBox.x}px` }),
                      top: `${localPipBox.y}px`,
                      width: `${localPipBox.w}px`,
                      height: `${localPipBox.h}px`,
                    }}
                    className={`absolute z-20 rounded-2xl overflow-hidden bg-[#180910]/90 backdrop-blur-md flex items-center justify-center select-none touch-none cursor-grab active:cursor-grabbing border-2 ${
                      activePipInteraction === 'local'
                        ? 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.6)] scale-[1.02]'
                        : 'border-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.35)] transition-[box-shadow,border-color] duration-150'
                    }`}
                  >
                    <span className="absolute top-1.5 left-1.5 z-10 w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm pointer-events-none" />

                    {/* Botões rápidos no canto do PiP: Minimizar câmara e Ocultar câmara */}
                    <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStageFocus(sharedRoomMedia ? 'media' : 'partner');
                        }}
                        aria-label="Minimizar minha câmara"
                        title="Minimizar minha câmara"
                        className="w-6 h-6 rounded-full bg-black/75 hover:bg-amber-500 hover:text-neutral-950 text-white border border-white/30 flex items-center justify-center cursor-pointer transition shadow-sm"
                      >
                        <Minimize2 className="w-3 h-3 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setStageFocus(sharedRoomMedia ? 'media' : 'partner');
                          setLocalPipHidden(true);
                        }}
                        aria-label="Ocultar minha câmara"
                        title="Ocultar minha câmara"
                        className="w-6 h-6 rounded-full bg-black/75 hover:bg-rose-600 text-white border border-white/30 flex items-center justify-center cursor-pointer transition shadow-sm"
                      >
                        <X className="w-3 h-3 stroke-[2.5]" />
                      </button>
                    </div>

                    <img
                      src={activeDatingRoomPartner.photo}
                      alt={activeDatingRoomPartner.name}
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover pointer-events-none"
                    />
                    <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[10px] font-black text-white truncate text-left pointer-events-none">
                      {activeDatingRoomPartner.name.split(' ')[0]}
                    </div>
                  </div>
                ) : localPipHidden ? (
                  <button
                    type="button"
                    onClick={() => setLocalPipHidden(false)}
                    aria-label="Reexibir quadrado da minha câmara"
                    title="Mostrar a minha câmara"
                    className="absolute top-2.5 right-2.5 z-20 h-8 px-2.5 rounded-full bg-[#240910]/90 hover:bg-[#3a101b] backdrop-blur-md border border-amber-400/80 text-amber-300 text-[10.5px] font-black inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>Eu</span>
                  </button>
                ) : (
                  <div
                    role="button"
                    tabIndex={0}
                    onPointerDown={(e) => handlePipPointerDown('local', 'drag', e)}
                    onPointerMove={handlePipPointerMove}
                    onPointerUp={(e) =>
                      handlePipPointerUpOrCancel(
                        'local',
                        () => setStageFocus('local'),
                        e
                      )
                    }
                    onPointerCancel={(e) =>
                      handlePipPointerUpOrCancel('local', () => {}, e)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setStageFocus('local');
                      }
                    }}
                    title="Arraste para mover ou toque para ampliar"
                    style={{
                      ...(localPipBox.x === null
                        ? { right: 10 }
                        : { left: `${localPipBox.x}px` }),
                      top: `${localPipBox.y}px`,
                      width: `${localPipBox.w}px`,
                      height: `${localPipBox.h}px`,
                    }}
                    className={`absolute z-20 rounded-2xl overflow-hidden bg-[#180910]/90 backdrop-blur-md flex items-center justify-center select-none touch-none cursor-grab active:cursor-grabbing border-2 ${
                      activePipInteraction === 'local'
                        ? 'border-amber-300 shadow-[0_0_22px_rgba(251,191,36,0.6)] scale-[1.02]'
                        : datingRoomMicOn && myVoiceLevel > 12
                          ? 'border-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.45)] transition-[box-shadow,border-color] duration-150'
                          : 'border-amber-400 shadow-[0_0_14px_rgba(245,158,11,0.35)] transition-[box-shadow,border-color] duration-150'
                    }`}
                  >
                    {/* Ponto Verde Online no Canto Superior Esquerdo */}
                    <span className="absolute top-1.5 left-1.5 z-10 w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-sm pointer-events-none" />

                    {/* Botões superiores do Card PiP: Alternar Câmara (Frontal/Traseira) + Botão "X" */}
                    <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSwitchCameraFacingMode();
                        }}
                        aria-label={
                          cameraFacingMode === 'user'
                            ? 'Mudar para câmara exterior (traseira)'
                            : 'Mudar para câmara frontal'
                        }
                        title={
                          cameraFacingMode === 'user'
                            ? 'Mudar para câmara exterior (traseira)'
                            : 'Mudar para câmara frontal'
                        }
                        className={`w-6 h-6 rounded-full border border-white/30 flex items-center justify-center cursor-pointer transition shadow-sm ${
                          cameraFacingMode === 'environment'
                            ? 'bg-amber-500 text-neutral-950'
                            : 'bg-black/75 hover:bg-amber-500 hover:text-neutral-950 text-white'
                        }`}
                      >
                        <RefreshCw className="w-3 h-3 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setLocalPipHidden(true);
                        }}
                        aria-label="Ocultar quadrado da minha câmara"
                        title="Ocultar minha câmara"
                        className="w-6 h-6 rounded-full bg-black/75 hover:bg-rose-600 text-white border border-white/30 flex items-center justify-center cursor-pointer transition shadow-sm"
                      >
                        <X className="w-3 h-3 stroke-[2.5]" />
                      </button>
                    </div>

                    {datingRoomCamOn && (
                      <video
                        ref={localVideoRef}
                        autoPlay
                        playsInline
                        muted
                        onLoadedMetadata={() => {
                          setLocalCameraReady(true);
                          setLocalCameraStatus('live');
                        }}
                        onCanPlay={() => {
                          setLocalCameraReady(true);
                          setLocalCameraStatus('live');
                        }}
                        className={`w-full h-full object-cover absolute inset-0 pointer-events-none ${
                          cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                        } ${
                          localCameraReady && localCameraStatus === 'live'
                            ? 'opacity-100'
                            : 'opacity-0'
                        }`}
                      />
                    )}

                    {(!datingRoomCamOn || !localCameraReady || localCameraStatus !== 'live') && (
                      <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-rose-500 to-pink-700 border border-white/40 flex items-center justify-center text-xs sm:text-sm font-black text-white shadow-md pointer-events-none">
                        {(currentUserName || 'E').slice(0, 1).toUpperCase()}
                      </div>
                    )}

                    {/* Legenda compacta e indicadores discretos */}
                    <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/65 flex items-center justify-between gap-1 pointer-events-none">
                      <span className="text-[9.5px] font-black text-white truncate">
                        Eu
                      </span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        {!datingRoomMicOn && (
                          <span className="w-3.5 h-3.5 rounded-full bg-red-600/90 text-white flex items-center justify-center">
                            <MicOff className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {(!datingRoomCamOn || localCameraStatus !== 'live') && (
                          <span className="w-3.5 h-3.5 rounded-full bg-black/75 text-white/85 flex items-center justify-center">
                            <VideoOff className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Gaveta Rápida de Câmara na Sala de Namoro */}
                {datingRoomShowCameraPanel && (
                  <div className="absolute inset-x-2 sm:inset-x-3 bottom-2.5 sm:bottom-3 z-30 bg-[#14060c]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                        <span className="text-xs font-black text-white">Câmara</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDatingRoomShowCameraPanel(false)}
                        aria-label="Fechar controlos de câmara"
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={handleCapturePhotoFromRoomCamera}
                        className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span>Fotografar (3s)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleStartVideoFromRoomCamera}
                        className="min-h-[44px] px-2.5 sm:px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer transition"
                      >
                        <Film className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                        <span>Gravar Vídeo (3s)</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleSwitchCameraFacingMode}
                        className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer transition ${
                          cameraFacingMode === 'environment'
                            ? 'bg-amber-500 text-neutral-950'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                        <span>{cameraFacingMode === 'user' ? 'Frontal' : 'Exterior'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLocalPipHidden(false);
                          setStageFocus(
                            cameraOnMainStage
                              ? sharedRoomMedia
                                ? 'media'
                                : 'partner'
                              : 'local'
                          );
                        }}
                        className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer transition ${
                          cameraOnMainStage
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/10 hover:bg-white/20 text-white'
                        }`}
                      >
                        <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{cameraOnMainStage ? 'No Palco' : 'Expandir'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (datingRoomCamOn && localCameraStatus === 'no_signal') {
                            setCameraRetryCount((c) => c + 1);
                          } else {
                            setDatingRoomCamOn((v) => !v);
                          }
                        }}
                        className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1.5 cursor-pointer transition col-span-2 sm:col-span-1 ${
                          datingRoomCamOn
                            ? 'bg-emerald-600/90 hover:bg-emerald-600 text-white'
                            : 'bg-red-600/90 hover:bg-red-600 text-white'
                        }`}
                      >
                        {datingRoomCamOn ? (
                          <>
                            <Video className="w-3.5 h-3.5 shrink-0" />
                            <span>Ligada</span>
                          </>
                        ) : (
                          <>
                            <VideoOff className="w-3.5 h-3.5 shrink-0" />
                            <span>Desligada</span>
                          </>
                        )}
                      </button>
                    </div>
                    {roomCaptureError && (
                      <p className="text-[11px] font-bold text-rose-300">{roomCaptureError}</p>
                    )}
                  </div>
                )}

                {/* Contagem regressiva 3-2-1 da Câmara / Vídeo na Sala de Namoro */}
                {roomCapturePhase === 'countdown' && roomCountdown !== null && (
                  <div
                    role="status"
                    aria-live="assertive"
                    className="absolute inset-0 z-40 bg-black/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-4 p-4 text-white"
                  >
                    <p className="text-sm font-extrabold text-amber-200">
                      {roomCaptureMode === 'video'
                        ? 'A iniciar gravação de vídeo em...'
                        : 'A tirar fotografia em...'}
                    </p>
                    <span className="text-8xl font-black tabular-nums leading-none drop-shadow-2xl motion-safe:transition-transform motion-safe:duration-150">
                      {roomCountdown}
                    </span>
                    <button
                      type="button"
                      onClick={() => resetRoomCaptureSession(true)}
                      className="min-h-[44px] px-5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                      <span>Cancelar</span>
                    </button>
                  </div>
                )}

                {/* Barra de Gravação Ao Vivo com Temporizador e Botão Parar */}
                {roomCapturePhase === 'recording' && (
                  <div className="absolute inset-x-3 bottom-3 z-40 rounded-2xl bg-[#14060c]/95 backdrop-blur-xl border border-rose-500/50 p-3 flex flex-wrap items-center justify-between gap-2.5 shadow-2xl">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="w-3 h-3 rounded-full bg-red-500 animate-pulse shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-xs font-black text-white">A gravar vídeo</span>
                      <span className="text-sm font-mono font-black tabular-nums text-amber-300">
                        {String(Math.floor(roomRecordingSeconds / 60)).padStart(2, '0')}:
                        {String(roomRecordingSeconds % 60).padStart(2, '0')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => resetRoomCaptureSession(true)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleStopRoomVideoRecording}
                        className="min-h-[48px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md"
                      >
                        <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span>Parar gravação</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Modal de Pré-visualização (Foto ou Vídeo) com Opção "Voltar a tirar / gravar" */}
                {roomCapturePhase === 'preview' && roomDraftMedia && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={
                      roomDraftMedia.type === 'video'
                        ? 'Pré-visualização do vídeo gravado'
                        : 'Pré-visualização da foto capturada'
                    }
                    className="absolute inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col p-3 sm:p-4 gap-3"
                  >
                    <div className="flex items-center justify-between gap-2 shrink-0">
                      <div>
                        <p className="text-sm font-black text-white">
                          {roomDraftMedia.type === 'video'
                            ? 'Pré-visualização do Vídeo'
                            : 'Pré-visualização da Foto'}
                        </p>
                        <p className="text-[11px] text-white/75">
                          Se não gostou, pode voltar a {roomDraftMedia.type === 'video' ? 'gravar' : 'tirar'} antes de partilhar na sala.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => resetRoomCaptureSession(true)}
                        aria-label="Fechar pré-visualização"
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex-1 min-h-0 rounded-2xl overflow-hidden bg-black border border-white/15 flex items-center justify-center">
                      {roomDraftMedia.type === 'video' ? (
                        <video
                          src={roomDraftMedia.url}
                          controls
                          playsInline
                          autoPlay
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <img
                          src={roomDraftMedia.url}
                          alt="Pré-visualização da foto da sala"
                          className="w-full h-full object-contain"
                        />
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleRetakeRoomCapture}
                        className="min-h-[48px] px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>
                          {roomDraftMedia.type === 'video'
                            ? 'Não gostei · Gravar de novo'
                            : 'Não gostei · Voltar a tirar'}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmRoomDraftMedia}
                        className="min-h-[48px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-md"
                      >
                        <Check className="w-4 h-4 shrink-0" />
                        <span>
                          {roomDraftMedia.type === 'video'
                            ? 'Usar e partilhar vídeo'
                            : 'Usar e partilhar foto'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Gaveta de Galeria na Área de Vídeo (Fotos, Itens e Vídeos para Assistir Juntos) */}
                {datingRoomShowGallery && (
                  <div className="absolute inset-x-2 sm:inset-x-3 bottom-2.5 sm:bottom-3 z-30 max-h-[68%] bg-[#14060c]/95 backdrop-blur-xl border border-white/20 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0 overflow-x-auto no-scrollbar">
                        {(
                          [
                            { id: 'all', label: 'Todos' },
                            { id: 'photo', label: 'Fotos / Itens' },
                            { id: 'video', label: 'Vídeos' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setGalleryFilterTab(tab.id)}
                            className={`h-7 sm:h-8 px-2 sm:px-2.5 rounded-xl text-[10.5px] sm:text-xs font-black whitespace-nowrap shrink-0 cursor-pointer transition ${
                              galleryFilterTab === tab.id
                                ? 'bg-rose-600 text-white'
                                : 'bg-white/10 hover:bg-white/20 text-white/80'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-auto">
                        <button
                          type="button"
                          onClick={handleCapturePhotoFromRoomCamera}
                          className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] sm:text-xs font-black whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition"
                        >
                          <Camera className="w-3.5 h-3.5 shrink-0" />
                          <span>Câmara</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => roomGalleryInputRef.current?.click()}
                          className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[10.5px] sm:text-xs font-black whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer transition"
                        >
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span>Puxar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDatingRoomShowGallery(false)}
                          aria-label="Fechar galeria"
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0 flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 overflow-y-auto pr-0.5">
                      {filteredGalleryItems.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleShareMediaToRoom(item)}
                          className="group relative h-24 sm:h-32 rounded-xl overflow-hidden bg-black/60 border border-white/15 hover:border-amber-400 text-left cursor-pointer transition"
                        >
                          {item.type === 'video' ? (
                            <video
                              src={item.url}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover opacity-85 group-hover:opacity-100 transition"
                            />
                          ) : (
                            <img
                              src={item.url}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-90 group-hover:opacity-100 transition"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent flex flex-col justify-between p-2">
                            <span
                              className={`self-start px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 ${
                                item.type === 'video'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-white/20 backdrop-blur-xs text-white'
                              }`}
                            >
                              {item.type === 'video' ? (
                                <>
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  <span>Vídeo</span>
                                </>
                              ) : (
                                <>
                                  <ImageIcon className="w-2.5 h-2.5" />
                                  <span>Foto</span>
                                </>
                              )}
                            </span>
                            <span className="text-[11px] sm:text-xs font-black text-white truncate">
                              {item.title}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Gaveta de Presentes na Sala de Namoro */}
                {datingRoomShowGifts && (
                  <div className="absolute inset-x-2 sm:inset-x-3 bottom-2.5 sm:bottom-3 z-30 bg-[#14060c]/95 backdrop-blur-xl border-2 border-amber-400/70 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Gift className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-black text-white">Presentes</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDatingRoomShowGifts(false)}
                        aria-label="Fechar presentes"
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
                      {(
                        [
                          { emoji: '🌹', label: 'Rosa' },
                          { emoji: '🍫', label: 'Chocolate' },
                          { emoji: '🥂', label: 'Brinde' },
                          { emoji: '🧸', label: 'Peluche' },
                          { emoji: '💎', label: 'Diamante' },
                          { emoji: '👑', label: 'Coroa' },
                        ] as const
                      ).map((gift) => (
                        <button
                          key={gift.label}
                          type="button"
                          onClick={() => handleSendGiftInDatingRoom(gift)}
                          className="h-14 sm:h-16 rounded-xl bg-[#2a0c14] hover:bg-amber-500/20 border border-amber-400/30 hover:border-amber-400 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition"
                        >
                          <span className="text-lg sm:text-xl">{gift.emoji}</span>
                          <span className="text-[10.5px] sm:text-[11px] font-black text-white truncate max-w-full px-1">
                            {gift.label}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Painel Compacto de Link de Convite para Convidados */}
                {datingRoomShowInvite && (
                  <div className="absolute top-2.5 right-2.5 z-30 w-72 sm:w-80 max-w-[calc(100%-20px)] rounded-2xl bg-[#14060c]/95 backdrop-blur-xl border border-amber-400/70 p-3 shadow-2xl space-y-2.5">
                    {(() => {
                      const roomTitleText = `HeartLink · ${activeDatingRoomPartner.name}`;
                      const guestUrl = buildInteractiveRoomInviteUrl({
                        roomId: datingRoomInviteId,
                        moduleKey: 'heartlink',
                        roomTitle: roomTitleText,
                        hostName: currentUserName || activeDatingRoomPartner.name,
                        hostProvince: currentUserProvince,
                        referralCode: ownReferralCode,
                      });
                      return (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                            <div className="flex items-center gap-2 min-w-0">
                              <Link2 className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="text-xs font-black text-white truncate">
                                Link da sala
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDatingRoomShowInvite(false)}
                              aria-label="Fechar link da sala"
                              className="w-6.5 h-6.5 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="px-2.5 py-2 rounded-xl bg-black/45 border border-white/15 text-[10.5px] font-mono text-amber-200 break-all select-all">
                            {guestUrl}
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                void createOrPersistInteractiveRoomInDb({
                                  roomId: datingRoomInviteId,
                                  moduleKey: 'heartlink',
                                  moduleLabel: 'HeartLink',
                                  roomTitle: roomTitleText,
                                  accentTheme: 'heartlink',
                                  hostName: activeDatingRoomPartner.name,
                                  hostAvatarUrl: activeDatingRoomPartner.photo,
                                }).catch(() => {});
                                try {
                                  await navigator.clipboard?.writeText(guestUrl);
                                } catch {
                                  // ignore clipboard fallback
                                }
                                setDatingRoomInviteCopied(true);
                              }}
                              className={`h-8 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer ${
                                datingRoomInviteCopied
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-white/10 hover:bg-white/20 text-white'
                              }`}
                            >
                              {datingRoomInviteCopied ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copiar
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                void createOrPersistInteractiveRoomInDb({
                                  roomId: datingRoomInviteId,
                                  moduleKey: 'heartlink',
                                  moduleLabel: 'HeartLink',
                                  roomTitle: roomTitleText,
                                  accentTheme: 'heartlink',
                                  hostName: activeDatingRoomPartner.name,
                                  hostAvatarUrl: activeDatingRoomPartner.photo,
                                }).catch(() => {});
                                if (navigator.share) {
                                  try {
                                    await navigator.share({
                                      title: roomTitleText,
                                      url: guestUrl,
                                    });
                                    return;
                                  } catch {
                                    // ignore cancel
                                  }
                                }
                                try {
                                  await navigator.clipboard?.writeText(guestUrl);
                                } catch {
                                  // ignore
                                }
                                setDatingRoomInviteCopied(true);
                              }}
                              className="h-8 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <Share2 className="w-3 h-3" />
                              Partilhar
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const nextId = generateInteractiveRoomId('heartlink');
                                setDatingRoomInviteId(nextId);
                                setDatingRoomInviteCopied(false);
                                void createOrPersistInteractiveRoomInDb({
                                  roomId: nextId,
                                  moduleKey: 'heartlink',
                                  moduleLabel: 'HeartLink',
                                  roomTitle: roomTitleText,
                                  accentTheme: 'heartlink',
                                  hostName: activeDatingRoomPartner.name,
                                  hostAvatarUrl: activeDatingRoomPartner.photo,
                                }).catch(() => {});
                              }}
                              className="h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Novo
                            </button>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Vista Limpa de Participantes na Sala (acionada ao clicar no contador da barra superior) */}
                {datingRoomShowParticipants && (
                  <div className="absolute top-2.5 right-2.5 z-30 w-64 sm:w-72 max-w-[calc(100%-20px)] rounded-2xl bg-[#14060c]/95 backdrop-blur-xl border border-amber-400/70 p-3 shadow-2xl space-y-2.5">
                    {(() => {
                      const roomParticipantsCount = Math.max(
                        12,
                        profiles.filter((p) => p.isOnline).length
                      );
                      const onlineParticipants = profiles.filter(
                        (p) => p.isOnline && p.id !== activeDatingRoomPartner.id
                      );
                      const listedParticipants = [
                        {
                          id: 'me',
                          name: currentUserName?.trim() || 'Você',
                          city: 'Na sala agora',
                          photo: '',
                        },
                        {
                          id: activeDatingRoomPartner.id,
                          name: activeDatingRoomPartner.name,
                          city: activeDatingRoomPartner.city,
                          photo: activeDatingRoomPartner.photo,
                        },
                        ...onlineParticipants.slice(0, 6).map((p) => ({
                          id: p.id,
                          name: p.name,
                          city: p.city,
                          photo: p.photo,
                        })),
                      ];
                      const remainingCount = Math.max(
                        0,
                        roomParticipantsCount - listedParticipants.length
                      );

                      return (
                        <>
                          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                            <div className="flex items-center gap-2 min-w-0">
                              <Users className="w-4 h-4 text-amber-400 shrink-0" />
                              <span className="text-xs font-black text-white truncate">
                                {roomParticipantsCount} pessoas na sala
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setDatingRoomShowParticipants(false)}
                              aria-label="Fechar lista de participantes"
                              className="w-6.5 h-6.5 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                            {listedParticipants.map((participant) => (
                              <div
                                key={participant.id}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-white/5"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {participant.photo ? (
                                    <img
                                      src={participant.photo}
                                      alt={participant.name}
                                      referrerPolicy="no-referrer"
                                      className="w-6 h-6 rounded-full object-cover shrink-0 border border-white/20"
                                    />
                                  ) : (
                                    <div className="w-6 h-6 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                                      {participant.name.slice(0, 1).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-bold text-white truncate">
                                      {participant.name}
                                    </div>
                                    <div className="text-[9.5px] text-white/60 truncate">
                                      {participant.city}
                                    </div>
                                  </div>
                                </div>
                                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                              </div>
                            ))}

                            {remainingCount > 0 && (
                              <div className="px-2 py-1 text-[10.5px] font-bold text-amber-300 text-center">
                                +{remainingCount} participantes ativos na sala
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}

                {/* Gaveta "Mais" (Créditos, Câmara no Palco, Opções da Sala) */}
                {datingRoomShowMore && (
                  <div className="absolute inset-x-2 sm:inset-x-3 bottom-2.5 sm:bottom-3 z-30 bg-[#14060c]/95 backdrop-blur-xl border-2 border-amber-400/70 rounded-2xl p-2.5 sm:p-3 flex flex-col gap-2 shadow-2xl overflow-hidden">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MoreHorizontal className="w-4 h-4 text-amber-400" />
                        <span className="text-xs font-black text-white">Mais</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDatingRoomShowMore(false)}
                        aria-label="Fechar menu Mais"
                        className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setDatingRoomShowMore(false);
                          openSubscriptionModal({
                            type: 'dating_room',
                            profile: activeDatingRoomPartner,
                          });
                        }}
                        className="h-9 sm:h-10 px-2 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[10.5px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer transition truncate"
                      >
                        <Coins className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{creditsBalance.toFixed(1)} Cr · Recarregar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLocalPipHidden(false);
                          setStageFocus(
                            cameraOnMainStage
                              ? sharedRoomMedia
                                ? 'media'
                                : 'partner'
                              : 'local'
                          );
                          setDatingRoomShowMore(false);
                        }}
                        className="h-9 sm:h-10 px-2 sm:px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10.5px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer transition truncate"
                      >
                        <Maximize2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">
                          {cameraOnMainStage ? 'Par no Palco' : 'Câmara no Palco'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleSwitchCameraFacingMode();
                          setDatingRoomShowMore(false);
                        }}
                        className="h-9 sm:h-10 px-2 sm:px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10.5px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer transition truncate"
                      >
                        <RefreshCw className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">
                          Câmara: {cameraFacingMode === 'user' ? 'Frontal' : 'Exterior'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleCloseSharedRoomMedia();
                          setDatingRoomShowMore(false);
                        }}
                        className="h-9 sm:h-10 px-2 sm:px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[10.5px] sm:text-xs font-black whitespace-nowrap flex items-center justify-center gap-1 cursor-pointer transition truncate"
                      >
                        <MonitorUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span className="truncate">Limpar Palco</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Painéis Flutuantes de KYF e Confirmar acionados pelo Menu de Atalhos */}
                {(datingRoomQyfOpen || showConfirmOptionsMenu) && (
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 z-30 flex flex-col gap-2 pointer-events-none">
                    {datingRoomQyfOpen && (
                      <div className="p-2.5 sm:p-3.5 rounded-2xl bg-[#180710]/95 backdrop-blur-xl border-[1.5px] sm:border-2 border-amber-400/70 text-white space-y-1 max-w-md w-full shadow-2xl pointer-events-auto overflow-hidden">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] sm:text-xs font-black text-amber-300 truncate">
                            KYF · {activeDatingRoomPartner.name}, {activeDatingRoomPartner.age}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDatingRoomQyfOpen(false)}
                            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                            aria-label="Fechar KYF"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-[10.5px] sm:text-[11px] font-bold text-rose-200 truncate">
                          {activeDatingRoomPartner.profession} · {activeDatingRoomPartner.city}
                        </div>
                        <p className="text-[11px] sm:text-xs text-white/90 leading-snug line-clamp-2 sm:line-clamp-none">
                          {activeDatingRoomPartner.bio}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {ALL_HEARTLINK_INTENTIONS.map((intent) => {
                            const isActive = activeDatingRoomPartner.intentions.includes(intent);
                            return (
                              <span
                                key={intent}
                                className={`px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-extrabold border inline-flex items-center gap-1 whitespace-nowrap ${
                                  isActive
                                    ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                                    : 'bg-white/10 border-white/15 text-white/60'
                                }`}
                              >
                                <span>{formatIntentionLabel(intent)}</span>
                                {isActive && <span>✓</span>}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {showConfirmOptionsMenu && (
                      <div className="w-52 sm:w-60 max-w-full p-2 rounded-2xl bg-[#180710]/95 backdrop-blur-xl border-[1.5px] sm:border-2 border-amber-400/70 shadow-2xl flex flex-col gap-1.5 pointer-events-auto">
                        <div className="flex items-center justify-between px-1 pb-0.5">
                          <span className="text-xs font-black text-amber-300">Confirmar</span>
                          <button
                            type="button"
                            onClick={() => setShowConfirmOptionsMenu(false)}
                            className="w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleConfirmMatchInDatingRoom('amizade')}
                          className={`w-full h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-between cursor-pointer transition ${
                            datingRoomConfirmedType === 'amizade'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          <span>🤝 Amizade</span>
                          {datingRoomConfirmedType === 'amizade' && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleConfirmMatchInDatingRoom('namoro')}
                          className={`w-full h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-between cursor-pointer transition ${
                            datingRoomConfirmedType === 'namoro'
                              ? 'bg-rose-600 text-white'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          <span>💞 Namoro</span>
                          {datingRoomConfirmedType === 'namoro' && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleConfirmMatchInDatingRoom('casamento')}
                          className={`w-full h-8 sm:h-9 px-2.5 sm:px-3 rounded-xl text-[11px] sm:text-xs font-black flex items-center justify-between cursor-pointer transition ${
                            datingRoomConfirmedType === 'casamento'
                              ? 'bg-amber-500 text-neutral-950'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          <span>💍 Casamento</span>
                          {datingRoomConfirmedType === 'casamento' && (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Gaveta Compacta de Chat na Sala de Namoro — estilo WhatsApp com menu vertical (⋮) */}
                {datingRoomShowChat && (
                  <div className="absolute inset-x-2 sm:inset-x-3 bottom-2 sm:bottom-2.5 z-30 h-[54%] max-h-[275px] sm:max-h-[330px] min-h-[185px] rounded-2xl bg-[#14060c]/95 backdrop-blur-xl border-[1.5px] border-amber-400/70 flex flex-col shadow-2xl overflow-hidden">
                    {(() => {
                      const activeRoomTargetMsg =
                        datingRoomMessages.find((m) => m.id === activeRoomMessageMenuId) ||
                        (selectedRoomMessageIds.length === 1
                          ? datingRoomMessages.find((m) => m.id === selectedRoomMessageIds[0])
                          : null) ||
                        null;
                      const isRoomActionHeader =
                        Boolean(activeRoomTargetMsg) || roomMultiSelectMode;
                      const roomSelectedCount = roomMultiSelectMode
                        ? selectedRoomMessageIds.length
                        : activeRoomTargetMsg
                        ? 1
                        : 0;

                      return (
                        <div className="relative shrink-0">
                          {isRoomActionHeader ? (
                            <div className="px-2.5 py-2 bg-[#230b16] border-b border-amber-400/40 text-xs font-black text-white flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveRoomMessageMenuId(null);
                                    setRoomMultiSelectMode(false);
                                    setSelectedRoomMessageIds([]);
                                    setShowRoomDotsMenu(false);
                                  }}
                                  aria-label="Cancelar seleção"
                                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <ArrowLeft className="w-3.5 h-3.5" />
                                </button>
                                <span className="text-xs font-black text-amber-300 tabular-nums">
                                  {roomSelectedCount}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {activeRoomTargetMsg && !roomMultiSelectMode && (
                                  <button
                                    type="button"
                                    onClick={() => handleReplyRoomMessage(activeRoomTargetMsg)}
                                    title="Responder"
                                    aria-label="Responder"
                                    className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                                  >
                                    <Reply className="w-3.5 h-3.5 text-amber-300" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={roomSelectedCount === 0}
                                  onClick={() => {
                                    handleDeleteRoomMessagesByIds(
                                      roomMultiSelectMode
                                        ? selectedRoomMessageIds
                                        : activeRoomTargetMsg
                                        ? [activeRoomTargetMsg.id]
                                        : []
                                    );
                                    setShowRoomDotsMenu(false);
                                  }}
                                  title="Apagar"
                                  aria-label="Apagar"
                                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-red-600 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowRoomDotsMenu((prev) => !prev);
                                  }}
                                  title="Mais opções"
                                  aria-label="Mais opções"
                                  className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-amber-300 flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="px-3 py-2 bg-white/5 border-b border-white/10 text-xs font-black text-white flex items-center justify-between gap-2">
                              <span className="truncate flex items-center gap-1.5">
                                <MessageCircle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span className="truncate">Chat · {activeDatingRoomPartner.name}</span>
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setShowRoomDotsMenu((prev) => !prev);
                                  }}
                                  title="Opções do chat"
                                  aria-label="Opções do chat"
                                  className="w-6.5 h-6.5 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveRoomMessageMenuId(null);
                                    setForwardingMessage(null);
                                    setReplyingToRoomMessage(null);
                                    setEditingRoomMessage(null);
                                    setShowRoomDotsMenu(false);
                                    setShowRoomDeletedRecovery(false);
                                    setDatingRoomShowChat(false);
                                  }}
                                  className="w-6.5 h-6.5 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                                  aria-label="Fechar chat"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Menu Vertical (⋮) estilo WhatsApp na Sala */}
                          {showRoomDotsMenu && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="absolute right-2 top-full mt-1 w-56 rounded-2xl bg-[#1f0a14] border border-white/15 shadow-2xl py-1 z-40 flex flex-col text-white"
                            >
                              {activeRoomTargetMsg ? (
                                <>
                                  {!roomMultiSelectMode && (
                                    <button
                                      type="button"
                                      onClick={() => handleReplyRoomMessage(activeRoomTargetMsg)}
                                      className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <Reply className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                      <span>Responder</span>
                                    </button>
                                  )}
                                  {activeRoomTargetMsg.sender === 'me' && !roomMultiSelectMode && (
                                    <button
                                      type="button"
                                      onClick={() => handleEditRoomMessage(activeRoomTargetMsg)}
                                      className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <Pencil className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                      <span>Editar</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleCopyChatMessage(activeRoomTargetMsg);
                                      setShowRoomDotsMenu(false);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <Copy className="w-3.5 h-3.5 text-white/80 shrink-0" />
                                    <span>Copiar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleOpenForwardMessage(activeRoomTargetMsg);
                                      setShowRoomDotsMenu(false);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <Forward className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                    <span>Encaminhar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleShareChatMessageItem(activeRoomTargetMsg);
                                      setShowRoomDotsMenu(false);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                    <span>Partilhar</span>
                                  </button>
                                  {!roomMultiSelectMode && datingRoomMessages.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRoomMultiSelectMode(true);
                                        setSelectedRoomMessageIds([activeRoomTargetMsg.id]);
                                        setActiveRoomMessageMenuId(null);
                                        setShowRoomDotsMenu(false);
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <CheckSquare className="w-3.5 h-3.5 text-white/80 shrink-0" />
                                      <span>Selecionar várias</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowRoomDotsMenu(false);
                                      setActiveRoomMessageMenuId(null);
                                      setRoomMultiSelectMode(false);
                                      setSelectedRoomMessageIds([]);
                                      setShowRoomDeletedRecovery(true);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <RotateCcw className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                      <span className="truncate">Recuperar mensagens apagadas</span>
                                    </span>
                                    {currentRecoverableRoomMessages.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[9.5px] font-black tabular-nums shrink-0">
                                        {currentRecoverableRoomMessages.length}
                                      </span>
                                    )}
                                  </button>
                                  <div className="my-1 border-t border-white/10" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleDeleteRoomMessagesByIds(
                                        roomMultiSelectMode
                                          ? selectedRoomMessageIds
                                          : [activeRoomTargetMsg.id]
                                      );
                                      setShowRoomDotsMenu(false);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-bold text-rose-400 hover:bg-red-500/20 flex items-center gap-2.5 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                    <span>Apagar</span>
                                  </button>
                                </>
                              ) : (
                                <>
                                  {datingRoomMessages.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setRoomMultiSelectMode(true);
                                        setSelectedRoomMessageIds([]);
                                        setShowRoomDotsMenu(false);
                                      }}
                                      className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center gap-2.5 cursor-pointer"
                                    >
                                      <CheckSquare className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                      <span>Selecionar mensagens</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setShowRoomDotsMenu(false);
                                      setShowRoomDeletedRecovery(true);
                                    }}
                                    className="w-full px-3 py-2 text-left text-xs font-semibold hover:bg-white/10 flex items-center justify-between gap-2 cursor-pointer"
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <RotateCcw className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                      <span className="truncate">Recuperar mensagens apagadas</span>
                                    </span>
                                    {currentRecoverableRoomMessages.length > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 text-[9.5px] font-black tabular-nums shrink-0">
                                        {currentRecoverableRoomMessages.length}
                                      </span>
                                    )}
                                  </button>
                                  {datingRoomMessages.length > 0 && (
                                    <>
                                      <div className="my-1 border-t border-white/10" />
                                      <button
                                        type="button"
                                        onClick={handleClearRoomMessages}
                                        className="w-full px-3 py-2 text-left text-xs font-bold text-rose-400 hover:bg-red-500/20 flex items-center gap-2.5 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                        <span>Limpar conversa</span>
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {showRoomDeletedRecovery ? (
                      <div className="flex-1 p-2.5 overflow-y-auto space-y-2 bg-[#1a0811]">
                        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <RotateCcw className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                            <span className="text-[11px] font-black text-white truncate">
                              Mensagens apagadas (até 30 dias)
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {currentRecoverableRoomMessages.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRecoverDeletedRoomMessages()}
                                className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black cursor-pointer"
                              >
                                Recuperar todas
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowRoomDeletedRecovery(false)}
                              aria-label="Voltar ao chat"
                              className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {currentRecoverableRoomMessages.length === 0 ? (
                          <div className="py-6 text-center px-3 text-[11px] font-semibold text-white/65">
                            Nenhuma mensagem apagada nos últimos 30 dias. Mensagens com mais de 30 dias não são recuperáveis.
                          </div>
                        ) : (
                          currentRecoverableRoomMessages.map((entry) => {
                            const daysLeft = getRemainingRecoveryDays(entry.deletedAt);
                            return (
                              <div
                                key={entry.message.id}
                                className="p-2 rounded-xl bg-white/10 border border-white/10 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-white truncate">
                                    {entry.message.text}
                                  </div>
                                  <div className="text-[9.5px] text-emerald-300 font-semibold">
                                    Restam {daysLeft} {daysLeft === 1 ? 'dia' : 'dias'}
                                    {entry.message.time ? ` · ${entry.message.time}` : ''}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRecoverDeletedRoomMessages([entry.message.id])
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Recuperar</span>
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      <div
                        onClick={() => {
                          setActiveRoomMessageMenuId(null);
                          setShowRoomDotsMenu(false);
                        }}
                        className="flex-1 p-2.5 overflow-y-auto space-y-2"
                      >
                      {datingRoomMessages.length === 0 ? (
                        <div className="h-full flex items-center justify-center text-center px-4 text-[11px] font-semibold text-white/60">
                          Escreva uma mensagem ou partilhe uma foto da galeria na sala.
                        </div>
                      ) : (
                        datingRoomMessages.map((m) => {
                          const isRoomMsgSelected = selectedRoomMessageIds.includes(m.id);
                          const isRoomMenuOpen = activeRoomMessageMenuId === m.id;
                          return (
                            <div
                              key={m.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowRoomDotsMenu(false);
                                if (roomMultiSelectMode) {
                                  handleToggleSelectRoomMessage(m.id);
                                } else {
                                  setActiveRoomMessageMenuId((prev) =>
                                    prev === m.id ? null : m.id
                                  );
                                }
                              }}
                              className={`flex flex-col ${
                                m.sender === 'me' ? 'items-end' : 'items-start'
                              }`}
                            >
                              {!roomMultiSelectMode && isRoomMenuOpen && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="mb-1 px-2 py-0.5 rounded-full bg-neutral-900/95 border border-white/20 shadow-lg flex items-center gap-1 z-10"
                                >
                                  {WHATSAPP_QUICK_REACTIONS.map((emoji) => (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => handleReactToRoomMessage(m.id, emoji)}
                                      className={`w-6 h-6 rounded-full text-xs flex items-center justify-center hover:scale-125 transition cursor-pointer ${
                                        m.reaction === emoji ? 'bg-white/25' : ''
                                      }`}
                                    >
                                      {emoji}
                                    </button>
                                  ))}
                                </div>
                              )}

                              <div
                                className={`px-2.5 py-1.5 rounded-2xl text-xs max-w-[85%] space-y-1 cursor-pointer transition relative ${
                                  m.sender === 'me'
                                    ? 'bg-rose-600 text-white rounded-tr-xs'
                                    : 'bg-white/15 text-white rounded-tl-xs'
                                } ${
                                  isRoomMsgSelected || isRoomMenuOpen
                                    ? 'ring-2 ring-amber-400 shadow-md'
                                    : ''
                                }`}
                              >
                                {m.forwarded && (
                                  <div className="text-[9.5px] italic text-white/75 flex items-center gap-1">
                                    <Forward className="w-2.5 h-2.5" />
                                    <span>Encaminhada</span>
                                  </div>
                                )}

                                {m.replyTo && (
                                  <div className="px-2 py-1 rounded-lg bg-black/25 border-l-2 border-amber-300 text-[10px]">
                                    <div className="font-black text-amber-300 truncate">
                                      {m.replyTo.senderName}
                                    </div>
                                    <div className="text-white/80 truncate">{m.replyTo.text}</div>
                                  </div>
                                )}

                                {m.media && (
                                  <div className="w-full rounded-lg overflow-hidden bg-black/40 border border-white/20 block text-left">
                                    {m.media.type === 'video' ? (
                                      <video
                                        src={m.media.url}
                                        muted
                                        playsInline
                                        preload="metadata"
                                        className="w-full h-24 object-cover"
                                      />
                                    ) : (
                                      <img
                                        src={m.media.url}
                                        alt={m.media.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-24 object-cover"
                                      />
                                    )}
                                  </div>
                                )}

                                <div className="flex items-end justify-between gap-2">
                                  <span className="break-words leading-snug">{m.text}</span>
                                  <span className="inline-flex items-center gap-0.5 text-[9px] text-white/75 shrink-0 tabular-nums">
                                    {m.edited && <span className="italic mr-0.5">Editada</span>}
                                    {m.time && <span>{m.time}</span>}
                                    {m.sender === 'me' && (
                                      <CheckCheck className="w-3 h-3 text-sky-300 shrink-0" />
                                    )}
                                  </span>
                                </div>

                                {m.reaction && (
                                  <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-black/50 border border-white/20 text-[10px]">
                                    {m.reaction}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={datingChatEndRef} />
                    </div>
                    )}

                    {editingRoomMessage && (
                      <div className="px-2.5 py-1.5 bg-[#1e0a14] border-t border-amber-400/40 flex items-center justify-between gap-2 shrink-0">
                        <div className="min-w-0 border-l-2 border-amber-400 pl-2 text-[10.5px]">
                          <div className="font-black text-amber-300 flex items-center gap-1">
                            <Pencil className="w-3 h-3" />
                            <span>A editar mensagem</span>
                          </div>
                          <div className="text-white/75 truncate">{editingRoomMessage.text}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRoomMessage(null);
                            setDatingRoomInput('');
                          }}
                          aria-label="Cancelar edição"
                          className="text-white/70 hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {replyingToRoomMessage && (
                      <div className="px-2.5 py-1.5 bg-[#1e0a14] border-t border-amber-400/40 flex items-center justify-between gap-2 shrink-0">
                        <div className="min-w-0 border-l-2 border-amber-400 pl-2 text-[10.5px]">
                          <div className="font-black text-amber-300 truncate">
                            Respondendo a{' '}
                            {replyingToRoomMessage.sender === 'me'
                              ? 'Você'
                              : replyingToRoomMessage.senderName || activeDatingRoomPartner.name}
                          </div>
                          <div className="text-white/75 truncate">{replyingToRoomMessage.text}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReplyingToRoomMessage(null)}
                          aria-label="Cancelar resposta"
                          className="text-white/70 hover:text-white cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {forwardingMessage && (
                      <div className="px-2.5 py-2 bg-[#1e0a14] border-t border-amber-400/40 space-y-1.5 shrink-0">
                        <div className="flex items-center justify-between gap-2 text-[10.5px] font-black text-amber-300">
                          <span className="truncate">Encaminhar mensagem para:</span>
                          <button
                            type="button"
                            onClick={() => setForwardingMessage(null)}
                            aria-label="Cancelar encaminhamento"
                            className="text-white/70 hover:text-white cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                          <button
                            type="button"
                            onClick={handleConfirmForwardToDatingRoom}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-black whitespace-nowrap cursor-pointer shrink-0"
                          >
                            Esta Sala
                          </button>
                          {profiles.slice(0, 6).map((prof) => (
                            <button
                              key={prof.id}
                              type="button"
                              onClick={() => handleConfirmForwardToProfile(prof)}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[10px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                            >
                              {prof.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <form
                      onSubmit={handleSendDatingRoomMessage}
                      className="p-2 bg-black/60 border-t border-white/10 flex items-center gap-1.5 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRoomMessageMenuId(null);
                          setDatingRoomShowChat(false);
                          setDatingRoomShowGallery(true);
                        }}
                        aria-label="Abrir Galeria na Sala"
                        className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-amber-300 flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>
                      <input
                        ref={roomInputRef}
                        type="text"
                        value={datingRoomInput}
                        onFocus={() => setActiveRoomMessageMenuId(null)}
                        onChange={(e) => {
                          setDatingRoomInput(e.target.value);
                          if (activeRoomMessageMenuId) setActiveRoomMessageMenuId(null);
                        }}
                        placeholder="Mensagem"
                        className="flex-1 min-w-0 h-9 px-3 rounded-full bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50 outline-none focus:border-rose-400"
                      />
                      <button
                        type="submit"
                        aria-label="Enviar mensagem na Sala de Namoro"
                        className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer flex items-center justify-center shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </div>
            </div>

            {/* Aviso caso os créditos cheguem a zero */}
            {datingRoomPausedForCredits && (
              <div className="px-4 py-2 bg-amber-500/20 border-t border-amber-400 text-amber-200 flex items-center justify-between gap-2 text-xs shrink-0">
                <span className="font-bold">Saldo esgotado.</span>
                <button
                  type="button"
                  onClick={() =>
                    openSubscriptionModal({
                      type: 'dating_room',
                      profile: activeDatingRoomPartner,
                    })
                  }
                  className="px-3 py-1.5 rounded-xl bg-amber-400 text-neutral-950 font-black shrink-0 cursor-pointer"
                >
                  + Recarregar ({MONTHLY_SUBSCRIPTION_PRICE_MT} MT)
                </button>
              </div>
            )}

            {/* Menu Flutuante de Reações */}
            {showMobileReactionsMenu && (
              <div className="px-3 py-2 bg-[#1c0912] border-t border-white/10 flex items-center justify-center gap-2 shrink-0 z-30">
                {(['❤️', '💞', '🌹', '🥂', '✨'] as const).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => handleSendReactionInDatingRoom(emoji)}
                    className={`w-10 h-10 rounded-full border text-base flex items-center justify-center cursor-pointer transition ${
                      datingRoomReaction === emoji
                        ? 'bg-rose-600 border-white scale-105'
                        : 'bg-white/10 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}

            {/* Barra Inferior Minimalista da Sala de Vídeo (Mic | Câmara | Partilhar/Galeria | Desligar) */}
            <div className="h-14 sm:h-16 px-3 sm:px-8 bg-black border-t border-white/10 flex items-center justify-around shrink-0 z-30">
              <button
                type="button"
                onClick={() => setDatingRoomMicOn((v) => !v)}
                aria-label={datingRoomMicOn ? 'Desligar microfone' : 'Ligar microfone'}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
                  !datingRoomMicOn
                    ? 'text-red-500 bg-red-500/15'
                    : myVoiceLevel > 12
                    ? 'text-emerald-400 bg-emerald-500/15'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                {datingRoomMicOn ? (
                  <Mic className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <MicOff className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </button>

              <span className="h-5 sm:h-6 w-px bg-white/15" />

              <button
                type="button"
                onClick={() => {
                  if (datingRoomCamOn && localCameraStatus === 'no_signal') {
                    setCameraRetryCount((c) => c + 1);
                  } else {
                    setDatingRoomCamOn((v) => !v);
                  }
                }}
                aria-label={datingRoomCamOn ? 'Alternar câmara' : 'Ligar câmara'}
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
                  !datingRoomCamOn
                    ? 'text-red-500 bg-red-500/15'
                    : 'text-white hover:bg-white/10'
                }`}
              >
                {datingRoomCamOn ? (
                  <Video className="w-5 h-5 sm:w-6 sm:h-6 fill-current" />
                ) : (
                  <VideoOff className="w-5 h-5 sm:w-6 sm:h-6" />
                )}
              </button>

              <span className="h-5 sm:h-6 w-px bg-white/15" />

              <button
                type="button"
                onClick={() => {
                  const next = !datingRoomShowGallery;
                  closeAllRoomDrawers();
                  setDatingRoomShowGallery(next);
                  if (next) setDatingRoomShortcutsMenuOpen(false);
                }}
                aria-label="Partilhar Fotos e Vídeos na Sala"
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center cursor-pointer transition shrink-0 ${
                  datingRoomShowGallery || Boolean(sharedRoomMedia)
                    ? 'bg-amber-400/20 text-amber-400 ring-2 ring-amber-400/60'
                    : 'text-amber-400 hover:bg-amber-400/15'
                }`}
              >
                <MonitorUp className="w-5 h-5 sm:w-6 sm:h-6" />
              </button>

              <span className="h-5 sm:h-6 w-px bg-white/15" />

              <button
                type="button"
                onClick={closeDatingRoomMeeting}
                aria-label="Terminar chamada"
                className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition shrink-0 shadow-[0_0_16px_rgba(220,38,38,0.45)]"
              >
                <PhoneOff className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: NOTIFICAÇÕES DE CONTACTO E CONVERSAS                           */}
      {/* ===================================================================== */}
      {showNotificationsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notificações de Conversa HeartLink"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-pink-100 flex flex-col max-h-[85vh]">
            <div className="p-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-300" />
                <h4 className="font-black text-sm">Notificações de Conversa</h4>
              </div>
              <button
                type="button"
                onClick={() => setShowNotificationsModal(false)}
                aria-label="Fechar notificações"
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 text-white font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5">
              {contactNotifications.length > 0 ? (
                contactNotifications.map((notif) => {
                  const targetProfile =
                    profiles.find((p) => p.id === notif.profileId) || profiles[0];
                  return (
                    <div
                      key={notif.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                        notif.read
                          ? 'bg-neutral-50 border-neutral-200'
                          : 'bg-rose-50/80 border-rose-200 shadow-2xs'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="relative shrink-0">
                          <img
                            src={notif.senderPhoto}
                            alt={notif.senderName}
                            referrerPolicy="no-referrer"
                            className="w-11 h-11 rounded-full object-cover border border-rose-200"
                          />
                          <span
                            className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                              targetProfile.isOnline ? 'bg-emerald-500' : 'bg-neutral-400'
                            }`}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-black text-xs text-neutral-900 truncate">
                              {notif.senderName}
                            </span>
                            <span className="text-[10px] font-semibold text-neutral-500">
                              · {notif.senderCity}
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-700 truncate mt-0.5">
                            {notif.previewText}
                          </p>
                          <span className="text-[10px] font-bold text-rose-600">
                            {notif.time}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleContactClick(targetProfile)}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black shrink-0 cursor-pointer transition"
                      >
                        Conversar
                      </button>
                    </div>
                  );
                })
              ) : (
                <div className="p-6 text-center text-xs text-neutral-500 font-semibold">
                  Sem novas notificações no momento.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CHAT INTERNO (ONLINE E OFFLINE) OU SALA P2P                    */}
      {/* ===================================================================== */}
      {activeChatContext && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversa HeartLink"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-100 flex flex-col h-[520px] max-h-[90vh]">
            <input
              ref={chatGalleryInputRef}
              type="file"
              accept="image/*,video/*"
              onChange={handleChatGalleryFileUpload}
              className="hidden"
            />

            {(() => {
              const activeTargetMsg =
                currentChatMessages.find((m) => m.id === activeMessageMenuId) ||
                (selectedChatMessageIds.length === 1
                  ? currentChatMessages.find((m) => m.id === selectedChatMessageIds[0])
                  : null) ||
                null;
              const isActionHeader = Boolean(activeTargetMsg) || chatMultiSelectMode;
              const selectedCount = chatMultiSelectMode
                ? selectedChatMessageIds.length
                : activeTargetMsg
                ? 1
                : 0;

              return (
                <div className="relative shrink-0">
                  {isActionHeader ? (
                    <div className="p-2.5 sm:p-3 bg-[#1f0a14] text-white flex items-center justify-between gap-2 border-b border-rose-900/40">
                      <div className="flex items-center gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveMessageMenuId(null);
                            setChatMultiSelectMode(false);
                            setSelectedChatMessageIds([]);
                            setShowChatDotsMenu(false);
                          }}
                          aria-label="Voltar à conversa"
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <span className="font-black text-sm text-amber-300 tabular-nums">
                          {selectedCount}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {activeTargetMsg && !chatMultiSelectMode && (
                          <button
                            type="button"
                            onClick={() => handleReplyChatMessage(activeTargetMsg)}
                            title="Responder"
                            aria-label="Responder"
                            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition shrink-0"
                          >
                            <Reply className="w-4 h-4 text-amber-300" />
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={selectedCount === 0}
                          onClick={() => {
                            handleDeleteChatMessagesByIds(
                              chatMultiSelectMode
                                ? selectedChatMessageIds
                                : activeTargetMsg
                                ? [activeTargetMsg.id]
                                : []
                            );
                            setShowChatDotsMenu(false);
                          }}
                          title="Apagar"
                          aria-label="Apagar"
                          className="w-8 h-8 rounded-full bg-white/10 hover:bg-red-600 disabled:opacity-40 text-white flex items-center justify-center cursor-pointer transition shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowChatDotsMenu((prev) => !prev);
                          }}
                          title="Mais opções"
                          aria-label="Mais opções"
                          className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-amber-300 flex items-center justify-center cursor-pointer transition shrink-0"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3 sm:p-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {activeChatContext.type === 'direct' && (
                          <div className="relative shrink-0">
                            <img
                              src={activeChatContext.profile.photo}
                              alt={activeChatContext.profile.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border-2 border-white/80"
                            />
                            <span
                              className={`absolute bottom-0 right-0 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full border-2 border-white ${
                                activeChatContext.profile.isOnline ? 'bg-emerald-400' : 'bg-neutral-300'
                              }`}
                            />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h4 className="font-black text-xs sm:text-sm truncate">
                            {activeChatContext.type === 'direct'
                              ? `${activeChatContext.profile.name} (${activeChatContext.profile.city})`
                              : activeChatContext.roomName}
                          </h4>
                          <div className="flex items-center gap-1.5 text-[10.5px] sm:text-[11px] text-rose-100">
                            <span className="truncate font-semibold">
                              {activeChatContext.type === 'direct'
                                ? `${activeChatContext.profile.profession} · ${activeChatContext.profile.city}`
                                : 'Sala P2P'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {activeChatContext.type === 'direct' && (
                          <button
                            type="button"
                            onClick={() => setChatQyfOpen((prev) => !prev)}
                            aria-expanded={chatQyfOpen}
                            className={`px-2.5 h-7.5 sm:h-8 rounded-xl text-[10.5px] sm:text-[11px] font-black flex items-center gap-1 cursor-pointer transition ${
                              chatQyfOpen
                                ? 'bg-amber-400 text-neutral-950'
                                : 'bg-black/25 hover:bg-black/35 text-amber-300 border border-white/20'
                            }`}
                          >
                            <Zap className="w-3 h-3 fill-current shrink-0" />
                            <span>KYF</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setShowChatDotsMenu((prev) => !prev);
                          }}
                          title="Mais opções"
                          aria-label="Mais opções do chat"
                          className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-black/20 hover:bg-black/30 text-white flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={closeChatSession}
                          aria-label="Fechar conversa"
                          className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-black/20 hover:bg-black/30 text-white font-bold flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Menu Vertical (⋮) estilo WhatsApp */}
                  {showChatDotsMenu && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-2.5 top-full mt-1 w-60 rounded-2xl bg-white border border-neutral-200 shadow-2xl py-1.5 z-40 flex flex-col text-neutral-800"
                    >
                      {activeTargetMsg ? (
                        <>
                          {!chatMultiSelectMode && (
                            <button
                              type="button"
                              onClick={() => handleReplyChatMessage(activeTargetMsg)}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Reply className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>Responder</span>
                            </button>
                          )}

                          {activeTargetMsg.sender === 'me' && !chatMultiSelectMode && (
                            <button
                              type="button"
                              onClick={() => handleEditChatMessage(activeTargetMsg)}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>Editar</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              handleCopyChatMessage(activeTargetMsg);
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                          >
                            <Copy className="w-4 h-4 text-neutral-600 shrink-0" />
                            <span>Copiar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              handleOpenForwardMessage(activeTargetMsg);
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                          >
                            <Forward className="w-4 h-4 text-sky-600 shrink-0" />
                            <span>Encaminhar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              handleShareChatMessageItem(activeTargetMsg);
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                          >
                            <Share2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>Partilhar</span>
                          </button>

                          {!chatMultiSelectMode && currentChatMessages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setChatMultiSelectMode(true);
                                setSelectedChatMessageIds([activeTargetMsg.id]);
                                setActiveMessageMenuId(null);
                                setShowChatDotsMenu(false);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                            >
                              <CheckSquare className="w-4 h-4 text-neutral-600 shrink-0" />
                              <span>Selecionar várias</span>
                            </button>
                          )}

                          {chatMultiSelectMode && currentChatMessages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectAllChatMessages();
                                setShowChatDotsMenu(false);
                              }}
                              className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                            >
                              <CheckSquare className="w-4 h-4 text-rose-600 shrink-0" />
                              <span>
                                {selectedChatMessageIds.length === currentChatMessages.length
                                  ? 'Desmarcar todas'
                                  : 'Selecionar todas'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setShowChatDotsMenu(false);
                              setActiveMessageMenuId(null);
                              setChatMultiSelectMode(false);
                              setSelectedChatMessageIds([]);
                              setShowChatDeletedRecovery(true);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <RotateCcw className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">Recuperar mensagens apagadas</span>
                            </span>
                            {currentRecoverableChatMessages.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black tabular-nums shrink-0">
                                {currentRecoverableChatMessages.length}
                              </span>
                            )}
                          </button>

                          <div className="my-1 border-t border-neutral-100" />

                          <button
                            type="button"
                            onClick={() => {
                              handleDeleteChatMessagesByIds(
                                chatMultiSelectMode
                                  ? selectedChatMessageIds
                                  : [activeTargetMsg.id]
                              );
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>Apagar</span>
                          </button>
                        </>
                      ) : chatMultiSelectMode ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectAllChatMessages();
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                          >
                            <CheckSquare className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>
                              {selectedChatMessageIds.length === currentChatMessages.length
                                ? 'Desmarcar todas'
                                : 'Selecionar todas'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatDotsMenu(false);
                              setChatMultiSelectMode(false);
                              setSelectedChatMessageIds([]);
                              setShowChatDeletedRecovery(true);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <RotateCcw className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">Recuperar mensagens apagadas</span>
                            </span>
                            {currentRecoverableChatMessages.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black tabular-nums shrink-0">
                                {currentRecoverableChatMessages.length}
                              </span>
                            )}
                          </button>
                          <div className="my-1 border-t border-neutral-100" />
                          <button
                            type="button"
                            disabled={selectedChatMessageIds.length === 0}
                            onClick={() => {
                              handleDeleteChatMessagesByIds(selectedChatMessageIds);
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-40 flex items-center gap-2.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>Apagar selecionadas</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setChatShowGallery((v) => !v);
                              setShowChatDotsMenu(false);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                          >
                            <ImageIcon className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>Galeria de mídia</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShowChatDotsMenu(false);
                              setShowChatDeletedRecovery(true);
                            }}
                            className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <RotateCcw className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span className="truncate">Recuperar mensagens apagadas</span>
                            </span>
                            {currentRecoverableChatMessages.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black tabular-nums shrink-0">
                                {currentRecoverableChatMessages.length}
                              </span>
                            )}
                          </button>
                          {currentChatMessages.length > 0 && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setChatMultiSelectMode(true);
                                  setSelectedChatMessageIds([]);
                                  setShowChatDotsMenu(false);
                                }}
                                className="w-full px-3.5 py-2 text-left text-xs font-semibold hover:bg-neutral-100 flex items-center gap-2.5 cursor-pointer"
                              >
                                <CheckSquare className="w-4 h-4 text-neutral-600 shrink-0" />
                                <span>Selecionar mensagens</span>
                              </button>
                              <div className="my-1 border-t border-neutral-100" />
                              <button
                                type="button"
                                onClick={handleClearCurrentChat}
                                className="w-full px-3.5 py-2 text-left text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2.5 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4 shrink-0" />
                                <span>Limpar conversa</span>
                              </button>
                            </>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Escolha rápida no Chat: Continuar Conversa ou Entrar na Sala correspondente */}
            {activeChatContext.type === 'direct' && !activeMessageMenuId && !chatMultiSelectMode && (
              <div className="px-3 py-2 bg-rose-50/80 border-b border-rose-100 flex items-center justify-between gap-2 shrink-0">
                <div className="grid grid-cols-2 gap-1.5 sm:gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => setChatQyfOpen(false)}
                    className="h-8 sm:h-8.5 px-2.5 sm:px-3 rounded-xl bg-rose-600 text-white text-[10.5px] sm:text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer truncate"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Conversar no Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prof = activeChatContext.profile;
                      closeChatSession();
                      startDatingRoomMeeting(prof);
                    }}
                    className="h-8 sm:h-8.5 px-2.5 sm:px-3 rounded-xl bg-[#1f0a14] hover:bg-[#341021] text-white text-[10.5px] sm:text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition truncate"
                  >
                    <Video className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Entrar na Sala</span>
                  </button>
                </div>
              </div>
            )}

            {/* Descrição KYF recolhível dentro do Chat */}
            {activeChatContext.type === 'direct' && chatQyfOpen && (
              <div className="px-3.5 py-2.5 bg-[#1f0a14] text-white border-b border-rose-900/40 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-300">
                    KYF · {activeChatContext.profile.name}, {activeChatContext.profile.age} anos
                  </span>
                  <button
                    type="button"
                    onClick={() => setChatQyfOpen(false)}
                    className="text-[11px] font-bold text-rose-200 hover:text-white cursor-pointer"
                  >
                    Recolher ✕
                  </button>
                </div>
                <div className="text-[11px] font-bold text-rose-200">
                  {activeChatContext.profile.profession} · {activeChatContext.profile.city} (
                  {activeChatContext.profile.province})
                </div>
                <p className="text-xs text-white/90 leading-snug">
                  {activeChatContext.profile.bio}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {ALL_HEARTLINK_INTENTIONS.map((intent) => {
                    const isActive = activeChatContext.profile.intentions.includes(intent);
                    return (
                      <span
                        key={intent}
                        className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-extrabold border inline-flex items-center gap-1 ${
                          isActive
                            ? 'bg-amber-400/20 border-amber-300/60 text-amber-200'
                            : 'bg-white/10 border-white/15 text-white/60'
                        }`}
                      >
                        <span>{formatIntentionLabel(intent)}</span>
                        {isActive && <span>✓</span>}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {chatActionFeedback && (
              <div className="px-3 py-1.5 bg-neutral-900 text-amber-300 text-[11px] font-black flex items-center justify-between shrink-0">
                <span>{chatActionFeedback}</span>
                <button
                  type="button"
                  onClick={() => setChatActionFeedback(null)}
                  className="text-white/70 hover:text-white text-xs font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {showChatDeletedRecovery ? (
              <div className="flex-1 p-3 sm:p-4 overflow-y-auto space-y-2.5 bg-neutral-50">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-neutral-200">
                  <div className="flex items-center gap-2 min-w-0">
                    <RotateCcw className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-black text-neutral-900 truncate">
                      Mensagens apagadas (limite de 30 dias)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {currentRecoverableChatMessages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRecoverDeletedChatMessages()}
                        className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black cursor-pointer"
                      >
                        Recuperar todas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowChatDeletedRecovery(false)}
                      aria-label="Voltar à conversa"
                      className="w-7 h-7 rounded-full bg-neutral-200 hover:bg-neutral-300 text-neutral-700 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {currentRecoverableChatMessages.length === 0 ? (
                  <div className="py-10 text-center px-4 text-xs font-semibold text-neutral-500">
                    Sem mensagens apagadas nos últimos 30 dias. Após 30 dias da eliminação, não podem ser recuperadas.
                  </div>
                ) : (
                  currentRecoverableChatMessages.map((entry) => {
                    const daysLeft = getRemainingRecoveryDays(entry.deletedAt);
                    return (
                      <div
                        key={entry.message.id}
                        className="p-2.5 rounded-2xl bg-white border border-neutral-200 shadow-2xs flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-neutral-800 truncate">
                            {entry.message.text}
                          </div>
                          <div className="text-[10.5px] font-semibold text-emerald-700">
                            Restam {daysLeft} {daysLeft === 1 ? 'dia' : 'dias'} para recuperar
                            {entry.message.time ? ` · ${entry.message.time}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRecoverDeletedChatMessages([entry.message.id])}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Recuperar</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
            <div
              onClick={() => {
                setActiveMessageMenuId(null);
                setShowChatDotsMenu(false);
              }}
              className="flex-1 p-3 sm:p-4 overflow-y-auto space-y-2 bg-neutral-50"
            >
              {currentChatMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center px-4 text-xs font-semibold text-neutral-400">
                  Envie uma mensagem ou partilhe uma imagem da galeria.
                </div>
              ) : (
                currentChatMessages.map((msg) => {
                  const isSelected = selectedChatMessageIds.includes(msg.id);
                  const isMenuOpen = activeMessageMenuId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setChatActionFeedback(null);
                        setShowChatDotsMenu(false);
                        if (chatMultiSelectMode) {
                          handleToggleSelectChatMessage(msg.id);
                        } else {
                          setActiveMessageMenuId((prev) => (prev === msg.id ? null : msg.id));
                        }
                      }}
                      className={`flex flex-col ${
                        msg.sender === 'me' ? 'items-end' : 'items-start'
                      } ${
                        isSelected || isMenuOpen ? 'bg-rose-500/10 -mx-2 px-2 py-1 rounded-xl' : ''
                      }`}
                    >
                      {/* Pílula flutuante de reações rápidas estilo WhatsApp ao tocar na mensagem */}
                      {!chatMultiSelectMode && isMenuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="mb-1 px-2.5 py-1 rounded-full bg-white border border-neutral-200 shadow-lg flex items-center gap-1.5 z-10"
                        >
                          {WHATSAPP_QUICK_REACTIONS.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              onClick={() => handleReactToChatMessage(msg.id, emoji)}
                              className={`w-7 h-7 rounded-full text-sm flex items-center justify-center hover:scale-125 transition cursor-pointer ${
                                msg.reaction === emoji ? 'bg-rose-100 ring-1 ring-rose-400' : ''
                              }`}
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}

                      <div
                        className={`px-3 py-2 rounded-2xl text-xs max-w-[85%] space-y-1 cursor-pointer transition select-none relative shadow-2xs ${
                          msg.sender === 'me'
                            ? 'bg-rose-600 text-white rounded-tr-xs'
                            : 'bg-white border border-neutral-200 text-neutral-800 rounded-tl-xs'
                        } ${
                          isSelected || isMenuOpen ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {chatMultiSelectMode && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleSelectChatMessage(msg.id);
                              }}
                              aria-label="Selecionar mensagem"
                              className="mt-0.5 shrink-0 cursor-pointer"
                            >
                              {isSelected ? (
                                <CheckSquare
                                  className={`w-4 h-4 ${
                                    msg.sender === 'me' ? 'text-amber-300' : 'text-rose-600'
                                  }`}
                                />
                              ) : (
                                <Square
                                  className={`w-4 h-4 ${
                                    msg.sender === 'me' ? 'text-white/80' : 'text-neutral-400'
                                  }`}
                                />
                              )}
                            </button>
                          )}

                          <div className="flex-1 min-w-0 space-y-1">
                            {msg.sender === 'other' && msg.senderName && (
                              <span className="font-black text-rose-600 block">
                                {msg.senderName}
                              </span>
                            )}

                            {msg.forwarded && (
                              <div
                                className={`text-[10px] italic flex items-center gap-1 ${
                                  msg.sender === 'me' ? 'text-rose-100' : 'text-neutral-400'
                                }`}
                              >
                                <Forward className="w-3 h-3 shrink-0" />
                                <span>Encaminhada</span>
                              </div>
                            )}

                            {msg.replyTo && (
                              <div
                                className={`px-2.5 py-1.5 rounded-xl border-l-3 text-[10.5px] ${
                                  msg.sender === 'me'
                                    ? 'bg-black/20 border-amber-300 text-white'
                                    : 'bg-neutral-100 border-rose-500 text-neutral-700'
                                }`}
                              >
                                <div
                                  className={`font-black truncate ${
                                    msg.sender === 'me' ? 'text-amber-300' : 'text-rose-600'
                                  }`}
                                >
                                  {msg.replyTo.senderName}
                                </div>
                                <div className="truncate opacity-90">{msg.replyTo.text}</div>
                              </div>
                            )}

                            {msg.media && (
                              <div className="rounded-xl overflow-hidden bg-black/10 border border-white/20 space-y-1.5">
                                {msg.media.type === 'video' ? (
                                  <video
                                    src={msg.media.url}
                                    controls
                                    playsInline
                                    onClick={(e) => {
                                      if (!chatMultiSelectMode) {
                                        setActiveMessageMenuId((prev) =>
                                          prev === msg.id ? null : msg.id
                                        );
                                      }
                                      e.stopPropagation();
                                    }}
                                    className="w-full max-h-44 object-cover bg-black"
                                  />
                                ) : (
                                  <img
                                    src={msg.media.url}
                                    alt={msg.media.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full max-h-44 object-cover"
                                  />
                                )}
                                {activeChatContext.type === 'direct' && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      const prof = activeChatContext.profile;
                                      const mediaToOpen = msg.media!;
                                      closeChatSession();
                                      startDatingRoomMeeting(prof, mediaToOpen);
                                    }}
                                    className="w-full py-1.5 px-2.5 bg-[#1f0a14] hover:bg-[#341021] text-amber-300 text-[11px] font-black flex items-center justify-center gap-1.5 cursor-pointer transition"
                                  >
                                    <Film className="w-3.5 h-3.5 shrink-0" />
                                    <span>Assistir na Sala</span>
                                  </button>
                                )}
                              </div>
                            )}

                            <div className="flex items-end justify-between gap-2.5">
                              <span className="break-words leading-relaxed">{msg.text}</span>
                              <span
                                className={`inline-flex items-center gap-0.5 text-[9.5px] tabular-nums shrink-0 ${
                                  msg.sender === 'me' ? 'text-rose-100' : 'text-neutral-400'
                                }`}
                              >
                                {msg.edited && <span className="italic mr-0.5">Editada</span>}
                                {msg.time && <span>{msg.time}</span>}
                                {msg.sender === 'me' && (
                                  <CheckCheck className="w-3.5 h-3.5 text-sky-200 shrink-0" />
                                )}
                              </span>
                            </div>
                          </div>
                        </div>

                        {msg.reaction && (
                          <div className="flex justify-end -mb-1">
                            <span className="inline-flex items-center px-1.5 py-0.2 rounded-full bg-white text-neutral-900 border border-neutral-200 shadow-2xs text-[11px]">
                              {msg.reaction}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>
            )}

            {editingChatMessage && (
              <div className="px-3 py-2 bg-amber-50 border-t border-amber-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 border-l-3 border-amber-500 pl-2.5 text-xs">
                  <div className="font-black text-amber-800 flex items-center gap-1">
                    <Pencil className="w-3 h-3" />
                    <span>A editar mensagem</span>
                  </div>
                  <div className="text-neutral-600 truncate text-[11px]">
                    {editingChatMessage.text}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingChatMessage(null);
                    setChatInput('');
                  }}
                  aria-label="Cancelar edição"
                  className="w-6 h-6 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {replyingToMessage && (
              <div className="px-3 py-2 bg-rose-50 border-t border-rose-200 flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0 border-l-3 border-rose-600 pl-2.5 text-xs">
                  <div className="font-black text-rose-700 truncate">
                    Respondendo a{' '}
                    {replyingToMessage.sender === 'me'
                      ? 'Você'
                      : replyingToMessage.senderName ||
                        (activeChatContext.type === 'direct'
                          ? activeChatContext.profile.name
                          : 'Participante')}
                  </div>
                  <div className="text-neutral-600 truncate text-[11px]">
                    {replyingToMessage.text}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setReplyingToMessage(null)}
                  aria-label="Cancelar resposta"
                  className="w-6 h-6 rounded-full bg-rose-100 hover:bg-rose-200 text-rose-700 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {forwardingMessage && (
              <div className="p-2.5 bg-neutral-900 text-white border-t border-neutral-800 space-y-2 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-amber-300 truncate">
                    Encaminhar para:
                  </span>
                  <button
                    type="button"
                    onClick={() => setForwardingMessage(null)}
                    aria-label="Cancelar encaminhamento"
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {profiles
                    .filter(
                      (p) =>
                        activeChatContext.type !== 'direct' ||
                        p.id !== activeChatContext.profile.id
                    )
                    .slice(0, 8)
                    .map((prof) => (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => handleConfirmForwardToProfile(prof)}
                        className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-rose-600 text-white text-[11px] font-bold whitespace-nowrap flex items-center gap-1.5 cursor-pointer transition shrink-0"
                      >
                        <img
                          src={prof.photo}
                          alt={prof.name}
                          referrerPolicy="no-referrer"
                          className="w-4 h-4 rounded-full object-cover shrink-0"
                        />
                        <span>{prof.name}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {chatShowGallery && (
              <div className="p-2.5 bg-neutral-100 border-t border-neutral-200 space-y-2 shrink-0 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1 min-w-0">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'photo', label: 'Fotos / Itens' },
                        { id: 'video', label: 'Vídeos' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setGalleryFilterTab(tab.id)}
                        className={`h-7 px-2 rounded-lg text-[10.5px] font-black whitespace-nowrap shrink-0 cursor-pointer transition ${
                          galleryFilterTab === tab.id
                            ? 'bg-rose-600 text-white'
                            : 'bg-white text-neutral-700'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => chatGalleryInputRef.current?.click()}
                    className="h-7 px-2.5 rounded-lg bg-neutral-900 text-amber-300 text-[10.5px] font-black whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer ml-auto"
                  >
                    <Upload className="w-3 h-3 shrink-0" />
                    <span>Puxar</span>
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5 max-h-28 overflow-y-auto">
                  {filteredGalleryItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleShareMediaInChat(item)}
                      className="relative h-16 rounded-lg overflow-hidden bg-black text-left cursor-pointer border border-neutral-300 hover:border-rose-500"
                    >
                      {item.type === 'video' ? (
                        <video
                          src={item.url}
                          muted
                          playsInline
                          preload="metadata"
                          className="w-full h-full object-cover opacity-85"
                        />
                      ) : (
                        <img
                          src={item.url}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      )}
                      <span className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-black/70 text-[9.5px] font-black text-white truncate">
                        {item.title}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form
              onSubmit={handleSendChatMessage}
              className="p-2 sm:p-3 bg-white border-t flex items-center gap-1.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveMessageMenuId(null);
                  setForwardingMessage(null);
                  setShowChatDotsMenu(false);
                  setChatShowGallery((v) => !v);
                }}
                aria-label="Galeria no Chat"
                className={`h-9 sm:h-10 px-2.5 rounded-full text-[11px] sm:text-xs font-black whitespace-nowrap flex items-center gap-1 shrink-0 cursor-pointer transition ${
                  chatShowGallery
                    ? 'bg-neutral-900 text-amber-300'
                    : 'bg-neutral-100 hover:bg-neutral-200 text-neutral-800'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>Galeria</span>
              </button>
              <input
                ref={chatInputRef}
                type="text"
                value={chatInput}
                onFocus={() => {
                  setActiveMessageMenuId(null);
                  setChatShowGallery(false);
                  setForwardingMessage(null);
                  setShowChatDotsMenu(false);
                }}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  if (activeMessageMenuId) setActiveMessageMenuId(null);
                  if (chatActionFeedback) setChatActionFeedback(null);
                }}
                placeholder={editingChatMessage ? 'Editar mensagem...' : 'Mensagem'}
                className="flex-1 min-w-0 h-9 sm:h-10 px-3.5 rounded-full bg-neutral-100 text-xs font-semibold text-neutral-900 outline-none focus:ring-2 focus:ring-rose-500/30"
              />
              <button
                type="submit"
                aria-label={editingChatMessage ? 'Guardar edição' : 'Enviar mensagem'}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white shrink-0 flex items-center justify-center cursor-pointer transition-colors shadow-xs"
              >
                {editingChatMessage ? (
                  <Check className="w-4 h-4 shrink-0" />
                ) : (
                  <Send className="w-4 h-4 shrink-0" />
                )}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
