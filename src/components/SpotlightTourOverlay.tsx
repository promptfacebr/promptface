import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import {
  buildSpotlightCutout,
  computeSpotlightPopoverPosition,
  type PopoverPlacement,
  type SpotlightRect,
} from '../shared/spotlightTour';

export interface SpotlightTourOverlayProps {
  open: boolean;
  targetSelector: string | null;
  ariaLabel: string;
  testId?: string;
  padding?: number;
  popoverWidth?: number;
  onDismiss: () => void;
  children: ReactNode;
}

function findVisibleTarget(selector: string | null): HTMLElement | null {
  if (!selector || typeof document === 'undefined') return null;
  const parts = selector
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    const candidates = document.querySelectorAll<HTMLElement>(part);
    for (const el of candidates) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        return el;
      }
    }
  }
  return null;
}

export function SpotlightTourOverlay({
  open,
  targetSelector,
  ariaLabel,
  testId,
  padding = 8,
  popoverWidth = 368,
  onDismiss,
  children,
}: SpotlightTourOverlayProps) {
  const popoverRef = useRef<HTMLElement>(null);
  const [cutout, setCutout] = useState<SpotlightRect | null>(null);
  const [placement, setPlacement] = useState<PopoverPlacement | null>(null);

  const measure = useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const target = findVisibleTarget(targetSelector);
    const popRect = popoverRef.current?.getBoundingClientRect();
    const popW = Math.min(popoverWidth, vw - 24);
    const popH = popRect?.height && popRect.height > 40 ? popRect.height : 250;

    if (!target) {
      setCutout(null);
      const isMobile = vw < 640;
      const width = isMobile ? vw - 24 : Math.min(popoverWidth, vw - 32);
      setPlacement({
        top: isMobile
          ? Math.max(12, vh - popH - 12)
          : Math.max(16, Math.round((vh - popH) / 2)),
        left: Math.round((vw - width) / 2),
        width,
        placement: isMobile ? 'mobile-bottom' : 'bottom',
      });
      return;
    }

    const rect = target.getBoundingClientRect();
    const nextCutout = buildSpotlightCutout(
      { top: rect.top, left: rect.left, width: rect.width, height: rect.height },
      vw,
      vh,
      padding
    );
    const nextPlacement = computeSpotlightPopoverPosition({
      cutout: nextCutout,
      viewportWidth: vw,
      viewportHeight: vh,
      popoverWidth: popW,
      popoverHeight: popH,
    });

    setCutout(nextCutout);
    setPlacement(nextPlacement);
  }, [open, padding, popoverWidth, targetSelector]);

  // Rola suavemente até o elemento focado sempre que o passo muda
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const target = findVisibleTarget(targetSelector);
    if (!target) {
      measure();
      return;
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const rect = target.getBoundingClientRect();
    const vh = window.innerHeight;
    const vw = window.innerWidth;
    const headerSafeTop = 88;
    const isFixedElement = (() => {
      let cur: HTMLElement | null = target;
      while (cur && cur !== document.body) {
        const pos = window.getComputedStyle(cur).position;
        if (pos === 'fixed' || pos === 'sticky') return true;
        cur = cur.parentElement;
      }
      return false;
    })();

    if (!isFixedElement) {
      if (vwIsMobile(vw)) {
        const needsMobileScroll = rect.top < headerSafeTop || rect.bottom > vh - 250;
        if (needsMobileScroll) {
          window.scrollTo({
            top: Math.max(0, window.scrollY + rect.top - headerSafeTop),
            behavior: reducedMotion ? 'auto' : 'smooth',
          });
        }
      } else {
        const needsScroll = rect.top < headerSafeTop || rect.bottom > vh - 40;
        if (needsScroll) {
          target.scrollIntoView({
            behavior: reducedMotion ? 'auto' : 'smooth',
            block: 'center',
          });
        }
      }
    }

    measure();
    // Re-mede durante e logo após a rolagem suave
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 340);
    const t3 = window.setTimeout(measure, 600);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open, targetSelector, measure]);

  useLayoutEffect(() => {
    if (!open) return;
    measure();
  }, [open, measure, children]);

  useEffect(() => {
    if (!open || typeof window === 'undefined') return;

    let rafId = 0;
    const scheduleMeasure = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        measure();
      });
    };

    window.addEventListener('scroll', scheduleMeasure, { passive: true, capture: true });
    window.addEventListener('resize', scheduleMeasure, { passive: true });

    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(scheduleMeasure)
        : null;
    const target = findVisibleTarget(targetSelector);
    if (observer && target) observer.observe(target);
    if (observer && popoverRef.current) observer.observe(popoverRef.current);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleMeasure, true);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('keydown', onKeyDown);
      observer?.disconnect();
    };
  }, [open, targetSelector, measure, onDismiss]);

  if (!open || typeof document === 'undefined') return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

  return createPortal(
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-hidden={false}>
      {cutout ? (
        <>
          {/* 4 escudos invisíveis em volta do recorte: clicar fora do foco fecha o guia,
              enquanto o botão destacado continua visível, nítido e clicável. */}
          <div
            onClick={onDismiss}
            className="fixed left-0 top-0 pointer-events-auto"
            style={{ width: '100vw', height: Math.max(0, cutout.top) }}
          />
          <div
            onClick={onDismiss}
            className="fixed left-0 bottom-0 pointer-events-auto"
            style={{
              width: '100vw',
              height: Math.max(0, vh - (cutout.top + cutout.height)),
            }}
          />
          <div
            onClick={onDismiss}
            className="fixed left-0 pointer-events-auto"
            style={{
              top: cutout.top,
              width: Math.max(0, cutout.left),
              height: cutout.height,
            }}
          />
          <div
            onClick={onDismiss}
            className="fixed right-0 pointer-events-auto"
            style={{
              top: cutout.top,
              width: Math.max(0, vw - (cutout.left + cutout.width)),
              height: cutout.height,
            }}
          />

          {/* Recorte iluminado: o restante inteiro da página fica escuro */}
          <div
            data-testid="tour-spotlight-cutout"
            className="fixed pointer-events-none rounded-2xl border-2 border-[#A855F7] transition-[top,left,width,height] duration-200 ease-out"
            style={{
              top: cutout.top,
              left: cutout.left,
              width: cutout.width,
              height: cutout.height,
              boxShadow:
                '0 0 0 9999px rgba(4, 4, 12, 0.80), 0 0 0 4px rgba(168, 85, 247, 0.28), 0 0 28px rgba(168, 85, 247, 0.45)',
            }}
          />
        </>
      ) : (
        <div
          onClick={onDismiss}
          className="fixed inset-0 pointer-events-auto bg-[#04040C]/80 backdrop-blur-[1px]"
        />
      )}

      <motion.aside
        ref={popoverRef}
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        data-testid={testId}
        initial={{ opacity: 0, scale: 0.96, y: 6 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        style={{
          top: placement?.top ?? 84,
          left: placement?.left ?? 16,
          width: placement?.width ?? Math.min(popoverWidth, vw - 32),
        }}
        className="fixed z-[75] pointer-events-auto rounded-2xl border border-violet-600/55 bg-white dark:border-[#8B5CF6]/70 dark:bg-[#17171F] p-4 sm:p-5 shadow-2xl shadow-black/50 space-y-3.5"
      >
        {children}
      </motion.aside>
    </div>,
    document.body
  );
}

function vwIsMobile(width: number): boolean {
  return width < 640;
}
