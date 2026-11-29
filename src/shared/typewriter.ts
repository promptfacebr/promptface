export type TypewriterPhase = 'typing' | 'pausing' | 'deleting';

export interface TypewriterState {
  phraseIndex: number;
  charCount: number;
  phase: TypewriterPhase;
}

export interface TypewriterStepResult {
  nextState: TypewriterState;
  delayMs: number;
}

export interface TypewriterTimingOptions {
  typeSpeedMs?: number;
  deleteSpeedMs?: number;
  holdMs?: number;
  betweenMs?: number;
  loop?: boolean;
}

/**
 * Calcula de forma pura o próximo passo e o atraso (ms) da animação de digitação.
 */
export function getNextTypewriterStep(
  phrases: readonly string[],
  state: TypewriterState,
  options: TypewriterTimingOptions = {}
): TypewriterStepResult | null {
  if (phrases.length === 0) return null;

  const typeSpeedMs = options.typeSpeedMs ?? 45;
  const deleteSpeedMs = options.deleteSpeedMs ?? 24;
  const holdMs = options.holdMs ?? 2200;
  const betweenMs = options.betweenMs ?? 240;
  const loop = options.loop ?? true;

  const safeIndex = ((state.phraseIndex % phrases.length) + phrases.length) % phrases.length;
  const currentPhrase = phrases[safeIndex] ?? '';

  if (state.phase === 'typing') {
    if (state.charCount < currentPhrase.length) {
      const nextCount = state.charCount + 1;
      const completed = nextCount >= currentPhrase.length;
      if (completed && !loop && safeIndex === phrases.length - 1) {
        return {
          nextState: { phraseIndex: safeIndex, charCount: nextCount, phase: 'pausing' },
          delayMs: 0,
        };
      }
      return {
        nextState: {
          phraseIndex: safeIndex,
          charCount: nextCount,
          phase: completed ? 'pausing' : 'typing',
        },
        delayMs: completed ? holdMs : typeSpeedMs,
      };
    }

    if (!loop && safeIndex === phrases.length - 1) return null;

    return {
      nextState: {
        phraseIndex: safeIndex,
        charCount: currentPhrase.length,
        phase: 'deleting',
      },
      delayMs: deleteSpeedMs,
    };
  }

  if (state.phase === 'pausing') {
    if (phrases.length === 1 && loop) {
      return null;
    }
    if (!loop && safeIndex === phrases.length - 1) {
      return null;
    }
    return {
      nextState: {
        phraseIndex: safeIndex,
        charCount: currentPhrase.length,
        phase: 'deleting',
      },
      delayMs: deleteSpeedMs,
    };
  }

  // deleting
  if (state.charCount > 0) {
    const nextCount = state.charCount - 1;
    if (nextCount === 0) {
      const nextIndex = (safeIndex + 1) % phrases.length;
      return {
        nextState: {
          phraseIndex: nextIndex,
          charCount: 0,
          phase: 'typing',
        },
        delayMs: betweenMs,
      };
    }
    return {
      nextState: {
        phraseIndex: safeIndex,
        charCount: nextCount,
        phase: 'deleting',
      },
      delayMs: deleteSpeedMs,
    };
  }

  const nextIndex = (safeIndex + 1) % phrases.length;
  return {
    nextState: {
      phraseIndex: nextIndex,
      charCount: 0,
      phase: 'typing',
    },
    delayMs: betweenMs,
  };
}

export function getVisibleTypewriterSlice(
  phrases: readonly string[],
  state: TypewriterState
): string {
  if (phrases.length === 0) return '';
  const safeIndex = ((state.phraseIndex % phrases.length) + phrases.length) % phrases.length;
  const phrase = phrases[safeIndex] ?? '';
  return phrase.slice(0, Math.max(0, Math.min(state.charCount, phrase.length)));
}
