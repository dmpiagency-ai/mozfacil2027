import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Briefcase,
  Grid,
  LayoutGrid,
  Play,
  Pause,
  Maximize2,
  X,
  Volume2,
  VolumeX,
  CheckCircle2,
  Film,
  UserCheck,
  Video,
  ExternalLink,
  Link2,
  Save,
  Lock,
} from 'lucide-react';
import {
  MOZFACIL_MODULES,
  MozfacilModuleDefinition,
  MozfacilModuleId,
  getExploreCarouselModules,
  isProductionModuleActive,
  normalizeExternalModuleUrl,
} from '../data/mozfacilModules';

export interface TestimonialVideoItem {
  id: string;
  author: string;
  role: string;
  location: string;
  avatarUrl: string;
  videoUrl: string;
  posterUrl: string;
  durationLabel: string;
  videoTitle: string;
  summaryQuote: string;
}

interface ExploreSlideRichConfig {
  headerTitle: string;
  headerVariant?: 'standard' | 'heart_link' | 'moz_moda';
  headerBadgeText?: string;
  badgeNumberOverride?: string;
  bodyCopy: string;
  bodyHighlight?: string;
  mediaImageUrl: string;
  videoUrl: string;
  primaryCtaLabel?: string;
  secondaryCtaLabel?: string;
  testimonials: TestimonialVideoItem[];
}

const DEFAULT_MODULE_TESTIMONIALS: TestimonialVideoItem[] = [
  {
    id: 'test-bci-empresas-1',
    author: 'Carlos Mondlane',
    role: 'Diretor Comercial · Maputo',
    location: 'Maputo Cidade',
    avatarUrl: '/assets/modules/mod_2.png',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-people-working-in-a-modern-office-4345-large.mp4',
    posterUrl: '/assets/aistudio/explore_mod2_bci.jpg',
    durationLabel: '00:30',
    videoTitle: 'Como a nossa empresa duplicou o atendimento pelo MozFácil',
    summaryQuote:
      'Com o perfil empresarial verificado no MozFácil, clientes de todas as províncias encontram os nossos produtos e horários na palma da mão.',
  },
  {
    id: 'test-prof-servicos-2',
    author: 'Eng.ª Sofia Mabunda',
    role: 'Gestora de Operações · Matola',
    location: 'Província de Maputo',
    avatarUrl: '/assets/modules/mod_1.png',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-mechanic-repairing-a-car-engine-41695-large.mp4',
    posterUrl:
      'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=900&q=85',
    durationLabel: '00:25',
    videoTitle: 'Conexões rápidas entre empresas, técnicos e clientes',
    summaryQuote:
      'A gestão do catálogo ON e OFF evita deslocações desnecessárias e aumenta a confiança dos clientes na nossa loja.',
  },
];

