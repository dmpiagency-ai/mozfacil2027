import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ArrowLeft, Send, X, Plus } from 'lucide-react';

type HeartLinkObjective = 'all' | 'amizade' | 'namoro' | 'matrimonio';
type BondCategory = 'all' | 'amizade' | 'namoro' | 'casamento';
type P2PTier = 'heart' | 'diamond' | 'king';
type PayMethod = 'mpesa' | 'emola';

interface HeartLinkPlan {
  id: string;
  name: string;
  price: number;
  badge: string;
  tier?: P2PTier;
  desc: string;
}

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
  p2pTier: P2PTier;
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
  | { type: 'p2p'; tier: P2PTier };

interface HeartLinkModuleProps {
  onBackToExplore?: () => void;
  currentUserName?: string;
}

const PLANS: HeartLinkPlan[] = [
  {
    id: 'contact_20mt',
    name: 'Desbloquear apenas este contacto',
    price: 20,
    badge: '20 MT',
    desc: 'Acesso permanente exclusivo a este perfil e WhatsApp',
  },
  {
    id: 'access_50mt',
    name: 'Passe 24 Horas',
    price: 50,
    badge: '50 MT',
    desc: 'Conversas e contactos elegíveis durante 24h',
  },
  {
    id: 'monthly_100mt',
    name: 'Nível Coração ♥️ (30 Dias)',
    price: 100,
    badge: '100 MT',
    tier: 'heart',
    desc: 'Acesso mensal + Sala CHAT P2P Coração (100 MT)',
  },
  {
    id: 'monthly_250mt',
    name: 'Nível Diamante 💎 (30 Dias)',
    price: 250,
    badge: '250 MT',
    tier: 'diamond',
    desc: 'Acesso mensal + Sala CHAT P2P Diamante (250 MT)',
  },
  {
    id: 'monthly_1000mt',
    name: 'Nível VIP Coroa 👑 (30 Dias)',
    price: 1000,
    badge: '1.000 MT',
    tier: 'king',
    desc: 'Acesso total VIP + Sala CHAT P2P Coroa Dourada (1.000 MT)',
  },
];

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
    p2pTier: 'heart',
    profession: 'Arquitecta',
    phone: '+258 84 321 9876',
    bio: 'Arquitecta em Maputo. Procuro conexões genuínas, respeito e boas conversas.',
    availability: 'WhatsApp: 08:00 - 20:00',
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
    p2pTier: 'king',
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
    p2pTier: 'diamond',
    profession: 'Gestora Hoteleira',
    phone: '+258 84 998 2211',
    bio: 'Adoro viagens, gastronomia costeira e conhecer novas amizades pelo país.',
    availability: 'WhatsApp & Vídeo: 09:00 - 19:00',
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
    p2pTier: 'diamond',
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
    city: 'Matola',
    province: 'Maputo Província',
    memberSince: 'Membro há 4m',
    intentions: ['namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    p2pTier: 'heart',
    profession: 'Contabilista',
    phone: '+258 85 612 4490',
    bio: 'Aprecio sinceridade, passeios ao fim de tarde e pessoas com objectivos claros de vida.',
    availability: 'WhatsApp: 17:30 - 22:00',
    photo:
      'https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-6',
    name: 'Dércio Sitoe',
    age: 29,
    gender: 'masculino',
    city: 'Nampula',
    province: 'Nampula',
    memberSince: 'Membro há 9m',
    intentions: ['amizade', 'namoro'],
    verified: true,
    isVipHighlight: false,
    p2pTier: 'heart',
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
    p2pTier: 'king',
    profession: 'Docente Universitária',
    phone: '+258 87 309 6512',
    bio: 'Procuro um parceiro de vida com valores familiares fortes, diálogo aberto e cumplicidade.',
    availability: 'WhatsApp: 14:00 - 21:00',
    photo:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=600&q=80',
  },
  {
    id: 'hl-8',
    name: 'Hélder Mondlane',
    age: 33,
    gender: 'masculino',
    city: 'Maputo',
    province: 'Maputo Cidade',
    memberSince: 'Membro há 1a',
    intentions: ['namoro', 'matrimonio'],
    verified: true,
    isVipHighlight: true,
    p2pTier: 'king',
    profession: 'Consultor Financeiro',
    phone: '+258 84 890 1245',
    bio: 'Empreendedor em Maputo. Gosto de viajar, desporto e partilhar bons momentos a dois.',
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
    category: 'namoro',
    type: 'Namoro Confirmado 💞',
    user1: 'Neusa Chissano',
    user2: 'Hélder Mondlane',
    city: 'Matola',
    date: '19/10/2026',
  },
];

