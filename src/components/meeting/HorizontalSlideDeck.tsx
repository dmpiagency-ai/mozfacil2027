import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, ChevronsLeft } from 'lucide-react';

interface HorizontalSlideDeckProps {
  deckKey: string;
  children: React.ReactNode;
  onPrevTab?: () => void;
  onNextTab?: () => void;
  onReturnToFirstTab?: () => void;
  prevTabLabel?: string;
  nextTabLabel?: string;
  isAtFinalTab?: boolean;
}

export const HorizontalSlideDeck: React.FC<HorizontalSlideDeckProps> = ({
  deckKey,
  children,
  onPrevTab,
  onNextTab,
  onReturnToFirstTab,
  prevTabLabel,
  nextTabLabel,
  isAtFinalTab = false,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [slideCount, setSlideCount] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDraggingMouse, setIsDraggingMouse] = useState(false);

  // Mouse drag & touch boundary overswipe state
  const pointerDragRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
    wasAtStart: boolean;
    wasAtEnd: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    moved: false,
    wasAtStart: false,
    wasAtEnd: false,
  });

  const touchOverswipeRef = useRef<{
    startX: number;
    startY: number;
    wasAtStart: boolean;
    wasAtEnd: boolean;
  } | null>(null);

  const suppressClickRef = useRef(false);
  const scrollRafRef = useRef<number | null>(null);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;

    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const left = el.scrollLeft;
    const atStart = left <= 6;
    const atEnd = maxScroll <= 6 || left >= maxScroll - 6;

    setCanScrollLeft((prev) => (prev !== !atStart ? !atStart : prev));
    setCanScrollRight((prev) => (prev !== !atEnd ? !atEnd : prev));

    const childrenEls = Array.from(el.children) as HTMLElement[];
    setSlideCount((prev) => (prev !== childrenEls.length ? childrenEls.length : prev));

    if (childrenEls.length <= 1) {
      setActiveIndex((prev) => (prev !== 0 ? 0 : prev));
      return;
    }

    if (atEnd) {
      const lastIdx = childrenEls.length - 1;
      setActiveIndex((prev) => (prev !== lastIdx ? lastIdx : prev));
      return;
    }

    if (atStart) {
      setActiveIndex((prev) => (prev !== 0 ? 0 : prev));
      return;
    }

    const firstChildLeft = childrenEls[0]?.offsetLeft ?? 36;
    const targetX = left + firstChildLeft + el.clientWidth * 0.2;
    let closestIdx = 0;
    let minDistance = Number.POSITIVE_INFINITY;

    for (let idx = 0; idx < childrenEls.length; idx++) {
      const dist = Math.abs(childrenEls[idx].offsetLeft - targetX);
      if (dist < minDistance) {
        minDistance = dist;
        closestIdx = idx;
      }
    }

    setActiveIndex((prev) => (prev !== closestIdx ? closestIdx : prev));
  }, []);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      updateScrollState();
    });
  }, [updateScrollState]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  // Reset scroll to first slide when switching tool tab
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollTo({ left: 0, behavior: 'auto' });
    const raf = window.requestAnimationFrame(updateScrollState);
    const timer = window.setTimeout(updateScrollState, 80);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [deckKey, updateScrollState]);

  // Keep state synced on resize & content changes
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;

    updateScrollState();

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            handleScroll();
          })
        : null;

    if (ro) {
      ro.observe(el);
    }

    return () => {
      ro?.disconnect();
    };
  }, [children, updateScrollState, handleScroll]);

  const scrollByStep = (direction: 'left' | 'right') => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(200, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction === 'right' ? step : -step,
      behavior: 'smooth',
    });
  };

  const scrollToSlide = (index: number) => {
    const el = trackRef.current;
    if (!el) return;
    const targetChild = el.children[index] as HTMLElement | undefined;
    if (!targetChild) return;
    const firstChild = el.children[0] as HTMLElement | undefined;
    const padLeft = firstChild ? firstChild.offsetLeft : 36;
    el.scrollTo({
      left: Math.max(0, targetChild.offsetLeft - padLeft),
      behavior: 'smooth',
    });
  };

  const handleLeftArrowClick = () => {
    if (canScrollLeft) {
      scrollByStep('left');
    } else if (onPrevTab) {
      onPrevTab();
    }
  };

  const handleRightArrowClick = () => {
    if (canScrollRight) {
      scrollByStep('right');
      return;
    }

    if (onNextTab) {
      onNextTab();
      return;
    }

    if (isAtFinalTab && onReturnToFirstTab) {
      onReturnToFirstTab();
      return;
    }

    // Fallback: return to slide 1 of current deck
    if (trackRef.current && canScrollLeft) {
      trackRef.current.scrollTo({ left: 0, behavior: 'smooth' });
    }
  };

  // Mouse drag-to-slide handlers (touch relies on native smooth snap + overswipe detection)
  const handleMousePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, label, video, [data-no-drag]')) {
      return;
    }

    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);

    pointerDragRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
      wasAtStart: el.scrollLeft <= 6,
      wasAtEnd: maxScroll <= 6 || el.scrollLeft >= maxScroll - 6,
    };

    setIsDraggingMouse(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handleMousePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !pointerDragRef.current.active) return;
    const el = trackRef.current;
    if (!el) return;

    const deltaX = e.clientX - pointerDragRef.current.startX;
    if (Math.abs(deltaX) > 6) {
      pointerDragRef.current.moved = true;
    }
    el.scrollLeft = pointerDragRef.current.startScrollLeft - deltaX;
  };

  const handleMousePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !pointerDragRef.current.active) return;
    const drag = pointerDragRef.current;
    const deltaX = e.clientX - drag.startX;

    drag.active = false;
    setIsDraggingMouse(false);

    if (drag.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 60);
    }

    // Boundary drag across tabs on desktop
    if (drag.wasAtEnd && deltaX < -58) {
      if (onNextTab) {
        onNextTab();
      } else if (isAtFinalTab && onReturnToFirstTab) {
        onReturnToFirstTab();
      }
    } else if (drag.wasAtStart && deltaX > 58 && onPrevTab) {
      onPrevTab();
    }
  };

  // Mobile touch boundary overswipe handlers
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    touchOverswipeRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      wasAtStart: el.scrollLeft <= 8,
      wasAtEnd: maxScroll <= 8 || el.scrollLeft >= maxScroll - 8,
    };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchOverswipeRef.current;
    touchOverswipeRef.current = null;
    if (!start || e.changedTouches.length === 0) return;

    const endTouch = e.changedTouches[0];
    const deltaX = endTouch.clientX - start.startX;
    const deltaY = endTouch.clientY - start.startY;

    // Require predominantly horizontal swipe
    if (Math.abs(deltaX) < 54 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) {
      return;
    }

    if (start.wasAtEnd && deltaX < -54) {
      if (onNextTab) {
        onNextTab();
      } else if (isAtFinalTab && onReturnToFirstTab) {
        onReturnToFirstTab();
      }
    } else if (start.wasAtStart && deltaX > 54 && onPrevTab) {
      onPrevTab();
    }
  };

  const showLeftArrow = canScrollLeft || Boolean(onPrevTab);
  const showRightArrow =
    canScrollRight || Boolean(onNextTab) || isAtFinalTab || (canScrollLeft && slideCount > 1);
  const isRightEndReturnMode = !canScrollRight && !onNextTab;

  return (
    <div className="relative w-full">
      {/* Subtle dark edge fades to frame sliding cards naturally */}
      {canScrollLeft && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#0B1220] to-transparent z-10"
        />
      )}
      {canScrollRight && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-7 bg-gradient-to-l from-[#0B1220] to-transparent z-10"
        />
      )}

      {/* Centered Left Edge Arrow */}
      {showLeftArrow && (
        <button
          type="button"
          onClick={handleLeftArrowClick}
          title={
            canScrollLeft
              ? 'Cartão anterior'
              : prevTabLabel
                ? `Voltar para ${prevTabLabel}`
                : 'Anterior'
          }
          aria-label={canScrollLeft ? 'Cartão anterior' : 'Secção anterior'}
          className={`absolute left-1 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
            canScrollLeft
              ? 'bg-[#0B1220]/90 hover:bg-[#1E293B] border border-white/25 text-white'
              : 'bg-[#0B1220]/80 hover:bg-[#1E293B] border border-white/15 text-slate-300 hover:text-white'
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      )}

      {/* Centered Right Edge Arrow / End-of-Deck Indicator */}
      {showRightArrow && (
        <button
          type="button"
          onClick={handleRightArrowClick}
          title={
            canScrollRight
              ? 'Próximo cartão'
              : onNextTab
                ? `Avançar para ${nextTabLabel || 'próxima aba'}`
                : 'Voltar ao primeiro botão'
          }
          aria-label={
            canScrollRight
              ? 'Próximo cartão'
              : onNextTab
                ? 'Próxima secção'
                : 'Voltar ao primeiro botão'
          }
          className={`absolute right-1 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer shadow-lg ${
            canScrollRight
              ? 'bg-[#0B1220]/90 hover:bg-[#1E293B] border border-white/25 text-white'
              : isRightEndReturnMode
                ? 'bg-[#F97316] hover:bg-[#EA580C] border border-orange-200/50 text-white shadow-[0_0_14px_rgba(249,115,22,0.5)]'
                : 'bg-[#F97316]/90 hover:bg-[#EA580C] border border-orange-200/40 text-white shadow-[0_0_12px_rgba(249,115,22,0.4)]'
          }`}
        >
          {canScrollRight ? (
            <ChevronRight className="w-4 h-4" />
          ) : isRightEndReturnMode ? (
            <ChevronsLeft className="w-4 h-4" />
          ) : (
            <ArrowRight className="w-3.5 h-3.5" />
          )}
        </button>
      )}

      {/* Horizontal Scroll & Drag Track */}
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
        onPointerDown={handleMousePointerDown}
        onPointerMove={handleMousePointerMove}
        onPointerUp={handleMousePointerEnd}
        onPointerCancel={handleMousePointerEnd}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={`flex items-stretch gap-2.5 px-9 scroll-px-9 overflow-x-auto overflow-y-hidden snap-x snap-mandatory touch-pan-x no-scrollbar ${
          isDraggingMouse ? 'cursor-grabbing select-none' : 'cursor-grab'
        }`}
      >
        {children}
      </div>

      {/* Minimalist Slide Progress Dots (visual cue without helper text) */}
      {slideCount > 1 && (
        <div className="flex items-center justify-center gap-1.5 pt-2">
          {Array.from({ length: slideCount }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-label={`Cartão ${idx + 1} de ${slideCount}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === activeIndex
                  ? 'w-5 bg-[#F97316]'
                  : 'w-1.5 bg-white/25 hover:bg-white/45'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
