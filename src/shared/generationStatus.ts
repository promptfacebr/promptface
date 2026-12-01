import type { VisualProfileData } from './rules';

export type HistoryStatusKind = 'processing' | 'completed' | 'failed';

export interface HistoryStatusMeta {
  kind: HistoryStatusKind;
  label: 'Processando' | 'Concluído' | 'Falhou';
  description: string;
}

export function resolveHistoryGenerationStatus(status?: string | null): HistoryStatusMeta {
  const normalized = (status ?? '').trim().toLowerCase();
  if (
    normalized === 'pending' ||
    normalized === 'processing' ||
    normalized === 'queued' ||
    normalized === 'running'
  ) {
    return {
      kind: 'processing',
      label: 'Processando',
      description: 'Esta foto está em processamento nos servidores de IA.',
    };
  }
  if (normalized === 'failed' || normalized === 'error' || normalized === 'canceled') {
    return {
      kind: 'failed',
      label: 'Falhou',
      description: 'A geração encontrou um erro e nenhum crédito final foi mantido.',
    };
  }
  return {
    kind: 'completed',
    label: 'Concluído',
    description: 'Foto finalizada e salva com segurança no seu histórico.',
  };
}

export interface GenerationProgressSnapshot {
  stepNumber: number;
  totalSteps: number;
  percent: number;
  label: string;
}

export function computeGenerationProgress(
  stepIndex: number,
  messages: readonly string[]
): GenerationProgressSnapshot {
  const totalSteps = Math.max(1, messages.length);
  const clampedIndex = Math.max(0, Math.min(totalSteps - 1, stepIndex));
  const stepNumber = clampedIndex + 1;
  // Keeps progress clearly moving forward between 24% and 94% until the result arrives
  const percent = Math.min(
    94,
    Math.round(24 + ((stepNumber - 1) / Math.max(1, totalSteps - 1)) * 70)
  );
  return {
    stepNumber,
    totalSteps,
    percent,
    label: messages[clampedIndex] ?? 'Processando imagem...',
  };
}

export type VisualProfileSyncStatus = 'loading' | 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const COMPARED_PROFILE_KEYS: (keyof VisualProfileData)[] = [
  'eyeColor',
  'hairColorStyle',
  'hairType',
  'beardMustache',
  'skinTone',
  'facialFeatures',
  'heightBodyType',
  'otherCharacteristics',
  'preferredModel',
];

export function hasVisualProfileChanges(
  current: VisualProfileData,
  baseline: VisualProfileData | null
): boolean {
  if (!baseline) return false;
  return COMPARED_PROFILE_KEYS.some(
    (key) => String(current[key] ?? '') !== String(baseline[key] ?? '')
  );
}
