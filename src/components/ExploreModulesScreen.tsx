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
} from 'lucide-react';
import {
  MOZFACIL_MODULES,
  MozfacilModuleDefinition,
  MozfacilModuleId,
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
  bodyCopy: string;
  mediaImageUrl: string;
  videoUrl: string;
  testimonials: TestimonialVideoItem[];
}

const EXPLORE_SLIDE_CONFIG: Record<MozfacilModuleId, ExploreSlideRichConfig> = {
  professionals_services: {
    headerTitle: 'PROFISSIONAIS & SERVIÇOS',
    bodyCopy:
      'Técnicos, engenheiros, arquitetos, médicos, advogados, prestadores de serviços e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-mechanic-repairing-a-car-engine-41695-large.mp4',
    testimonials: [
      {
        id: 'joao_auto',
        author: 'Mestre João Auto',
        role: 'Mecânico Automóvel Registado',
        location: 'Matola, Província de Maputo',
        avatarUrl:
          'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-mechanic-repairing-a-car-engine-41695-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1619642751034-765dfdf7c58e?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:30',
        videoTitle: 'Depoimento em Vídeo: Como o MozFácil aumentou os pedidos de oficina mecânica',
        summaryQuote:
          'Passei a receber diagnósticos e pedidos de assistência automóvel diretamente de condutores da Matola e Maputo.',
      },
      {
        id: 'helena_mondlane',
        author: 'Dra. Helena Mondlane',
        role: 'Advogada & Consultora Jurídica',
        location: 'Maputo Cidade (Polana)',
        avatarUrl:
          'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-woman-speaking-in-a-video-call-42352-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:28',
        videoTitle: 'Depoimento em Vídeo: Credibilidade do perfil verificado e agendamentos',
        summaryQuote:
          'Os clientes encontram o meu perfil verificado com rapidez e segurança, facilitando o agendamento de consultas sem intermediários.',
      },
      {
        id: 'arnaldo_cossa',
        author: 'Eng. Arnaldo Cossa',
        role: 'Engenheiro Civil & Fiscal de Obras',
        location: 'Maputo Cidade / Zimpeto',
        avatarUrl:
          'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-young-man-talking-to-camera-at-office-41481-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1504307651254-35680f356dfd?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:35',
        videoTitle: 'Depoimento em Vídeo: Vistorias técnicas com clientes certificados',
        summaryQuote:
          'A verificação profissional e o sistema de recomendação garantem contratações diretas para fiscalização e projetos.',
      },
    ],
  },
  companies_institutions: {
    headerTitle: 'EMPRESAS & INSTITUIÇÕES',
    bodyCopy: 'Empresas, instituições públicas e privadas, comércio e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-people-working-in-a-modern-office-4345-large.mp4',
    testimonials: [
      {
        id: 'carlos_sitoe',
        author: 'Carlos Sitoe',
        role: 'Diretor de Operações Empresariais',
        location: 'Beira, Sofala',
        avatarUrl:
          'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-people-working-in-a-modern-office-4345-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:32',
        videoTitle: 'Depoimento em Vídeo: Visibilidade de balcões e transparência operacional',
        summaryQuote:
          'O diretório de empresas e instituições permite aos cidadãos e parceiros localizarem filiais, horários e canais oficiais num instante.',
      },
      {
        id: 'teresa_guambe',
        author: 'Dra. Teresa Guambe',
        role: 'Diretora Clínica · Cuidados de Saúde',
        location: 'Nampula Cidade',
        avatarUrl:
          'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-female-doctor-giving-medical-advice-to-camera-41852-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:30',
        videoTitle: 'Depoimento em Vídeo: Atendimento institucional e agendamentos de saúde',
        summaryQuote:
          'A nossa presença institucional no MozFácil aproximou os utentes das especialidades clínicas e horários de atendimento.',
      },
      {
        id: 'inacio_tembe',
        author: 'Inácio Tembe',
        role: 'Gestor de Balcão e Apoio ao Utente',
        location: 'Maputo Cidade',
        avatarUrl:
          'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=240&q=80',
        videoUrl:
          'https://assets.mixkit.co/videos/preview/mixkit-businessman-talking-to-the-camera-42862-large.mp4',
        posterUrl:
          'https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=900&q=85',
        durationLabel: '0:29',
        videoTitle: 'Depoimento em Vídeo: Informação oficial prévia e redução de filas',
        summaryQuote:
          'Os cidadãos acedem aos horários e requisitos dos serviços antes de se deslocarem, tornando o atendimento muito mais célere.',
      },
    ],
  },
  shopping_opportunities: {
    headerTitle: 'COMPRAS & OPORTUNIDADES',
    bodyCopy: 'Lojas, vendedores, promoções diárias, produtos variados e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-woman-shopping-for-clothes-in-a-store-41502-large.mp4',
    testimonials: [],
  },
  real_estate_accommodation: {
    headerTitle: 'IMÓVEIS & ALOJAMENTO',
    bodyCopy: 'Casas, apartamentos, terrenos, hotéis, pensões, lodges e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-city-buildings-on-a-sunny-day-41465-large.mp4',
    testimonials: [],
  },
  transport_vehicles: {
    headerTitle: 'TRANSPORTE & VIATURAS',
    bodyCopy: 'Rent-a-car, transporte de carga, logística, motoristas e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-man-buying-a-car-in-a-dealership-42929-large.mp4',
    testimonials: [],
  },
  entertainment_relationships: {
    headerTitle: 'ENTRETENIMENTO & EVENTOS',
    bodyCopy: 'Eventos culturais, lazer, música, gastronomia, convívio e clientes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-people-dancing-at-a-night-club-4344-large.mp4',
    testimonials: [],
  },
  lost_and_found: {
    headerTitle: 'PERDIDOS & ACHADOS',
    bodyCopy: 'Documentos, bens recuperados, avisos comunitários de utilidade e cidadãos,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-hands-holding-a-smartphone-and-typing-42615-large.mp4',
    testimonials: [],
  },
  mourning_funeral: {
    headerTitle: 'LUTO & APOIO FUNERÁRIO',
    bodyCopy: 'Agências funerárias, floristas, assistência familiar, apoio digno e famílias,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1490750967868-88aa4486c946?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-white-flowers-in-the-wind-1187-large.mp4',
    testimonials: [],
  },
  faith_traditional_medicine: {
    headerTitle: 'FÉ & MEDICINA TRADICIONAL',
    bodyCopy: 'Comunidades religiosas, orientação espiritual, ervanárias tradicionais e utentes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1515377905703-c4788e51af15?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-herbs-and-spices-on-a-wooden-table-42466-large.mp4',
    testimonials: [],
  },
  tourism_travel: {
    headerTitle: 'TURISMO & VIAGENS',
    bodyCopy: 'Praias, safaris, roteiros históricos, guias turísticos, ilhas e viajantes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-seashore-with-rocks-1090-large.mp4',
    testimonials: [],
  },
  s2s_relationships: {
    headerTitle: 'SMILE TO SMILE S2S',
    bodyCopy: 'Amizades sinceras, conexões sociais, afinidades, encontros seguros e pessoas,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-happy-friends-taking-a-selfie-outdoors-42874-large.mp4',
    testimonials: [],
  },
  turma_dos_vencedores: {
    headerTitle: 'TURMA DOS VENCEDORES',
    bodyCopy: 'Preparação para exames de admissão, código de estrada, mentoria e estudantes,',
    mediaImageUrl:
      'https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=900&q=85',
    videoUrl:
      'https://assets.mixkit.co/videos/preview/mixkit-students-studying-together-in-a-library-42598-large.mp4',
    testimonials: [],
  },
};

function formatSecondsMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.min(30, Math.floor(totalSeconds)));
  const secs = String(clamped).padStart(2, '0');
  return `00:${secs}`;
}

interface ExploreModulesScreenProps {
  onSelectModule: (module: MozfacilModuleDefinition) => void;
  onOpenMeeting?: () => void;
  onBack?: () => void;
}

export const ExploreModulesScreen: React.FC<ExploreModulesScreenProps> = ({
  onSelectModule,
  onOpenMeeting,
}) => {
  // Only the modules that are currently active in the platform (Module 1 & Module 2)
  const activeModules = useMemo(
    () => MOZFACIL_MODULES.filter((m) => m.isAvailable),
    []
  );
  const totalSlides = activeModules.length; // Exactly 2 active modules

  const [activeIndex, setActiveIndex] = useState(0);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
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

  const activeModule = activeModules[activeIndex] || activeModules[0];
  const slideMeta =
    EXPLORE_SLIDE_CONFIG[activeModule.id] || EXPLORE_SLIDE_CONFIG.professionals_services;

  const currentTestimonials = slideMeta.testimonials || [];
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
      className="relative max-w-md w-full mx-auto h-full flex-1 min-h-0 flex flex-col justify-between px-2.5 sm:px-4 pt-0.5 pb-1.5 select-none overflow-hidden"
    >
      {/* Top Curved Navy Dome Arch Backdrop matching reference print */}
      <svg
        viewBox="0 0 400 130"
        className="pointer-events-none absolute -top-2 inset-x-0 w-full h-24 opacity-60"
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
        <h1 className="text-[28px] sm:text-[34px] font-extrabold tracking-tight text-white leading-none drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
          Explore
        </h1>

        {/* Glowing Orange Flare Underline */}
        <div className="relative w-64 sm:w-72 mx-auto mt-1.5 mb-2">
          <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-[#F97316] to-transparent" />
          <div className="absolute inset-x-1/4 -top-0.5 h-[4px] bg-gradient-to-r from-transparent via-[#FB923C] to-transparent blur-[2px]" />
        </div>

        {/* Module Badge + Uppercase Orange Title */}
        <div className="flex items-center justify-center gap-2.5 px-1">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] bg-gradient-to-b from-[#FB923C] to-[#EA580C] text-white font-black text-base sm:text-lg flex items-center justify-center shrink-0 shadow-[0_2px_8px_rgba(234,88,12,0.5)] tabular-nums">
            {activeModule.number}
          </span>
          <h2 className="text-[16px] min-[380px]:text-[18px] sm:text-[21px] font-extrabold uppercase tracking-tight text-[#F97316] leading-tight text-left">
            {slideMeta.headerTitle}
          </h2>
        </div>
      </div>

      {/* 2. Main Featured Card with Orange Frame Border */}
      <div
        data-module-id={activeModule.id}
        data-module-number={activeModule.number}
        className="relative z-10 flex-1 min-h-0 my-1.5 rounded-[22px] border-[2px] border-[#EA580C] bg-gradient-to-b from-[#071D42]/95 to-[#04122C]/98 p-2.5 sm:p-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.5)] flex flex-col justify-between gap-2 overflow-hidden"
      >
        {/* Top Media / Video Player Frame */}
        <div
          ref={mediaContainerRef}
          className="relative w-full flex-1 min-h-[135px] sm:min-h-[175px] rounded-[15px] overflow-hidden border border-white/25 bg-[#020B1C] shadow-inner group"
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
            className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 via-black/45 to-transparent"
          />

          {/* Player Control Bar: Pause/Play + Orange Progress Scrubber + 00:15 / 00:30 + Fullscreen */}
          <div className="absolute inset-x-0 bottom-0 px-2.5 py-2 flex items-center gap-2.5 text-white">
            <button
              type="button"
              onClick={handleTogglePlayPause}
              aria-label={isAutoPlaying ? 'Pausar apresentação' : 'Reproduzir apresentação'}
              className="w-6 h-6 flex items-center justify-center text-white hover:text-[#FB923C] transition-colors shrink-0"
            >
              {isAutoPlaying ? (
                <Pause className="w-4 h-4 fill-current stroke-[2.5]" />
              ) : (
                <Play className="w-4 h-4 fill-current stroke-[2.5]" />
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
              className="relative flex-1 h-2 bg-white/30 rounded-full cursor-pointer flex items-center"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#EA580C] to-[#FB923C] transition-all duration-300"
                style={{ width: `${progressRatioPercent}%` }}
              />
              <span
                className="w-3.5 h-3.5 rounded-full bg-white shadow-[0_1px_5px_rgba(0,0,0,0.6)] -ml-1.5 shrink-0 transition-all duration-300"
              />
            </div>

            <span className="text-[11px] sm:text-xs font-semibold tracking-tight tabular-nums text-white/95 shrink-0">
              {formatSecondsMMSS(elapsedSeconds)} / 00:30
            </span>

            <button
              type="button"
              onClick={handleFullscreenMedia}
              aria-label="Ecrã inteiro"
              className="w-6 h-6 flex items-center justify-center text-white/90 hover:text-white transition-colors shrink-0"
            >
              <Maximize2 className="w-3.5 h-3.5 stroke-[2.4]" />
            </button>
          </div>
        </div>

        {/* Module Description Text with Orange Highlighted Ending */}
        <p className="text-[13px] min-[380px]:text-[14.5px] sm:text-[16px] text-white/95 font-normal leading-[1.32] text-left px-0.5">
          {slideMeta.bodyCopy}{' '}
          <strong className="font-extrabold text-[#F97316]">
            todos na palma da mão.
          </strong>
        </p>

        {/* Action Buttons Stack */}
        <div className="space-y-2 shrink-0 pt-0.5">
          {/* Primary Orange Pill Button: Acessar módulo */}
          <button
            type="button"
            onClick={() => onSelectModule(activeModule)}
            className="w-full min-h-[44px] sm:min-h-[48px] px-4 py-2 rounded-full bg-gradient-to-b from-[#FB923C] via-[#F97316] to-[#EA580C] hover:from-[#F97316] hover:to-[#C2410C] active:scale-[0.99] text-white font-extrabold text-sm sm:text-base shadow-[0_4px_14px_rgba(234,88,12,0.45)] border border-orange-300/40 flex items-center justify-between transition-all"
          >
            <span className="w-5" aria-hidden="true" />
            <span className="flex items-center justify-center gap-2.5">
              <LayoutGrid className="w-5 h-5 fill-current shrink-0" />
              <span>Acessar módulo</span>
            </span>
            <ChevronRight className="w-5 h-5 stroke-[2.8] shrink-0" />
          </button>

          {/* Secondary Dark Outlined Pill Button: Ver testemunhos reais */}
          <button
            type="button"
            onClick={handleOpenTestimonialsModal}
            className="w-full min-h-[40px] sm:min-h-[44px] px-4 py-1.5 rounded-full bg-[#03112B]/90 hover:bg-[#08204B] active:scale-[0.99] text-white/95 font-medium text-xs sm:text-sm border border-white/45 flex items-center justify-between transition-all"
          >
            <span className="w-4" aria-hidden="true" />
            <span className="flex items-center justify-center gap-2">
              <span className="w-6 h-6 rounded-full border-2 border-[#F97316] flex items-center justify-center text-[#F97316] shrink-0">
                <Play className="w-3 h-3 fill-current ml-0.5" />
              </span>
              <span>Ver testemunhos reais</span>
            </span>
            <ChevronRight className="w-4 h-4 stroke-[2.5] text-white/90 shrink-0" />
          </button>
        </div>
      </div>

      {/* 3. Carousel Footer Navigation: Left Arrow + 2 Active Module Dots ("Slide 1 de 2") + Right Arrow */}
      <div className="relative z-10 flex items-center justify-between gap-2 px-1 pt-0.5 shrink-0">
        <button
          type="button"
          onClick={handlePrevSlide}
          aria-label="Slide anterior"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#051B44] hover:bg-[#0B2B66] active:scale-95 border border-[#1E4B9B] flex items-center justify-center text-white shadow-md transition-all shrink-0"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.8] -ml-0.5" />
        </button>

        <div className="flex flex-col items-center justify-center gap-1.5 min-w-0 flex-1">
          {/* Active Modules Pagination Dots (Slide 1 & Slide 2) */}
          <div
            role="tablist"
            aria-label="Selecionar módulo ativo"
            className="flex items-center justify-center gap-2 sm:gap-2.5"
          >
            {activeModules.map((mod, idx) => {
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
                      ? 'w-5 sm:w-6 h-3 sm:h-3.5 bg-[#F97316] ring-2 ring-[#FDBA74]/60 shadow-[0_0_8px_#F97316]'
                      : 'w-2.5 sm:w-3 h-2.5 sm:h-3 bg-slate-400/50 hover:bg-slate-300/80'
                  }`}
                />
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs sm:text-sm font-medium text-white/95 tabular-nums leading-none">
              Slide {activeIndex + 1} de {totalSlides}
            </span>
            <button
              type="button"
              onClick={() => setShowAllModulesModal(true)}
              className="px-2 py-0.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-[10px] sm:text-xs font-extrabold text-orange-300 transition-colors"
            >
              Ver 12 módulos
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleNextSlide}
          aria-label="Próximo slide"
          className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#051B44] hover:bg-[#0B2B66] active:scale-95 border border-[#1E4B9B] flex items-center justify-center text-white shadow-md transition-all shrink-0"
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
                  12 Módulos da Plataforma MozFácil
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
              {MOZFACIL_MODULES.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => {
                    setShowAllModulesModal(false);
                    onSelectModule(mod);
                  }}
                  className="text-left p-2.5 rounded-xl border border-white/15 bg-[#071D42]/90 hover:bg-[#0D2E68] transition-all flex items-center gap-2.5"
                >
                  <span className="w-7 h-7 rounded-lg bg-[#EA580C] text-white font-black text-xs flex items-center justify-center shrink-0 tabular-nums">
                    {mod.number}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-white truncate">
                        {mod.title}
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                          mod.isAvailable
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                            : 'bg-white/10 text-blue-200'
                        }`}
                      >
                        {mod.isAvailable ? 'Ativo' : 'Brevemente'}
                      </span>
                    </div>
                    <p className="text-[10px] text-blue-200 truncate">{mod.description}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

interface ModuleDestinationUnavailableProps {
  module: MozfacilModuleDefinition;
  onBackToExplore: () => void;
  onOpenProfessionalsModule: () => void;
}

export const ModuleDestinationUnavailable: React.FC<ModuleDestinationUnavailableProps> = ({
  module,
  onBackToExplore,
  onOpenProfessionalsModule,
}) => {
  return (
    <div className="max-w-xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden mb-20 sm:mb-8">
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
          <p className="text-xs text-slate-500 pt-1">
            Este módulo da plataforma MozFácil encontra-se atualmente em fase de disponibilização.
            Os módulos <strong>1. Profissionais e Serviços</strong> e <strong>2. Empresas e Instituições</strong> já estão ativos para consultas e registos.
          </p>
        </div>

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
