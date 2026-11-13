import React, { useState, useRef, useEffect } from 'react';
import {
  Monitor,
  ChevronLeft,
  ChevronRight,
  Upload,
  Maximize2,
  Minimize2,
  FileText,
  StopCircle,
  CheckCircle2,
  ShieldCheck,
  Video,
  Presentation,
  Camera,
} from 'lucide-react';
import { MeetingSlide, MeetingStageMode } from '../../types/meeting';

interface MeetingPresentationCanvasProps {
  slides: MeetingSlide[];
  currentSlideIndex: number;
  onSelectSlide: (index: number) => void;
  onAddSlide?: (slide: MeetingSlide) => void;
  isScreenSharing: boolean;
  onToggleScreenShare: () => void;
  screenStream: MediaStream | null;
  stageMode: MeetingStageMode;
  onChangeStageMode: (mode: MeetingStageMode) => void;
  activeCameraStream?: MediaStream | null;
  activeCameraLabel?: string;
  onSwitchCameraFacing?: () => void;
  cameraFacingMode?: 'user' | 'environment';
}

export const MeetingPresentationCanvas: React.FC<MeetingPresentationCanvasProps> = ({
  slides,
  currentSlideIndex,
  onSelectSlide,
  onAddSlide,
  isScreenSharing,
  onToggleScreenShare,
  screenStream,
  stageMode,
  onChangeStageMode,
  activeCameraStream,
  activeCameraLabel = 'Câmara Principal em Direto',
  onSwitchCameraFacing,
  cameraFacingMode = 'user',
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStageVideoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSlide = slides[currentSlideIndex] || slides[0];

  useEffect(() => {
    if (screenVideoRef.current && screenStream) {
      screenVideoRef.current.srcObject = screenStream;
      screenVideoRef.current.play().catch(() => {});
    }
  }, [screenStream, isScreenSharing, stageMode]);

  useEffect(() => {
    if (cameraStageVideoRef.current && activeCameraStream) {
      cameraStageVideoRef.current.srcObject = activeCameraStream;
      cameraStageVideoRef.current.play().catch(() => {});
    }
  }, [activeCameraStream, stageMode, cameraFacingMode]);

  const handlePrev = () => {
    if (slides.length <= 1) return;
    const prev = currentSlideIndex > 0 ? currentSlideIndex - 1 : slides.length - 1;
    onSelectSlide(prev);
  };

  const handleNext = () => {
    if (slides.length <= 1) return;
    const next = (currentSlideIndex + 1) % slides.length;
    onSelectSlide(next);
  };

  const handleToggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen?.().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen?.().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const result = uploadEvent.target?.result as string;
      if (result && onAddSlide) {
        const newSlide: MeetingSlide = {
          id: `slide_${Date.now()}`,
          title: file.name.replace(/\.[^/.]+$/, ''),
          subtitle: `Ficheiro carregado: ${(file.size / 1024).toFixed(0)} KB`,
          category: 'Apresentação Sincronizada',
          imageUrl: result,
          pageNumber: slides.length + 1,
        };
        onAddSlide(newSlide);
        onSelectSlide(slides.length);
        onChangeStageMode('slides');
      }
    };
    reader.readAsDataURL(file);
  };

  const effectiveMode: MeetingStageMode = isScreenSharing ? 'screenshare' : stageMode;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 min-h-[190px] sm:min-h-[280px] lg:min-h-[360px] bg-slate-950 rounded-2xl border-2 border-slate-700/80 overflow-hidden flex flex-col justify-between shadow-2xl group"
    >
      {/* 1. TOP HEADER OVERLAY (Stage Mode Switcher + File Upload + Fullscreen) */}
      <div className="relative z-20 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-gradient-to-b from-black/95 via-black/80 to-transparent flex items-center justify-between gap-2 border-b border-white/10 shrink-0">
        {/* Left: Stage Mode Selector */}
        <div className="flex items-center gap-1 bg-black/80 p-0.5 rounded-xl border border-white/15">
          <button
            type="button"
            onClick={() => onChangeStageMode('camera')}
            className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveMode === 'camera'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span>Vídeo Principal</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeStageMode('slides')}
            className={`px-2 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              effectiveMode === 'slides'
                ? 'bg-[#EA580C] text-white shadow-xs'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Presentation className="w-3.5 h-3.5 shrink-0" />
            <span>
              Apresentação{slides.length > 0 ? ` (${currentSlideIndex + 1}/${slides.length})` : ''}
            </span>
          </button>
        </div>

        {/* Right Action Buttons: Stop Screen Share + Flip camera + Upload File + Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          {isScreenSharing && (
            <button
              type="button"
              onClick={onToggleScreenShare}
              className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] sm:text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap shrink-0"
              title="Parar partilha de ecrã"
            >
              <StopCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Parar partilha</span>
            </button>
          )}

          {effectiveMode === 'camera' && onSwitchCameraFacing && (
            <button
              type="button"
              onClick={onSwitchCameraFacing}
              title="Alternar câmara frontal / traseira"
              aria-label="Alternar câmara"
              className="h-7 sm:h-8 px-2 sm:px-2.5 rounded-lg bg-black/70 hover:bg-black/90 border border-orange-500/50 text-orange-300 hover:text-white text-[10px] sm:text-xs font-bold transition-all flex items-center gap-1 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Inverter Câmara</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Apresentar documento ou imagem"
            className="h-7 sm:h-8 px-2 sm:px-3 rounded-lg bg-[#041638] hover:bg-[#07214E] border border-orange-500/60 text-white text-[10px] sm:text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-orange-400 shrink-0" />
            <span className="hidden xs:inline">Apresentar Ficheiro</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,application/pdf"
            onChange={handleFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label="Ecrã inteiro"
            className="h-7 sm:h-8 w-7 sm:w-8 rounded-lg bg-black/60 hover:bg-black/90 border border-white/20 text-slate-200 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* 2. MAIN CANVAS VIEWPORT (Screen Share OR Full Stage Camera OR Synchronized Slide) */}
      <div className="relative flex-1 w-full h-full min-h-0 flex items-center justify-center p-2 sm:p-4 overflow-hidden">
        {effectiveMode === 'screenshare' && screenStream ? (
          <div className="relative w-full h-full flex items-center justify-center bg-black/90 rounded-xl overflow-hidden border border-emerald-500/40">
            <video
              ref={screenVideoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
              <div className="px-2.5 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-white/20 text-white text-[11px] font-bold flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>Partilha de Ecrã Ativa</span>
              </div>
              <button
                type="button"
                onClick={onToggleScreenShare}
                className="pointer-events-auto px-3 py-1 rounded-lg bg-red-600/95 hover:bg-red-500 text-white text-[11px] font-extrabold flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" />
                <span>Parar partilha</span>
              </button>
            </div>
          </div>
        ) : effectiveMode === 'camera' ? (
          <div className="relative w-full h-full flex items-center justify-center bg-[#030D22] rounded-xl overflow-hidden border border-orange-500/40">
            {activeCameraStream ? (
              <video
                ref={cameraStageVideoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover rounded-xl ${
                  cameraFacingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
            ) : (
              <div className="text-center p-6 space-y-2">
                <Video className="w-10 h-10 text-orange-400 mx-auto" />
                <p className="text-xs sm:text-sm font-bold text-white">
                  Câmara em Espera ou Desativada
                </p>
                <p className="text-[11px] text-slate-400 max-w-sm">
                  Ative o botão &quot;Câmara&quot; na barra inferior ou permita o acesso à câmara no seu navegador para transmitir vídeo em ecrã principal.
                </p>
              </div>
            )}
            <div className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-black/80 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeCameraLabel}</span>
            </div>
            {onSwitchCameraFacing && (
              <button
                type="button"
                onClick={onSwitchCameraFacing}
                className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-black/80 hover:bg-black/95 backdrop-blur-md border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg active:scale-95 transition-all"
                title="Inverter câmara frontal ou traseira"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>Inverter ({cameraFacingMode === 'user' ? 'Frontal' : 'Traseira'})</span>
              </button>
            )}
          </div>
        ) : activeSlide?.imageUrl ? (
          <div className="relative w-full h-full flex flex-col items-center justify-center">
            <img
              src={activeSlide.imageUrl}
              alt={activeSlide.title}
              className="max-h-full max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
            />
            {activeSlide.title && (
              <div className="absolute bottom-2 inset-x-3 flex justify-center pointer-events-none">
                <div className="px-3.5 py-1.5 rounded-xl bg-black/85 backdrop-blur-md text-white text-xs font-bold text-center max-w-lg border border-white/15 shadow-lg">
                  {activeSlide.title}
                </div>
              </div>
            )}
          </div>
        ) : activeSlide ? (
          <div className="w-full max-w-2xl h-full max-h-[440px] rounded-2xl bg-gradient-to-br from-[#06183D] via-[#0A2254] to-[#04122E] border-2 border-[#EA580C]/70 p-3.5 sm:p-5 text-white shadow-2xl flex flex-col justify-between overflow-y-auto">
            {/* Slide Header */}
            <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[#EA580C] text-white flex items-center justify-center font-black text-xs shadow-xs">
                  {activeSlide.pageNumber}
                </div>
                <div>
                  <span className="text-[10px] font-black uppercase text-orange-400 tracking-wider block">
                    {activeSlide.category || 'MozFácil Meeting • Apresentação Oficial'}
                  </span>
                  <span className="text-[11px] text-slate-300 font-semibold">
                    Moçambique • Sincronizado em Tempo Real
                  </span>
                </div>
              </div>

              {activeSlide.highlightStat && (
                <div className="px-2.5 py-1 rounded-xl bg-orange-500/20 border border-orange-400/40 text-right">
                  <span className="block text-[9px] font-bold text-orange-200 uppercase leading-none">
                    {activeSlide.highlightStat.label}
                  </span>
                  <span className="block text-xs font-black text-orange-300 leading-tight">
                    {activeSlide.highlightStat.value}
                  </span>
                </div>
              )}
            </div>

            {/* Slide Body */}
            <div className="my-auto py-2.5 space-y-2">
              <h2 className="text-sm sm:text-lg font-black text-white leading-tight tracking-tight">
                {activeSlide.title}
              </h2>
              {activeSlide.subtitle && (
                <p className="text-xs text-blue-200 font-medium leading-relaxed">
                  {activeSlide.subtitle}
                </p>
              )}

              {activeSlide.keyPoints && activeSlide.keyPoints.length > 0 && (
                <ul className="space-y-1.5 pt-1 text-xs text-slate-200">
                  {activeSlide.keyPoints.map((pt, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 bg-white/5 rounded-xl p-2 border border-white/10"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#FB923C] shrink-0 mt-0.5" />
                      <span className="leading-snug">{pt}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Slide Footer */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-slate-400">
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Apresentação da Reunião</span>
              </div>
              <span className="font-mono text-orange-300">
                Pág. {activeSlide.pageNumber} / {slides.length}
              </span>
            </div>
          </div>
        ) : (
          <div className="text-center p-6 space-y-3">
            <FileText className="w-11 h-11 text-orange-400/80 mx-auto" />
            <p className="text-xs sm:text-sm font-bold text-white">
              Nenhum ficheiro em apresentação
            </p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Clique em &quot;Apresentar Ficheiro&quot; acima para mostrar imagens ou documentos na reunião.
            </p>
          </div>
        )}
      </div>

      {/* 3. BOTTOM SLIDE NAVIGATION (Visible when in Slides mode) */}
      {effectiveMode === 'slides' && slides.length > 0 && (
        <div className="relative z-20 px-3 sm:px-5 py-1.5 bg-gradient-to-t from-black/95 via-black/80 to-transparent flex items-center justify-between border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Slide anterior"
            className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Anterior</span>
          </button>

          <div className="flex items-center gap-1.5">
            {slides.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectSlide(idx)}
                aria-label={`Ir para o slide ${idx + 1}`}
                className={`transition-all rounded-full cursor-pointer ${
                  idx === currentSlideIndex
                    ? 'w-6 h-2 bg-[#EA580C]'
                    : 'w-2 h-2 bg-slate-600 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            aria-label="Próximo slide"
            className="h-7 sm:h-8 px-2.5 sm:px-3 rounded-lg bg-white/10 hover:bg-white/20 active:scale-95 text-white text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
          >
            <span>Seguinte</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
