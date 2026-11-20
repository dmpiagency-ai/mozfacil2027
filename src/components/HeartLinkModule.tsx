import React, { useState, useMemo, useRef, useEffect } from 'react';
import { ArrowLeft, Send, X } from 'lucide-react';

type HeartLinkSubTab = 'pessoas' | 'amizades' | 'namoros' | 'confirmados';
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
  intentions: ('amizade' | 'matrimonio')[];
  verified: boolean;
  p2pTier: P2PTier;
  profession: string;
  phone: string;
  bio: string;
  availability: string;
  photo: string;
}

interface ConfirmedBond {
  id: string;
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
    desc: 'Acesso permanente exclusivo a este perfil',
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
    desc: 'Acesso mensal + Sala P2P Coração',
  },
  {
    id: 'monthly_250mt',
    name: 'Nível Diamante 💎 (30 Dias)',
    price: 250,
    badge: '250 MT',
    tier: 'diamond',
    desc: 'Acesso mensal + Sala P2P Diamante',
  },
  {
    id: 'monthly_1000mt',
    name: 'Nível VIP 👑 (30 Dias)',
    price: 1000,
    badge: '1.000 MT',
    tier: 'king',
    desc: 'Acesso total VIP + Sala P2P Rei',
  },
];

const PROFILES: HeartLinkProfile[] = [
  {
    id: 'hl-1',
    name: 'Ana Sofia',
    age: 26,
    gender: 'feminino',
    city: 'Maputo',
    province: 'Maputo Cidade',
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    p2pTier: 'heart',
    profession: 'Arquitecta',
    phone: '+258 84 321 9876',
    bio: 'Apaixonada por cultura, praia do Bilene e boas conversas. Procuro amizade sincera ou compromisso sério.',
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
    intentions: ['matrimonio'],
    verified: true,
    p2pTier: 'king',
    profession: 'Engenheiro Civil',
    phone: '+258 82 456 1122',
    bio: 'Valorizo família, respeito mútuo e planos de futuro. Aberto a conhecer alguém especial.',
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
    intentions: ['amizade'],
    verified: true,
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
    intentions: ['amizade', 'matrimonio'],
    verified: true,
    p2pTier: 'diamond',
    profession: 'Empresário Logístico',
    phone: '+258 86 771 3344',
    bio: 'Focado no trabalho e pronto para construir uma relação sólida baseada em confiança.',
    availability: 'Seg-Sáb: 12:00 - 21:00',
    photo:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=600&q=80',
  },
];

const INITIAL_BONDS: ConfirmedBond[] = [
  {
    id: 'bond-1',
    type: 'Casamento Confirmado 💍',
    user1: 'Teresa Cossa',
    user2: 'Paulo Manhique',
    city: 'Inhambane',
    date: '04/09/2026',
  },
  {
    id: 'bond-2',
    type: 'Amizade Confirmada 🤝',
    user1: 'Ana Sofia',
    user2: 'Carlos Macamo',
    city: 'Maputo',
    date: '12/08/2026',
  },
];