const P2P_TITLES: Record<P2PTier, string> = {
  heart: 'Sala P2P Coração ♥️ (100 MT)',
  diamond: 'Sala P2P Diamante 💎 (250 MT)',
  king: 'Sala P2P VIP Coroa 👑 (1000 MT)',
};

const P2P_PLAN_MAP: Record<P2PTier, string> = {
  heart: 'monthly_100mt',
  diamond: 'monthly_250mt',
  king: 'monthly_1000mt',
};

export const HeartLinkModule: React.FC<HeartLinkModuleProps> = ({
  onBackToExplore,
  currentUserName,
}) => {
  const [profiles, setProfiles] = useState<HeartLinkProfile[]>(INITIAL_PROFILES);
  const [searchQuery, setSearchQuery] = useState('');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');
  const [objectiveFilter, setObjectiveFilter] = useState<HeartLinkObjective>('all');

  // Favorites & Floating Hearts Widget State
  const [likedIds, setLikedIds] = useState<string[]>(['hl-1']);
  const [heartsFloatingOn, setHeartsFloatingOn] = useState(true);

  // Confirmed Connections Counter & Modal State
  const [confirmedBonds, setConfirmedBonds] = useState<ConfirmedBond[]>(INITIAL_BONDS);
  const [showBondsModal, setShowBondsModal] = useState(false);
  const [activeBondCategory, setActiveBondCategory] = useState<BondCategory>('all');
  const [newBondPartner, setNewBondPartner] = useState('Ana Sofia');
  const [newBondCategory, setNewBondCategory] = useState<'amizade' | 'namoro' | 'casamento'>('amizade');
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
  const [newProfIntentions, setNewProfIntentions] = useState<('amizade' | 'namoro' | 'matrimonio')[]>([
    'amizade',
    'matrimonio',
  ]);
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);

  // Access & Payment State
  const [activeMonthlyTier, setActiveMonthlyTier] = useState<P2PTier | null>(null);
  const [has24hAccess, setHas24hAccess] = useState(false);
  const [unlockedContacts, setUnlockedContacts] = useState<string[]>([]);

  // Payment Modal State
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('contact_20mt');
  const [selectedPayMethod, setSelectedPayMethod] = useState<PayMethod>('mpesa');
  const [payPhoneInput, setPayPhoneInput] = useState('');
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [pendingTargetProfile, setPendingTargetProfile] = useState<HeartLinkProfile | null>(null);

  // Chat Modal State
  const [activeChatContext, setActiveChatContext] = useState<ChatContext | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({});
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const canContact = (profileId: string): boolean => {
    return Boolean(activeMonthlyTier || has24hAccess || unlockedContacts.includes(profileId));
  };

  // Dynamic Confirmed Counts starting from official art direction baseline (128, 56, 12)
  const bondCounts = useMemo(() => {
    const extraAmizades = confirmedBonds.filter((b) => b.category === 'amizade').length - 1;
    const extraNamoros = confirmedBonds.filter((b) => b.category === 'namoro').length - 1;
    const extraCasamentos = confirmedBonds.filter((b) => b.category === 'casamento').length - 1;
    return {
      amizades: 128 + Math.max(0, extraAmizades),
      namoros: 56 + Math.max(0, extraNamoros),
      casamentos: 12 + Math.max(0, extraCasamentos),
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
    ctx.type === 'direct' ? `direct_${ctx.profile.id}` : `p2p_${ctx.tier}`;

  const currentChatMessages = useMemo(() => {
    if (!activeChatContext) return [];
    const key = getChatKey(activeChatContext);
    return chatHistories[key] || [];
  }, [activeChatContext, chatHistories]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [currentChatMessages.length, activeChatContext]);

  const openDirectChat = (profile: HeartLinkProfile) => {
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
            text: `Olá! Sou ${profile.name} (${profile.city}). O meu contacto está disponível. Como estás?`,
          },
        ],
      };
    });
    setActiveChatContext(ctx);
  };

  const openPlansModal = (
    defaultPlan = 'contact_20mt',
    targetProfile: HeartLinkProfile | null = null
  ) => {
    setPendingTargetProfile(targetProfile);
    setSelectedPlanId(defaultPlan);
    setPaymentError(null);
    setShowPaymentModal(true);
  };

  const closePaymentModal = () => {
    setShowPaymentModal(false);
    setPaymentError(null);
  };

  const handleContactClick = (profile: HeartLinkProfile) => {
    if (canContact(profile.id)) {
      openDirectChat(profile);
    } else {
      openPlansModal('contact_20mt', profile);
    }
  };

  const handleOpenP2PRoom = (tier: P2PTier) => {
    if (activeMonthlyTier !== tier) {
      openPlansModal(P2P_PLAN_MAP[tier], null);
      return;
    }
    const ctx: ChatContext = { type: 'p2p', tier };
    const key = getChatKey(ctx);
    const title = P2P_TITLES[tier];
    setChatHistories((prev) => {
      if (prev[key]) return prev;
      return {
        ...prev,
        [key]: [
          {
            id: `welcome-p2p-${tier}`,
            sender: 'other',
            senderName: `Comunidade ${title}`,
            text: 'Bem-vindo(a) ao Chat P2P exclusivo! Todos os membros aqui possuem passe ativo neste nível.',
          },
        ],
      };
    });
    setActiveChatContext(ctx);
  };

  const handleConfirmPayment = () => {
    const digits = payPhoneInput.replace(/\D/g, '');
    if (digits.length < 8) {
      setPaymentError('Insira um número M-Pesa / e-Mola válido (ex: 84 123 4567).');
      return;
    }

    const plan = PLANS.find((p) => p.id === selectedPlanId);
    let unlockedNow = false;

    if (selectedPlanId === 'contact_20mt' && pendingTargetProfile) {
      setUnlockedContacts((prev) =>
        prev.includes(pendingTargetProfile.id) ? prev : [...prev, pendingTargetProfile.id]
      );
      unlockedNow = true;
    } else if (selectedPlanId === 'access_50mt') {
      setHas24hAccess(true);
      unlockedNow = true;
    } else if (plan?.tier) {
      setActiveMonthlyTier(plan.tier);
      unlockedNow = true;
    }

    closePaymentModal();

    if (pendingTargetProfile && unlockedNow) {
      const target = pendingTargetProfile;
      setPendingTargetProfile(null);
      openDirectChat(target);
    } else if (plan?.tier && !pendingTargetProfile) {
      const tier = plan.tier;
      const ctx: ChatContext = { type: 'p2p', tier };
      const key = getChatKey(ctx);
      const title = P2P_TITLES[tier];
      setChatHistories((prev) => {
        if (prev[key]) return prev;
        return {
          ...prev,
          [key]: [
            {
              id: `welcome-p2p-${tier}`,
              sender: 'other',
              senderName: `Comunidade ${title}`,
              text: 'Bem-vindo(a) ao Chat P2P exclusivo! Todos os membros aqui possuem passe ativo neste nível.',
            },
          ],
        };
      });
      setActiveChatContext(ctx);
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
      p2pTier: activeMonthlyTier || 'heart',
      profession: newProfProfession.trim() || 'Profissional',
      phone: newProfPhone.trim() || '+258 84 123 4567',
      bio: newProfBio.trim(),
      availability: 'Disponível no HeartLink',
      photo: defaultPhoto,
    };

    setProfiles((prev) => [createdProfile, ...prev]);
    setUnlockedContacts((prev) => [...prev, createdProfile.id]);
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

  return (
    <div className="relative bg-[#fafafa] text-[#171717] rounded-3xl overflow-hidden shadow-xl border border-pink-200/80 max-w-5xl w-full mx-auto mb-6 pb-8">
      <style>{`
        .hl-p2p-title {
          -webkit-text-stroke: 1px #ffffff;
          filter: drop-shadow(0 2px 8px rgba(255, 0, 122, 0.35));
        }
        @keyframes heart-bubble-float {
          0% { transform: translateY(0) scale(0.5) rotate(-10deg); opacity: 0; }
          15% { opacity: 0.95; }
          80% { opacity: 0.85; }
          100% { transform: translateY(-95px) scale(1.2) rotate(15deg); opacity: 0; }
        }
        @keyframes heart-pulse-glow {
          0%, 100% { transform: scale(1); filter: drop-shadow(0 2px 8px rgba(244, 63, 94, 0.4)); }
          50% { transform: scale(1.08); filter: drop-shadow(0 4px 16px rgba(244, 63, 94, 0.8)); }
        }
        .animate-heart-pulse-glow {
          animation: heart-pulse-glow 2s ease-in-out infinite;
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-2.5 sm:px-4 pt-3 space-y-3.5">
        {/* ===================================================================== */}
        {/* 1. HEARTLINK HEADER + CONEXÕES CONFIRMADAS CARD                       */}
        {/* ===================================================================== */}
        <div className="bg-gradient-to-r from-rose-600 via-pink-600 to-rose-700 text-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl shadow-lg relative overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3">
              {onBackToExplore && (
                <button
                  type="button"
                  onClick={onBackToExplore}
                  aria-label="Voltar ao Explore"
                  title="Voltar ao Explore"
                  className="w-10 h-10 rounded-2xl bg-white/15 hover:bg-white/25 active:scale-95 backdrop-blur-md flex items-center justify-center border border-white/30 text-white shrink-0 transition cursor-pointer"
                >
                  <ArrowLeft className="w-5 h-5 stroke-[2.6]" />
                </button>
              )}

              {/* Emblema Dois Corações Inteiros Bordados */}
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/30 shrink-0 shadow-inner">
                <svg viewBox="0 0 64 64" fill="none" className="w-7 h-7 sm:w-8 sm:h-8">
                  <g transform="translate(4, 15) rotate(-8 20 20)">
                    <path
                      d="M 20 34 C 10 24 4 18 4 11.5 C 4 5.5 8.5 1.5 14.5 1.5 C 17.2 1.5 19.5 2.8 20 4.2 C 20.5 2.8 22.8 1.5 25.5 1.5 C 31.5 1.5 36 5.5 36 11.5 C 36 18 30 24 20 34 Z"
                      fill="white"
                      opacity="0.9"
                      stroke="white"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M 20 31.5 C 11.5 22.5 6.5 17 6.5 11.5 C 6.5 6.8 10 3.5 14.5 3.5 C 16.8 3.5 18.8 4.6 20 6 C 21.2 4.6 23.2 3.5 25.5 3.5 C 30 3.5 33.5 6.8 33.5 11.5 C 33.5 17 28.5 22.5 20 31.5 Z"
                      stroke="#e11d48"
                      strokeWidth="1.2"
                      strokeLinecap="round"
                      strokeDasharray="2 1.8"
                      opacity="0.8"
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

              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight leading-none">
                    Heart<span className="text-pink-200">Link</span>
                  </h1>
                  <span className="text-[9.5px] uppercase font-black tracking-wider bg-black/20 text-amber-300 px-2 py-0.5 rounded-full border border-amber-300/30">
                    🛡️ Verificado
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-pink-100 font-medium mt-0.5">
                  Conexões autênticas com privacidade e segurança.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => openPlansModal('monthly_100mt', null)}
                title="Ver Planos e Passes HeartLink"
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 backdrop-blur-md px-2.5 py-2 rounded-xl border border-white/20 text-white text-[11px] font-bold transition cursor-pointer shrink-0"
              >
                <span>👁️ 2.4k</span>
                {activeMonthlyTier && (
                  <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-400 text-neutral-950 text-[9px] font-black uppercase">
                    {activeMonthlyTier === 'king'
                      ? 'VIP'
                      : activeMonthlyTier === 'diamond'
                      ? 'Diamante'
                      : 'Coração'}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowCreateProfileModal(true)}
                className="flex-1 sm:flex-none h-10 px-4 bg-white text-rose-600 hover:bg-rose-50 active:scale-95 font-black text-xs rounded-xl shadow-sm transition cursor-pointer flex items-center justify-center gap-1"
              >
                <Plus className="w-3.5 h-3.5 stroke-[3]" />
                <span>Criar Perfil</span>
              </button>
            </div>
          </div>

          {/* SUB-NAVEGAÇÃO: CONEXÕES CONFIRMADAS (GLOSSY MAGENTA CARD) */}
          <div className="mt-3 pt-3 border-t border-white/20">
            <div className="w-full max-w-2xl mx-auto">
              <div className="relative rounded-[2rem] p-2.5 sm:p-3.5 bg-gradient-to-r from-[#d90066] via-[#ff007a] to-[#d90066] border-2 border-pink-300/90 shadow-[0_8px_25px_rgba(255,0,122,0.35),inset_0_2px_4px_rgba(255,255,255,0.7),inset_0_-3px_6px_rgba(0,0,0,0.3)] overflow-hidden">
                {/* Brilho Especular Superior */}
                <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/45 via-white/15 to-transparent rounded-t-[2rem] pointer-events-none" />

                {/* Título do Card */}
                <div className="relative z-10 flex items-center justify-between px-3 py-1 mb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-full bg-white/25 border border-white/40 flex items-center justify-center text-xs">
                      📊
                    </div>
                    <h2 className="text-base sm:text-xl font-black text-white tracking-tight drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]">
                      Conexões Confirmadas
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenBondsCategory('all')}
                    title="Ver todas as conexões confirmadas"
                    className="w-6 h-6 rounded-full bg-[#e60067] hover:bg-rose-700 border-2 border-white flex items-center justify-center text-xs font-black shadow-md cursor-pointer transition"
                  >
                    ✓
                  </button>
                </div>

                {/* 3 Sub-Cards Internos (Verde, Rosa, Ouro) */}
                <div className="relative z-10 bg-white rounded-2xl sm:rounded-[1.5rem] p-1.5 sm:p-2.5 shadow-inner border border-pink-100/80 grid grid-cols-3 gap-1.5 sm:gap-2.5">
                  {/* Amizades (Verde) */}
                  <button
                    type="button"
                    onClick={() => handleOpenBondsCategory('amizade')}
                    className="p-2 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#f0fdf4] to-[#e6f4ea] border border-emerald-200/90 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 cursor-pointer hover:border-emerald-400 active:scale-[0.98] transition text-left"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-800 text-white flex items-center justify-center shadow-md border border-emerald-300/80 shrink-0 text-sm">
                      👥
                    </div>
                    <div className="text-center sm:text-left min-w-0">
                      <div className="font-black text-base sm:text-lg text-emerald-900 leading-none tabular-nums">
                        {bondCounts.amizades}
                      </div>
                      <div className="font-black text-[10px] sm:text-xs text-slate-900 leading-tight mt-0.5">
                        Amizades
                      </div>
                      <div className="font-extrabold text-[8.5px] sm:text-[10px] text-slate-500 leading-tight">
                        Confirmadas
                      </div>
                    </div>
                  </button>

                  {/* Namoros (Rosa) */}
                  <button
                    type="button"
                    onClick={() => handleOpenBondsCategory('namoro')}
                    className="p-2 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#fff0f5] to-[#fce4ec] border border-pink-200/90 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 cursor-pointer hover:border-rose-400 active:scale-[0.98] transition text-left"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-rose-500 via-pink-600 to-rose-800 text-white flex items-center justify-center shadow-md border border-pink-300/80 shrink-0 text-sm">
                      💞
                    </div>
                    <div className="text-center sm:text-left min-w-0">
                      <div className="font-black text-base sm:text-lg text-rose-950 leading-none tabular-nums">
                        {bondCounts.namoros}
                      </div>
                      <div className="font-black text-[10px] sm:text-xs text-slate-900 leading-tight mt-0.5">
                        Namoros
                      </div>
                      <div className="font-extrabold text-[8.5px] sm:text-[10px] text-slate-500 leading-tight">
                        Confirmados
                      </div>
                    </div>
                  </button>

                  {/* Casamentos (Ouro) */}
                  <button
                    type="button"
                    onClick={() => handleOpenBondsCategory('casamento')}
                    className="p-2 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#fffbeb] to-[#fef3c7] border border-amber-200/90 flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2.5 cursor-pointer hover:border-amber-400 active:scale-[0.98] transition text-left"
                  >
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br from-amber-400 via-amber-500 to-amber-700 text-white flex items-center justify-center shadow-md border border-amber-300/80 shrink-0 text-sm">
                      💍
                    </div>
                    <div className="text-center sm:text-left min-w-0">
                      <div className="font-black text-base sm:text-lg text-amber-950 leading-none tabular-nums">
                        {bondCounts.casamentos}
                      </div>
                      <div className="font-black text-[10px] sm:text-xs text-slate-900 leading-tight mt-0.5">
                        Casamentos
                      </div>
                      <div className="font-extrabold text-[8.5px] sm:text-[10px] text-slate-500 leading-tight">
                        Confirmados
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 2. CHAT P2P GLOSSY CAPSULE SECTION                                    */}
        {/* ===================================================================== */}
        <div className="bg-white/90 rounded-2xl sm:rounded-3xl border border-pink-100 p-3 sm:p-4 shadow-sm flex flex-col items-center">
          <h2 className="hl-p2p-title text-2xl sm:text-3xl font-black uppercase tracking-wider text-transparent bg-clip-text bg-gradient-to-b from-[#ff1a8c] via-[#e60067] to-[#b3004b] mb-2.5">
            CHAT P2P
          </h2>

          <div className="w-full max-w-xl">
            <div className="relative rounded-full p-2 sm:p-2.5 bg-gradient-to-r from-[#d90066] via-[#ff007a] to-[#d90066] border-2 border-pink-300/80 shadow-[0_6px_20px_rgba(255,0,122,0.45),inset_0_2px_4px_rgba(255,255,255,0.6),inset_0_-3px_6px_rgba(0,0,0,0.3)] overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/45 via-white/15 to-transparent rounded-t-full pointer-events-none" />

              <div className="relative z-10 flex items-center justify-around">
                {/* Nível 1: Coração Verde 3D (100 MT) */}
                <button
                  type="button"
                  onClick={() => handleOpenP2PRoom('heart')}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-10 h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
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
                  <span className="mt-1 text-[11px] font-black text-white px-2.5 py-0.5 rounded-full bg-black/30 border border-white/25">
                    100 MT
                  </span>
                </button>

                <div className="h-10 w-[2px] bg-white/40 rounded-full shadow-[0_0_2px_rgba(255,255,255,0.8)]" />

                {/* Nível 2: Diamante Azul 3D (250 MT) */}
                <button
                  type="button"
                  onClick={() => handleOpenP2PRoom('diamond')}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-10 h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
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
                  <span className="mt-1 text-[11px] font-black text-white px-2.5 py-0.5 rounded-full bg-black/30 border border-white/25">
                    250 MT
                  </span>
                </button>

                <div className="h-10 w-[2px] bg-white/40 rounded-full shadow-[0_0_2px_rgba(255,255,255,0.8)]" />

                {/* Nível 3: Coroa Dourada 3D (1000 MT) */}
                <button
                  type="button"
                  onClick={() => handleOpenP2PRoom('king')}
                  className="flex-1 flex flex-col items-center py-1 px-2 rounded-3xl hover:bg-white/10 hover:scale-105 active:scale-95 transition cursor-pointer"
                >
                  <svg
                    viewBox="0 0 100 100"
                    className="w-10 h-10 drop-shadow-[0_3px_5px_rgba(0,0,0,0.35)]"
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
                  <span className="mt-1 text-[11px] font-black text-white px-2.5 py-0.5 rounded-full bg-black/30 border border-white/25">
                    1000 MT
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 3. STICKY FILTER BAR                                                  */}
        {/* ===================================================================== */}
        <div className="sticky top-2 z-20 bg-white/95 backdrop-blur-md p-3 rounded-2xl sm:rounded-3xl border border-neutral-200 shadow-sm space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="🔍 Pesquisar por nome, cidade ou biografia..."
              className="flex-1 h-10 px-3.5 bg-neutral-50 rounded-xl text-xs sm:text-sm border border-neutral-200 focus:outline-none focus:ring-2 focus:ring-rose-400"
            />
            <div className="grid grid-cols-2 sm:flex gap-2">
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                aria-label="Filtrar por Género"
                className="h-10 px-3 bg-neutral-50 rounded-xl text-xs font-semibold border border-neutral-200 text-neutral-800"
              >
                <option value="all">Género (Todos)</option>
                <option value="feminino">Feminino</option>
                <option value="masculino">Masculino</option>
              </select>
              <select
                value={provinceFilter}
                onChange={(e) => setProvinceFilter(e.target.value)}
                aria-label="Filtrar por Província"
                className="h-10 px-3 bg-neutral-50 rounded-xl text-xs font-semibold border border-neutral-200 text-neutral-800"
              >
                <option value="all">Províncias (Todas)</option>
                <option value="Maputo Cidade">Maputo Cidade</option>
                <option value="Maputo Província">Maputo Província</option>
                <option value="Inhambane">Inhambane</option>
                <option value="Gaza">Gaza</option>
                <option value="Sofala">Sofala</option>
                <option value="Nampula">Nampula</option>
              </select>
            </div>
          </div>

          <div className="flex gap-1.5 overflow-x-auto no-scrollbar items-center pt-0.5">
            <span className="text-[11px] font-bold text-neutral-500 shrink-0">Objectivo:</span>
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'amizade', label: '🤝 Amizade' },
                { id: 'namoro', label: '💞 Namoro' },
                { id: 'matrimonio', label: '💍 Matrimónio' },
              ] as const
            ).map((obj) => {
              const active = objectiveFilter === obj.id;
              return (
                <button
                  key={obj.id}
                  type="button"
                  onClick={() => setObjectiveFilter(obj.id)}
                  className={`h-7 px-3 rounded-lg text-xs shrink-0 cursor-pointer transition ${
                    active
                      ? 'font-bold bg-neutral-900 text-white'
                      : 'font-semibold bg-white text-neutral-700 border border-neutral-200 hover:bg-rose-50'
                  }`}
                >
                  {obj.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ===================================================================== */}
        {/* 4. GRELHA DE PERFIS (ESTÉTICA 4:5 ORIGINAL)                           */}
        {/* ===================================================================== */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {filteredProfiles.length > 0 ? (
            filteredProfiles.map((p) => {
              const unlocked = canContact(p.id);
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
                          ✨ Destaque VIP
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
                        {p.intentions.includes('namoro') && (
                          <span className="text-[9.5px] font-bold bg-rose-50 text-rose-700 px-1.5 py-0.5 rounded border border-rose-200/70">
                            💞 Namoro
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

                    <button
                      type="button"
                      onClick={() => handleContactClick(p)}
                      className={`w-full h-9 active:scale-95 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer transition-colors ${
                        unlocked
                          ? 'bg-emerald-600 hover:bg-emerald-700'
                          : 'bg-rose-600 hover:bg-rose-700'
                      }`}
                    >
                      {unlocked ? '💬 Abrir Conversa' : '💬 Conversar'}
                    </button>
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
                Repor filtros
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 5. WIDGET FLUTUANTE: CORAÇÕES BALBUCIANDO                             */}
      {/* ===================================================================== */}
      <div className="fixed bottom-24 right-4 sm:right-6 z-30 flex flex-col items-center select-none">
        <div className="relative flex flex-col items-center">
          {heartsFloatingOn && (
            <div className="absolute -top-20 left-0 right-0 h-24 pointer-events-none">
              <span
                className="absolute bottom-0 left-[15%] text-xl"
                style={{ animation: 'heart-bubble-float 2.4s ease-in-out infinite' }}
              >
                💖
              </span>
              <span
                className="absolute bottom-0 left-[55%] text-2xl"
                style={{ animation: 'heart-bubble-float 2.8s ease-in-out 0.6s infinite' }}
              >
                💕
              </span>
              <span
                className="absolute bottom-0 left-[35%] text-lg"
                style={{ animation: 'heart-bubble-float 2.2s ease-in-out 1.2s infinite' }}
              >
                ✨
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={() => setHeartsFloatingOn((prev) => !prev)}
            aria-label={heartsFloatingOn ? 'Desativar animação de corações' : 'Ativar animação de corações'}
            className="relative w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-gradient-to-tr from-rose-600 via-pink-500 to-rose-400 text-white flex items-center justify-center shadow-lg border-2 border-white/90 animate-heart-pulse-glow cursor-pointer text-2xl"
          >
            ♥
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 border-2 border-white rounded-full ${
                heartsFloatingOn ? 'bg-emerald-500' : 'bg-neutral-400'
              }`}
            />
          </button>
          <span className="mt-1 text-[8px] font-black uppercase text-rose-700 bg-white/95 px-2 py-0.5 rounded-full shadow-xs border border-rose-200">
            {heartsFloatingOn ? 'Corações ON' : 'Corações OFF'}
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
                  <option value="Maputo Cidade">Maputo Cidade</option>
                  <option value="Maputo Província">Maputo Província</option>
                  <option value="Inhambane">Inhambane</option>
                  <option value="Gaza">Gaza</option>
                  <option value="Sofala">Sofala</option>
                  <option value="Nampula">Nampula</option>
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
      {/* MODAL: DESBLOQUEIO DE CONTACTO & PLANOS P2P (M-PESA / E-MOLA)         */}
      {/* ===================================================================== */}
      {showPaymentModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Desbloquear Contacto ou Plano P2P"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-neutral-100 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="font-black text-base text-neutral-900">
                  Desbloquear Conversa / CHAT P2P
                </h3>
                <p className="text-xs text-neutral-500">
                  {pendingTargetProfile
                    ? `Perfil selecionado: ${pendingTargetProfile.name} (${pendingTargetProfile.city})`
                    : 'Ative um passe ou nível CHAT P2P no HeartLink'}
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

            {/* PLAN OPTIONS */}
            <div className="space-y-2">
              {PLANS.map((pl) => {
                const active = pl.id === selectedPlanId;
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedPlanId(pl.id)}
                    className={`w-full text-left p-3 rounded-2xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20'
                        : 'bg-white border-neutral-200 hover:bg-neutral-50'
                    }`}
                  >
                    <div>
                      <div className="font-black text-xs text-neutral-900">{pl.name}</div>
                      <div className="text-[11px] text-neutral-500">{pl.desc}</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-xl bg-neutral-900 text-white text-xs font-black shrink-0">
                      {pl.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* MOBILE MONEY INPUT */}
            <div className="p-3.5 bg-neutral-50 rounded-2xl border border-neutral-200 space-y-2.5">
              <label className="text-xs font-black text-neutral-800 block">
                Método de Pagamento Móvel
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
              Confirmar Pagamento e Libertar Acesso
            </button>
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
                    : P2P_TITLES[activeChatContext.tier]}
                </h4>
                <p className="text-[11px] text-rose-100 truncate">
                  {activeChatContext.type === 'direct'
                    ? `WhatsApp Desbloqueado: ${activeChatContext.profile.phone}`
                    : 'Membros exclusivos deste nível'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveChatContext(null)}
                aria-label="Fechar conversa"
                className="w-8 h-8 rounded-full bg-black/20 hover:bg-black/30 text-white font-bold flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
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
