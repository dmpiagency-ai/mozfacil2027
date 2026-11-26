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
} from 'lucide-react';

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

interface ChatMessage {
  id: string;
  sender: 'other' | 'me';
  senderName?: string;
  text: string;
  time?: string;
}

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
}) => {
  const [profiles, setProfiles] = useState<HeartLinkProfile[]>(INITIAL_PROFILES);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [objectiveFilter, setObjectiveFilter] = useState<HeartLinkObjective>('all');
  const [visitsCount, setVisitsCount] = useState<number>(2);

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

  // Create Profile Modal State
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
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);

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

  // Chat Modal & Notifications State
  const [activeChatContext, setActiveChatContext] = useState<ChatContext | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({
    'direct_hl-1': [
      {
        id: 'init-msg-hl-1',
        sender: 'other',
        senderName: 'Ana Sofia',
        text: 'Olá! Vi o teu perfil e gostava de conversar contigo.',
        time: 'Agora',
      },
    ],
    'direct_hl-3': [
      {
        id: 'init-msg-hl-3',
        sender: 'other',
        senderName: 'Teresa Cossa',
        text: 'Olá! Como estás? Gostei muito do teu perfil.',
        time: 'Há 3 min',
      },
    ],
  });
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);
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
  const [myVoiceLevel, setMyVoiceLevel] = useState<number>(0);
  const [pipExpanded, setPipExpanded] = useState<boolean>(false);
  const [datingRoomShowChat, setDatingRoomShowChat] = useState<boolean>(false);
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
  const datingChatEndRef = useRef<HTMLDivElement | null>(null);

  const hasValidCredits =
    hasMonthlySubscription &&
    creditsBalance >= DATING_ROOM_CREDITS_PER_MINUTE &&
    subscriptionDaysLeft > 0;

  // Dynamic Confirmed Counts matching tablet/mobile screenshot baseline (3 Amizades, 56 Namoros, 1 Casamentos)
  const bondCounts = useMemo(() => {
    const amizadesCount = confirmedBonds.filter((b) => b.category === 'amizade').length;
    const extraNamoros = confirmedBonds.filter((b) => b.category === 'namoro').length - 1;
    const casamentosCount = confirmedBonds.filter((b) => b.category === 'casamento').length;
    return {
      amizades: Math.max(3, amizadesCount),
      namoros: 56 + Math.max(0, extraNamoros),
      casamentos: Math.max(1, casamentosCount),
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

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentChatMessages.length, activeChatContext]);

  // WebRTC Camera + Real Microphone Lifecycle for Sala de Namoro (Meeting)
  useEffect(() => {
    let mounted = true;
    const stopStream = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalCameraReady(false);
    };

    if (!activeDatingRoomPartner) {
      stopStream();
      setLocalCameraStatus('off');
      return;
    }

    if (datingRoomCamOn) {
      setLocalCameraStatus('initializing');
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: true })
          .then((stream) => {
            if (!mounted) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            stream.getAudioTracks().forEach((track) => {
              track.enabled = datingRoomMicOn;
            });
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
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
  }, [activeDatingRoomPartner, datingRoomCamOn, cameraRetryCount]);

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

  const openDirectChat = (profile: HeartLinkProfile) => {
    setVisitsCount((v) => v + 1);
    const ctx: ChatContext = { type: 'direct', profile };
    const key = getChatKey(ctx);
    setChatHistories((prev) => {
      if (prev[key]) return prev;
      return {
        ...prev,
        [key]: [
          {
            id: `welcome-${profile.id}`,
            sender: 'other',
            senderName: profile.name,
            text: `Olá! Sou ${profile.name} (${profile.city}). Como estás?`,
            time: 'Agora',
          },
        ],
      };
    });
    setContactNotifications((prev) => {
      const exists = prev.some((n) => n.profileId === profile.id);
      if (exists) {
        return prev.map((n) => (n.profileId === profile.id ? { ...n, read: true } : n));
      }
      return [
        {
          id: `notif-${profile.id}-${Date.now()}`,
          profileId: profile.id,
          senderName: profile.name,
          senderCity: profile.city,
          senderPhoto: profile.photo,
          previewText: `Conversa iniciada com ${profile.name}.`,
          time: 'Agora',
          read: true,
        },
        ...prev,
      ];
    });
    setShowNotificationsModal(false);
    setChatQyfOpen(false);
    setActiveChatContext(ctx);
  };

  const openP2PChat = (roomName: string) => {
    const ctx: ChatContext = { type: 'p2p', roomName };
    const key = getChatKey(ctx);
    setChatHistories((prev) => {
      if (prev[key]) return prev;
      return {
        ...prev,
        [key]: [
          {
            id: `welcome-p2p-${roomName}`,
            sender: 'other',
            senderName: roomName,
            text: 'Bem-vindo(a) ao Chat P2P! Converse livremente ou convide alguém para a Sala de Namoro em vídeo.',
          },
        ],
      };
    });
    setActiveChatContext(ctx);
  };

  const startDatingRoomMeeting = (profile: HeartLinkProfile) => {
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
    setShowConfirmOptionsMenu(false);
    setDatingRoomReaction('💞');
    setPipExpanded(false);
    setDatingRoomShowChat(false);
    setDatingRoomQyfOpen(false);
    setUnreadDatingChatCount(1);
    setShowMobileReactionsMenu(false);
    setDatingRoomMessages([
      {
        id: `dr-welcome-${profile.id}`,
        sender: 'other',
        senderName: profile.name,
        text: `Olá! Estou na Sala de Namoro (${profile.city}). Como estás? 💞`,
      },
    ]);
    setActiveDatingRoomPartner(profile);
  };

  const handleSwitchDatingPartner = (nextPartner: HeartLinkProfile) => {
    setActiveDatingRoomPartner(nextPartner);
    setDatingRoomMatchConfirmed(false);
    setDatingRoomConfirmedType(null);
    setShowConfirmOptionsMenu(false);
    setDatingRoomReaction('💞');
    setDatingRoomElapsedSeconds(0);
    setDatingRoomMessages([
      {
        id: `dr-switch-${nextPartner.id}-${Date.now()}`,
        sender: 'other',
        senderName: nextPartner.name,
        text: `Olá! Sou ${nextPartner.name} (${nextPartner.city}). Como estás? 💞`,
      },
    ]);
    if (!datingRoomShowChat) {
      setUnreadDatingChatCount((c) => c + 1);
    }
  };

  const handleSendReactionInDatingRoom = (emoji: string) => {
    setDatingRoomReaction(emoji);
    setShowMobileReactionsMenu(false);
    if (!activeDatingRoomPartner) return;
    setDatingRoomMessages((prev) => [
      ...prev,
      {
        id: `dr-react-me-${Date.now()}`,
        sender: 'me',
        text: `Enviou ${emoji}`,
      },
      {
        id: `dr-react-partner-${Date.now() + 1}`,
        sender: 'other',
        senderName: activeDatingRoomPartner.name,
        text: `Obrigada pelo carinho ${emoji}!`,
      },
    ]);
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
    setDatingRoomMatchConfirmed(true);
    setDatingRoomConfirmedType(category);
    setShowConfirmOptionsMenu(false);
    setDatingRoomMessages((prev) => [
      ...prev,
      {
        id: `dr-match-${Date.now()}`,
        sender: 'other',
        senderName: activeDatingRoomPartner.name,
        text: `${emoji} Conexão de ${noun} confirmada entre nós em ${activeDatingRoomPartner.city}!`,
      },
    ]);
    if (!datingRoomShowChat) {
      setUnreadDatingChatCount((c) => c + 1);
    }
  };

  const closeDatingRoomMeeting = () => {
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
      // Inicia a Sala de Namoro com os 100 créditos acabados de ativar
      setVisitsCount((v) => v + 1);
      setCreditsBalance((prev) =>
        Number(Math.max(0, prev - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1))
      );
      setDatingRoomCreditsUsed(DATING_ROOM_CREDITS_PER_MINUTE);
      setDatingRoomElapsedSeconds(0);
      setDatingRoomMessages([
        {
          id: `dr-welcome-${action.profile.id}`,
          sender: 'other',
          senderName: action.profile.name,
          text: `Olá! Que bom ver-te aqui na Sala de Namoro em vídeo (${action.profile.city}). Vamos conversar! 💞`,
        },
      ]);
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

  const handleCreateProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newProfName.trim().length < 2) {
      setCreateProfileError('Informe o seu nome para criar o perfil.');
      return;
    }
    if (newProfBio.trim().length < 8) {
      setCreateProfileError('Escreva uma breve apresentação na biografia.');
      return;
    }

    const parsedAge = Math.max(18, Math.min(85, Number(newProfAge) || 26));
    const defaultPhoto =
      newProfGender === 'feminino'
        ? 'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=600&q=80'
        : 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=600&q=80';

    const createdProfile: HeartLinkProfile = {
      id: `hl-user-${Date.now()}`,
      name: newProfName.trim(),
      age: parsedAge,
      gender: newProfGender,
      city: newProfCity.trim() || 'Maputo',
      province: newProfProvince,
      memberSince: 'Novo membro',
      intentions: newProfIntentions,
      verified: true,
      isVipHighlight: true,
      isOnline: true,
      profession: newProfProfession.trim() || 'Profissional',
      bio: newProfBio.trim(),
      availability: 'Disponível',
      photo: defaultPhoto,
    };

    setProfiles((prev) => [createdProfile, ...prev]);
    setVisitsCount((v) => v + 1);
    setCreateProfileError(null);
    setShowCreateProfileModal(false);
  };

  const handleSendChatMessage = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeChatContext) return;
    const text = chatInput.trim();
    if (!text) return;
    const key = getChatKey(activeChatContext);
    const nowTime = new Date().toLocaleTimeString('pt-MZ', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const myMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'me',
      text,
      time: nowTime,
    };

    if (activeChatContext.type === 'direct' && activeChatContext.profile.isOnline) {
      const partner = activeChatContext.profile;
      const replyMsg: ChatMessage = {
        id: `msg-reply-${Date.now() + 1}`,
        sender: 'other',
        senderName: partner.name,
        text: `Que bom falar contigo! Aqui em ${partner.city} também gosto de boas conversas.`,
        time: nowTime,
      };
      setChatHistories((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), myMsg, replyMsg],
      }));
    } else {
      setChatHistories((prev) => ({
        ...prev,
        [key]: [...(prev[key] || []), myMsg],
      }));
    }
    setChatInput('');
  };

  const handleSendDatingRoomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = datingRoomInput.trim();
    if (!text || !activeDatingRoomPartner) return;
    const partnerReply = `Gostei muito de ouvir isso! Aqui em ${activeDatingRoomPartner.city} também procuro alguém especial como tu. 💞`;
    setDatingRoomMessages((prev) => [
      ...prev,
      {
        id: `drm-me-${Date.now()}`,
        sender: 'me',
        text,
      },
      {
        id: `drm-partner-${Date.now() + 1}`,
        sender: 'other',
        senderName: activeDatingRoomPartner.name,
        text: partnerReply,
      },
    ]);
    setDatingRoomInput('');
  };

  return (
    <div className="relative bg-[#f7f7f8] text-[#171717] rounded-[28px] overflow-hidden shadow-xl border border-pink-100 max-w-5xl w-full mx-auto mb-6 pb-8">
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
      `}</style>

      <div className="max-w-5xl mx-auto px-2.5 sm:px-4 pt-2.5 space-y-2.5">
        {/* ===================================================================== */}
        {/* 1. HEADER HEARTLINK + CONEXÕES CONFIRMADAS & EMOTICONS GRANDES        */}
        {/* ===================================================================== */}
        <div className="bg-gradient-to-b from-[#ff0854] via-[#ec094f] to-[#d60646] text-white p-4 sm:p-5 rounded-[28px] shadow-[0_10px_28px_rgba(220,10,75,0.32)] relative overflow-hidden space-y-3.5">
          {/* Topo: Ícone Duplo Coração + Título HeartLink + Selo Verificado + Botão Voltar */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-14 h-14 rounded-[18px] bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/35 shrink-0 shadow-inner">
                <span className="text-2xl select-none drop-shadow-xs">💞</span>
              </div>
              <div className="min-w-0">
                <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-none">
                  Heart<span className="text-[#ffc2d4]">Link</span>
                </h1>
                <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] uppercase font-black bg-[#9e0232]/85 text-[#fde047] px-2.5 py-0.5 rounded-full border border-[#fde047]/35">
                  <ShieldCheck className="w-3 h-3 text-[#fde047] shrink-0" />
                  <span>VERIFICADO</span>
                </div>
                <p className="text-xs sm:text-sm text-white/95 mt-1.5 font-medium leading-snug">
                  Conexões autênticas com privacidade e segurança.
                </p>
              </div>
            </div>

            {onBackToExplore && (
              <button
                type="button"
                onClick={onBackToExplore}
                aria-label="Voltar ao Explore"
                className="w-11 h-11 rounded-2xl bg-white/15 hover:bg-white/25 flex items-center justify-center border border-white/30 text-white shrink-0 transition cursor-pointer"
              >
                <ArrowLeft className="w-5 h-5 stroke-[2.5]" />
              </button>
            )}
          </div>

          {/* Badges de Estado e Acesso Rápido (Sem sobreposição) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 bg-white/20 backdrop-blur-xs px-3.5 py-1.5 rounded-full text-xs font-extrabold border border-white/30">
              <Eye className="w-3.5 h-3.5 text-white shrink-0" />
              <span>{visitsCount} visitas</span>
            </div>

            <button
              type="button"
              onClick={() => openSubscriptionModal(null)}
              className="inline-flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 px-3.5 py-1.5 rounded-full text-xs font-black shadow-xs transition cursor-pointer tabular-nums"
            >
              <Coins className="w-3.5 h-3.5 text-amber-950 shrink-0" />
              <span>{creditsBalance.toFixed(1)} Créditos</span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotificationsModal(true)}
              className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-xs px-3.5 py-1.5 rounded-full text-xs font-extrabold border border-white/30 text-white transition cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 text-[#fde047] shrink-0" />
              <span>Conversas</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-neutral-950 text-[10px] font-black">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => startDatingRoomMeeting(profiles[0])}
              className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-xs px-3.5 py-1.5 rounded-full text-xs font-extrabold border border-white/30 text-white transition cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#fde047] shrink-0" />
              <span>Sala de Namoro</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenP2PRoom('Sala Chat P2P Coração 💚')}
              className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-xs px-3.5 py-1.5 rounded-full text-xs font-extrabold border border-white/30 text-white transition cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span>Chat P2P</span>
            </button>
          </div>

          {/* Aviso Rápido de Mensagem Recebida no Chat Interno */}
          {contactNotifications.length > 0 && (
            <div className="bg-[#9e0232]/75 border border-white/20 rounded-2xl p-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={contactNotifications[0].senderPhoto}
                  alt={contactNotifications[0].senderName}
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-full object-cover border border-white/40 shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-extrabold text-xs text-white truncate">
                    {contactNotifications[0].senderName} · {contactNotifications[0].senderCity}
                  </div>
                  <div className="text-[11px] text-rose-100 truncate">
                    {contactNotifications[0].previewText}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const targetProfile =
                    profiles.find((p) => p.id === contactNotifications[0].profileId) || profiles[0];
                  handleContactClick(targetProfile);
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 font-black text-xs shrink-0 cursor-pointer transition shadow-2xs"
              >
                Abrir Chat
              </button>
            </div>
          )}

          {/* Botão Principal: Criar Perfil */}
          <button
            type="button"
            onClick={() => setShowCreateProfileModal(true)}
            className="w-full h-11 rounded-2xl bg-white hover:bg-rose-50 active:scale-[0.99] text-[#d60646] font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md cursor-pointer transition"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>Criar Perfil</span>
          </button>

          {/* Secção Conexões Confirmadas com Emoticons Grandes + Corações Flutuantes */}
          <div className="relative pt-1 pb-2">
            <div className="bg-gradient-to-b from-white/25 to-white/15 backdrop-blur-md p-3.5 sm:p-4 rounded-[26px] border border-white/35 shadow-inner space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-white/20 border border-white/35 flex items-center justify-center shrink-0">
                    <span className="text-base select-none">💖</span>
                  </div>
                  <h2 className="font-black text-base sm:text-lg text-white tracking-tight">
                    Conexões Confirmadas
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('all')}
                  aria-label="Ver todas as conexões confirmadas"
                  className="w-8 h-8 rounded-full bg-[#d60646] border-2 border-white flex items-center justify-center shadow-sm cursor-pointer transition hover:scale-105"
                >
                  <span className="text-[11px] leading-none">💞</span>
                  <Check className="w-3 h-3 text-white stroke-[3] -ml-0.5" />
                </button>
              </div>

              {/* 3 Cartões com Emoticons Grandes (Amizades, Namoros, Casamentos) */}
              <div className="bg-white text-neutral-900 rounded-[22px] p-2.5 sm:p-3 shadow-md grid grid-cols-3 gap-2 sm:gap-3">
                {/* Amizades */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('amizade')}
                  className="bg-[#eefcf6] hover:bg-[#def7ec] border border-emerald-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center text-center transition cursor-pointer group"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#059669] text-white flex items-center justify-center shadow-sm mb-2 group-hover:scale-105 transition-transform">
                    <Users className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <div className="flex items-center justify-center gap-1">
                    <span className="font-black text-base sm:text-lg text-neutral-900 leading-none">
                      {bondCounts.amizades}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-neutral-600 mt-1">Amizades</span>
                </button>

                {/* Namoros */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('namoro')}
                  className="bg-[#fdf2f6] hover:bg-[#fce7f0] border border-pink-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center text-center transition cursor-pointer group"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#ec4899] to-[#db2777] text-white flex items-center justify-center shadow-sm mb-2 text-xl sm:text-2xl group-hover:scale-105 transition-transform">
                    <span className="select-none">💞</span>
                  </div>
                  <div className="flex items-center justify-center gap-1">
                    <span className="font-black text-base sm:text-lg text-neutral-900 leading-none">
                      {bondCounts.namoros}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-pink-500 text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-neutral-600 mt-1">Namoros</span>
                </button>

                {/* Casamentos */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('casamento')}
                  className="bg-[#fffbeb] hover:bg-[#fef3c7] border border-amber-200/80 rounded-2xl p-2.5 sm:p-3 flex flex-col items-center text-center transition cursor-pointer group"
                >
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#d97706] text-white flex items-center justify-center shadow-sm mb-2 text-xl sm:text-2xl group-hover:scale-105 transition-transform">
                    <span className="select-none">💍</span>
                  </div>
                  <div className="flex items-center justify-center gap-1">
                    <span className="font-black text-base sm:text-lg text-neutral-900 leading-none">
                      {bondCounts.casamentos}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center">
                      <Check className="w-2.5 h-2.5 stroke-[3.5]" />
                    </span>
                  </div>
                  <span className="text-[11px] font-bold text-neutral-600 mt-1">Casamentos</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 2. BARRA COMPACTA DE PESQUISA E FILTROS (UMA SÓ SECÇÃO)               */}
        {/* ===================================================================== */}
        <div className="bg-white p-2.5 sm:p-3 rounded-[22px] border border-neutral-200/85 shadow-2xs space-y-2">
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
                aria-label="Filtrar por Interesse"
                className="h-9 px-2.5 bg-[#f8f9fa] rounded-xl text-xs font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
              >
                <option value="all">Interesse</option>
                <option value="amizade">🤝 Amizade</option>
                <option value="namoro">💞 Namoro</option>
                <option value="matrimonio">💍 Matrimônio</option>
              </select>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 3. GRELHA DE PERFIS (UX DOS CARDS IDÊNTICO AO DESIGN DE REFERÊNCIA)   */}
        {/* ===================================================================== */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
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
                  className="group bg-gradient-to-b from-[#18223d] via-[#11182d] to-[#0b1020] rounded-[26px] sm:rounded-[30px] border border-white/25 overflow-hidden shadow-[0_10px_28px_rgba(11,16,32,0.28)] hover:shadow-[0_14px_34px_rgba(11,16,32,0.42)] transition-all flex flex-col"
                >
                  {/* Topo: Fotografia Limpa com Borda Inferior Arredondada */}
                  <div className="relative aspect-[4/4.1] w-full bg-[#151e36] rounded-b-[22px] sm:rounded-b-[26px] overflow-hidden border-b border-white/15 shrink-0">
                    <img
                      src={p.photo}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />

                    {/* Ponto de estado Online / Offline no canto superior esquerdo */}
                    <div className="absolute top-3 left-3 z-10">
                      <span
                        title={p.isOnline ? 'Online' : 'Offline'}
                        className={`block w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-full ${
                          p.isOnline
                            ? 'bg-[#00e640] shadow-[0_0_8px_#00e640]'
                            : 'bg-neutral-400/85 border border-white/40'
                        }`}
                      />
                    </div>

                    {/* Botão circular de favorito no canto superior direito */}
                    <button
                      type="button"
                      onClick={() => toggleLike(p.id)}
                      aria-label={`Marcar ${p.name} como favorito`}
                      className="absolute top-2.5 right-2.5 z-10 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#10172b]/55 hover:bg-[#10172b]/80 active:scale-90 backdrop-blur-xs border border-white/50 text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isLiked ? 'fill-rose-500 text-rose-500' : 'text-white stroke-[2.2]'
                        }`}
                      />
                    </button>

                    {/* Painel QYF (Know Your Friend) sob clique — recolhível */}
                    {isQyfOpen && (
                      <div className="absolute inset-0 z-20 bg-[#0d1224]/92 backdrop-blur-md p-3 flex flex-col justify-between text-white animate-fadeIn">
                        <div className="flex items-center justify-between gap-1.5 border-b border-white/15 pb-1.5">
                          <span className="px-2 py-0.5 rounded-full bg-amber-400 text-neutral-950 text-[10px] font-black tracking-wide inline-flex items-center gap-1">
                            <Zap className="w-3 h-3 fill-neutral-950" />
                            <span>QYF · Perfil</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleCardQyf(p.id)}
                            aria-label="Fechar descrição QYF"
                            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center text-xs cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="my-auto py-1.5 space-y-1.5 overflow-y-auto no-scrollbar">
                          <div className="font-black text-xs sm:text-sm text-white leading-tight">
                            {p.name}, {p.age} anos
                          </div>
                          <div className="text-[11px] text-amber-300 font-bold">
                            {p.profession} · {p.city}
                          </div>
                          <p className="text-[11px] text-white/90 leading-snug">
                            {p.bio}
                          </p>
                          <div className="pt-1 space-y-1">
                            <div className="text-[10px] font-black text-rose-200">
                              Interesse: {formatProfileInterestsSummary(p.intentions)}
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {ALL_HEARTLINK_INTENTIONS.map((intent) => {
                                const isActive = p.intentions.includes(intent);
                                return (
                                  <span
                                    key={intent}
                                    className={`px-2 py-0.5 rounded-full text-[9.5px] font-extrabold border inline-flex items-center gap-0.5 ${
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
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleCardQyf(p.id)}
                          className="w-full h-7 rounded-full bg-white/15 hover:bg-white/25 text-[10px] font-extrabold text-white cursor-pointer transition shrink-0"
                        >
                          Recolher QYF
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Base Escura do Card: Nome + Interesse | Cidade + Profissão | Botões Chat e QYF */}
                  <div className="p-3 sm:p-3.5 flex flex-col gap-2 sm:gap-2.5 text-white flex-1 justify-between">
                    <div className="space-y-1.5">
                      {/* Linha 1: Nome, Idade | Badge de Interesse */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="font-extrabold text-sm sm:text-[17px] text-white leading-tight truncate">
                          {p.name}, {p.age}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="h-3.5 w-px bg-white/20 hidden sm:inline-block" />
                          <button
                            type="button"
                            onClick={() => toggleCardQyf(p.id)}
                            title={`Interesse: ${formatProfileInterestsSummary(p.intentions)}`}
                            className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-[#2c1d11] to-[#3d2610] border border-[#f59e0b] shadow-[0_0_10px_rgba(245,158,11,0.22)] inline-flex items-center gap-1 cursor-pointer"
                          >
                            {primaryIntention === 'amizade' ? (
                              <Users className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f59e0b] shrink-0" />
                            ) : primaryIntention === 'namoro' ? (
                              <Heart className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f59e0b] shrink-0" />
                            ) : (
                              <Gem className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#f59e0b] shrink-0" />
                            )}
                            <span className="text-[10px] sm:text-[11px] font-bold text-white leading-none">
                              {formatIntentionName(primaryIntention)}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Linha 2: Cidade | Profissão */}
                      <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-white/90 min-w-0">
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <MapPin className="w-3.5 h-3.5 text-[#f97316] shrink-0" />
                          <span className="font-medium">{p.city}</span>
                        </div>
                        <span className="h-3 w-px bg-white/25 shrink-0" />
                        <div className="inline-flex items-center gap-1 min-w-0">
                          <Briefcase className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                          <span className="font-medium truncate">{p.profession}</span>
                        </div>
                      </div>
                    </div>

                    {/* Linha 3: Botões Pill Chat e QYF */}
                    <div className="grid grid-cols-2 gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => handleContactClick(p)}
                        className="h-9 sm:h-10 active:scale-95 rounded-full bg-gradient-to-r from-[#f01951] to-[#d90b42] hover:from-[#ff255e] hover:to-[#e50e48] text-white text-xs sm:text-[13px] font-extrabold border border-rose-400/35 shadow-[0_4px_14px_rgba(240,25,81,0.38)] cursor-pointer transition flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[2.4] shrink-0" />
                        <span>Chat</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => toggleCardQyf(p.id)}
                        aria-expanded={isQyfOpen}
                        className={`h-9 sm:h-10 active:scale-95 rounded-full text-xs sm:text-[13px] font-black cursor-pointer transition flex items-center justify-center gap-1.5 border ${
                          isQyfOpen
                            ? 'bg-[#f59e0b] text-neutral-950 border-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.5)]'
                            : 'bg-gradient-to-r from-[#1c1926] via-[#2d2217] to-[#1c1926] hover:from-[#26202b] hover:to-[#382919] text-[#fbbf24] border-[#f59e0b] shadow-[0_0_12px_rgba(245,158,11,0.28)]'
                        }`}
                      >
                        <Zap
                          className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${
                            isQyfOpen
                              ? 'text-neutral-950 fill-neutral-950'
                              : 'text-[#fbbf24] fill-[#fbbf24]'
                          }`}
                        />
                        <span>QYF</span>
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
      {/* MODAL: CRIAR PERFIL HEARTLINK                                         */}
      {/* ===================================================================== */}
      {showCreateProfileModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Criar Perfil HeartLink"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleCreateProfileSubmit}
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl border border-pink-100 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-black text-base text-neutral-900">
                  + Criar Perfil no HeartLink
                </h3>
                <p className="text-xs text-neutral-500">
                  Apresente-se com autenticidade para encontrar conexões reais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateProfileModal(false)}
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">Nome</label>
                <input
                  type="text"
                  value={newProfName}
                  onChange={(e) => setNewProfName(e.target.value)}
                  placeholder="Ex: Marta Mondlane"
                  className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">Idade</label>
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
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">Género</label>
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
                <label className="text-[11px] font-bold text-neutral-700 block mb-1">Cidade</label>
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
                Biografia &amp; Interesses
              </label>
              <textarea
                rows={3}
                value={newProfBio}
                onChange={(e) => setNewProfBio(e.target.value)}
                placeholder="Fale um pouco sobre si, o que valoriza e o que procura..."
                className="w-full p-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
              />
            </div>

            {createProfileError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {createProfileError}
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-2xl bg-gradient-to-r from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 text-white font-black text-xs sm:text-sm shadow-md cursor-pointer transition"
            >
              Publicar Perfil Verificado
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
            {/* Top Bar Limpa (Sem sobreposição no mobile): Seletor de Par | Tempo | Créditos | Fechar */}
            <div className="h-14 px-3 sm:px-4 bg-[#260412] border-b border-white/10 flex items-center justify-between gap-2 shrink-0 z-30">
              <select
                value={activeDatingRoomPartner.id}
                onChange={(e) => {
                  const nextPartner = profiles.find((p) => p.id === e.target.value);
                  if (nextPartner) handleSwitchDatingPartner(nextPartner);
                }}
                aria-label="Escolher par na Sala de Namoro"
                className="h-9 px-3 rounded-xl bg-white/10 border border-white/15 text-xs font-extrabold text-white outline-none cursor-pointer min-w-0 flex-1 max-w-[190px] sm:max-w-xs truncate"
              >
                {profiles.map((prof) => (
                  <option key={prof.id} value={prof.id} className="text-neutral-900">
                    {prof.name}, {prof.age} · {prof.city}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="h-8 px-2.5 rounded-xl bg-white/10 border border-white/10 text-xs font-black tabular-nums inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span>{formatDuration(datingRoomElapsedSeconds)}</span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    openSubscriptionModal({
                      type: 'dating_room',
                      profile: activeDatingRoomPartner,
                    })
                  }
                  className="h-8 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer transition tabular-nums"
                >
                  <Coins className="w-3.5 h-3.5 shrink-0" />
                  <span>{creditsBalance.toFixed(1)}</span>
                </button>

                <button
                  type="button"
                  onClick={closeDatingRoomMeeting}
                  aria-label="Sair da Sala de Namoro"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Palco Principal de Vídeo (100% Viewport sem textos repetidos) */}
            <div className="relative flex-1 overflow-hidden bg-black flex">
              <div className="relative flex-1 h-full overflow-hidden flex items-center justify-center">
                <img
                  src={activeDatingRoomPartner.photo}
                  alt={activeDatingRoomPartner.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

                {/* Janela Picture-in-Picture (PiP) Minimalista no Canto Superior Direito */}
                <button
                  type="button"
                  onClick={() => setPipExpanded((v) => !v)}
                  title="Tocar para alternar tamanho da câmara"
                  className={`absolute top-3 right-3 z-20 rounded-2xl overflow-hidden bg-[#180910]/90 backdrop-blur-md shadow-xl transition-all duration-200 flex items-center justify-center cursor-pointer ${
                    pipExpanded
                      ? 'w-36 h-48 sm:w-52 sm:h-68'
                      : 'w-24 h-32 sm:w-32 sm:h-44'
                  } ${
                    datingRoomMicOn && myVoiceLevel > 12
                      ? 'border-2 border-emerald-400'
                      : 'border border-white/25'
                  }`}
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
                      className={`w-full h-full object-cover absolute inset-0 ${
                        localCameraReady && localCameraStatus === 'live'
                          ? 'opacity-100'
                          : 'opacity-0 pointer-events-none'
                      }`}
                    />
                  )}

                  {(!datingRoomCamOn || !localCameraReady || localCameraStatus !== 'live') && (
                    <div className="w-11 h-11 sm:w-13 sm:h-13 rounded-full bg-gradient-to-br from-rose-500 to-pink-700 border border-white/40 flex items-center justify-center text-base sm:text-lg font-black text-white shadow-md">
                      {(currentUserName || 'E').slice(0, 1).toUpperCase()}
                    </div>
                  )}

                  {/* Indicador discreto de microfone/câmara no canto inferior do PiP */}
                  <div className="absolute bottom-1.5 right-1.5 flex items-center gap-1">
                    {!datingRoomMicOn && (
                      <span className="w-5 h-5 rounded-full bg-red-600/90 text-white flex items-center justify-center">
                        <MicOff className="w-3 h-3" />
                      </span>
                    )}
                    {(!datingRoomCamOn || localCameraStatus !== 'live') && (
                      <span className="w-5 h-5 rounded-full bg-black/65 text-white/80 flex items-center justify-center">
                        <VideoOff className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </button>

                {/* Rodapé do Palco: Botão QYF Compacto + Confirmar Namoro */}
                {!datingRoomShowChat && (
                  <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col gap-2">
                    {datingRoomQyfOpen && (
                      <div className="p-3 rounded-2xl bg-black/80 backdrop-blur-md border border-white/20 text-white space-y-1.5 max-w-md shadow-xl">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-amber-300">
                            QYF · {activeDatingRoomPartner.name}, {activeDatingRoomPartner.age}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDatingRoomQyfOpen(false)}
                            className="w-6 h-6 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                            aria-label="Fechar QYF"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-[11px] font-bold text-rose-200">
                          {activeDatingRoomPartner.profession} · {activeDatingRoomPartner.city}
                        </div>
                        <p className="text-xs text-white/90 leading-snug">
                          {activeDatingRoomPartner.bio}
                        </p>
                        <div className="space-y-1 pt-0.5">
                          <div className="text-[10.5px] font-black text-rose-200">
                            Interesse: {formatProfileInterestsSummary(activeDatingRoomPartner.intentions)}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {ALL_HEARTLINK_INTENTIONS.map((intent) => {
                              const isActive = activeDatingRoomPartner.intentions.includes(intent);
                              return (
                                <span
                                  key={intent}
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border inline-flex items-center gap-1 ${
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
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setDatingRoomQyfOpen((prev) => !prev)}
                        className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition shadow-lg ${
                          datingRoomQyfOpen
                            ? 'bg-amber-400 text-neutral-950'
                            : 'bg-black/65 hover:bg-black/80 backdrop-blur-md border border-white/20 text-amber-300'
                        }`}
                      >
                        <span>QYF</span>
                        <span className="text-[11px] font-bold text-white/90">
                          {datingRoomQyfOpen ? 'Fechar' : activeDatingRoomPartner.name.split(' ')[0]}
                        </span>
                      </button>

                      <div className="relative">
                        {showConfirmOptionsMenu && (
                          <div className="absolute bottom-11 right-0 z-30 w-44 p-1.5 rounded-2xl bg-[#180710]/95 backdrop-blur-xl border border-white/20 shadow-2xl flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => handleConfirmMatchInDatingRoom('amizade')}
                              className={`w-full h-9 px-3 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition ${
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
                              className={`w-full h-9 px-3 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition ${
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
                              className={`w-full h-9 px-3 rounded-xl text-xs font-black flex items-center justify-between cursor-pointer transition ${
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

                        <button
                          type="button"
                          onClick={() => setShowConfirmOptionsMenu((prev) => !prev)}
                          aria-expanded={showConfirmOptionsMenu}
                          className={`h-9 px-4 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition shrink-0 shadow-lg ${
                            datingRoomMatchConfirmed
                              ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                              : 'bg-rose-600 hover:bg-rose-500 text-white'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
                          <span>
                            {datingRoomConfirmedType === 'amizade'
                              ? 'Confirmar: Amizade ✓'
                              : datingRoomConfirmedType === 'namoro'
                              ? 'Confirmar: Namoro ✓'
                              : datingRoomConfirmedType === 'casamento'
                              ? 'Confirmar: Casamento ✓'
                              : 'Confirmar'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Gaveta Deslizante Transparente de Chat sobre o Vídeo */}
                {datingRoomShowChat && (
                  <div className="absolute inset-x-0 bottom-0 z-30 h-[52%] sm:h-[56%] lg:static lg:h-full lg:w-[340px] bg-black/75 backdrop-blur-xl border-t lg:border-t-0 lg:border-l border-white/15 flex flex-col transition-all shadow-2xl">
                    <div className="px-3.5 py-2.5 bg-white/5 border-b border-white/10 text-xs font-black text-white flex items-center justify-between">
                      <span>{activeDatingRoomPartner.name}</span>
                      <button
                        type="button"
                        onClick={() => setDatingRoomShowChat(false)}
                        className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                        aria-label="Fechar chat"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex-1 p-3 overflow-y-auto space-y-2">
                      {datingRoomMessages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-2xl text-xs ${
                            m.sender === 'me'
                              ? 'bg-rose-600 text-white ml-8'
                              : 'bg-white/15 text-white mr-8'
                          }`}
                        >
                          <div>{m.text}</div>
                        </div>
                      ))}
                      <div ref={datingChatEndRef} />
                    </div>

                    <form
                      onSubmit={handleSendDatingRoomMessage}
                      className="p-2.5 bg-black/60 border-t border-white/10 flex gap-2"
                    >
                      <input
                        type="text"
                        value={datingRoomInput}
                        onChange={(e) => setDatingRoomInput(e.target.value)}
                        placeholder="Escrever mensagem..."
                        className="flex-1 h-10 px-3.5 rounded-xl bg-white/10 border border-white/15 text-xs text-white placeholder:text-white/50 outline-none focus:border-rose-400"
                      />
                      <button
                        type="submit"
                        aria-label="Enviar mensagem na Sala de Namoro"
                        className="px-3.5 h-10 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer flex items-center justify-center"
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

            {/* Barra Inferior de Controlos Mobile (5 Ações Limpas e Sem Repetições) */}
            <div className="h-16 px-4 bg-[#14060c] border-t border-white/10 flex items-center justify-between sm:justify-center sm:gap-4 shrink-0 z-30">
              <button
                type="button"
                onClick={() => setDatingRoomMicOn((v) => !v)}
                aria-label={datingRoomMicOn ? 'Desligar microfone' : 'Ligar microfone'}
                className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition ${
                  !datingRoomMicOn
                    ? 'bg-red-600 text-white'
                    : myVoiceLevel > 12
                    ? 'bg-emerald-500 text-neutral-950 ring-4 ring-emerald-400/30'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {datingRoomMicOn ? <Mic className="w-5 h-5" /> : <MicOff className="w-5 h-5" />}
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
                aria-label={datingRoomCamOn ? 'Alternar câmara' : 'Ligar câmara'}
                className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer transition ${
                  !datingRoomCamOn
                    ? 'bg-red-600 text-white'
                    : localCameraStatus === 'live'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {datingRoomCamOn ? (
                  <Video className="w-5 h-5" />
                ) : (
                  <VideoOff className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setDatingRoomShowChat((v) => !v);
                  setUnreadDatingChatCount(0);
                }}
                className={`h-11 px-4 rounded-full text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                  datingRoomShowChat
                    ? 'bg-rose-600 text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>Chat</span>
                {!datingRoomShowChat && unreadDatingChatCount > 0 && (
                  <span className="w-5 h-5 rounded-full bg-amber-400 text-neutral-950 text-[10px] font-black flex items-center justify-center">
                    {unreadDatingChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowMobileReactionsMenu((v) => !v)}
                aria-label="Reações"
                className={`w-11 h-11 rounded-full text-base flex items-center justify-center cursor-pointer transition ${
                  showMobileReactionsMenu
                    ? 'bg-rose-600 text-white'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                {datingRoomReaction}
              </button>

              <button
                type="button"
                onClick={closeDatingRoomMeeting}
                aria-label="Terminar chamada"
                className="w-11 h-11 rounded-full bg-red-600 hover:bg-red-700 text-white flex items-center justify-center cursor-pointer transition"
              >
                <PhoneOff className="w-5 h-5" />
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
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-100 flex flex-col h-[500px] max-h-[88vh]">
            <div className="p-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {activeChatContext.type === 'direct' && (
                  <div className="relative shrink-0">
                    <img
                      src={activeChatContext.profile.photo}
                      alt={activeChatContext.profile.name}
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border-2 border-white/80"
                    />
                    <span
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${
                        activeChatContext.profile.isOnline ? 'bg-emerald-400' : 'bg-neutral-300'
                      }`}
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <h4 className="font-black text-sm truncate">
                    {activeChatContext.type === 'direct'
                      ? `${activeChatContext.profile.name} (${activeChatContext.profile.city})`
                      : activeChatContext.roomName}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[11px] text-rose-100">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        activeChatContext.type === 'direct'
                          ? activeChatContext.profile.isOnline
                            ? 'bg-emerald-300'
                            : 'bg-white/60'
                          : 'bg-emerald-300'
                      }`}
                    />
                    <span className="truncate font-semibold">
                      {activeChatContext.type === 'direct'
                        ? activeChatContext.profile.isOnline
                          ? 'Online'
                          : 'Offline'
                        : 'Sala P2P Ativa'}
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
                    className={`px-2.5 h-8 rounded-xl text-[11px] font-black flex items-center gap-1 cursor-pointer transition ${
                      chatQyfOpen
                        ? 'bg-amber-400 text-neutral-950'
                        : 'bg-black/25 hover:bg-black/35 text-amber-300 border border-white/20'
                    }`}
                  >
                    <span>QYF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveChatContext(null)}
                  aria-label="Fechar conversa"
                  className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 text-white font-bold flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Escolha rápida no Chat: Continuar Conversa ou Entrar na Sala correspondente */}
            {activeChatContext.type === 'direct' && (
              <div className="px-3.5 py-2 bg-rose-50/80 border-b border-rose-100 flex items-center justify-between gap-2 shrink-0">
                <div className="grid grid-cols-2 gap-2 w-full">
                  <button
                    type="button"
                    onClick={() => setChatQyfOpen(false)}
                    className="h-8.5 px-3 rounded-xl bg-rose-600 text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Conversar no Chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prof = activeChatContext.profile;
                      setActiveChatContext(null);
                      startDatingRoomMeeting(prof);
                    }}
                    className="h-8.5 px-3 rounded-xl bg-[#1f0a14] hover:bg-[#341021] text-white text-[11px] font-black flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer transition"
                  >
                    <Video className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>Entrar na Sala</span>
                  </button>
                </div>
              </div>
            )}

            {/* Descrição QYF recolhível dentro do Chat */}
            {activeChatContext.type === 'direct' && chatQyfOpen && (
              <div className="px-4 py-3 bg-[#1f0a14] text-white border-b border-rose-900/40 space-y-1.5 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-300">
                    QYF · {activeChatContext.profile.name}, {activeChatContext.profile.age} anos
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
                <div className="space-y-1 pt-0.5">
                  <div className="text-[11px] font-black text-rose-200">
                    Interesse: {formatProfileInterestsSummary(activeChatContext.profile.intentions)}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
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
              </div>
            )}

            <div className="flex-1 p-4 overflow-y-auto space-y-2.5 bg-neutral-50">
              {currentChatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3 rounded-2xl text-xs max-w-[85%] ${
                    msg.sender === 'me'
                      ? 'bg-rose-600 text-white ml-auto'
                      : 'bg-white border border-neutral-200 text-neutral-800'
                  }`}
                >
                  {msg.sender === 'other' && msg.senderName && (
                    <span className="font-black text-rose-600 block mb-0.5">
                      {msg.senderName}
                    </span>
                  )}
                  <div>{msg.text}</div>
                  {msg.time && (
                    <div
                      className={`text-[9.5px] mt-1 text-right ${
                        msg.sender === 'me' ? 'text-rose-100' : 'text-neutral-400'
                      }`}
                    >
                      {msg.time}
                    </div>
                  )}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={handleSendChatMessage}
              className="p-3 bg-white border-t flex gap-2 shrink-0"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Escreva a sua mensagem..."
                className="flex-1 h-10 px-3.5 rounded-xl bg-neutral-100 text-xs font-semibold text-neutral-900 outline-none focus:ring-2 focus:ring-rose-500/30"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Enviar</span>
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
