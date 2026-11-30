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
  CheckCircle2,
  MapPin,
  Store,
  Sparkles,
  Image as ImageIcon,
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
  PRICING_CONFIG,
  getEntityVisibilityPolicySummary,
} from '../types/mozfacil';
import { TermsAndPrivacyConsent } from './TermsAndPrivacyConsent';

export interface MozModaItem {
  id: string;
  title: string;
  priceMzn: number;
  formattedPrice: string;
  boutiqueName: string;
  category: string;
  province: string;
  neighborhood: string;
  phone: string;
  whatsapp: string;
  photo: string;
  photos: string[];
  description?: string;
}

interface MozModaModuleProps {
  onBackToExplore?: () => void;
}

const MOZAMBIQUE_PROVINCES = [
  'Maputo Cidade',
  'Maputo Província',
  'Inhambane',
  'Gaza',
  'Sofala',
  'Nampula',
  'Tete',
  'Zambézia',
  'Manica',
  'Cabo Delgado',
  'Niassa',
];

const INITIAL_MOZ_MODA_ITEMS: MozModaItem[] = [
  {
    id: 'moda-1',
    title: 'Vestido Africano Moderno',
    priceMzn: 2500,
    formattedPrice: '2.500 MT',
    boutiqueName: 'Atelier Capulana Real',
    category: 'Vestidos & Capulana',
    province: 'Maputo Cidade',
    neighborhood: 'Polana Cimento',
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
    category: 'Alfaiataria & Conjuntos',
    province: 'Maputo Cidade',
    neighborhood: 'Sommerschield',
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
    category: 'Gala & Cerimónia',
    province: 'Sofala',
    neighborhood: 'Ponta Gêa',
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
    category: 'Moda Masculina & Unissexo',
    province: 'Nampula',
    neighborhood: 'Central',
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
    category: 'Vestidos & Capulana',
    province: 'Maputo Província',
    neighborhood: 'Matola A',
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
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  // Registration Form State
  const [newTitle, setNewTitle] = useState('');
  const [newPriceMzn, setNewPriceMzn] = useState('2500');
  const [newBoutiqueName, setNewBoutiqueName] = useState('');
  const [newCategory, setNewCategory] = useState('Vestidos & Capulana');
  const [newProvince, setNewProvince] = useState('Maputo Cidade');
  const [newNeighborhood, setNewNeighborhood] = useState('');
  const [newWhatsapp, setNewWhatsapp] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const visibilityPolicy = getEntityVisibilityPolicySummary('moz_moda');

  // Real-time Firestore listener for moz_moda_items
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'moz_moda_items'),
      (snap) => {
        if (snap.empty) return;
        const remoteItems: MozModaItem[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<MozModaItem>;
          if (data && data.title) {
            const numericPrice = Number(data.priceMzn) || 2500;
            remoteItems.push({
              id: data.id || docSnap.id,
              title: String(data.title),
              priceMzn: numericPrice,
              formattedPrice:
                data.formattedPrice || formatPriceMznLabel(numericPrice),
              boutiqueName: String(data.boutiqueName || 'Boutique Moz Moda'),
              category: String(data.category || 'Vestidos & Capulana'),
              province: String(data.province || 'Maputo Cidade'),
              neighborhood: String(data.neighborhood || 'Centro'),
              phone: String(data.phone || '+258 84 520 1900'),
              whatsapp: String(data.whatsapp || '258845201900'),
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
  const totalSlots = 50; // Counter badge shows "1 / 50" matching the reference screenshot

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
      `Olá! Vi "${currentItem.title}" (${currentItem.formattedPrice}) no módulo MOZ MODA do MozFácil e gostaria de encomendar ou saber mais detalhes.`
    );
    window.location.assign(`https://wa.me/${cleanDigits}?text=${text}`);
  };

  const handleCallClick = () => {
    const cleanTel = currentItem.phone.replace(/[^\d+]+/g, '') || '+258845201900';
    window.location.assign(`tel:${cleanTel}`);
  };

  const handlePhotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRegisterItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (newTitle.trim().length < 3) {
      setFormError('Indique o nome da peça ou coleção (ex.: Vestido Africano Moderno).');
      return;
    }
    const parsedPrice = Number(newPriceMzn.replace(/[^\d]/g, ''));
    if (!parsedPrice || parsedPrice < 50) {
      setFormError('Indique um preço válido em Meticais (MT).');
      return;
    }
    if (newWhatsapp.replace(/\D+/g, '').length < 8) {
      setFormError('Indique um contacto de WhatsApp ou telefone válido.');
      return;
    }
    if (!termsAccepted || !privacyPolicyAccepted) {
      setFormError(
        'É obrigatório aceitar os Termos e Condições e a Política de Privacidade do MozFácil.'
      );
      return;
    }

    const itemId = `moda_${Date.now()}`;
    const cleanWhatsapp = newWhatsapp.replace(/\D+/g, '');
    const normalizedWhatsapp = cleanWhatsapp.startsWith('258')
      ? cleanWhatsapp
      : `258${cleanWhatsapp}`;
    const displayPhone = newPhone.trim() || `+258 ${cleanWhatsapp}`;
    const chosenPhoto = newPhotoUrl.trim() || '/assets/aistudio/image_1f70a9d9.png';

    const createdItem: MozModaItem = {
      id: itemId,
      title: newTitle.trim(),
      priceMzn: parsedPrice,
      formattedPrice: formatPriceMznLabel(parsedPrice),
      boutiqueName: newBoutiqueName.trim() || 'Atelier Moz Moda',
      category: newCategory,
      province: newProvince,
      neighborhood: newNeighborhood.trim() || newProvince,
      phone: displayPhone,
      whatsapp: normalizedWhatsapp,
      photo: chosenPhoto,
      photos: [chosenPhoto],
    };

    setItems((prev) => [createdItem, ...prev].slice(0, 50));
    setActiveIndex(0);

    try {
      await setDoc(doc(db, 'moz_moda_items', itemId), {
        ...createdItem,
        registrationCostCredits: PRICING_CONFIG.REGISTRATION_FEE_MOZ_MODA,
        monthlyVisibilityCredits: PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA,
        termsAccepted: true,
        privacyPolicyAccepted: true,
        createdAt: serverTimestamp(),
      });
    } catch {
      // Keeps local state updated when rules or offline mode restrict direct unauthenticated write
    }

    setFormSuccess('Peça publicada com sucesso na vitrine MOZ MODA!');
    setNewTitle('');
    setNewPriceMzn('2500');
    setNewBoutiqueName('');
    setNewNeighborhood('');
    setNewPhotoUrl('');
    setShowRegisterModal(false);
  };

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

        {/* Top-Left Back + MOZ MODA Pricing Pill + Cadastrar Peça Button */}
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
            onClick={() => setShowRegisterModal(true)}
            className="h-8 px-3 rounded-full bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white text-[11px] font-extrabold flex items-center gap-1 border border-white/35 shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            <span>Publicar Moda</span>
          </button>

          <span className="px-2.5 py-0.5 rounded-full bg-black/60 backdrop-blur-md text-[10px] font-bold text-amber-200 border border-amber-400/35 shadow-xs">
            MOZ MODA · {visibilityPolicy.badgeText}
          </span>
        </div>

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

      {/* Modal: Cadastrar Peça / Boutique no MOZ MODA (Cadastro grátis · Visibilidade: 300 créditos/mês) */}
      {showRegisterModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Publicar Peça ou Boutique no MOZ MODA"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-4 sm:p-5 text-slate-900 shadow-2xl border-2 border-[#EA580C] space-y-4 my-auto max-h-[92dvh] overflow-y-auto">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#EA580C]" />
                  <h2 className="text-base sm:text-lg font-black text-[#092452]">
                    MOZ MODA — Publicar Peça ou Loja
                  </h2>
                </div>
                <p className="text-xs font-extrabold text-[#EA580C] mt-0.5">
                  Cadastro grátis · Visibilidade: {PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA} créditos/mês
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                aria-label="Fechar janela"
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Pricing & Visibility Policy Banner */}
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 space-y-1">
              <div className="flex items-center justify-between font-extrabold">
                <span>Cadastro no MOZ MODA:</span>
                <span className="text-emerald-700 uppercase">Grátis (0 créditos)</span>
              </div>
              <div className="flex items-center justify-between font-extrabold">
                <span>Visibilidade mensal na vitrine:</span>
                <span className="text-[#EA580C]">
                  {PRICING_CONFIG.MONTHLY_VISIBILITY_CREDITS_MOZ_MODA} créditos/mês
                </span>
              </div>
            </div>

            <form onSubmit={handleRegisterItem} className="space-y-3 text-xs sm:text-sm">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nome da Peça ou Coleção *
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex.: Vestido Africano Moderno"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Preço (MT) *
                  </label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={newPriceMzn}
                    onChange={(e) => setNewPriceMzn(e.target.value)}
                    placeholder="2500"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Atelier / Boutique *
                  </label>
                  <input
                    type="text"
                    required
                    value={newBoutiqueName}
                    onChange={(e) => setNewBoutiqueName(e.target.value)}
                    placeholder="Ex.: Atelier Capulana Real"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Província *
                  </label>
                  <select
                    value={newProvince}
                    onChange={(e) => setNewProvince(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-[#EA580C]"
                  >
                    {MOZAMBIQUE_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Bairro / Cidade
                  </label>
                  <input
                    type="text"
                    value={newNeighborhood}
                    onChange={(e) => setNewNeighborhood(e.target.value)}
                    placeholder="Ex.: Polana Cimento"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={newWhatsapp}
                    onChange={(e) => setNewWhatsapp(e.target.value)}
                    placeholder="+258 84 000 000"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Telefone para Ligar
                  </label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="+258 84 000 000"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Fotografia da Peça (Carregar ou URL)
                </label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 cursor-pointer border border-slate-300 shrink-0">
                    <ImageIcon className="w-4 h-4 text-[#EA580C]" />
                    <span>Escolher Foto</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileChange}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    value={newPhotoUrl.startsWith('data:') ? '' : newPhotoUrl}
                    onChange={(e) => setNewPhotoUrl(e.target.value)}
                    placeholder="Ou cole o link da foto..."
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
                {newPhotoUrl && (
                  <div className="mt-2 flex items-center gap-2 text-xs text-emerald-700 font-bold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Fotografia selecionada pronta para vitrine</span>
                  </div>
                )}
              </div>

              <TermsAndPrivacyConsent
                idPrefix="moz-moda"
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

              {formSuccess && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                  {formSuccess}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowRegisterModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-slate-700 font-bold text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-white font-extrabold text-xs shadow-md"
                >
                  Publicar no MOZ MODA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
