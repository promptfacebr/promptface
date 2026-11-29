export type TourId = 'welcome' | 'create' | 'myspace';

export interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface PopoverPlacement {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top' | 'right' | 'left' | 'mobile-top' | 'mobile-bottom';
}

export const DESKTOP_TOUR_MIN_WIDTH = 768;

const ACTIVE_TOUR_EVENT = 'promptface:active-tour-change';

declare global {
  interface Window {
    __pfActiveTour?: TourId | null;
  }
}

/**
 * Tours automáticos de boas-vindas só abrem sozinhos em telas >= 768px.
 * No celular, a tela fica livre e o usuário abre o guia quando quiser pelo botão.
 */
export function isDesktopTourViewport(width: number): boolean {
  return Number.isFinite(width) && width >= DESKTOP_TOUR_MIN_WIDTH;
}

/**
 * Rotas que já possuem guia próprio ou onde nenhum tour global deve aparecer.
 */
export function isDedicatedTourOrAuthRoute(pathname: string): boolean {
  if (!pathname) return false;
  return (
    pathname === '/criar' ||
    pathname === '/meu-espaco' ||
    pathname === '/login' ||
    pathname.startsWith('/minha-fila/')
  );
}

/**
 * Garante que apenas 1 auto-ajuda apareça por vez no app.
 */
export function shouldSuppressWelcomeTour(
  pathname: string,
  activeTour: TourId | null
): boolean {
  if (activeTour !== null && activeTour !== 'welcome') return true;
  return isDedicatedTourOrAuthRoute(pathname);
}

export function getActiveTour(): TourId | null {
  if (typeof window === 'undefined') return null;
  return window.__pfActiveTour ?? null;
}

export function setActiveTour(tourId: TourId | null): void {
  if (typeof window === 'undefined') return;
  if (window.__pfActiveTour === tourId) return;
  window.__pfActiveTour = tourId;
  window.dispatchEvent(
    new CustomEvent<TourId | null>(ACTIVE_TOUR_EVENT, { detail: tourId })
  );
}

export function clearActiveTourIf(tourId: TourId): void {
  if (typeof window === 'undefined') return;
  if (window.__pfActiveTour === tourId) {
    setActiveTour(null);
  }
}

export function subscribeActiveTour(listener: (tourId: TourId | null) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (event: Event) => {
    const custom = event as CustomEvent<TourId | null>;
    listener(custom.detail ?? null);
  };
  window.addEventListener(ACTIVE_TOUR_EVENT, handler);
  return () => window.removeEventListener(ACTIVE_TOUR_EVENT, handler);
}

export function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

export function buildSpotlightCutout(
  targetRect: SpotlightRect,
  viewportWidth: number,
  viewportHeight: number,
  padding = 8
): SpotlightRect {
  const safePad = Math.max(0, padding);
  const rawLeft = targetRect.left - safePad;
  const rawTop = targetRect.top - safePad;
  const rawRight = targetRect.left + targetRect.width + safePad;
  const rawBottom = targetRect.top + targetRect.height + safePad;

  const left = clamp(Math.round(rawLeft), 4, Math.max(4, viewportWidth - 16));
  const top = clamp(Math.round(rawTop), 4, Math.max(4, viewportHeight - 16));
  const right = clamp(Math.round(rawRight), left + 12, viewportWidth - 4);
  const bottom = clamp(Math.round(rawBottom), top + 12, viewportHeight - 4);

  return {
    top,
    left,
    width: Math.max(12, right - left),
    height: Math.max(12, bottom - top),
  };
}

/**
 * Calcula a melhor posição para o card do tour ao lado do elemento focado,
 * evitando cobrir o botão/área destacada e mantendo margem da tela.
 */
export function computeSpotlightPopoverPosition(params: {
  cutout: SpotlightRect;
  viewportWidth: number;
  viewportHeight: number;
  popoverWidth: number;
  popoverHeight: number;
  gap?: number;
  margin?: number;
}): PopoverPlacement {
  const {
    cutout,
    viewportWidth,
    viewportHeight,
    popoverWidth,
    popoverHeight,
    gap = 14,
    margin = 16,
  } = params;

  const isMobile = viewportWidth < 640;
  if (isMobile) {
    const mobileMargin = 12;
    const width = Math.max(260, Math.min(popoverWidth, viewportWidth - mobileMargin * 2));
    const targetCenterY = cutout.top + cutout.height / 2;
    const targetInBottomHalf = targetCenterY > viewportHeight * 0.52;

    if (targetInBottomHalf) {
      const top = clamp(
        mobileMargin + 56,
        mobileMargin,
        Math.max(mobileMargin, cutout.top - popoverHeight - gap)
      );
      return {
        top,
        left: Math.round((viewportWidth - width) / 2),
        width,
        placement: 'mobile-top',
      };
    }

    const top = Math.max(mobileMargin, viewportHeight - popoverHeight - mobileMargin);
    return {
      top,
      left: Math.round((viewportWidth - width) / 2),
      width,
      placement: 'mobile-bottom',
    };
  }

  const width = Math.min(popoverWidth, viewportWidth - margin * 2);
  const maxLeft = Math.max(margin, viewportWidth - width - margin);
  const maxTop = Math.max(margin, viewportHeight - popoverHeight - margin);

  const spaceBelow = viewportHeight - (cutout.top + cutout.height + gap) - margin;
  const spaceAbove = cutout.top - gap - margin;
  const spaceRight = viewportWidth - (cutout.left + cutout.width + gap) - margin;
  const spaceLeft = cutout.left - gap - margin;

  const alignedLeft = clamp(
    Math.round(cutout.left + cutout.width / 2 - width / 2),
    margin,
    maxLeft
  );
  const alignedTop = clamp(
    Math.round(cutout.top + cutout.height / 2 - popoverHeight / 2),
    margin,
    maxTop
  );

  if (spaceBelow >= popoverHeight) {
    return {
      top: Math.round(cutout.top + cutout.height + gap),
      left: alignedLeft,
      width,
      placement: 'bottom',
    };
  }

  if (spaceAbove >= popoverHeight) {
    return {
      top: Math.round(cutout.top - popoverHeight - gap),
      left: alignedLeft,
      width,
      placement: 'top',
    };
  }

  if (spaceRight >= width) {
    return {
      top: alignedTop,
      left: Math.round(cutout.left + cutout.width + gap),
      width,
      placement: 'right',
    };
  }

  if (spaceLeft >= width) {
    return {
      top: alignedTop,
      left: Math.round(cutout.left - width - gap),
      width,
      placement: 'left',
    };
  }

  // Fallback para alvos altos: ancora no lado de maior espaço disponível
  if (spaceBelow >= spaceAbove) {
    return {
      top: clamp(Math.round(cutout.top + cutout.height + gap), margin, maxTop),
      left: alignedLeft,
      width,
      placement: 'bottom',
    };
  }

  return {
    top: margin,
    left: alignedLeft,
    width,
    placement: 'top',
  };
}