const EXPLORE_SLIDE_CONFIG: Record<MozfacilModuleId, ExploreSlideRichConfig> = {
  professionals_services: {
    headerTitle: 'PROFISSIONAIS & SERVIÇOS',
    bodyCopy:
      'Técnicos, engenheiros, arquitetos, médicos, advogados, prestadores de serviços e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-mechanic-repairing-a-car-engine-41695-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  companies_institutions: {
    headerTitle: 'EMPRESAS & INSTITUIÇÕES',
    bodyCopy: 'Empresas, instituições públicas e privadas, comércio e clientes,',
    mediaImageUrl: '/assets/aistudio/explore_mod2_bci.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-people-working-in-a-modern-office-4345-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  shopping_opportunities: {
    headerTitle: 'MOZ MODA',
    headerVariant: 'moz_moda',
    badgeNumberOverride: '07',
    bodyCopy: 'Roupas, calçados, estilistas, modistas, alfaiates e clientes,',
    mediaImageUrl: '/assets/aistudio/explore_mod7_moz_moda.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-woman-shopping-for-clothes-in-a-store-41502-large.mp4',
    primaryCtaLabel: 'Acessar módulo',
    secondaryCtaLabel: 'Ver testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  real_estate_accommodation: {
    headerTitle: 'ONDE DORMIR',
    bodyCopy: 'Hotéis, pensões, guest houses, lodges, resorts e clientes,',
    bodyHighlight: 'todos na palma da mão.',
    mediaImageUrl:
      'https://res.cloudinary.com/dwlfwnbt0/image/upload/v1791543459/Remove_text_and_background_elements_20261009125720_y1txom.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-city-buildings-on-a-sunny-day-41465-large.mp4',
    primaryCtaLabel: 'Acessar módulo Onde Dormir',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  transport_vehicles: {
    headerTitle: 'RENT-A-CAR',
    bodyCopy: 'Viaturas 4x4, SUVs, pickups, económicos, frotas e proprietários verificados,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1559416523-140ddc3d238c?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://res.cloudinary.com/dwlfwnbt0/video/upload/v1791544196/Create_Motion_Loop_Animation_20261009130823_m3huz5.mp4',
    primaryCtaLabel: 'Acessar módulo Rent-a-Car',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  entertainment_relationships: {
    headerTitle: 'ENTRETENIMENTO & EVENTOS',
    bodyCopy: 'Eventos culturais, lazer, música, gastronomia, convívio e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-people-dancing-at-a-night-club-4344-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  lost_and_found: {
    headerTitle: 'PERDIDOS & ACHADOS',
    bodyCopy: 'Documentos, bens recuperados, avisos comunitários de utilidade e cidadãos,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-smartphone-and-typing-42615-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  mourning_funeral: {
    headerTitle: 'LUTO & APOIO FUNERÁRIO',
    bodyCopy: 'Agências funerárias, floristas, assistência familiar, apoio digno e famílias,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-white-flowers-in-the-wind-1187-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  faith_traditional_medicine: {
    headerTitle: 'FÉ & MEDICINA TRADICIONAL',
    bodyCopy: 'Comunidades religiosas, orientação espiritual, ervanárias tradicionais e utentes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1515377905703-c4788e51af15?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-herbs-and-spices-on-a-wooden-table-42466-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  tourism_travel: {
    headerTitle: 'TXOPELA & MOTO TÁXI',
    badgeNumberOverride: '6',
    bodyCopy: 'Txopela, moto táxi e clientes,',
    mediaImageUrl: '/assets/aistudio/explore_mod6_txopela.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-man-riding-a-motorcycle-on-a-city-street-41547-large.mp4',
    primaryCtaLabel: 'Acessar módulo',
    secondaryCtaLabel: 'Ver testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  s2s_relationships: {
    headerTitle: 'Heart Link',
    headerVariant: 'heart_link',
    headerBadgeText: 'RELACIONAMENTOS',
    bodyCopy: 'Amizades, namoros e casamentos',
    mediaImageUrl: '/assets/aistudio/explore_mod5_heartlink.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-happy-friends-taking-a-selfie-outdoors-42874-large.mp4',
    primaryCtaLabel: 'Acessar módulo Heart Link',
    secondaryCtaLabel: 'Veja testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  turma_dos_vencedores: {
    headerTitle: 'TURMA DOS VENCEDORES',
    bodyCopy: 'Preparação para exames de admissão, código de estrada, mentoria e estudantes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-students-studying-together-in-a-library-42598-large.mp4',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  imoveis_residencias: {
    headerTitle: 'RESIDÊNCIAS E TERRENOS',
    badgeNumberOverride: '8',
    bodyCopy: 'Aluguer, compra e venda de casas e terrenos,',
    bodyHighlight: 'tudo na palma da mão.',
    mediaImageUrl: '/assets/aistudio/explore_mod8_imoveis.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-city-buildings-on-a-sunny-day-41465-large.mp4',
    primaryCtaLabel: 'Acessar módulo',
    secondaryCtaLabel: 'Ver testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  viagens_mocambique: {
    headerTitle: 'VIAGENS MOÇAMBIQUE',
    bodyCopy: 'Reserve o seu lugar em transportes interprovinciais, com segurança,',
    bodyHighlight: 'rapidez e comodidade.',
    mediaImageUrl: '/assets/aistudio/explore_mod9_viagens.jpg',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-bus-driving-on-a-highway-42591-large.mp4',
    primaryCtaLabel: 'Acessar módulo',
    secondaryCtaLabel: 'Ver testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
  cargo_transport: {
    headerTitle: 'TRANSPORTE DE MERCADORIAS',
    bodyCopy: 'Solicite, compare propostas e contrate o transporte da sua mercadoria,',
    bodyHighlight: 'com segurança e confiança.',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1583496687055-36c846c40b3f?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-truck-driving-on-highway-43693-large.mp4',
    primaryCtaLabel: 'Acessar módulo',
    secondaryCtaLabel: 'Ver testemunhos reais',
    testimonials: DEFAULT_MODULE_TESTIMONIALS,
  },
};

function formatSecondsMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(30, Math.floor(totalSeconds)));
  const secs = String(clamped).padStart(2, '0');
  return `00:${secs}`;
}

interface ExploreModulesScreenProps {
  onSelectModule: (module: MozfacilModuleDefinition) => void;
  initialModuleId?: MozfacilModuleId | null;
  onActiveModuleChange?: (moduleId: MozfacilModuleId) => void;
  moduleExternalUrls?: Partial<Record<MozfacilModuleId, string>>;
  onOpenMeeting?: () => void;
  onBack?: () => void;
}

export const ExploreModulesScreen: React.FC<ExploreModulesScreenProps> = ({
  onSelectModule,
  initialModuleId,
  onActiveModuleChange,
}) => {
  // 5 active MozFácil modules ordered starting with Module 1 (Profissionais e Serviços)
  const allModules = useMemo(() => getExploreCarouselModules(), []);
  const totalSlides = allModules.length; // 5 active modules

  const [activeIndex, setActiveIndex] = useState<number>(() => {
    if (initialModuleId) {
      const idx = allModules.findIndex((m) => m.id === initialModuleId);
      if (idx >= 0) return idx;
    }
    // Always default to Module 1 (PROFISSIONAIS & SERVIÇOS — Slide 1 de 5)
    return 0;
  });

  useEffect(() => {
    if (initialModuleId) {
      const idx = allModules.findIndex((m) => m.id === initialModuleId);
      if (idx >= 0) {
        setActiveIndex(idx);
      }
    } else {
      setActiveIndex(0);
    }
  }, [initialModuleId, allModules]);

  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(15);
  const [isPlayingPreviewVideo, setIsPlayingPreviewVideo] = useState(false);

  // Video Testimonials Modal state
  const [showTestimonialsModal, setShowTestimonialsModal] = useState(false);
  const [showAllModulesModal, setShowAllModulesModal] = useState(false);
  const [selectedVideoIndex, setSelectedVideoIndex] = useState(0);
  const [isVideoModalMuted, setIsVideoModalMuted] = useState(false);

  const touchStartXRef = useRef<number | null>(null);
  const mediaContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  const activeModule = allModules[activeIndex] || allModules[0];
  const isCurrentModuleActive = isProductionModuleActive(activeModule.id);
  const slideMeta =
    EXPLORE_SLIDE_CONFIG[activeModule.id] || EXPLORE_SLIDE_CONFIG.professionals_services;

  useEffect(() => {
    if (activeModule?.id && onActiveModuleChange) {
      onActiveModuleChange(activeModule.id);
    }
  }, [activeModule?.id, onActiveModuleChange]);

  const currentTestimonials =
    slideMeta.testimonials && slideMeta.testimonials.length > 0
      ? slideMeta.testimonials
      : DEFAULT_MODULE_TESTIMONIALS;
  const currentVideoItem: TestimonialVideoItem | undefined =
    currentTestimonials[selectedVideoIndex] || currentTestimonials[0];

  // Auto-slide timer & timeline progress bar (15s..30s visual indicator)
  useEffect(() => {
    if (!isAutoPlaying || showTestimonialsModal) return;

    const interval = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        if (prev >= 30) {
          setActiveIndex((curr) => (curr + 1) % totalSlides);
          return 15;
        }
        return prev + 1;
      });
    }, 450);

    return () => window.clearInterval(interval);
  }, [isAutoPlaying, showTestimonialsModal, totalSlides]);

  const handleGoToSlide = (index: number) => {
    const normalized = ((index % totalSlides) + totalSlides) % totalSlides;
    setActiveIndex(normalized);
    setElapsedSeconds(15);
    setIsPlayingPreviewVideo(false);
    setSelectedVideoIndex(0);
  };

  const handlePrevSlide = () => {
    handleGoToSlide(activeIndex - 1);
  };

  const handleNextSlide = () => {
    handleGoToSlide(activeIndex + 1);
  };

  const handleTogglePlayPause = () => {
    setIsAutoPlaying((prev) => !prev);
    if (videoRef.current) {
      if (isPlayingPreviewVideo) {
        videoRef.current.pause();
        setIsPlayingPreviewVideo(false);
      } else {
        setIsPlayingPreviewVideo(true);
        videoRef.current.play().catch(() => {
          setIsPlayingPreviewVideo(false);
        });
      }
    }
  };

  const handleScrubTimeline = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const ratio = rect.width > 0 ? clickX / rect.width : 0.5;
    setElapsedSeconds(Math.max(1, Math.min(30, Math.round(ratio * 30))));
  };

  const handleFullscreenMedia = () => {
    const container = mediaContainerRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    } else {
      container.requestFullscreen?.().catch(() => {});
    }
  };

  const handleOpenTestimonialsModal = () => {
    // Pause any preview video in background
    if (videoRef.current) {
      videoRef.current.pause();
    }
    setIsPlayingPreviewVideo(false);
    setIsAutoPlaying(false);
    setSelectedVideoIndex(0);
    setShowTestimonialsModal(true);
  };

  const handleCloseTestimonialsModal = () => {
    if (modalVideoRef.current) {
      modalVideoRef.current.pause();
    }
    setShowTestimonialsModal(false);
    setIsAutoPlaying(true);
  };

  const handleSelectVideoTestimonial = (index: number) => {
    setSelectedVideoIndex(index);
    if (modalVideoRef.current) {
      modalVideoRef.current.currentTime = 0;
      modalVideoRef.current.play().catch(() => {});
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

    if (Math.abs(deltaX) > 42) {
      if (deltaX < 0) {
        handleNextSlide();
      } else {
        handlePrevSlide();
      }
    }
  };

  const progressRatioPercent = Math.max(8, Math.min(100, Math.round((elapsedSeconds / 30) * 100)));

  return (
    <section
      aria-label="Explore — Carrossel Interativo de Módulos MozFácil"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative max-w-md md:max-w-3xl lg:max-w-5xl w-full mx-auto min-h-full flex flex-col justify-between lg:justify-center gap-3 sm:gap-4 px-2 sm:px-4 pt-1 pb-2 select-none"
    >
      {/* Top Curved Navy Dome Arch Backdrop matching reference print */}
      <svg
        viewBox="0 0 400 130"
        className="pointer-events-none absolute -top-2 inset-x-0 w-full h-24 sm:h-32 opacity-60"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M-30,0 L430,0 L430,75 C310,18 90,18 -30,75 Z"
          fill="url(#exploreDomeArc)"
        />
        <defs>
          <linearGradient id="exploreDomeArc" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#123A7A" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#031438" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      {/* 1. Header: "Explore" + Glowing Orange Horizon Line + Active Module Number & Title */}
      <div className="relative z-10 flex flex-col items-center text-center shrink-0 pt-0.5">
        <h1 className="text-[30px] sm:text-[36px] font-black tracking-tight text-white leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
          Explore
        </h1>

        {/* Glowing Orange Flare Underline */}
        <div className="relative w-64 sm:w-80 mx-auto mt-1.5 mb-2.5">
          <div className="h-[2.5px] w-full bg-gradient-to-r from-transparent via-[#F97316] to-transparent" />
          <div className="absolute inset-x-1/4 -top-0.5 h-[5px] bg-gradient-to-r from-transparent via-[#FB923C] to-transparent blur-[2px]" />
        </div>

        {/* Module Badge + Title (Neon Heart Link variant for Module 5 or Standard Orange Uppercase) */}
        {slideMeta.headerVariant === 'heart_link' ? (
          <div className="relative flex flex-col items-center justify-center w-full -mt-1 mb-0.5">
            <div className="flex items-center justify-center gap-1.5 sm:gap-2 px-1">
              {/* Badge 5 */}
              <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-[12px] bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-xl sm:text-2xl flex items-center justify-center shrink-0 shadow-[0_3px_12px_rgba(234,88,12,0.65)] tabular-nums -mt-3">
                {activeModule.number}
              </span>

              {/* Small Left Neon Heart */}
              <svg
                viewBox="0 0 36 34"
                className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 drop-shadow-[0_0_8px_#FF2E93] -mr-1 mt-1"
                aria-hidden="true"
              >
                <path
                  d="M18 30 C18 30 4 20 4 11 C4 6 8 3 12.5 3 C15.4 3 17.3 4.6 18 6.8 C18.7 4.6 20.6 3 23.5 3 C28 3 32 6 32 11 C32 20 18 30 18 30 Z"
                  fill="none"
                  stroke="#FF4D94"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              {/* Center Neon Heart Frame + "Heart Link" + "RELACIONAMENTOS" Pill */}
              <div className="relative flex flex-col items-center justify-center px-4 sm:px-6 pt-2 pb-4">
                {/* Neon Heart Outline Backdrop SVG */}
                <svg
                  viewBox="0 0 280 120"
                  className="pointer-events-none absolute inset-0 w-full h-full overflow-visible drop-shadow-[0_0_12px_rgba(255,46,147,0.85)]"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="heartLinkNeonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FF3B9A" />
                      <stop offset="45%" stopColor="#FB923C" />
                      <stop offset="100%" stopColor="#FF2E93" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M 140 112 C 95 92, 12 64, 12 30 C 12 9, 44 4, 82 10 C 112 15, 132 26, 140 36 C 148 26, 168 15, 198 10 C 236 4, 268 9, 268 30 C 268 64, 185 92, 140 112 Z"
                    fill="rgba(73, 10, 42, 0.38)"
                    stroke="url(#heartLinkNeonGrad)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>

                {/* "Heart Link" Italic Neon Wordmark */}
                <h2 className="relative z-10 text-[28px] min-[380px]:text-[32px] sm:text-[38px] font-black italic tracking-tight leading-none flex items-center gap-1.5 drop-shadow-[0_2px_10px_rgba(255,46,147,0.65)]">
                  <span className="text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.6)]">
                    Heart
                  </span>
                  <span className="text-[#FB923C] underline decoration-[#EA580C]/80 decoration-2 underline-offset-4 drop-shadow-[0_0_10px_rgba(249,115,22,0.85)]">
                    Link
                  </span>
                </h2>

                {/* Crimson Capsule Badge: RELACIONAMENTOS */}
                <span className="relative z-10 mt-2 px-4 sm:px-5 py-0.5 rounded-full bg-gradient-to-r from-[#E11D48] via-[#F43F5E] to-[#E11D48] text-white font-extrabold text-[11px] sm:text-xs uppercase tracking-wider shadow-[0_2px_12px_rgba(225,29,72,0.85)] border border-pink-300/40">
                  {slideMeta.headerBadgeText || 'RELACIONAMENTOS'}
                </span>
              </div>

              {/* Small Right Neon Heart */}
              <svg
                viewBox="0 0 36 34"
                className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 drop-shadow-[0_0_8px_#FF2E93] -ml-1 -mt-1"
                aria-hidden="true"
              >
                <path
                  d="M18 30 C18 30 4 20 4 11 C4 6 8 3 12.5 3 C15.4 3 17.3 4.6 18 6.8 C18.7 4.6 20.6 3 23.5 3 C28 3 32 6 32 11 C32 20 18 30 18 30 Z"
                  fill="none"
                  stroke="#FF4D94"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        ) : slideMeta.headerVariant === 'moz_moda' ? (
          <div className="flex items-center justify-center gap-3 px-1">
            <span className="w-11 h-10 sm:w-12 sm:h-11 rounded-[12px] bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-xl sm:text-2xl flex items-center justify-center shrink-0 shadow-[0_3px_12px_rgba(234,88,12,0.65)] tabular-nums">
              {slideMeta.badgeNumberOverride || '07'}
            </span>
            <h2 className="text-[28px] min-[380px]:text-[32px] sm:text-[38px] font-black uppercase tracking-tight leading-none flex items-center gap-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
              <span className="text-white">MOZ</span>
              <span className="text-[#F97316]">MODA</span>
            </h2>
          </div>
        ) : (
          <div className="flex items-center justify-center gap-2.5 px-1">
            <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-[10px] bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-lg sm:text-xl flex items-center justify-center shrink-0 shadow-[0_2px_10px_rgba(234,88,12,0.55)] tabular-nums">
              {slideMeta.badgeNumberOverride || activeModule.number}
            </span>
            <h2 className="text-[17px] min-[380px]:text-[19px] sm:text-[23px] font-black uppercase tracking-tight text-[#F97316] leading-tight text-left">
              {slideMeta.headerTitle}
            </h2>
          </div>
        )}
      </div>

      {/* 2. Main Featured Card with Orange Frame Border (Stacked on mobile, 2-column showcase on tablet/desktop) */}
      <div
        data-module-id={activeModule.id}
        data-module-number={activeModule.number}
        className="relative z-10 flex flex-col md:grid md:grid-cols-12 md:gap-5 lg:gap-6 md:items-center gap-3 rounded-[24px] border-[2.5px] border-[#EA580C] bg-gradient-to-b from-[#071D42]/95 to-[#04122C]/98 p-3 sm:p-4 lg:p-5 shadow-[0_8px_28px_rgba(0,0,0,0.55)]"
      >
        {/* Top / Left Proportional Media / Video Player Frame (Always true 16:9 aspect-video, zero squashing) */}
        <div
          ref={mediaContainerRef}
          className="md:col-span-7 relative w-full aspect-video rounded-[16px] overflow-hidden border border-white/25 bg-[#020B1C] shadow-inner group shrink-0"
        >
          {isPlayingPreviewVideo ? (
            <video
              ref={videoRef}
              src={slideMeta.videoUrl}
              poster={slideMeta.mediaImageUrl}
              autoPlay
              muted
              loop
              playsInline
              onError={() => setIsPlayingPreviewVideo(false)}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              src={slideMeta.mediaImageUrl}
              alt={activeModule.title}
              referrerPolicy="no-referrer"
              onError={(e) => {
                const target = e.currentTarget;
                if (target.src !== activeModule.imagePath) {
                  target.src = activeModule.imagePath;
                }
              }}
              className="w-full h-full object-cover transition-transform duration-700"
            />
          )}

          {/* Subtle bottom gradient for player controls legibility */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 via-black/50 to-transparent"
          />

          {/* Player Control Bar: Pause/Play + Orange Progress Scrubber + 00:15 / 00:30 + Fullscreen */}
          <div className="absolute inset-x-0 bottom-0 px-3 py-2 flex items-center gap-2.5 text-white">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              aria-label={isPlayingPreviewVideo ? 'Pausar apresentação' : 'Reproduzir apresentação'}
              className="w-7 h-7 flex items-center justify-center text-white hover:text-[#FB923C] transition-colors shrink-0"
            >
              {!isPlayingPreviewVideo ? (
                <Pause className="w-4 h-4 fill-current stroke-[2.6]" />
              ) : (
                <Play className="w-4 h-4 fill-current stroke-[2.6]" />
              )}
            </button>

            {/* Interactive Orange Progress Bar with White Thumb */}
            <div
              role="slider"
              aria-label="Progresso do slide"
              aria-valuemin={0}
              aria-valuemax={30}
              aria-valuenow={elapsedSeconds}
              tabIndex={0}
              onClick={handleScrubTimeline}
              className="relative flex-1 h-2.5 bg-white/35 rounded-full cursor-pointer flex items-center"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#FB923C] transition-all duration-300"
                style={{ width: `${progressRatioPercent}%` }}
              />
              <span
                className="w-4 h-4 rounded-full bg-white shadow-[0_1px_6px_rgba(0,0,0,0.75)] -ml-2 shrink-0 transition-all duration-300"
              />
            </div>

            <span className="text-xs sm:text-sm font-semibold tracking-tight tabular-nums text-white shrink-0">
              {formatSecondsMMSS(elapsedSeconds)} / 00:30
            </span>

            <button
              type="button"
              onClick={handleFullscreenMedia}
              aria-label="Ecrã inteiro"
              className="w-7 h-7 flex items-center justify-center text-white hover:text-orange-300 transition-colors shrink-0"
            >
              <Maximize2 className="w-4 h-4 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Right / Bottom Module Description & Primary Actions */}
        <div className="md:col-span-5 flex flex-col justify-between gap-3.5 md:h-full md:py-1">
          <p className="text-[14.5px] min-[380px]:text-[15.5px] sm:text-[16.5px] lg:text-[17px] text-white font-normal leading-[1.38] text-left px-0.5">
            {slideMeta.bodyCopy}{' '}
            <strong className="font-extrabold text-[#F97316]">
              {slideMeta.bodyHighlight || 'todos na palma da mão.'}
            </strong>
          </p>

          {/* Action Buttons Stack */}
          <div className="space-y-2.5 shrink-0">
            {isCurrentModuleActive ? (
              /* Primary Orange Pill Button for Active Production Modules */
              <button
                type="button"
                onClick={() => onSelectModule(activeModule)}
                className="w-full min-h-[48px] sm:min-h-[52px] px-4 py-2 rounded-full bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] active:scale-[0.99] text-white font-extrabold text-base sm:text-lg shadow-[0_4px_14px_rgba(234,88,12,0.5)] border border-orange-300/40 flex items-center justify-between transition-all cursor-pointer"
              >
                <span className="w-5" aria-hidden="true" />
                <span className="flex items-center justify-center gap-2.5">
                  <LayoutGrid className="w-5 h-5 fill-current shrink-0" />
                  <span>{slideMeta.primaryCtaLabel || 'Acessar módulo'}</span>
                </span>
                <ChevronRight className="w-5 h-5 stroke-[3] shrink-0" />
              </button>
            ) : (
              /* Inactive Module State (Remains Inactive for Production Release) */
              <button
                type="button"
                disabled
                aria-disabled="true"
                className="w-full min-h-[48px] sm:min-h-[52px] px-4 py-2 rounded-full bg-slate-800/85 text-slate-300 font-extrabold text-sm sm:text-base border border-slate-600/60 flex items-center justify-center gap-2.5 opacity-85 cursor-not-allowed"
              >
                <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Módulo Inativo por Enquanto</span>
              </button>
            )}

            {/* Secondary Dark Outlined Pill Button: Ver testemunhos reais / Veja testemunhos reais */}
            <button
              type="button"
              onClick={handleOpenTestimonialsModal}
              className="w-full min-h-[44px] sm:min-h-[48px] px-4 py-2 rounded-full bg-[#03112B]/90 hover:bg-[#08204B] active:scale-[0.99] text-white font-normal text-sm sm:text-base border-[1.5px] border-white/75 flex items-center justify-between transition-all"
            >
              <span className="w-4" aria-hidden="true" />
              <span className="flex items-center justify-center gap-2.5">
                <span className="w-6 h-6 rounded-full border-2 border-[#F97316] flex items-center justify-center text-[#F97316] shrink-0">
                  <Play className="w-3 h-3 fill-current ml-0.5" />
                </span>
                <span>{slideMeta.secondaryCtaLabel || 'Ver testemunhos reais'}</span>
              </span>
              <ChevronRight className="w-5 h-5 stroke-[2.8] text-white shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* 3. Carousel Footer Navigation: Left Arrow + 12 Module Dots ("Slide 2 de 12") + Right Arrow */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1 pt-0.5 shrink-0">
        <button
          type="button"
          onClick={handlePrevSlide}
          aria-label="Slide anterior"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#051B44] hover:bg-[#0B2B66] active:scale-95 border-[1.5px] border-[#2563EB]/80 flex items-center justify-center text-white shadow-md transition-all shrink-0"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.8] -ml-0.5" />
        </button>

        <div className="flex flex-col items-center justify-center gap-1.5 min-w-0 flex-1">
          {/* 12 Modules Pagination Dots */}
          <div
            role="tablist"
            aria-label="Selecionar módulo"
            className="flex items-center justify-center gap-1.5 sm:gap-2"
          >
            {allModules.map((mod, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Slide ${idx + 1}: Módulo ${mod.number} - ${mod.title}`}
                  onClick={() => handleGoToSlide(idx)}
                  className={`rounded-full transition-all ${
                    isSelected
                      ? 'w-3.5 h-3.5 sm:w-4 sm:h-4 bg-[#F97316] ring-2 ring-[#FDE047]/80 shadow-[0_0_8px_#F97316]'
                      : 'w-2.5 h-2.5 sm:w-3 sm:h-3 bg-slate-400/55 hover:bg-slate-300/80'
                  }`}
                />
              );
            })}
          </div>

          <span className="text-xs sm:text-sm font-medium text-white/95 tabular-nums leading-none">
            Slide {activeIndex + 1} de {totalSlides}
          </span>
        </div>

        <button
          type="button"
          onClick={handleNextSlide}
          aria-label="Próximo slide"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#051B44] hover:bg-[#0B2B66] active:scale-95 border-[1.5px] border-[#2563EB]/80 flex items-center justify-center text-white shadow-md transition-all shrink-0"
        >
          <ChevronRight className="w-6 h-6 stroke-[2.8] ml-0.5" />
        </button>
      </div>

      {/* Real Video Testimonials Modal (Vídeos Reais com Depoimentos em Áudio/Vídeo) */}
      {showTestimonialsModal && currentVideoItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Testemunhos em Vídeo — ${activeModule.title}`}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-[#051739] border-2 border-[#EA580C] rounded-2xl max-w-lg w-full p-4 sm:p-5 text-white shadow-[0_12px_40px_rgba(0,0,0,0.7)] space-y-3.5 my-auto max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                  {activeModule.number}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Film className="w-4 h-4 text-[#FB923C] shrink-0" />
                    <h3 className="text-sm sm:text-base font-extrabold text-[#FB923C] truncate">
                      Testemunhos em Vídeo Real
                    </h3>
                  </div>
                  <p className="text-[11px] text-blue-200 truncate">
                    Depoimentos gravados de profissionais e clientes MozFácil
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseTestimonialsModal}
                aria-label="Fechar testemunhos"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Container with Video Player and Playlist */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-3 pr-1">
              {/* Primary Video Player Screen */}
              <div className="relative w-full rounded-xl overflow-hidden border border-orange-500/50 bg-black shadow-lg aspect-video max-h-[240px] sm:max-h-[280px]">
                <video
                  ref={modalVideoRef}
                  key={currentVideoItem.id}
                  src={currentVideoItem.videoUrl}
                  poster={currentVideoItem.posterUrl}
                  autoPlay
                  controls
                  playsInline
                  muted={isVideoModalMuted}
                  className="w-full h-full object-cover"
                />

                {/* Top Overlay Badge on Video */}
                <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-xs text-[10px] font-bold text-white border border-white/20">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span>DEPOIMENTO REAL</span>
                  <span className="text-orange-300 font-mono">({currentVideoItem.durationLabel})</span>
                </div>

                {/* Top-Right Quick Mute/Unmute Button */}
                <button
                  type="button"
                  onClick={() => setIsVideoModalMuted((prev) => !prev)}
                  aria-label={isVideoModalMuted ? 'Ativar som' : 'Silenciar vídeo'}
                  className="absolute top-2 right-2 p-1.5 rounded-full bg-black/75 backdrop-blur-xs text-white hover:text-orange-400 border border-white/20 transition-colors"
                >
                  {isVideoModalMuted ? (
                    <VolumeX className="w-4 h-4 text-red-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
              </div>

              {/* Active Video Testimonial Info & Summary */}
              <div className="rounded-xl bg-[#092252] border border-white/15 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={currentVideoItem.avatarUrl}
                      alt={currentVideoItem.author}
                      className="w-10 h-10 rounded-full object-cover border-2 border-[#EA580C]"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-extrabold text-sm text-white">
                          {currentVideoItem.author}
                        </span>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 fill-emerald-400/20" />
                      </div>
                      <p className="text-[11px] text-orange-200">{currentVideoItem.role}</p>
                    </div>
                  </div>

                  <span className="text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full bg-[#11387E] text-blue-100 border border-blue-400/30">
                    📍 {currentVideoItem.location}
                  </span>
                </div>

                <div className="border-t border-white/10 pt-2 space-y-1">
                  <p className="text-xs font-bold text-[#FB923C] leading-snug">
                    {currentVideoItem.videoTitle}
                  </p>
                  <p className="text-xs text-slate-200 italic leading-relaxed">
                    "{currentVideoItem.summaryQuote}"
                  </p>
                </div>
              </div>

              {/* Video Playlist Selector: click to watch another real video deposition */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5 text-[#FB923C]" />
                    Mais vídeos de depoimentos deste módulo:
                  </span>
                  <span className="text-[11px] text-blue-200">
                    {currentTestimonials.length} disponíveis
                  </span>
                </div>

                <div className="space-y-2">
                  {currentTestimonials.map((item, idx) => {
                    const isSelected = idx === selectedVideoIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectVideoTestimonial(idx)}
                        className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center gap-3 ${
                          isSelected
                            ? 'bg-[#103373] border-[#F97316] shadow-[0_0_12px_rgba(249,115,22,0.3)] ring-1 ring-[#F97316]'
                            : 'bg-[#071D42]/80 border-white/15 hover:bg-[#0C2960]'
                        }`}
                      >
                        {/* Video Thumbnail with play overlay */}
                        <div className="relative w-16 h-12 rounded-lg overflow-hidden shrink-0 border border-white/20 bg-black">
                          <img
                            src={item.posterUrl}
                            alt={item.author}
                            className="w-full h-full object-cover"
                          />
                          <div className="absolute inset-0 bg-black/35 flex items-center justify-center">
                            <span className="w-5 h-5 rounded-full bg-[#EA580C] text-white flex items-center justify-center shadow-xs">
                              <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                            </span>
                          </div>
                          <span className="absolute bottom-0.5 right-0.5 text-[9px] font-mono px-1 rounded bg-black/80 text-white">
                            {item.durationLabel}
                          </span>
                        </div>

                        {/* Person & title info */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <p className="text-xs font-bold text-white truncate">
                              {item.author}
                            </p>
                            {isSelected && (
                              <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded-full bg-[#EA580C] text-white uppercase tracking-wider shrink-0 animate-pulse">
                                A reproduzir
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-orange-200 truncate">{item.role}</p>
                          <p className="text-[10px] text-blue-200 truncate">{item.location}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/15 shrink-0">
              <button
                type="button"
                onClick={handleCloseTestimonialsModal}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
              >
                Fechar
              </button>
              {isCurrentModuleActive && (
                <button
                  type="button"
                  onClick={() => {
                    handleCloseTestimonialsModal();
                    onSelectModule(activeModule);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#FB923C] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] text-xs font-extrabold text-white shadow-md transition-all flex items-center gap-1.5"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>Acessar {activeModule.title}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* All 12 MozFácil Modules Directory Modal */}
      {showAllModulesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Todos os 12 Módulos MozFácil"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
        >
          <div className="bg-[#051739] border-2 border-[#EA580C] rounded-2xl max-w-2xl w-full p-4 sm:p-5 text-white shadow-[0_12px_40px_rgba(0,0,0,0.7)] space-y-3 my-auto max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2.5 shrink-0">
              <div className="flex items-center gap-2">
                <Grid className="w-5 h-5 text-[#F97316]" />
                <h3 className="text-sm sm:text-base font-extrabold text-white">
                  {allModules.length} Módulos Ativos da Plataforma MozFácil
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAllModulesModal(false)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                aria-label="Fechar lista de módulos"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
              {allModules.map((mod) => {
                const modActive = isProductionModuleActive(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    disabled={!modActive}
                    onClick={() => {
                      if (!modActive) return;
                      setShowAllModulesModal(false);
                      onSelectModule(mod);
                    }}
                    className={`text-left p-2.5 rounded-xl border transition-all flex items-center gap-2.5 ${
                      modActive
                        ? 'border-white/15 bg-[#071D42]/90 hover:bg-[#0D2E68] cursor-pointer'
                        : 'border-white/10 bg-[#04122B]/60 opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg text-white font-black text-xs flex items-center justify-center shrink-0 tabular-nums ${
                        modActive ? 'bg-[#EA580C]' : 'bg-slate-700'
                      }`}
                    >
                      {mod.number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold text-white truncate">
                          {mod.title}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                            modActive
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                              : 'bg-white/10 text-slate-300'
                          }`}
                        >
                          {modActive ? 'Ativo' : 'Inativo'}
                        </span>
                      </div>
                      <p className="text-[10px] text-blue-200 truncate">{mod.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

interface ModuleDestinationUnavailableProps {
  module: MozfacilModuleDefinition;
  externalUrl?: string | null;
  isAdmin?: boolean;
  onSaveExternalUrl?: (moduleId: MozfacilModuleId, url: string) => Promise<void>;
  onBackToExplore: () => void;
  onOpenProfessionalsModule: () => void;
}

export const ModuleDestinationUnavailable: React.FC<ModuleDestinationUnavailableProps> = ({
  module,
  externalUrl,
  isAdmin = false,
  onSaveExternalUrl,
  onBackToExplore,
  onOpenProfessionalsModule,
}) => {
  const [urlInput, setUrlInput] = useState(externalUrl || '');
  const [isSavingUrl, setIsSavingUrl] = useState(false);
  const [urlFeedback, setUrlFeedback] = useState<string | null>(null);

  useEffect(() => {
    setUrlInput(externalUrl || '');
  }, [externalUrl, module.id]);

  const validExternalUrl = normalizeExternalModuleUrl(externalUrl);

  const handleSaveLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveExternalUrl) return;
    const normalized = urlInput.trim() ? normalizeExternalModuleUrl(urlInput) : '';
    if (urlInput.trim() && !normalized) {
      setUrlFeedback('Introduza um endereço URL válido (ex.: https://heartlink.vercel.app).');
      return;
    }
    setIsSavingUrl(true);
    setUrlFeedback(null);
    try {
      await onSaveExternalUrl(module.id, normalized || '');
      setUrlFeedback(
        normalized
          ? 'Link externo do módulo guardado com sucesso!'
          : 'Link externo removido.'
      );
    } catch {
      setUrlFeedback('Não foi possível guardar o link do módulo.');
    } finally {
      setIsSavingUrl(false);
    }
  };

  return (
    <div className="max-w-xl md:max-w-2xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden mb-4">
      <div className="bg-gradient-to-r from-[#061A3E] to-[#0D316E] text-white p-4 sm:p-5 flex items-center gap-3">
        <button
          type="button"
          onClick={onBackToExplore}
          className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 active:scale-[0.98] border border-white/15 flex items-center gap-1.5 text-xs font-extrabold text-white transition-all shrink-0"
          aria-label="Voltar para Explore"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Voltar</span>
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-full bg-[#F97316] text-white text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
              {module.number}
            </span>
            <h2 className="text-base sm:text-lg font-extrabold truncate">{module.title}</h2>
          </div>
          <p className="text-xs text-blue-200 truncate">{module.description}</p>
        </div>
      </div>

      <div className="p-6 text-center space-y-4">
        <div className="flex justify-center">
          <div className="w-20 h-20 rounded-2xl overflow-hidden border border-slate-200 shadow-xs bg-[#FFFDF9] p-1">
            <img
              src={module.imagePath}
              alt={module.title}
              className="w-full h-full object-contain"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-base font-extrabold text-[#092452]">
            Módulo {module.number}: {module.title}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
            {module.description}
          </p>
          {validExternalUrl ? (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => window.location.assign(validExternalUrl)}
                className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors shadow-md"
              >
                <ExternalLink className="w-4 h-4" />
                <span>Entrar no Módulo ({module.title})</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500 pt-1">
              Este módulo da plataforma MozFácil está pronto para conexão por link externo (URL).
              Assim que o link do projeto for configurado, clicar no módulo abrirá diretamente a respetiva tela.
            </p>
          )}
        </div>

        {isAdmin && onSaveExternalUrl && (
          <form
            onSubmit={handleSaveLink}
            className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-left space-y-2.5"
          >
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#092452]">
              <Link2 className="w-4 h-4 text-[#F97316]" />
              <span>Configurar Link URL Externo deste Módulo (Admin)</span>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://seu-modulo-mozfacil.vercel.app"
                className="flex-1 min-h-[42px] px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#F97316]"
              />
              <button
                type="submit"
                disabled={isSavingUrl}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#092452] hover:bg-[#0D316E] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <Save className="w-4 h-4 text-[#F97316]" />
                <span>{isSavingUrl ? 'A guardar...' : 'Guardar URL'}</span>
              </button>
            </div>
            {urlFeedback && (
              <p className="text-xs font-bold text-emerald-700">{urlFeedback}</p>
            )}
          </form>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={onBackToExplore}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-[#092452] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Grid className="w-4 h-4 text-[#F97316]" />
            <span>Voltar ao Explore</span>
          </button>

          <button
            type="button"
            onClick={onOpenProfessionalsModule}
            className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] hover:from-[#EA580C] hover:to-[#C2410C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors shadow-xs"
          >
            <Briefcase className="w-4 h-4" />
            <span>Abrir Profissionais e Serviços</span>
          </button>
        </div>
      </div>
    </div>
  );
};
