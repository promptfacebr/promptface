export type ImageRenderMode = 'fallback' | 'loading' | 'ready';

export interface ImageRenderStateInput {
  src: string;
  failed: boolean;
  loaded: boolean;
  showSkeleton: boolean;
}

/**
 * Resolve o estado visual de um componente de imagem:
 * - 'fallback': URL vazia ou erro ao carregar
 * - 'loading': `showSkeleton` ativo enquanto a imagem ainda não terminou de carregar
 * - 'ready': imagem pronta para exibição (ou carregamento sem skeleton)
 */
export function resolveImageRenderMode({
  src,
  failed,
  loaded,
  showSkeleton,
}: ImageRenderStateInput): ImageRenderMode {
  if (failed || !src.trim()) {
    return 'fallback';
  }
  if (showSkeleton && !loaded) {
    return 'loading';
  }
  return 'ready';
}

export function shouldRenderSkeletonOverlay(input: ImageRenderStateInput): boolean {
  return resolveImageRenderMode(input) === 'loading';
}

/**
 * Limita a quantidade de cards skeleton renderizados durante o fetch para manter
 * o ritmo visual limpo em desktop e celular.
 */
export function clampSkeletonCount(count: number, min = 1, max = 12): number {
  if (!Number.isFinite(count)) return min;
  return Math.max(min, Math.min(max, Math.round(count)));
}

export function buildSkeletonSlots(count: number, max = 12): number[] {
  const safeCount = clampSkeletonCount(count, 1, max);
  return Array.from({ length: safeCount }, (_, index) => index);
}
