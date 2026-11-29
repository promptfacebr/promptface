import { useEffect, useState } from 'react';
import {
  getNextTypewriterStep,
  getVisibleTypewriterSlice,
  type TypewriterState,
} from '../shared/typewriter';

export interface TypewriterTextProps {
  phrases: readonly string[];
  className?: string;
  textClassName?: string;
  cursorClassName?: string;
  typeSpeedMs?: number;
  deleteSpeedMs?: number;
  holdMs?: number;
  betweenMs?: number;
  loop?: boolean;
  startFilled?: boolean;
}

/**
 * Efeito de digitação estratégico com cursor suave.
 * Respeita `prefers-reduced-motion` exibindo o texto completo estaticamente.
 */
export function TypewriterText({
  phrases,
  className = '',
  textClassName = '',
  cursorClassName = 'bg-current',
  typeSpeedMs = 44,
  deleteSpeedMs = 24,
  holdMs = 2300,
  betweenMs = 220,
  loop = true,
  startFilled = false,
}: TypewriterTextProps) {
  const [reducedMotion, setReducedMotion] = useState(false);
  const [state, setState] = useState<TypewriterState>(() =>
    startFilled
      ? { phraseIndex: 0, charCount: phrases[0]?.length ?? 0, phase: 'pausing' }
      : { phraseIndex: 0, charCount: 0, phase: 'typing' }
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (reducedMotion || phrases.length === 0) return;

    const step = getNextTypewriterStep(phrases, state, {
      typeSpeedMs,
      deleteSpeedMs,
      holdMs,
      betweenMs,
      loop,
    });
    if (!step) return;

    const timer = window.setTimeout(() => {
      setState(step.nextState);
    }, step.delayMs || typeSpeedMs);

    return () => window.clearTimeout(timer);
  }, [
    betweenMs,
    deleteSpeedMs,
    holdMs,
    loop,
    phrases,
    reducedMotion,
    state,
    typeSpeedMs,
  ]);

  const text = reducedMotion
    ? (phrases[0] ?? '')
    : getVisibleTypewriterSlice(phrases, state);

  return (
    <span className={`inline-flex items-baseline ${className}`}>
      <span className={textClassName}>{text || '\u200B'}</span>
      {!reducedMotion && (
        <span
          aria-hidden="true"
          className={`inline-block w-[2px] h-[0.88em] ml-0.5 translate-y-[0.06em] rounded-full animate-pulse shrink-0 ${cursorClassName}`}
        />
      )}
    </span>
  );
}
