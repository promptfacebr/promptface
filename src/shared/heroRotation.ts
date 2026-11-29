import { useEffect, useRef, useState } from 'react';
import type { HERO_SHOWCASE_IMAGES } from './catalog';

export type HeroShowcaseImage = (typeof HERO_SHOWCASE_IMAGES)[number];

/**
 * Escolhe a próxima foto da vitrine: uma foto do pool que NÃO está entre as
 * visíveis no momento. Retorna null quando o pool não tem foto fora da
 * vitrine (nada para trocar). É a garantia de "nunca repetir as 4".
 */
export function pickNextHeroImage(
  pool: readonly HeroShowcaseImage[],
  visible: readonly HeroShowcaseImage[],
  random: () => number = Math.random
): HeroShowcaseImage | null {
  const visibleIds = new Set(visible.map((item) => item.id));
  const candidates = pool.filter((item) => !visibleIds.has(item.id));
  if (candidates.length === 0) return null;
  return candidates[Math.floor(random() * candidates.length)];
}

/**
 * Vitrine de UM card: mostra uma foto por vez e, a cada `intervalMs`, troca
 * por outra foto do pool — sempre diferente da atual (nunca repete a mesma
 * duas vezes seguidas). Pausa com a aba oculta e não gira com
 * `prefers-reduced-motion`. Usado só na Leadpage (a Home mantém 4 fotos).
 */
export function useRotatingHeroImage(
  pool: readonly HeroShowcaseImage[],
  intervalMs = 4000
): HeroShowcaseImage {
  const [current, setCurrent] = useState<HeroShowcaseImage>(() => pool[0]);

  useEffect(() => {
    if (pool.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setCurrent((prev) => pickNextHeroImage(pool, [prev]) ?? prev);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [pool, intervalMs]);

  return current;
}

/**
 * Vitrine rotativa: mostra `count` fotos do pool e, a cada `intervalMs`,
 * troca UMA posição (em rodízio) por uma foto fora da vitrine — as 4
 * visíveis são sempre diferentes. Pausa com a aba oculta e não gira com
 * `prefers-reduced-motion`.
 */
export function useRotatingHeroImages(
  pool: readonly HeroShowcaseImage[],
  count = 4,
  intervalMs = 4000
): readonly HeroShowcaseImage[] {
  const [visible, setVisible] = useState<readonly HeroShowcaseImage[]>(() =>
    pool.slice(0, count)
  );
  const slotRef = useRef(0);

  useEffect(() => {
    if (pool.length <= count) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setVisible((prev) => {
        const next = pickNextHeroImage(pool, prev);
        if (!next) return prev;
        const copy = [...prev];
        copy[slotRef.current % count] = next;
        slotRef.current += 1;
        return copy;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [pool, count, intervalMs]);

  return visible;
}
