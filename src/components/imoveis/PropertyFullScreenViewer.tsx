import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PropertyPhotoItem } from '../../types/imoveis';

interface PropertyFullScreenViewerProps {
  isOpen: boolean;
  photos: PropertyPhotoItem[];
  initialIndex: number;
  title?: string;
  onClose: (lastViewedIndex: number) => void;
}

/**
 * Modo Tela Cheia rigorosamente limpo e imersivo:
 * Exibe exclusivamente a fotografia, botão de voltar, indicador 1 / N e navegação por setas ou deslize (swipe).
 */
export const PropertyFullScreenViewer: React.FC<PropertyFullScreenViewerProps> = ({
  isOpen,
  photos,
  initialIndex,
  title = 'Fotografia do imóvel',
  onClose,
}) => {
  const safeCount = photos.length;
  const [currentIndex, setCurrentIndex] = useState(() =>
    safeCount > 0 ? Math.max(0, Math.min(safeCount - 1, initialIndex)) : 0
  );
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentIndex(
      safeCount > 0 ? Math.max(0, Math.min(safeCount - 1, initialIndex)) : 0
    );
  }, [isOpen, initialIndex, safeCount]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose(currentIndex);
      } else if (e.key === 'ArrowRight' && safeCount > 1) {
        e.preventDefault();
        setCurrentIndex((prev) => (prev + 1) % safeCount);
      } else if (e.key === 'ArrowLeft' && safeCount > 1) {
        e.preventDefault();
        setCurrentIndex((prev) => (prev - 1 + safeCount) % safeCount);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, safeCount, currentIndex, onClose]);

  if (!isOpen || safeCount === 0) return null;

  const activePhoto = photos[currentIndex] || photos[0];

  const handlePrev = () => {
    if (safeCount <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + safeCount) % safeCount);
  };

  const handleNext = () => {
    if (safeCount <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % safeCount);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartXRef.current === null || safeCount <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const delta = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(delta) < 38) return;
    if (delta < 0) {
      handleNext();
    } else {
      handlePrev();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visualização em tela cheia"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="fixed inset-0 z-[220] bg-black h-[100dvh] w-screen flex items-center justify-center overflow-hidden select-none"
    >
      {/* Top Bar Discreta: Voltar + 1 / N */}
      <div className="absolute top-0 inset-x-0 z-20 px-4 pt-3 pb-6 bg-gradient-to-b from-black/75 to-transparent flex items-center justify-between pointer-events-none">
        <button
          type="button"
          onClick={() => onClose(currentIndex)}
          aria-label="Voltar ao perfil do imóvel"
          className="pointer-events-auto h-11 px-3.5 rounded-xl bg-black/60 hover:bg-black/85 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-md transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <div className="h-9 px-3.5 rounded-xl bg-black/60 border border-white/20 text-white text-xs font-black tabular-nums inline-flex items-center justify-center backdrop-blur-md">
          {currentIndex + 1} / {safeCount}
        </div>
      </div>

      {/* Main Centered Photo */}
      <img
        src={activePhoto.url}
        alt={activePhoto.caption || title}
        className="max-w-full max-h-full w-full h-full object-contain pointer-events-none"
      />

      {/* Discreet Arrows */}
      {safeCount > 1 && (
        <>
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Fotografia anterior"
            className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center cursor-pointer backdrop-blur-md transition"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Próxima fotografia"
            className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center cursor-pointer backdrop-blur-md transition"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </>
      )}
    </div>
  );
};
