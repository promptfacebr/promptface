import { buildGenerationPrompt, type VisualProfileData } from './rules';

export interface CopySceneFields {
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
}

export type CopySceneElementKey = keyof CopySceneFields;

export type CopySceneIncludeFlags = Record<CopySceneElementKey, boolean>;

export const MAX_COPY_PHOTO_BYTES = 6 * 1024 * 1024;
const ALLOWED_COPY_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export interface CopyMoodPreset {
  id: string;
  label: string;
  lighting: string;
  environmentSuffix: string;
}

export const COPY_MOOD_PRESETS: readonly CopyMoodPreset[] = [
  {
    id: 'dia',
    label: 'Dia',
    lighting: 'luz natural do dia, sol suave e céu claro',
    environmentSuffix: '',
  },
  {
    id: 'por-do-sol',
    label: 'Pôr do sol',
    lighting: 'luz dourada de pôr do sol, céu alaranjado e sombras longas',
    environmentSuffix: '',
  },
  {
    id: 'hora-azul',
    label: 'Hora azul',
    lighting: 'crepúsculo azul-profundo logo após o pôr do sol, equilíbrio suave de luzes',
    environmentSuffix: '',
  },
  {
    id: 'noite',
    label: 'Noite',
    lighting: 'iluminação noturna com luzes quentes da cidade ao fundo',
    environmentSuffix: '',
  },
  {
    id: 'chuva',
    label: 'Chuva',
    lighting: 'luz difusa de dia nublado e chuvoso',
    environmentSuffix: ', sob chuva leve com piso molhado refletindo as luzes',
  },
];

export interface CopyCameraPreset {
  id: string;
  label: string;
  style: string;
}

export const COPY_CAMERA_PRESETS: readonly CopyCameraPreset[] = [
  {
    id: 'editorial-35mm',
    label: 'Editorial 35mm',
    style: 'fotografia editorial com lente 35mm, nitidez natural e cores equilibradas',
  },
  {
    id: 'estudio',
    label: 'Estúdio',
    style: 'retrato editorial de estúdio, contraste limpo e definição nítida',
  },
  {
    id: 'cinema',
    label: 'Cinema',
    style: 'fotografia cinematográfica anamórfica, bokeh suave e color grading fílmico',
  },
  {
    id: 'analogico',
    label: 'Analógico',
    style: 'filme fotográfico 35mm analógico, grão fino e tons orgânicos',
  },
  {
    id: 'espontaneo',
    label: 'Espontâneo',
    style: 'foto espontânea natural sem aspecto posado ou artificial',
  },
];

export interface CopyFramingPreset {
  id: string;
  label: string;
  directive: string;
}

export const COPY_FRAMING_PRESETS: readonly CopyFramingPreset[] = [
  {
    id: 'closeup',
    label: 'Close-up',
    directive: 'Enquadramento close-up do peito para cima com destaque no rosto',
  },
  {
    id: 'meio-corpo',
    label: 'Meio corpo',
    directive: 'Enquadramento plano médio da cintura para cima',
  },
  {
    id: 'corpo-inteiro',
    label: 'Corpo inteiro',
    directive: 'Enquadramento de corpo inteiro mostrando postura completa no ambiente',
  },
  {
    id: 'plano-aberto',
    label: 'Ângulo aberto',
    directive: 'Enquadramento aberto valorizando a paisagem e o espaço ao redor',
  },
];

export interface CopyQuickModifier {
  id: string;
  label: string;
  snippet: string;
}

export const COPY_QUICK_MODIFIERS: readonly CopyQuickModifier[] = [
  {
    id: 'olhar-camera',
    label: 'Olhar para a câmera',
    snippet: 'olhar direto para a câmera',
  },
  {
    id: 'sorriso-natural',
    label: 'Sorriso discreto',
    snippet: 'expressão serena com sorriso discreto e natural',
  },
  {
    id: 'fundo-bokeh',
    label: 'Fundo mais desfocado',
    snippet: 'fundo com desfoque suave (bokeh) destacando o sujeito',
  },
  {
    id: 'sem-oculos',
    label: 'Sem óculos',
    snippet: 'sem óculos ou acessórios cobrindo os olhos',
  },
  {
    id: 'cores-quentes',
    label: 'Cores mais quentes',
    snippet: 'tonalidade de cor quente e acolhedora',
  },
  {
    id: 'pele-natural',
    label: 'Pele ultra natural',
    snippet: 'textura natural da pele sem suavização artificial',
  },
];