const P2P_TITLES: Record<P2PTier, string> = {
  heart: 'Sala P2P Coração ♥️',
  diamond: 'Sala P2P Diamante 💎',
  king: 'Sala P2P VIP 👑',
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
  const [currentSubTab, setCurrentSubTab] = useState<HeartLinkSubTab>('pessoas');
  const [provinceFilter, setProvinceFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<string>('all');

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

  // Confirmed Bonds State
  const [confirmedBonds, setConfirmedBonds] = useState<ConfirmedBond[]>(INITIAL_BONDS);

  // Chat Modal State
  const [activeChatContext, setActiveChatContext] = useState<ChatContext | null>(null);
  const [chatHistories, setChatHistories] = useState<Record<string, ChatMessage[]>>({});
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const canContact = (profileId: string): boolean => {
    return Boolean(activeMonthlyTier || has24hAccess || unlockedContacts.includes(profileId));
  };

  const activeBadgeLabel = useMemo(() => {
    if (activeMonthlyTier === 'king') return '👑 Nível VIP Ativo';
    if (activeMonthlyTier === 'diamond') return '💎 Nível Diamante Ativo';
    if (activeMonthlyTier === 'heart') return '♥️ Nível Coração Ativo';
    if (has24hAccess) return '⚡ Passe 24h Ativo';
    if (unlockedContacts.length > 0) return `🔓 ${unlockedContacts.length} Contacto(s)`;
    return '🔒 Modo Visitante';
  }, [activeMonthlyTier, has24hAccess, unlockedContacts.length]);

  const filteredProfiles = useMemo(() => {
    return PROFILES.filter((p) => {
      if (provinceFilter !== 'all' && p.province !== provinceFilter) return false;
      if (genderFilter !== 'all' && p.gender !== genderFilter) return false;
      if (currentSubTab === 'amizades' && !p.intentions.includes('amizade')) return false;
      if (currentSubTab === 'namoros' && !p.intentions.includes('matrimonio')) return false;
      return true;
    });
  }, [provinceFilter, genderFilter, currentSubTab]);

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
            text: 'Olá! O meu contacto está disponível. Como estás?',
          },
        ],
      };
    });
    setActiveChatContext(ctx);
  };

  const openPlansModal = (defaultPlan = 'contact_20mt', targetProfile: HeartLinkProfile | null = null) => {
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
            text: 'Bem-vindo(a) ao grupo exclusivo! Todos os membros aqui possuem plano ativo neste nível.',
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
              text: 'Bem-vindo(a) ao grupo exclusivo! Todos os membros aqui possuem plano ativo neste nível.',
            },
          ],
        };
      });
      setActiveChatContext(ctx);
    }
  };

  const handleConfirmNewBond = () => {
    const newBond: ConfirmedBond = {
      id: `bond-${Date.now()}`,
      type: 'Amizade Confirmada 🤝',
      user1: currentUserName?.trim() || 'Meu Perfil',
      user2: 'Ana Sofia',
      city: 'Maputo',
      date: new Date().toLocaleDateString('pt-MZ'),
    };
    setConfirmedBonds((prev) => [newBond, ...prev]);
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
    <div className="bg-rose-50/95 text-neutral-900 rounded-3xl overflow-hidden shadow-xl border border-rose-200/80 max-w-5xl w-full mx-auto mb-4">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-rose-100 px-3 sm:px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            {onBackToExplore && (
              <button
                type="button"
                onClick={onBackToExplore}
                aria-label="Voltar ao Explore"
                className="w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.6]" />
              </button>
            )}
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-rose-600 to-pink-600 flex items-center justify-center text-white shadow-md shrink-0">
              <span className="text-lg">♥️</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h1 className="font-black text-base sm:text-lg tracking-tight text-neutral-900 leading-none">
                  HeartLink
                </h1>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                  Moçambique
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                Amizades Sinceras &amp; Matrimónio Verificado
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
              <span>{activeBadgeLabel}</span>
            </div>
            <button
              type="button"
              onClick={() => openPlansModal('monthly_100mt', null)}
              className="px-3.5 py-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-black shadow-sm cursor-pointer transition-colors"
            >
              Planos &amp; Passes
            </button>
          </div>
        </div>
      </header>

      <div className="px-3 sm:px-5 pt-4 pb-6 space-y-5">
        {/* HERO BANNER + P2P CAPSULES */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-rose-900 via-rose-800 to-pink-900 text-white p-5 sm:p-6 shadow-xl">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5 max-w-xl">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-bold">
                <span>🛡️ Perfis com Verificação de BI + Reconhecimento Facial</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black leading-tight">
                Conexões Reais, Amizade &amp; Matrimónio em Moçambique
              </h2>
              <p className="text-xs text-rose-100/90 leading-relaxed">
                Explore perfis gratuitamente. Desbloqueie um contacto específico por 20 MT, acesso
                24h por 50 MT ou junte-se às salas P2P exclusivas.
              </p>
            </div>

            {/* P2P CAPSULE (3 TIERS) */}
            <div className="bg-black/25 backdrop-blur-md p-2.5 sm:p-3 rounded-2xl border border-white/15 flex items-center gap-2 self-start md:self-center">
              <button
                type="button"
                onClick={() => handleOpenP2PRoom('heart')}
                className="px-3 py-2 rounded-xl bg-rose-600/85 hover:bg-rose-600 text-white text-xs font-black flex flex-col items-center min-w-[74px] sm:min-w-[78px] cursor-pointer transition"
              >
                <span className="text-base">♥️</span>
                <span>Coração</span>
                <span className="text-[10px] opacity-85">100 MT</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenP2PRoom('diamond')}
                className="px-3 py-2 rounded-xl bg-sky-600/85 hover:bg-sky-600 text-white text-xs font-black flex flex-col items-center min-w-[74px] sm:min-w-[78px] cursor-pointer transition"
              >
                <span className="text-base">💎</span>
                <span>Diamante</span>
                <span className="text-[10px] opacity-85">250 MT</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenP2PRoom('king')}
                className="px-3 py-2 rounded-xl bg-amber-500/95 hover:bg-amber-500 text-neutral-950 text-xs font-black flex flex-col items-center min-w-[74px] sm:min-w-[78px] cursor-pointer transition"
              >
                <span className="text-base">👑</span>
                <span>VIP</span>
                <span className="text-[10px] opacity-90">1.000 MT</span>
              </button>
            </div>
          </div>
        </section>

        {/* SUB-TABS & FILTERS */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2 rounded-2xl border border-rose-100 shadow-2xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'pessoas', label: 'Explorar Perfis' },
                { id: 'amizades', label: '🤝 Amizade' },
                { id: 'namoros', label: '💍 Matrimónio' },
                { id: 'confirmados', label: '✨ Vínculos Confirmados' },
              ] as const
            ).map((tab) => {
              const active = currentSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCurrentSubTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs cursor-pointer transition-colors ${
                    active
                      ? 'font-black bg-rose-600 text-white'
                      : 'font-bold text-neutral-600 hover:bg-neutral-100'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* FILTERS */}
          {currentSubTab !== 'confirmados' && (
            <div className="flex items-center gap-2">
              <select
                value={provinceFilter}
                onChange={(e) => setProvinceFilter(e.target.value)}
                aria-label="Filtrar por Província"
                className="h-9 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold text-neutral-800"
              >
                <option value="all">Todas as Províncias</option>
                <option value="Maputo Cidade">Maputo Cidade</option>
                <option value="Inhambane">Inhambane</option>
                <option value="Sofala">Sofala</option>
                <option value="Nampula">Nampula</option>
              </select>
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value)}
                aria-label="Filtrar por Género"
                className="h-9 px-3 rounded-xl bg-neutral-50 border border-neutral-200 text-xs font-bold text-neutral-800"
              >
                <option value="all">Todos os Géneros</option>
                <option value="feminino">Feminino</option>
                <option value="masculino">Masculino</option>
              </select>
            </div>
          )}
        </div>

        {/* PROFILES GRID */}
        {currentSubTab !== 'confirmados' ? (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProfiles.length > 0 ? (
              filteredProfiles.map((p) => {
                const unlocked = canContact(p.id);
                const tierBadge =
                  p.p2pTier === 'king'
                    ? '👑 VIP'
                    : p.p2pTier === 'diamond'
                    ? '💎 Diamante'
                    : '♥️ Coração';

                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-3xl border border-rose-100 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col"
                  >
                    <div className="relative h-60 bg-neutral-200">
                      <img
                        src={p.photo}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-black shadow">
                          ✓ BI &amp; Facial Verificado
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-black/70 text-white text-[10px] font-black">
                          {tierBadge}
                        </span>
                      </div>
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-4 text-white">
                        <h3 className="font-black text-base">
                          {p.name}, {p.age}
                        </h3>
                        <p className="text-[11px] text-rose-100">
                          {p.profession} • {p.city} ({p.province})
                        </p>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {p.intentions.includes('amizade') && (
                            <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 text-[10px] font-extrabold">
                              🤝 Amizade
                            </span>
                          )}
                          {p.intentions.includes('matrimonio') && (
                            <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-800 text-[10px] font-extrabold">
                              💍 Matrimónio
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-600 line-clamp-2">{p.bio}</p>
                        <div className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200/60">
                          🕒 {p.availability}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-neutral-100 flex items-center justify-between gap-2">
                        <div className="text-xs font-mono font-bold text-neutral-700 truncate">
                          {unlocked ? p.phone : '🔒 +258 8* *** ****'}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleContactClick(p)}
                          className={`px-3.5 py-2 rounded-xl text-white text-xs font-black cursor-pointer shrink-0 transition-colors ${
                            unlocked
                              ? 'bg-emerald-600 hover:bg-emerald-700'
                              : 'bg-rose-600 hover:bg-rose-700'
                          }`}
                        >
                          {unlocked ? '💬 Abrir Chat' : '🔓 Desbloquear (20 MT)'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-full bg-white rounded-3xl border border-rose-100 p-8 text-center space-y-2">
                <p className="text-sm font-black text-neutral-800">
                  Nenhum perfil encontrado com os filtros selecionados.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setProvinceFilter('all');
                    setGenderFilter('all');
                    setCurrentSubTab('pessoas');
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-black cursor-pointer"
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </section>
        ) : (
          /* CONFIRMED BONDS SECTION */
          <section className="space-y-4">
            <div className="bg-white p-5 rounded-3xl border border-rose-100 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-base text-neutral-900">
                    💍 Matrimónios &amp; 🤝 Amizades Confirmadas
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Vínculos validados por confirmação bilateral entre os dois membros.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmNewBond}
                  className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer transition-colors"
                >
                  + Confirmar Novo Vínculo
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {confirmedBonds.map((b) => (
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
                        {b.city} • Confirmado em {b.date}
                      </p>
                    </div>
                    <span className="text-xs font-black text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-xl shrink-0">
                      100% Mútuo ✓
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </div>

      {/* MODAL: DESBLOQUEIO DE CONTACTO & PLANOS (M-PESA / E-MOLA) */}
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
                  Desbloquear Contacto / Plano P2P
                </h3>
                <p className="text-xs text-neutral-500">
                  {pendingTargetProfile
                    ? `Perfil selecionado: ${pendingTargetProfile.name} (${pendingTargetProfile.city})`
                    : 'Ative um passe ou nível P2P no HeartLink'}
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

      {/* MODAL: CHAT DIRETO OU SALA P2P */}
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
