export const CREATE_DRAFT_STORAGE_KEY = 'promptface_create_draft_v1';

export type CreateModeValue = 'preset' | 'free' | 'copy';
export type CreateDockKindValue = 'preset' | 'free' | 'copy' | 'video';

export interface CreateDraftData {
  mode: CreateModeValue;
  dockKind: CreateDockKindValue;
  selectedCategoryFilter: string;
  selectedScenarioId: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  aspectRatio: string;
  freePrompt: string;
  hasCustomizedScenarioFields: boolean;
  updatedAt: number;
}

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

export interface ResolveInitialCreateDraftInput {
  savedDraft: Partial<CreateDraftData> | null;
  urlParams: {
    cenario?: string | null;
    modo?: string | null;
    prompt?: string | null;
    formato?: string | null;
  };
  validScenarioIds: string[];
  fallbackScenarioId: string;
  defaultLighting: string;
  defaultStyle: string;
  validAspectRatios: string[];
  defaultAspectRatio?: string;
}

function getSafeStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage) return storage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function sanitizeCreateDraft(
  raw: unknown
): Partial<CreateDraftData> | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const result: Partial<CreateDraftData> = {};

  if (obj.mode === 'preset' || obj.mode === 'free' || obj.mode === 'copy') {
    result.mode = obj.mode;
  }
  if (obj.dockKind === 'preset' || obj.dockKind === 'free' || obj.dockKind === 'copy' || obj.dockKind === 'video') {
    result.dockKind = obj.dockKind;
  }
  if (typeof obj.selectedCategoryFilter === 'string' && obj.selectedCategoryFilter.trim()) {
    result.selectedCategoryFilter = obj.selectedCategoryFilter;
  }
  if (typeof obj.selectedScenarioId === 'string' && obj.selectedScenarioId.trim()) {
    result.selectedScenarioId = obj.selectedScenarioId;
  }
  if (typeof obj.outfit === 'string') result.outfit = obj.outfit;
  if (typeof obj.environment === 'string') result.environment = obj.environment;
  if (typeof obj.pose === 'string') result.pose = obj.pose;
  if (typeof obj.lighting === 'string' && obj.lighting.trim()) {
    result.lighting = obj.lighting;
  }
  if (typeof obj.style === 'string' && obj.style.trim()) {
    result.style = obj.style;
  }
  if (typeof obj.aspectRatio === 'string' && obj.aspectRatio.trim()) {
    result.aspectRatio = obj.aspectRatio;
  }
  if (typeof obj.freePrompt === 'string') result.freePrompt = obj.freePrompt;
  if (typeof obj.hasCustomizedScenarioFields === 'boolean') {
    result.hasCustomizedScenarioFields = obj.hasCustomizedScenarioFields;
  }
  if (typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)) {
    result.updatedAt = obj.updatedAt;
  }

  return Object.keys(result).length > 0 ? result : null;
}

export function readCreateDraft(storage?: StorageLike | null): Partial<CreateDraftData> | null {
  const store = getSafeStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(CREATE_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeCreateDraft(parsed);
  } catch {
    return null;
  }
}

export function writeCreateDraft(
  draft: CreateDraftData,
  storage?: StorageLike | null
): boolean {
  const store = getSafeStorage(storage);
  if (!store) return false;
  try {
    store.setItem(CREATE_DRAFT_STORAGE_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearCreateDraft(storage?: StorageLike | null): void {
  const store = getSafeStorage(storage);
  if (!store) return;
  try {
    store.removeItem(CREATE_DRAFT_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function resolveInitialCreateDraft(
  input: ResolveInitialCreateDraftInput
): CreateDraftData {
  const {
    savedDraft,
    urlParams,
    validScenarioIds,
    fallbackScenarioId,
    defaultLighting,
    defaultStyle,
    validAspectRatios,
    defaultAspectRatio = '3:4',
  } = input;

  const urlPrompt = sanitizeString(urlParams.prompt);
  const urlScenario = sanitizeString(urlParams.cenario);
  const urlModeParam = sanitizeString(urlParams.modo);
  const urlFormat = sanitizeString(urlParams.formato);

  const hasExplicitFreeUrl = urlModeParam === 'livre' || (Boolean(urlPrompt) && !urlScenario);
  const hasExplicitCopyUrl = urlModeParam === 'copiar';
  const hasExplicitScenarioUrl = Boolean(urlScenario);

  let mode: CreateModeValue;
  if (hasExplicitCopyUrl) {
    mode = 'copy';
  } else if (hasExplicitFreeUrl) {
    mode = 'free';
  } else if (hasExplicitScenarioUrl) {
    mode = 'preset';
  } else {
    mode = savedDraft?.mode ?? 'preset';
  }

  let dockKind: CreateDockKindValue;
  if (hasExplicitCopyUrl) {
    dockKind = 'copy';
  } else if (hasExplicitFreeUrl) {
    dockKind = 'free';
  } else if (hasExplicitScenarioUrl) {
    dockKind = 'preset';
  } else if (savedDraft?.dockKind) {
    dockKind = savedDraft.dockKind;
  } else {
    dockKind = mode;
  }

  const candidateScenario = urlScenario || savedDraft?.selectedScenarioId || fallbackScenarioId;
  const isScenarioValid =
    validScenarioIds.length === 0 || validScenarioIds.includes(candidateScenario);
  const selectedScenarioId = isScenarioValid ? candidateScenario : fallbackScenarioId;

  const scenarioMatchesSaved =
    Boolean(savedDraft?.selectedScenarioId) &&
    savedDraft?.selectedScenarioId === selectedScenarioId;

  const hasCustomizedScenarioFields =
    !hasExplicitScenarioUrl &&
    scenarioMatchesSaved &&
    Boolean(savedDraft?.hasCustomizedScenarioFields);

  const rawAspectRatio = urlFormat || savedDraft?.aspectRatio || defaultAspectRatio;
  const aspectRatio = validAspectRatios.includes(rawAspectRatio)
    ? rawAspectRatio
    : defaultAspectRatio;

  return {
    mode,
    dockKind,
    selectedCategoryFilter: savedDraft?.selectedCategoryFilter || 'all',
    selectedScenarioId,
    outfit: hasCustomizedScenarioFields ? sanitizeString(savedDraft?.outfit) : '',
    environment: hasCustomizedScenarioFields ? sanitizeString(savedDraft?.environment) : '',
    pose: hasCustomizedScenarioFields ? sanitizeString(savedDraft?.pose) : '',
    lighting: hasCustomizedScenarioFields
      ? sanitizeString(savedDraft?.lighting, defaultLighting)
      : defaultLighting,
    style: hasCustomizedScenarioFields
      ? sanitizeString(savedDraft?.style, defaultStyle)
      : defaultStyle,
    aspectRatio,
    freePrompt: urlPrompt || sanitizeString(savedDraft?.freePrompt),
    hasCustomizedScenarioFields,
    updatedAt: savedDraft?.updatedAt ?? 0,
  };
}