export type CopyPreGoal = 'auto' | 'full' | 'scene_only' | 'custom';

export const DEFAULT_COPY_INCLUDE_FLAGS: CopySceneIncludeFlags = {
  environment: true,
  lighting: true,
  style: true,
  outfit: true,
  pose: true,
};

export function createCopyIncludeFlagsForChoice(withPersonStyle: boolean | null): CopySceneIncludeFlags {
  if (withPersonStyle === false) {
    return {
      environment: true,
      lighting: true,
      style: true,
      outfit: false,
      pose: false,
    };
  }
  return { ...DEFAULT_COPY_INCLUDE_FLAGS };
}

export function resolveFlagsForPreGoal(
  goal: CopyPreGoal,
  currentFlags: CopySceneIncludeFlags
): CopySceneIncludeFlags {
  if (goal === 'scene_only') {
    return {
      environment: true,
      lighting: true,
      style: true,
      outfit: false,
      pose: false,
    };
  }
  if (goal === 'full' || goal === 'auto') {
    return { ...DEFAULT_COPY_INCLUDE_FLAGS };
  }
  return { ...currentFlags };
}

export function inferPreGoalFromFlags(flags: CopySceneIncludeFlags): CopyPreGoal {
  if (
    flags.environment &&
    flags.lighting &&
    flags.style &&
    !flags.outfit &&
    !flags.pose
  ) {
    return 'scene_only';
  }
  if (
    flags.environment &&
    flags.lighting &&
    flags.style &&
    flags.outfit &&
    flags.pose
  ) {
    return 'full';
  }
  return 'custom';
}

export function resolvePostDescribeCopyState(params: {
  preGoal: CopyPreGoal;
  preIncludeFlags: CopySceneIncludeFlags;
  hasPerson: boolean;
  baseFields: CopySceneFields;
  personOutfit: string;
  personPose: string;
  personStyle: string;
}): {
  withPersonStyle: boolean | null;
  includeFlags: CopySceneIncludeFlags;
  fields: CopySceneFields;
} {
  if (params.preGoal === 'scene_only') {
    return {
      withPersonStyle: false,
      includeFlags: createCopyIncludeFlagsForChoice(false),
      fields: { ...params.baseFields },
    };
  }

  if (params.preGoal === 'full') {
    return {
      withPersonStyle: true,
      includeFlags: { ...DEFAULT_COPY_INCLUDE_FLAGS },
      fields: params.hasPerson
        ? {
            ...params.baseFields,
            outfit: params.personOutfit || params.baseFields.outfit,
            pose: params.personPose || params.baseFields.pose,
            style: params.personStyle || params.baseFields.style,
          }
        : { ...params.baseFields },
    };
  }

  if (params.preGoal === 'custom') {
    const keepPerson = params.preIncludeFlags.outfit || params.preIncludeFlags.pose;
    return {
      withPersonStyle: keepPerson,
      includeFlags: { ...params.preIncludeFlags },
      fields:
        params.hasPerson && keepPerson
          ? {
              ...params.baseFields,
              outfit: params.personOutfit || params.baseFields.outfit,
              pose: params.personPose || params.baseFields.pose,
              style: params.personStyle || params.baseFields.style,
            }
          : { ...params.baseFields },
    };
  }

  return {
    withPersonStyle: null,
    includeFlags: { ...DEFAULT_COPY_INCLUDE_FLAGS },
    fields: { ...params.baseFields },
  };
}

export function validateCopyPhotoFile(file: { type: string; size: number }):
  | { ok: true }
  | { ok: false; error: string } {
  if (!file.type || !file.type.startsWith('image/') || file.type === 'image/svg+xml') {
    return {
      ok: false,
      error: 'Formato não suportado. Envie uma imagem JPG, PNG ou WebP.',
    };
  }
  if (!ALLOWED_COPY_MIME_TYPES.has(file.type) && !file.type.startsWith('image/')) {
    return {
      ok: false,
      error: 'Formato não suportado. Envie uma imagem JPG, PNG ou WebP.',
    };
  }
  if (file.size <= 0) {
    return {
      ok: false,
      error: 'O arquivo de imagem parece estar vazio. Tente enviar outra foto.',
    };
  }
  if (file.size > MAX_COPY_PHOTO_BYTES) {
    return {
      ok: false,
      error: 'A imagem passou do limite de 6 MB. Escolha ou comprima uma foto menor.',
    };
  }
  return { ok: true };
}

