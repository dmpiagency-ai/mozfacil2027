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
  Sparkles,
  Coins,
  Heart,
  MessageCircle,
} from 'lucide-react';

type HeartLinkObjective = 'all' | 'amizade' | 'matrimonio';
type BondCategory = 'all' | 'amizade' | 'namoro' | 'casamento';
type PayMethod = 'mpesa' | 'emola';

// Regra Oficial de Preço Único e Créditos HeartLink:
// - Inscrição Mensal VIP Única: 100 MT = 100 Créditos (Duração: 30 Dias)
// - Sala de Namoro (Meeting): 0.5 Créditos por minuto (1 hora / 60 min = 30 Créditos)
const MONTHLY_SUBSCRIPTION_PRICE_MT = 100;
const MONTHLY_SUBSCRIPTION_CREDITS = 100;
const MONTHLY_SUBSCRIPTION_DAYS = 30;
const DATING_ROOM_CREDITS_PER_MINUTE = 0.5;
const DATING_ROOM_CREDITS_PER_HOUR = 30; // 60 min * 0.5 créditos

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
  profession: string;
  phone: string;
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
    intentions: ['matrimonio', 'namoro'],
    verified: true,
    isVipHighlight: true,
    profession: 'Arquitecta',
    phone: '+258 84 321 9876',
    bio: 'Arquitecta em Maputo. Procuro conexões genuínas, respeito e boas conversas.',
    availability: 'Sala de Namoro & WhatsApp: 08:00 - 20:00',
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
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    isVipHighlight: false,
    profession: 'Engenheiro Civil',
    phone: '+258 82 456 1122',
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
    profession: 'Gestora Hoteleira',
    phone: '+258 84 998 2211',
    bio: 'Adoro viagens, gastronomia costeira e conhecer novas amizades pelo país.',
    availability: 'Sala de Namoro & Vídeo: 09:00 - 19:00',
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
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    isVipHighlight: false,
    profession: 'Empresário Logístico',
    phone: '+258 86 771 3344',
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
    intentions: ['namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    profession: 'Contabilista',
    phone: '+258 85 612 4490',
    bio: 'Aprecio sinceridade, passeios na baía de Inhambane e pessoas com objectivos claros.',
    availability: 'Sala de Namoro: 17:30 - 22:00',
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
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    isVipHighlight: false,
    profession: 'Médico Clínico',
    phone: '+258 84 510 7832',
    bio: 'Apaixonado por medicina, música moçambicana e amizades verdadeiras que duram para a vida.',
    availability: 'Todos os dias: 18:00 - 22:00',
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
    intentions: ['matrimonio'],
    verified: true,
    isVipHighlight: true,
    profession: 'Docente Universitária',
    phone: '+258 87 309 6512',
    bio: 'Procuro um parceiro de vida com valores familiares fortes, diálogo aberto e cumplicidade.',
    availability: 'Sala de Namoro: 14:00 - 21:00',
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
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    profession: 'Consultor Financeiro',
    phone: '+258 84 890 1245',
    bio: 'Empreendedor na Matola. Gosto de viajar, desporto e partilhar bons momentos a dois.',
    availability: 'Disponível 24h',
    photo:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=600&q=80',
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
  const [newProfPhone, setNewProfPhone] = useState('+258 84 ');
  const [newProfBio, setNewProfBio] = useState('');
  const [newProfIntentions, setNewProfIntentions] = useState<
    ('amizade' | 'namoro' | 'matrimonio')[]
  >(['amizade', 'matrimonio']);
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);

  // =========================================================================
  // SISTEMA ÚNICO DE INSCRIÇÃO MENSAL: 100 MT = 100 CRÉDITOS (DURAÇÃO 30 DIAS)
  // =========================================================================
  const [hasMonthlySubscription, setHasMonthlySubscription] = useState<boolean>(false);
  const [creditsBalance, setCreditsBalance] = useState<number>(0);
  const [subscriptionDaysLeft, setSubscriptionDaysLeft] = useState<number>(0);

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

  // Chat Modal State
  const [activeChatContext, setActiveChatContext] = useState<ChatContext | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({});
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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
  const [datingRoomShowChat, setDatingRoomShowChat] = useState<boolean>(false);
  const [datingRoomMessages, setDatingRoomMessages] = useState<ChatMessage[]>([]);
  const [datingRoomInput, setDatingRoomInput] = useState<string>('');
  const [datingRoomReaction, setDatingRoomReaction] = useState<string>('💞');
  const [datingRoomPausedForCredits, setDatingRoomPausedForCredits] = useState<boolean>(false);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const hasValidCredits = hasMonthlySubscription && creditsBalance >= DATING_ROOM_CREDITS_PER_MINUTE && subscriptionDaysLeft > 0;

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

  // WebRTC Camera Lifecycle for Sala de Namoro (Meeting)
  useEffect(() => {
    let mounted = true;
    const stopStream = () => {
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
    };

    if (activeDatingRoomPartner && datingRoomCamOn) {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        navigator.mediaDevices
          .getUserMedia({ video: true, audio: datingRoomMicOn })
          .then((stream) => {
            if (!mounted) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            localStreamRef.current = stream;
            if (localVideoRef.current) {
              localVideoRef.current.srcObject = stream;
            }
          })
          .catch(() => {
            // Fallback silencioso para avatar se câmara não estiver disponível no dispositivo
          });
      }
    } else {
      stopStream();
    }

    return () => {
      mounted = false;
      stopStream();
    };
  }, [activeDatingRoomPartner, datingRoomCamOn, datingRoomMicOn]);

  // Temporizador e Tarifação da Sala de Namoro: 0.5 créditos por cada minuto (60s)
  useEffect(() => {
    if (!activeDatingRoomPartner || datingRoomPausedForCredits) return;

    const timer = window.setInterval(() => {
      setDatingRoomElapsedSeconds((prevSec) => {
        const nextSec = prevSec + 1;
        // A cada 60 segundos completos cobra 0.5 créditos
        if (nextSec > 0 && nextSec % 60 === 0) {
          setCreditsBalance((prevBal) => {
            const nextBal = Number(Math.max(0, prevBal - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1));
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

  // Função para simular avanço de minutos na Sala de Namoro (ex: +1 min = -0.5 créd ou +60 min = -30 créd)
  const handleAdvanceDatingMinutes = (minutesToAdd: number) => {
    const cost = Number((minutesToAdd * DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1));
    if (creditsBalance < cost) {
      setDatingRoomPausedForCredits(true);
      openSubscriptionModal({
        type: 'dating_room',
        profile: activeDatingRoomPartner || profiles[0],
      });
      return;
    }
    setDatingRoomElapsedSeconds((prev) => prev + minutesToAdd * 60);
    setCreditsBalance((prev) => Number(Math.max(0, prev - cost).toFixed(1)));
    setDatingRoomCreditsUsed((prev) => Number((prev + cost).toFixed(1)));
  };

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
            text: `Olá! Sou ${profile.name} (${profile.city}). O meu contacto e Sala de Namoro estão disponíveis. Como estás?`,
          },
        ],
      };
    });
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
            text: 'Bem-vindo(a) ao Chat P2P VIP (Inscrição Mensal 100 MT • 100 Créditos / 30 Dias)! Converse livremente ou convide alguém para a Sala de Namoro (0.5 créditos/min).',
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
    // Ao entrar na Sala de Namoro, reserva o primeiro minuto (0.5 créditos)
    setCreditsBalance((prev) =>
      Number(Math.max(0, prev - DATING_ROOM_CREDITS_PER_MINUTE).toFixed(1))
    );
    setDatingRoomCreditsUsed(DATING_ROOM_CREDITS_PER_MINUTE);
    setDatingRoomElapsedSeconds(0);
    setDatingRoomPausedForCredits(false);
    setDatingRoomReaction('💞');
    setDatingRoomMessages([
      {
        id: `dr-welcome-${profile.id}`,
        sender: 'other',
        senderName: profile.name,
        text: `Olá! Que bom ver-te aqui na Sala de Namoro em vídeo (${profile.city}). Vamos conversar! 💞`,
      },
    ]);
    setActiveDatingRoomPartner(profile);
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
      profession: newProfProfession.trim() || 'Profissional',
      phone: newProfPhone.trim() || '+258 84 123 4567',
      bio: newProfBio.trim(),
      availability: 'Disponível na Sala de Namoro',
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
    setChatHistories((prev) => ({
      ...prev,
      [key]: [
        ...(prev[key] || []),
        {
          id: `msg-${Date.now()}`,
          sender: 'me',
          text,
        },
      ],
    }));
    setChatInput('');
  };

  const handleSendDatingRoomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = datingRoomInput.trim();
    if (!text || !activeDatingRoomPartner) return;
    setDatingRoomMessages((prev) => [
      ...prev,
      {
        id: `drm-${Date.now()}`,
        sender: 'me',
        text,
      },
    ]);
    setDatingRoomInput('');
  };

  const remainingMinutesEstimate = Math.floor(
    creditsBalance / DATING_ROOM_CREDITS_PER_MINUTE
  );
  const remainingHoursPart = Math.floor(remainingMinutesEstimate / 60);
  const remainingMinsPart = remainingMinutesEstimate % 60;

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

      <div className="max-w-5xl mx-auto px-2.5 sm:px-4 pt-3 space-y-3.5">
        {/* ===================================================================== */}
        {/* 1. HEARTLINK HERO HEADER + VISITS & CREDITS WALLET + CRIAR PERFIL     */}
        {/*    + GLOSSY CONEXÕES CONFIRMADAS CARD (MATCHING TABLET/MOBILE PRINT)  */}
        {/* ===================================================================== */}
        <div className="bg-gradient-to-b from-[#ff0854] via-[#ec094f] to-[#d60646] text-white p-4 sm:p-5 rounded-[26px] shadow-[0_10px_28px_rgba(220,10,75,0.35)] relative overflow-hidden space-y-3.5">
          {/* Row 1: Emblema Dois Corações + HeartLink + VERIFICADO + Voltar */}
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              {/* Emblema Dois Corações Inteiros Bordados */}
              <div className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/35 shrink-0 shadow-inner">
                <svg viewBox="0 0 64 64" fill="none" className="w-7 h-7 sm:w-8 sm:h-8">
                  <g transform="translate(4, 15) rotate(-8 20 20)">
                    <path
                      d="M 20 34 C 10 24 4 18 4 11.5 C 4 5.5 8.5 1.5 14.5 1.5 C 17.2 1.5 19.5 2.8 20 4.2 C 20.5 2.8 22.8 1.5 25.5 1.5 C 31.5 1.5 36 5.5 36 11.5 C 36 18 30 24 20 34 Z"
                      fill="white"
                      opacity="0.92"
                      stroke="white"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M 20 31.5 C 11.5 22.5 6.5 17 6.5 11.5 C 6.5 6.8 10 3.5 14.5 3.5 C 16.8 3.5 18.8 4.6 20 6 C 21.2 4.6 23.2 3.5 25.5 3.5 C 30 3.5 33.5 6.8 33.5 11.5 C 33.5 17 28.5 22.5 20 31.5 Z"
                      stroke="#e11d48"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeDasharray="2 1.8"
                      opacity="0.85"
                    />
                  </g>
                  <g transform="translate(24, 12) rotate(8 20 20)">
                    <path
                      d="M 20 34 C 10 24 4 18 4 11.5 C 4 5.5 8.5 1.5 14.5 1.5 C 17.2 1.5 19.5 2.8 20 4.2 C 20.5 2.8 22.8 1.5 25.5 1.5 C 31.5 1.5 36 5.5 36 11.5 C 36 18 30 24 20 34 Z"
                      fill="white"
                      stroke="#fff1f2"
                      strokeWidth="1.8"
                    />
                    <path
                      d="M 20 31.5 C 11.5 22.5 6.5 17 6.5 11.5 C 6.5 6.8 10 3.5 14.5 3.5 C 16.8 3.5 18.8 4.6 20 6 C 21.2 4.6 23.2 3.5 25.5 3.5 C 30 3.5 33.5 6.8 33.5 11.5 C 33.5 17 28.5 22.5 20 31.5 Z"
                      stroke="#db2777"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeDasharray="2 1.8"
                    />
                  </g>
                </svg>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[22px] sm:text-2xl font-black tracking-tight leading-none">
                    Heart<span className="text-[#ffc2d4]">Link</span>
                  </h1>
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase font-black tracking-wider bg-[#9e0232]/80 text-[#fde047] px-2.5 py-0.5 rounded-full border border-[#fde047]/35">
                    <ShieldCheck className="w-3 h-3 text-[#fde047] shrink-0" />
                    <span>VERIFICADO</span>
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] text-pink-100 font-medium mt-1 leading-snug">
                  Conexões autênticas com privacidade e segurança.
                </p>
              </div>
            </div>

            {onBackToExplore && (
              <button
                type="button"
                onClick={onBackToExplore}
                aria-label="Voltar ao Explore"
                title="Voltar ao Explore"
                className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-md flex items-center justify-center border border-white/30 text-white shrink-0 transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.6]" />
              </button>
            )}
          </div>

          {/* Row 2: Visits Pill Badge ("2 visitas") + Carteira 100 Créditos (100 MT / 30 Dias) + Sala de Namoro */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 bg-white/18 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/30 text-white text-xs font-extrabold">
                <Eye className="w-3.5 h-3.5 text-white/95 shrink-0" />
                <span>{visitsCount} visitas</span>
              </span>

              <button
                type="button"
                onClick={() => openSubscriptionModal(null)}
                className="inline-flex items-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-neutral-950 px-3.5 py-1.5 rounded-full text-xs font-black shadow-sm transition cursor-pointer"
              >
                <Coins className="w-3.5 h-3.5 text-amber-950 shrink-0" />
                {hasMonthlySubscription && subscriptionDaysLeft > 0 ? (
                  <span>
                    {creditsBalance.toFixed(1)} Créditos • {subscriptionDaysLeft} Dias
                  </span>
                ) : (
                  <span>Inscrição Mensal: 100 Créditos (100 MT / 30 Dias)</span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => startDatingRoomMeeting(profiles[0])}
              className="inline-flex items-center gap-1.5 bg-white/20 hover:bg-white/30 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/40 text-white text-xs font-extrabold transition cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#fde047] shrink-0" />
              <span>Sala de Namoro (0.5 Créd/min)</span>
            </button>
          </div>

          {/* Row 3: Full-Width White Pill Button "+ Criar Perfil" */}
          <button
            type="button"
            onClick={() => setShowCreateProfileModal(true)}
            className="w-full h-11 sm:h-12 px-4 bg-white hover:bg-rose-50 active:scale-[0.99] text-[#d60646] font-extrabold text-xs sm:text-sm rounded-2xl shadow-md transition cursor-pointer flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4 stroke-[2.8]" />
            <span>Criar Perfil</span>
          </button>

          {/* Row 4: GLOSSY MAGENTA CARD "Conexões Confirmadas" */}
          <div className="pt-1">
            <div className="relative rounded-[26px] p-3 sm:p-4 bg-gradient-to-b from-[#ff66a3] via-[#f01468] to-[#c8004b] border-[1.5px] border-white/65 shadow-[0_10px_26px_rgba(160,0,60,0.45),inset_0_2px_6px_rgba(255,255,255,0.75)] overflow-hidden">
              {/* Top Specular Gloss Highlight */}
              <div className="absolute top-0 left-0 right-0 h-[46%] bg-gradient-to-b from-white/35 via-white/10 to-transparent rounded-t-[26px] pointer-events-none" />

              {/* Card Header */}
              <div className="relative z-10 flex items-center justify-between px-1 sm:px-2 mb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-white/25 border border-white/50 flex items-center justify-center shrink-0">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      className="w-4 h-4 text-white"
                    >
                      <line x1="7" y1="17" x2="7" y2="11" />
                      <line x1="12" y1="17" x2="12" y2="7" />
                      <line x1="17" y1="17" x2="17" y2="13" />
                    </svg>
                  </div>
                  <h2 className="text-base sm:text-xl font-black text-white tracking-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.25)]">
                    Conexões Confirmadas
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('all')}
                  title="Ver todas as conexões confirmadas"
                  className="w-7 h-7 rounded-full bg-[#e60067] hover:bg-rose-700 border-[1.8px] border-white flex items-center justify-center text-white shadow-sm cursor-pointer transition"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </button>
              </div>

              {/* 3 Inner Sub-Cards (Amizades, Namoros, Casamentos) in White Frame */}
              <div className="relative z-10 bg-white rounded-[20px] p-2 sm:p-2.5 shadow-inner grid grid-cols-3 gap-2 sm:gap-2.5">
                {/* 1. Amizades (Verde) */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('amizade')}
                  className="py-2.5 px-1.5 sm:px-3 rounded-2xl bg-[#eefbf3] border border-emerald-200/80 hover:border-emerald-400 active:scale-[0.98] flex flex-col items-center justify-center text-center transition cursor-pointer"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#10b981] to-[#059669] text-white flex items-center justify-center shadow-sm border border-emerald-300/60 shrink-0">
                    <Users className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.2]" />
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-1.5">
                    <span className="font-black text-base sm:text-lg text-[#064e3b] leading-none tabular-nums">
                      {bondCounts.amizades}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-[#10b981] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                    </span>
                  </div>
                  <div className="font-extrabold text-[11px] sm:text-xs text-neutral-900 leading-tight mt-1">
                    Amizades
                  </div>
                  <div className="font-semibold text-[9.5px] sm:text-[10px] text-neutral-500 leading-tight">
                    Confirmadas
                  </div>
                </button>

                {/* 2. Namoros (Rosa) */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('namoro')}
                  className="py-2.5 px-1.5 sm:px-3 rounded-2xl bg-[#fff0f5] border border-pink-200/80 hover:border-rose-400 active:scale-[0.98] flex flex-col items-center justify-center text-center transition cursor-pointer"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#ec4899] to-[#db2777] text-white flex items-center justify-center shadow-sm border border-pink-300/60 shrink-0 text-sm">
                    💞
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-1.5">
                    <span className="font-black text-base sm:text-lg text-[#500724] leading-none tabular-nums">
                      {bondCounts.namoros}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-[#ec4899] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                    </span>
                  </div>
                  <div className="font-extrabold text-[11px] sm:text-xs text-neutral-900 leading-tight mt-1">
                    Namoros
                  </div>
                  <div className="font-semibold text-[9.5px] sm:text-[10px] text-neutral-500 leading-tight">
                    Confirmados
                  </div>
                </button>

                {/* 3. Casamentos (Ouro) */}
                <button
                  type="button"
                  onClick={() => handleOpenBondsCategory('casamento')}
                  className="py-2.5 px-1.5 sm:px-3 rounded-2xl bg-[#fffbeb] border border-amber-200/80 hover:border-amber-400 active:scale-[0.98] flex flex-col items-center justify-center text-center transition cursor-pointer"
                >
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#f59e0b] to-[#d97706] text-white flex items-center justify-center shadow-sm border border-amber-300/60 shrink-0">
                    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 sm:w-5 sm:h-5">
                      <circle cx="9.5" cy="13" r="4.5" stroke="white" strokeWidth="2" />
                      <circle cx="14.5" cy="13" r="4.5" stroke="white" strokeWidth="2" />
                      <path
                        d="M13 7L14.5 8.5L16 7"
                        stroke="white"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                  <div className="flex items-center justify-center gap-1 mt-1.5">
                    <span className="font-black text-base sm:text-lg text-[#451a03] leading-none tabular-nums">
                      {bondCounts.casamentos}
                    </span>
                    <span className="w-4 h-4 rounded-full bg-[#f59e0b] text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3.2]" />
                    </span>
                  </div>
                  <div className="font-extrabold text-[11px] sm:text-xs text-neutral-900 leading-tight mt-1">
                    Casamentos
                  </div>
                  <div className="font-semibold text-[9.5px] sm:text-[10px] text-neutral-500 leading-tight">
                    Confirmados
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 2. CHAT P2P & SALA DE NAMORO (INSCRIÇÃO ÚNICA: 100 MT = 100 CRÉDITOS) */}
        {/* ===================================================================== */}
        <div className="bg-white rounded-[26px] border border-neutral-200/80 p-4 sm:p-5 shadow-2xs flex flex-col items-center space-y-3">
          <div className="text-center">
            <h2 className="text-xl sm:text-2xl font-extrabold uppercase tracking-[0.08em] text-[#d90066]">
              CHAT P2P &amp; SALA DE NAMORO
            </h2>
            <p className="text-xs font-bold text-neutral-500 mt-0.5">
              Inscrição Mensal Única: <strong className="text-[#d60646]">100 MT = 100 Créditos</strong> (Duração: 30 Dias)
            </p>
          </div>

          <div className="w-full max-w-2xl">
            <div className="relative rounded-full py-2.5 px-3 sm:px-5 bg-gradient-to-b from-[#ff66a3] via-[#eb0a62] to-[#b80048] border-[1.5px] border-pink-300/85 shadow-[0_8px_22px_rgba(220,0,95,0.38),inset_0_4px_8px_rgba(255,255,255,0.72),inset_0_-4px_8px_rgba(120,0,45,0.45)] overflow-hidden">
              {/* Top Specular Capsule Highlight */}
              <div className="absolute top-0.5 inset-x-4 h-[44%] bg-gradient-to-b from-white/55 via-white/20 to-transparent rounded-full pointer-events-none" />

              <div className="relative z-10 flex items-center justify-around">
                {/* 1: Chat P2P Coração Verde 3D (Incluído nos 100 Créditos / 30 Dias) */}
                <button
                  type="button"
                  onClick={() => handleOpenP2PRoom('Sala Chat P2P Coração 💚')}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
                  >
                    <defs>
                      <radialGradient id="gHeart" cx="38%" cy="30%" r="65%">
                        <stop offset="0%" stopColor="#86efac" />
                        <stop offset="35%" stopColor="#22c55e" />
                        <stop offset="85%" stopColor="#15803d" />
                        <stop offset="100%" stopColor="#052e16" />
                      </radialGradient>
                    </defs>
                    <path
                      d="M 50 82 C 46 78, 16 54, 16 34 C 16 20, 28 12, 39 12 C 45 12, 48 15, 50 18 C 52 15, 55 12, 61 12 C 72 12, 84 20, 84 34 C 84 54, 54 78, 50 82 Z"
                      fill="url(#gHeart)"
                      stroke="#bbf7d0"
                      strokeWidth="2"
                    />
                    <ellipse
                      cx="63"
                      cy="22"
                      rx="8"
                      ry="4"
                      transform="rotate(25 63 22)"
                      fill="#fff"
                      opacity="0.6"
                    />
                  </svg>
                  <span className="mt-1 text-[10.5px] sm:text-[11px] font-extrabold text-white px-2.5 py-0.5 rounded-full bg-[#7a0030]/85 border border-white/25 shadow-2xs">
                    100 Créditos
                  </span>
                </button>

                <div className="h-9 w-[1.5px] bg-white/45 rounded-full" />

                {/* 2: Sala de Namoro Meeting (0.5 Créd/min • 1h = 30 Créd) */}
                <button
                  type="button"
                  onClick={() => startDatingRoomMeeting(profiles[0])}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
                  >
                    <polygon points="32,20 68,20 78,38 22,38" fill="#7dd3fc" />
                    <polygon points="32,20 22,38 12,38" fill="#38bdf8" />
                    <polygon points="68,20 88,38 78,38" fill="#0284c7" />
                    <polygon points="22,38 50,38 50,84" fill="#0ea5e9" />
                    <polygon points="50,38 78,38 50,84" fill="#0284c7" />
                    <polygon points="12,38 22,38 50,84" fill="#0369a1" />
                    <polygon points="78,38 88,38 50,84" fill="#075985" />
                    <polygon points="34,22 48,22 46,36 30,36" fill="#fff" opacity="0.7" />
                    <circle cx="50" cy="38" r="2.5" fill="#fff" />
                  </svg>
                  <span className="mt-1 text-[10.5px] sm:text-[11px] font-extrabold text-white px-2.5 py-0.5 rounded-full bg-[#7a0030]/85 border border-white/25 shadow-2xs">
                    0.5 Créd/min
                  </span>
                </button>

                <div className="h-9 w-[1.5px] bg-white/45 rounded-full" />

                {/* 3: Coroa Dourada VIP 3D — Inscrição Mensal 100 MT (Substitui o antigo 1000 MT) */}
                <button
                  type="button"
                  onClick={() => openSubscriptionModal({ type: 'p2p', roomName: 'Sala VIP Coroa 👑 (100 MT)' })}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
                  >
                    <defs>
                      <linearGradient id="gCrown" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="40%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#a16207" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 18 68 L 14 36 L 32 50 L 50 24 L 68 50 L 86 36 L 82 68 Z"
                      fill="url(#gCrown)"
                      stroke="#854d0e"
                      strokeWidth="1.5"
                    />
                    <path
                      d="M 16 67 C 32 74, 68 74, 84 67 L 85 75 C 68 82, 32 82, 15 75 Z"
                      fill="#ca8a04"
                      stroke="#713f12"
                      strokeWidth="1.2"
                    />
                    <circle cx="50" cy="22" r="5" fill="#fef08a" stroke="#854d0e" />
                    <circle cx="14" cy="35" r="4" fill="#fef08a" stroke="#854d0e" />
                    <circle cx="86" cy="35" r="4" fill="#fef08a" stroke="#854d0e" />
                    <circle cx="50" cy="74" r="4.5" fill="#e11d48" stroke="#4c0519" />
                  </svg>
                  <span className="mt-1 text-[10.5px] sm:text-[11px] font-extrabold text-white px-3 py-0.5 rounded-full bg-[#7a0030]/85 border border-white/25 shadow-2xs">
                    100 MT
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Resumo da Sala de Namoro (Meeting) e Regras de Créditos */}
          <div className="w-full max-w-2xl bg-[#fff5f8] border border-pink-200/80 rounded-2xl p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 text-left">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#ff0854] to-[#c8004b] text-white flex items-center justify-center shrink-0 shadow-xs">
                <Video className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black text-neutral-900">
                  Sala de Namoro em Vídeo (Tipo Meeting)
                </div>
                <div className="text-[11px] text-neutral-600 font-semibold">
                  <strong className="text-[#d60646]">0.5 créditos/min</strong> • 1 Hora de namoro ={' '}
                  <strong className="text-[#d60646]">30 créditos</strong> • 100 créditos duram{' '}
                  <strong>30 dias</strong>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => startDatingRoomMeeting(profiles[0])}
              className="w-full sm:w-auto px-4 h-9 rounded-xl bg-[#d60646] hover:bg-[#b80048] text-white text-xs font-black shrink-0 flex items-center justify-center gap-1.5 shadow-xs cursor-pointer transition"
            >
              <Video className="w-3.5 h-3.5" />
              <span>Entrar na Sala de Namoro</span>
            </button>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 3. SEARCH, FILTERS & ACTIVE PROVINCE BANNER (MATCHING PRINT)          */}
        {/* ===================================================================== */}
        <div className="bg-white p-3.5 sm:p-4 rounded-[26px] border border-neutral-200/85 shadow-2xs space-y-2.5">
          {/* Full-width Search Input with Magnifying Glass Icon */}
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar por nome, cidade ou biografia..."
              className="w-full h-11 pl-10 pr-4 bg-[#f8f9fa] rounded-2xl text-xs sm:text-sm text-neutral-800 placeholder:text-neutral-400 border border-neutral-200/90 focus:outline-none focus:ring-2 focus:ring-rose-400 focus:bg-white transition"
            />
          </div>

          {/* 2 Equal Columns: Gender & Province Selects */}
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value)}
              aria-label="Filtrar por Género"
              className="h-11 px-3.5 bg-[#f8f9fa] rounded-2xl text-xs sm:text-sm font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
            >
              <option value="all">Género (Todos)</option>
              <option value="feminino">Feminino</option>
              <option value="masculino">Masculino</option>
            </select>

            <select
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              aria-label="Filtrar por Província"
              className="h-11 px-3.5 bg-[#f8f9fa] rounded-2xl text-xs sm:text-sm font-semibold border border-neutral-200/90 text-neutral-900 focus:outline-none focus:ring-2 focus:ring-rose-400"
            >
              <option value="all">Províncias (Todas)</option>
              {MOZAMBIQUE_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>

          {/* Objective Row: Objectivo: Todos | 🤝 Amizade | 💍 Matrimónio */}
          <div className="flex gap-2 overflow-x-auto no-scrollbar items-center pt-0.5">
            <span className="text-xs font-bold text-neutral-500 shrink-0">Objectivo:</span>
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'amizade', label: '🤝 Amizade' },
                { id: 'matrimonio', label: '💍 Matrimónio' },
              ] as const
            ).map((obj) => {
              const active = objectiveFilter === obj.id;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => setObjectiveFilter(obj.id)}
                  className={`h-8 px-3.5 rounded-xl text-xs shrink-0 cursor-pointer transition ${
                    active
                      ? 'font-extrabold bg-[#171717] text-white shadow-2xs'
                      : 'font-semibold bg-white text-neutral-800 border border-neutral-200 hover:bg-rose-50'
                  }`}
                >
                  {obj.label}
                </button>
              );
            })}
          </div>

          {/* Active Province Filter Banner (as seen in tablet/mobile screenshot) */}
          {provinceFilter !== 'all' && (
            <div className="mt-1 px-3.5 py-2.5 rounded-2xl bg-[#fff1f4] border border-rose-200/80 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-neutral-900 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#d60646] shrink-0" />
                <span className="truncate">
                  Apenas perfis em: <strong>{provinceFilter}</strong> ({filteredProfiles.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setProvinceFilter('all')}
                className="font-extrabold text-[#b80048] hover:underline shrink-0 cursor-pointer"
              >
                Ver Todas as Províncias
              </button>
            </div>
          )}
        </div>

        {/* ===================================================================== */}
        {/* 4. GRELHA DE PERFIS (COM ACESSO À CONVERSA E SALA DE NAMORO MEETING)  */}
        {/* ===================================================================== */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredProfiles.length > 0 ? (
            filteredProfiles.map((p) => {
              const unlocked = hasMonthlySubscription && subscriptionDaysLeft > 0;
              const isLiked = likedIds.includes(p.id);

              return (
                <div
                  key={p.id}
                  className="group bg-white rounded-3xl border border-neutral-200/90 overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col"
                >
                  <div className="relative aspect-[4/5] w-full bg-neutral-100 overflow-hidden">
                    <img
                      src={p.photo}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />

                    {/* Top-left badges */}
                    <div className="absolute top-2 left-2 flex flex-col gap-1">
                      {p.verified && (
                        <span className="text-[9px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-md shadow-xs">
                          ✓ Verificado
                        </span>
                      )}
                      {p.isVipHighlight && (
                        <span className="text-[9px] font-black bg-gradient-to-r from-amber-500 to-rose-500 text-white px-2 py-0.5 rounded-md shadow-xs">
                          👑 VIP 100 MT
                        </span>
                      )}
                    </div>

                    {/* Top-right favorite toggle */}
                    <button
                      type="button"
                      onClick={() => toggleLike(p.id)}
                      aria-label={`Marcar ${p.name} como favorito`}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/50 hover:bg-black/70 active:scale-90 text-white flex items-center justify-center text-xs transition cursor-pointer"
                    >
                      {isLiked ? '❤️' : '🤍'}
                    </button>

                    {/* Bottom overlay info */}
                    <div className="absolute bottom-2 left-2.5 right-2.5 text-white">
                      <div className="font-extrabold text-sm truncate">
                        {p.name}, {p.age}
                      </div>
                      <div className="text-[11px] text-neutral-200 truncate">
                        📍 {p.city} · {p.memberSince}
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        {p.intentions.includes('amizade') && (
                          <span className="text-[9.5px] font-bold bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded border border-rose-200/70">
                            🤝 Amizade
                          </span>
                        )}
                        {p.intentions.includes('matrimonio') && (
                          <span className="text-[9.5px] font-bold bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded border border-rose-200/70">
                            💍 Matrimónio
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-600 line-clamp-2 leading-tight">
                        {p.bio}
                      </p>
                      {unlocked && (
                        <div className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200 truncate">
                          📞 {p.phone}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => handleContactClick(p)}
                        className={`w-full h-8.5 active:scale-95 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors ${
                          unlocked
                            ? 'bg-emerald-600 hover:bg-emerald-700'
                            : 'bg-rose-600 hover:bg-rose-700'
                        }`}
                      >
                        {unlocked ? '💬 Abrir Conversa' : '💬 Conversar'}
                      </button>

                      <button
                        type="button"
                        onClick={() => startDatingRoomMeeting(p)}
                        className="w-full h-8.5 active:scale-95 bg-gradient-to-r from-[#831843] to-[#be185d] hover:from-[#701a3c] hover:to-[#9d174d] text-white text-[11px] font-extrabold rounded-xl shadow-xs cursor-pointer transition flex items-center justify-center gap-1"
                      >
                        <Video className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        <span>Sala de Namoro (0.5 Créd/m)</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="col-span-full bg-white rounded-3xl border border-neutral-200 p-8 text-center space-y-2.5">
              <p className="text-sm font-black text-neutral-800">
                Nenhum perfil encontrado para os filtros aplicados.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setProvinceFilter('all');
                  setGenderFilter('all');
                  setObjectiveFilter('all');
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
              >
                Ver Todas as Províncias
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
                WhatsApp / Telefone (Protegido por Privacidade)
              </label>
              <input
                type="tel"
                value={newProfPhone}
                onChange={(e) => setNewProfPhone(e.target.value)}
                placeholder="+258 84 123 4567"
                className="w-full h-10 px-3 rounded-xl bg-neutral-50 border border-neutral-300 text-xs font-semibold"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-neutral-700 block mb-1">
                Objectivos no HeartLink
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'amizade', label: '🤝 Amizade' },
                    { id: 'namoro', label: '💞 Namoro' },
                    { id: 'matrimonio', label: '💍 Matrimónio' },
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
      {/* MODAL: INSCRIÇÃO MENSAL ÚNICA (100 MT = 100 CRÉDITOS / 30 DIAS)       */}
      {/* ===================================================================== */}
      {showPaymentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inscrição Mensal HeartLink 100 Créditos"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-neutral-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-black text-base text-neutral-900">
                  👑 Inscrição Mensal HeartLink VIP
                </h3>
                <p className="text-xs text-neutral-500">
                  {pendingActionAfterPay?.type === 'dating_room'
                    ? `Entrar na Sala de Namoro com ${pendingActionAfterPay.profile.name}`
                    : pendingActionAfterPay?.type === 'chat'
                    ? `Conversar com ${pendingActionAfterPay.profile.name} (${pendingActionAfterPay.profile.city})`
                    : 'Plano único mensal com 100 créditos para Chat P2P e Sala de Namoro'}
                </p>
              </div>
              <button
                type="button"
                onClick={closePaymentModal}
                aria-label="Fechar"
                className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-neutral-200 text-neutral-700 font-bold flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* PLANO ÚNICO: 100 MT = 100 CRÉDITOS (30 DIAS) */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50 via-pink-50 to-amber-50 border-2 border-rose-500 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center font-black text-base shadow-xs">
                    👑
                  </span>
                  <div>
                    <div className="font-black text-sm text-neutral-900">
                      Inscrição Mensal VIP • 100 Créditos
                    </div>
                    <div className="text-[11px] font-bold text-rose-700">
                      Validade: {MONTHLY_SUBSCRIPTION_DAYS} Dias
                    </div>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-neutral-900 text-amber-300 text-sm font-black shrink-0">
                  {MONTHLY_SUBSCRIPTION_PRICE_MT} MT
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="p-2 rounded-xl bg-white/90 border border-rose-200/80">
                  <div className="text-[10px] font-bold text-neutral-500 uppercase">Créditos</div>
                  <div className="text-xs font-black text-neutral-900">100 Créditos</div>
                </div>
                <div className="p-2 rounded-xl bg-white/90 border border-rose-200/80">
                  <div className="text-[10px] font-bold text-neutral-500 uppercase">
                    Sala Namoro
                  </div>
                  <div className="text-xs font-black text-rose-700">0.5 Créd / min</div>
                </div>
                <div className="p-2 rounded-xl bg-white/90 border border-rose-200/80">
                  <div className="text-[10px] font-bold text-neutral-500 uppercase">1 Hora</div>
                  <div className="text-xs font-black text-neutral-900">
                    {DATING_ROOM_CREDITS_PER_HOUR} Créditos
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-neutral-600 leading-snug">
                Inclui acesso a conversas diretas, Sala Chat P2P e{' '}
                <strong>100 créditos válidos por 30 dias</strong> para usar na{' '}
                <strong>Sala de Namoro em Vídeo (Meeting)</strong> onde cada minuto custa{' '}
                <strong>0.5 créditos</strong> (1h = 30 créditos).
              </p>
            </div>

            {/* MOBILE MONEY INPUT */}
            <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-2.5">
              <label className="text-xs font-black text-neutral-800 block">
                Método de Pagamento Móvel ({MONTHLY_SUBSCRIPTION_PRICE_MT} MT)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedPayMethod('mpesa')}
                  className={`py-2 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    selectedPayMethod === 'mpesa'
                      ? 'bg-red-600 text-white'
                      : 'bg-neutral-200 text-neutral-800'
                  }`}
                >
                  M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedPayMethod('emola')}
                  className={`py-2 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    selectedPayMethod === 'emola'
                      ? 'bg-orange-500 text-white'
                      : 'bg-neutral-200 text-neutral-800'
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
                className="w-full h-11 px-3.5 rounded-xl bg-white border border-neutral-300 text-sm font-bold text-neutral-900 outline-none focus:border-rose-500"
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
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-md cursor-pointer transition-colors"
            >
              Ativar 100 Créditos por 100 MT (30 Dias)
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: SALA DE NAMORO EM VÍDEO (MEETING HEARTLINK - 0.5 CRÉD/MIN)     */}
      {/* ===================================================================== */}
      {activeDatingRoomPartner && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sala de Namoro HeartLink Meeting"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2.5 sm:p-4"
        >
          <div className="bg-[#12070c] text-white rounded-3xl max-w-4xl w-full overflow-hidden shadow-2xl border border-rose-500/40 flex flex-col max-h-[94vh]">
            {/* Top Bar: Meeting Status + Partner Selector + Real-time Credit & Minute Meter */}
            <div className="p-3 sm:p-4 bg-gradient-to-r from-[#4a041f] via-[#831843] to-[#4a041f] border-b border-rose-500/30 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider">
                  <span className="w-2 h-2 rounded-full bg-amber-300 animate-ping" />
                  <span>SALA DE NAMORO • MEETING</span>
                </span>

                <select
                  value={activeDatingRoomPartner.id}
                  onChange={(e) => {
                    const nextPartner = profiles.find((p) => p.id === e.target.value);
                    if (nextPartner) setActiveDatingRoomPartner(nextPartner);
                  }}
                  aria-label="Escolher par na Sala de Namoro"
                  className="h-8 px-2.5 rounded-xl bg-black/35 border border-white/25 text-xs font-extrabold text-white outline-none"
                >
                  {profiles.map((prof) => (
                    <option key={prof.id} value={prof.id} className="text-neutral-900">
                      💞 {prof.name} ({prof.city})
                    </option>
                  ))}
                </select>
              </div>

              {/* Tarifação ao Vivo: 0.5 Créditos/min | 1h = 30 Créditos | Saldo 30 Dias */}
              <div className="flex items-center gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-black/40 border border-white/15 text-xs font-black">
                  <Clock className="w-3.5 h-3.5 text-rose-400" />
                  <span className="tabular-nums">{formatDuration(datingRoomElapsedSeconds)}</span>
                  <span className="text-[10px] text-rose-200 font-bold">
                    (-{datingRoomCreditsUsed.toFixed(1)} Créd)
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-black">
                  <Coins className="w-3.5 h-3.5" />
                  <span>Saldo: {creditsBalance.toFixed(1)} Créd</span>
                  <span className="text-[10px] text-amber-200 font-bold">
                    ({subscriptionDaysLeft}d)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={closeDatingRoomMeeting}
                  aria-label="Sair da Sala de Namoro"
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Sub-bar: Regra de Tarifação Transparente + Simulador Rápido de Tempo (1 min / 1 hora) */}
            <div className="px-3.5 py-2 bg-[#1f0b14] border-b border-rose-500/20 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2 flex-wrap text-pink-200">
                <span className="font-black text-white">Tarifa Sala de Namoro:</span>
                <span className="px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/30 font-extrabold text-amber-300">
                  1 min = 0.5 Créditos
                </span>
                <span className="px-2 py-0.5 rounded-md bg-rose-950/90 border border-rose-500/30 font-extrabold text-emerald-300">
                  1 Hora (60 min) = 30 Créditos
                </span>
                <span className="text-pink-300/90">
                  • Tempo disponível c/ saldo atual:{' '}
                  <strong>
                    {remainingHoursPart}h {remainingMinsPart}m
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAdvanceDatingMinutes(1)}
                  className="px-2.5 py-1 rounded-lg bg-rose-600/80 hover:bg-rose-600 text-white font-black text-[10px] cursor-pointer transition"
                >
                  +1 Min (-0.5 Créd)
                </button>
                <button
                  type="button"
                  onClick={() => handleAdvanceDatingMinutes(60)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-black text-[10px] cursor-pointer transition"
                >
                  +1 Hora / 60m (-30 Créd)
                </button>
              </div>
            </div>

            {/* Main Video Stage + Optional Side Chat */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-3 p-3 sm:p-4 overflow-y-auto">
              {/* Video Grid (Partner + Local User Camera) */}
              <div
                className={`${
                  datingRoomShowChat ? 'lg:col-span-2' : 'lg:col-span-3'
                } grid grid-cols-1 sm:grid-cols-2 gap-3 min-h-[290px]`}
              >
                {/* Partner Video Stream Card */}
                <div className="relative rounded-2xl overflow-hidden bg-neutral-900 border border-rose-500/40 shadow-lg flex items-center justify-center min-h-[240px]">
                  <img
                    src={activeDatingRoomPartner.photo}
                    alt={activeDatingRoomPartner.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30" />

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                      ✓ {activeDatingRoomPartner.name}, {activeDatingRoomPartner.age}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-black/60 text-pink-200 text-[10px] font-bold">
                      📍 {activeDatingRoomPartner.city}
                    </span>
                  </div>

                  {/* Floating Reaction Overlay */}
                  <div className="absolute top-3 right-3 text-2xl animate-bounce">
                    {datingRoomReaction}
                  </div>

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-white">
                        {activeDatingRoomPartner.profession}
                      </div>
                      <div className="text-[10px] text-pink-200">
                        Em chamada de namoro ao vivo • Áudio HD Ativo
                      </div>
                    </div>
                    <span className="w-7 h-7 rounded-full bg-rose-600/90 flex items-center justify-center">
                      <Heart className="w-3.5 h-3.5 fill-white text-white" />
                    </span>
                  </div>
                </div>

                {/* Local User Camera Card (WebRTC) */}
                <div className="relative rounded-2xl overflow-hidden bg-[#1e0d16] border border-white/20 shadow-lg flex flex-col items-center justify-center min-h-[240px]">
                  {datingRoomCamOn ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                  ) : null}

                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none bg-gradient-to-t from-black/70 via-transparent to-transparent">
                    {!datingRoomCamOn && (
                      <div className="w-16 h-16 rounded-full bg-rose-600/30 border-2 border-rose-400 flex items-center justify-center text-2xl font-black">
                        {(currentUserName || 'Eu').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </div>

                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-black/65 text-white text-[10px] font-black">
                      👤 {currentUserName || 'O Meu Vídeo'}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-rose-600/80 text-white text-[10px] font-black">
                      {datingRoomMicOn ? '🎙️ Mic ON' : '🔇 Mic OFF'}
                    </span>
                  </div>

                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] text-pink-100">
                    <span>Custo acumulado: {datingRoomCreditsUsed.toFixed(1)} créditos</span>
                    <span className="font-bold text-amber-300">0.5 créd/min</span>
                  </div>
                </div>
              </div>

              {/* In-Meeting Chat Panel */}
              {datingRoomShowChat && (
                <div className="bg-[#1b0b12] rounded-2xl border border-rose-500/30 flex flex-col h-[290px] lg:h-auto overflow-hidden">
                  <div className="p-2.5 bg-rose-950/60 border-b border-rose-500/20 text-xs font-black text-pink-200 flex items-center justify-between">
                    <span>💬 Chat da Sala de Namoro</span>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  </div>
                  <div className="flex-1 p-3 overflow-y-auto space-y-2">
                    {datingRoomMessages.map((m) => (
                      <div
                        key={m.id}
                        className={`p-2.5 rounded-xl text-xs ${
                          m.sender === 'me'
                            ? 'bg-rose-600 text-white ml-6'
                            : 'bg-white/10 text-pink-100 mr-6'
                        }`}
                      >
                        {m.senderName && (
                          <div className="text-[10px] font-black text-amber-300 mb-0.5">
                            {m.senderName}
                          </div>
                        )}
                        <div>{m.text}</div>
                      </div>
                    ))}
                  </div>
                  <form
                    onSubmit={handleSendDatingRoomMessage}
                    className="p-2 border-t border-rose-500/20 flex gap-1.5"
                  >
                    <input
                      type="text"
                      value={datingRoomInput}
                      onChange={(e) => setDatingRoomInput(e.target.value)}
                      placeholder="Mensagem romântica..."
                      className="flex-1 h-9 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 h-9 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              )}
            </div>

            {/* Banner se os créditos terminarem */}
            {datingRoomPausedForCredits && (
              <div className="mx-4 mb-2 p-3 rounded-2xl bg-amber-500/20 border border-amber-400 text-amber-200 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold">
                  Os seus créditos terminaram. Recarregue 100 Créditos (100 MT / 30 Dias) para
                  continuar na Sala de Namoro.
                </span>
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
                  + Recarregar 100 Créditos (100 MT)
                </button>
              </div>
            )}

            {/* Bottom Meeting Controls Bar */}
            <div className="p-3 sm:p-4 bg-[#190810] border-t border-rose-500/30 flex flex-wrap items-center justify-between gap-2">
              {/* Romantic Reactions */}
              <div className="flex items-center gap-1.5">
                {(['❤️', '💞', '🌹', '🥂', '✨'] as const).map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setDatingRoomReaction(emoji)}
                    className={`w-9 h-9 rounded-xl border text-base flex items-center justify-center cursor-pointer transition ${
                      datingRoomReaction === emoji
                        ? 'bg-rose-600 border-white scale-105'
                        : 'bg-white/10 border-white/15 hover:bg-white/20'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>

              {/* Camera / Mic / Chat / Recharge / End Controls */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setDatingRoomMicOn((v) => !v)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                    datingRoomMicOn
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : 'bg-red-600/80 text-white'
                  }`}
                >
                  {datingRoomMicOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                  <span>{datingRoomMicOn ? 'Microfone' : 'Mudo'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDatingRoomCamOn((v) => !v)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                    datingRoomCamOn
                      ? 'bg-white/15 hover:bg-white/25 text-white'
                      : 'bg-red-600/80 text-white'
                  }`}
                >
                  {datingRoomCamOn ? (
                    <Video className="w-4 h-4" />
                  ) : (
                    <VideoOff className="w-4 h-4" />
                  )}
                  <span>{datingRoomCamOn ? 'Câmara' : 'Sem Vídeo'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDatingRoomShowChat((v) => !v)}
                  className={`h-10 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                    datingRoomShowChat
                      ? 'bg-rose-600 text-white'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Chat</span>
                </button>

                <button
                  type="button"
                  onClick={closeDatingRoomMeeting}
                  className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>Terminar</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: CHAT DIRETO OU SALA P2P                                        */}
      {/* ===================================================================== */}
      {activeChatContext && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Conversa HeartLink"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-neutral-100 flex flex-col h-[480px] max-h-[88vh]">
            <div className="p-4 bg-gradient-to-r from-rose-600 to-pink-600 text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="font-black text-sm truncate">
                  {activeChatContext.type === 'direct'
                    ? `${activeChatContext.profile.name} (${activeChatContext.profile.city})`
                    : activeChatContext.roomName}
                </h4>
                <p className="text-[11px] text-rose-100 truncate">
                  {activeChatContext.type === 'direct'
                    ? `WhatsApp Desbloqueado: ${activeChatContext.profile.phone}`
                    : `Inscrição Mensal Ativa • Saldo: ${creditsBalance.toFixed(1)} Créditos (${subscriptionDaysLeft} dias)`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {activeChatContext.type === 'direct' && (
                  <button
                    type="button"
                    onClick={() => {
                      const prof = activeChatContext.profile;
                      setActiveChatContext(null);
                      startDatingRoomMeeting(prof);
                    }}
                    title="Ir para Sala de Namoro em Vídeo (0.5 Créd/min)"
                    className="px-2.5 h-8 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-[11px] font-black flex items-center gap-1 cursor-pointer"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>Sala Namoro</span>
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
                  <span>{msg.text}</span>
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
