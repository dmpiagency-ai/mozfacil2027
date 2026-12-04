import React, { useEffect, useRef } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';

interface RentACarFullScreenViewerProps {
  photos: string[];
  activeIndex: number;
  vehicleTitle: string;
  onIndexChange: (index: number) => void;
  onClose: () => void;
}

export const RentACarFullScreenViewer: React.FC<RentACarFullScreenViewerProps> = ({
  photos,
  activeIndex,
  vehicleTitle,
  onIndexChange,
  onClose,
}) => {
  const touchStartX = useRef<number | null>(null);
  const total = Math.max(1, photos.length);
  const safeIndex = Math.min(Math.max(0, activeIndex), total - 1);

  const handlePrev = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (total <= 1) return;
    onIndexChange((safeIndex - 1 + total) % total);
  };

  const handleNext = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (total <= 1) return;
    onIndexChange((safeIndex + 1) % total);
  };

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowLeft') {
        if (total > 1) onIndexChange((safeIndex - 1 + total) % total);
      } else if (e.key === 'ArrowRight') {
        if (total > 1) onIndexChange((safeIndex + 1) % total);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, onIndexChange, safeIndex, total]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || total <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = touchStartX.current - endX;
    touchStartX.current = null;
    if (Math.abs(delta) > 42) {
      if (delta > 0) {
        onIndexChange((safeIndex + 1) % total);
      } else {
        onIndexChange((safeIndex - 1 + total) % total);
      }
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Galeria em ecrã inteiro de ${vehicleTitle}`}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-[160] h-screen h-[100dvh] w-screen bg-neutral-950 flex items-center justify-center overflow-hidden select-none"
    >
      {/* Elemento Permanente 1: Botão Voltar (sempre acessível no topo esquerdo com safe-area) */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Voltar"
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] left-[max(0.75rem,env(safe-area-inset-left))] z-30 h-10 px-4 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 border border-white/20 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Voltar</span>
      </button>

      {/* Elemento Permanente 2: Indicador numérico 1 / N */}
      <div
        aria-label={`Fotografia ${safeIndex + 1} de ${total}`}
        className="absolute top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-30 h-10 px-3.5 rounded-full bg-black/65 backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center justify-center border border-white/20 tabular-nums"
      >
        {safeIndex + 1} / {total}
      </div>

      {/* Fotografia ajustada integralmente sem cortes */}
      <div className="w-full h-full flex items-center justify-center p-2 sm:p-6">
        <img
          src={photos[safeIndex] || ''}
          alt={`${vehicleTitle} (${safeIndex + 1} / ${total})`}
          className="max-w-full max-h-full w-auto h-auto object-contain"
        />
      </div>

      {/* Elemento Permanente 3: Setas discretas para navegação */}
      {total > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Fotografia anterior"
            className="absolute left-2.5 sm:left-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Próxima fotografia"
            className="absolute right-2.5 sm:right-4 top-1/2 -translate-y-1/2 z-30 w-10 h-10 rounded-full bg-black/45 hover:bg-black/75 backdrop-blur-xs text-white flex items-center justify-center border border-white/20 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}
    </div>
  );
};