export function applyCopyMoodAndCameraToFields(
  baseFields: CopySceneFields,
  currentFields: CopySceneFields,
  options: {
    moodId: string | null;
    cameraId: string | null;
    applyMood?: boolean;
    applyCamera?: boolean;
  }
): CopySceneFields {
  const next: CopySceneFields = { ...currentFields };

  if (options.applyMood !== false) {
    const mood = options.moodId ? COPY_MOOD_PRESETS.find((m) => m.id === options.moodId) : undefined;
    if (mood) {
      next.lighting = mood.lighting;
      next.environment = mood.environmentSuffix
        ? `${baseFields.environment}${mood.environmentSuffix}`
        : baseFields.environment;
    } else {
      next.lighting = baseFields.lighting;
      next.environment = baseFields.environment;
    }
  }

  if (options.applyCamera !== false) {
    const camera = options.cameraId
      ? COPY_CAMERA_PRESETS.find((c) => c.id === options.cameraId)
      : undefined;
    next.style = camera ? camera.style : baseFields.style;
  }

  return next;
}

export function composeCopySceneFieldsForPrompt(params: {
  baseDescription: string;
  fields: CopySceneFields;
  includeFlags: CopySceneIncludeFlags;
  framingId: string | null;
  modifierIds: string[];
  extraNote: string;
  aspectRatio?: string;
  visualProfile?: VisualProfileData | null;
  useNegativePrompt?: boolean;
}): {
  effectiveBaseDescription: string;
  effectiveFields: CopySceneFields;
  prompt: string;
} {
  const effectiveFields: CopySceneFields = {
    outfit: params.includeFlags.outfit ? params.fields.outfit : '',
    environment: params.includeFlags.environment ? params.fields.environment : '',
    pose: params.includeFlags.pose ? params.fields.pose : '',
    lighting: params.includeFlags.lighting ? params.fields.lighting : '',
    style: params.includeFlags.style ? params.fields.style : '',
  };

  const extraSegments: string[] = [];
  const trimmedBase = params.baseDescription.trim();
  if (trimmedBase) {
    extraSegments.push(trimmedBase);
  }

  if (params.framingId) {
    const framing = COPY_FRAMING_PRESETS.find((f) => f.id === params.framingId);
    if (framing) {
      extraSegments.push(framing.directive);
    }
  }

  const activeModifierSnippets = params.modifierIds
    .map((id) => COPY_QUICK_MODIFIERS.find((m) => m.id === id)?.snippet)
    .filter((snippet): snippet is string => Boolean(snippet));

  if (activeModifierSnippets.length > 0) {
    extraSegments.push(`Ajustes solicitados: ${activeModifierSnippets.join(', ')}`);
  }

  const trimmedNote = params.extraNote.trim();
  if (trimmedNote) {
    extraSegments.push(`Detalhe adicional: ${trimmedNote}`);
  }

  const effectiveBaseDescription = extraSegments.join('. ');

  const prompt = buildGenerationPrompt({
    mode: 'free',
    baseDescription: effectiveBaseDescription,
    outfit: effectiveFields.outfit,
    environment: effectiveFields.environment,
    pose: effectiveFields.pose,
    lighting: effectiveFields.lighting,
    style: effectiveFields.style,
    aspectRatio: params.aspectRatio,
    visualProfile: params.visualProfile,
    useNegativePrompt: params.useNegativePrompt,
  });

  return {
    effectiveBaseDescription,
    effectiveFields,
    prompt,
  };
}

export function filterUserScenarios<
  T extends { title: string; environment?: string; lighting?: string; style?: string }
>(items: T[], query: string): T[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(normalized) ||
      (item.environment && item.environment.toLowerCase().includes(normalized)) ||
      (item.lighting && item.lighting.toLowerCase().includes(normalized)) ||
      (item.style && item.style.toLowerCase().includes(normalized))
  );
}
