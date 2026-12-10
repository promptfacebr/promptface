import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  BookmarkPlus,
  Bot,
  Camera,
  Check,
  ClipboardPaste,
  Copy as CopyIcon,
  Eye,
  Heart,
  ImagePlus,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import type { UserScenarioItem, UserSceneDescription } from '../lib/db';
import {
  COPY_CAMERA_PRESETS,
  COPY_FRAMING_PRESETS,
  COPY_MOOD_PRESETS,
  COPY_QUICK_MODIFIERS,
  filterUserScenarios,
  validateCopyPhotoFile,
  type CopyPreGoal,
  type CopySceneElementKey,
  type CopySceneFields,
  type CopySceneIncludeFlags,
} from '../shared/copySceneOptions';
import { ButtonSpinner } from './ButtonSpinner';

export type { CopyPreGoal, CopySceneFields, CopySceneIncludeFlags, CopySceneElementKey };

export interface CopyScenePanelProps {
  userCredits: number;
  hasFaces?: boolean;
  onOpenFaceUpload?: () => void;
  photo: { file: File | null; previewUrl: string } | null;
  onPhotoSelect: (file: File) => void;
  onPhotoClear: () => void;
  description: UserSceneDescription | null;
  describing: boolean;
  onDescribe: () => void;
  describeError: string | null;
  title: string;
  onTitleChange: (value: string) => void;
  fields: CopySceneFields;
  onFieldsChange: (fields: CopySceneFields) => void;
  withPersonStyle: boolean | null;
  onChoosePersonStyle: (value: boolean | null) => void;
  preGoal?: CopyPreGoal;
  onPreGoalChange?: (goal: CopyPreGoal) => void;
  includeFlags?: CopySceneIncludeFlags;
  onIncludeFlagToggle?: (key: CopySceneElementKey) => void;
  variation: string | null;
  onVariationChange: (id: string | null) => void;
  cameraPreset?: string | null;
  onCameraPresetChange?: (id: string | null) => void;
  framingPreset?: string | null;
  onFramingPresetChange?: (id: string | null) => void;
  quickModifiers?: string[];
  onQuickModifierToggle?: (id: string) => void;
  extraNote?: string;
  onExtraNoteChange?: (value: string) => void;
  aspectRatio?: string;
  onAspectRatioChange?: (value: string) => void;
  useNegativePrompt?: boolean;
  onNegativePromptChange?: (value: boolean) => void;
  hasEditsToRestore?: boolean;
  onRestoreOriginal?: () => void;
  promptPreview: string;
  copiedPrompt: boolean;
  onCopyPrompt: () => void;
  onGenerateHere: () => void;
  onSaveScenario: () => void;
  saving: boolean;
  savedNotice: boolean;
  activeTab?: 'editor' | 'saved';
  onTabChange?: (tab: 'editor' | 'saved') => void;
  myScenarios: UserScenarioItem[];
  myScenariosLoading: boolean;
  onLoadScenario: (item: UserScenarioItem) => void;
  onDeleteScenario: (id: string) => void;
  // Prompt Library pivot props (optional for backward compat)
  canUsePhotoToPrompt?: boolean;
  photoPromptQuotaLabel?: string;
  onOpenChatbotEdit?: () => void;
  isFavorited?: boolean;
  onToggleFavorite?: () => void;
}

const INCLUDE_OPTIONS: Array<{
  key: CopySceneElementKey;
  label: string;
  example: string;
}> = [
  {
    key: 'environment',
    label: 'Cenário',
    example: 'Local, arquitetura, objetos e fundo completo da cena.',
  },
  {
    key: 'lighting',
    label: 'Iluminação',
    example: 'Direção da luz, sombras, horário do dia e temperatura de cor.',
  },
  {
    key: 'style',
    label: 'Estilo',
    example: 'Tipo de lente, profundidade de campo, nitidez e estética fotográfica.',
  },
  {
    key: 'outfit',
    label: 'Roupa',
    example: 'Peças, tecidos, caimento e paleta da vestimenta (sem copiar o rosto).',
  },
  {
    key: 'pose',
    label: 'Pose',
    example: 'Postura, ângulo do corpo e direção do olhar.',
  },
];

const FIELD_CONFIG: Array<{
  key: CopySceneElementKey;
  label: string;
  placeholder: string;
}> = [
  { key: 'environment', label: 'Ambiente e fundo', placeholder: 'Descreva o local e os elementos do cenário' },
  { key: 'outfit', label: 'Roupa e estilo de vestir', placeholder: 'Peças, tecidos e cores da vestimenta' },
  { key: 'pose', label: 'Pose e expressão', placeholder: 'Postura, ângulo do corpo e expressão' },
  { key: 'lighting', label: 'Iluminação e clima', placeholder: 'Direção, cor e intensidade da luz' },
  { key: 'style', label: 'Estilo fotográfico e lente', placeholder: 'Estética da câmera, nitidez e textura' },
];

const ASPECT_RATIO_OPTIONS: Array<{ id: string; shortLabel: string; frameClass: string }> = [
  { id: '3:4', shortLabel: 'Retrato', frameClass: 'w-3 h-4' },
  { id: '1:1', shortLabel: 'Quadrado', frameClass: 'w-3.5 h-3.5' },
  { id: '16:9', shortLabel: 'Paisagem', frameClass: 'w-4.5 h-2.5' },
  { id: '9:16', shortLabel: 'Stories', frameClass: 'w-2.5 h-4' },
];

const PRE_GOAL_CARDS: Array<{ id: CopyPreGoal; title: string; subtitle: string }> = [
  {
    id: 'auto',
    title: 'Automático',
    subtitle: 'Extrai tudo e pergunta sobre roupa e pose se detectar pessoa',
  },
  {
    id: 'full',
    title: 'Cenário + estilo',
    subtitle: 'Extrai ambiente, luz, lente, roupa e postura prontos para usar',
  },
  {
    id: 'scene_only',
    title: 'Só cenário e luz',
    subtitle: 'Preserva ambiente, iluminação e câmera sem copiar roupa ou pose',
  },
];

const inputClassName =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-950 placeholder:text-slate-400 focus:border-violet-700 focus:outline-none dark:border-white/15 dark:bg-[#0B0B10] dark:text-white dark:placeholder:text-[#71717A] dark:focus:border-[#8B5CF6]';

const DEFAULT_INCLUDE: CopySceneIncludeFlags = {
  environment: true,
  lighting: true,
  style: true,
  outfit: true,
  pose: true,
};

export function CopyScenePanel(props: CopyScenePanelProps) {
  const {
    photo,
    onPhotoSelect,
    onPhotoClear,
    description,
    describing,
    onDescribe,
    describeError,
    title,
    onTitleChange,
    fields,
    onFieldsChange,
    withPersonStyle,
    onChoosePersonStyle,
    preGoal = 'auto',
    onPreGoalChange,
    includeFlags = DEFAULT_INCLUDE,
    onIncludeFlagToggle,
    variation,
    onVariationChange,
    cameraPreset = null,
    onCameraPresetChange,
    framingPreset = null,
    onFramingPresetChange,
    quickModifiers = [],
    onQuickModifierToggle,
    extraNote = '',
    onExtraNoteChange,
    aspectRatio = '3:4',
    onAspectRatioChange,
    useNegativePrompt = true,
    onNegativePromptChange,
    hasEditsToRestore = false,
    onRestoreOriginal,
    promptPreview,
    copiedPrompt,
    onCopyPrompt,
    onSaveScenario,
    saving,
    savedNotice,
    activeTab: controlledTab,
    onTabChange,
    myScenarios,
    myScenariosLoading,
    onLoadScenario,
    onDeleteScenario,
    canUsePhotoToPrompt = true,
    photoPromptQuotaLabel = 'Ajustes ilimitados depois',
    onOpenChatbotEdit,
    isFavorited = false,
    onToggleFavorite,
  } = props;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [localUploadError, setLocalUploadError] = useState<string | null>(null);
  const [internalTab, setInternalTab] = useState<'editor' | 'saved'>('editor');
  const [scenariosQuery, setScenariosQuery] = useState('');
  const [previewZoomOpen, setPreviewZoomOpen] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [inspectedLayerKey, setInspectedLayerKey] = useState<CopySceneElementKey>('environment');

  const activeViewTab = controlledTab ?? internalTab;
  const switchViewTab = (next: 'editor' | 'saved') => {
    if (onTabChange) {
      onTabChange(next);
    } else {
      setInternalTab(next);
    }
  };

  const showPersonQuestion = description !== null && description.hasPerson && withPersonStyle === null;
  const hasActiveWorkspace = photo !== null || description !== null;
  const currentStep = description !== null ? 3 : photo !== null ? 2 : 1;

  const filteredScenarios = useMemo(
    () => filterUserScenarios(myScenarios, scenariosQuery),
    [myScenarios, scenariosQuery]
  );

  const inspectedLayer = useMemo(
    () => INCLUDE_OPTIONS.find((opt) => opt.key === inspectedLayerKey) ?? INCLUDE_OPTIONS[0],
    [inspectedLayerKey]
  );

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    const validation = validateCopyPhotoFile(file);
    if (!validation.ok) {
      setLocalUploadError(validation.error);
      return;
    }
    setLocalUploadError(null);
    switchViewTab('editor');
    onPhotoSelect(file);
  };

  // Suporte global a Ctrl+V / Cmd+V dentro da aba Criar prompt para colar
  // prints ou fotos direto da área de transferência. Travado quando o plano
  // (de teste) não inclui o recurso — senão o Ctrl+V furava a trava.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (!canUsePhotoToPrompt) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;

      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            handleFile(pastedFile);
            return;
          }
        }
      }
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onPhotoSelect, canUsePhotoToPrompt]);

  const handlePasteFromClipboardClick = async () => {
    if (!canUsePhotoToPrompt) return;
    setLocalUploadError(null);
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
        setLocalUploadError('Use Ctrl+V (ou Cmd+V no Mac) para colar uma imagem direto aqui.');
        return;
      }
      const clipboardItems = await navigator.clipboard.read();
      for (const item of clipboardItems) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          const ext = imageType.split('/')[1] || 'png';
          const file = new File([blob], `referencia-colada.${ext}`, { type: imageType });
          handleFile(file);
          return;
        }
      }
      setLocalUploadError('Nenhuma imagem encontrada na sua área de transferência.');
    } catch {
      setLocalUploadError('Permissão bloqueada pelo navegador — pressione Ctrl+V (ou Cmd+V) aqui.');
    }
  };

  const activeError = localUploadError ?? describeError;

  return (
    <section
      aria-label="Criar prompt a partir de foto"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-white/10 dark:bg-[#13121A]"
    >
      {/* Cabeçalho limpo + alternador separado de Meus prompts salvos */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-4 dark:border-white/10">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-display flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                <CopyIcon className="h-5 w-5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                Criar prompt
              </h1>
              <span className="text-xs text-slate-400 dark:text-white/25" aria-hidden="true">·</span>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Rosto original nunca entra no prompt
              </p>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA]">
              Envie ou cole (Ctrl+V) uma referência — a IA descreve só o cenário, a roupa, a luz e o estilo para você copiar o prompt pronto.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-end">
            {activeViewTab === 'editor' && (
              <ol className="flex items-center gap-2 text-xs tabular-nums shrink-0" aria-label="Etapas do modo Criar prompt">
                <li className={currentStep >= 1 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
                  1. Foto
                </li>
                <li aria-hidden="true" className="text-slate-400 dark:text-white/25">/</li>
                <li className={currentStep >= 2 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
                  2. Analisar
                </li>
                <li aria-hidden="true" className="text-slate-400 dark:text-white/25">/</li>
                <li className={currentStep >= 3 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
                  3. Editar e copiar
                </li>
              </ol>
            )}

            <div
              role="tablist"
              aria-label="Alternar entre extração e prompts salvos"
              className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.04]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeViewTab === 'editor'}
                onClick={() => switchViewTab('editor')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeViewTab === 'editor'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Extrair de foto</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeViewTab === 'saved'}
                onClick={() => switchViewTab('saved')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeViewTab === 'saved'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Meus prompts</span>
                <span className="font-mono-num opacity-80">({myScenarios.length})</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {activeViewTab === 'saved' ? (
        /* Aba separada e dedicada para Meus prompts salvos */
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Meus prompts salvos
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Reutilize, edite ou copie cenas que você já extraiu sempre que quiser.
              </p>
            </div>

            {myScenarios.length > 0 && (
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#71717A]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={scenariosQuery}
                  onChange={(e) => setScenariosQuery(e.target.value)}
                  placeholder="Buscar por título, ambiente ou luz..."
                  aria-label="Buscar nos meus prompts salvos"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-8 pr-7 text-xs text-slate-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white dark:placeholder:text-[#71717A]"
                />
                {scenariosQuery && (
                  <button
                    type="button"
                    onClick={() => setScenariosQuery('')}
                    aria-label="Limpar busca de prompts"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>

          {myScenariosLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/75 py-12 text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-[#A1A1AA]">
              <ButtonSpinner size="xs" className="text-violet-700 dark:text-[#A855F7]" />
              Carregando seus prompts salvos...
            </div>
          ) : myScenarios.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center dark:border-white/12 dark:bg-white/[0.02]">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
                <BookmarkPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="max-w-md space-y-1">
                <p className="text-sm font-semibold text-slate-950 dark:text-white">
                  Você ainda não salvou nenhum prompt
                </p>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Envie uma foto na aba Extrair de foto, ajuste os campos do jeito que quiser e salve aqui para reutilizar sempre.
                </p>
              </div>
              <button
                type="button"
                onClick={() => switchViewTab('editor')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#7C3AED]/20 hover:brightness-110 transition-all"
              >
                <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                Extrair meu primeiro prompt
              </button>
            </div>
          ) : filteredScenarios.length === 0 ? (
            <p className="rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-8 text-center text-xs text-slate-600 dark:border-white/10 dark:bg-white/[0.02] dark:text-[#A1A1AA]">
              Nenhum prompt encontrado para &ldquo;{scenariosQuery.trim()}&rdquo;.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredScenarios.map((item) => {
                const summaryMeta = [item.environment, item.lighting].filter(Boolean).join(' · ');
                return (
                  <li
                    key={item.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 transition-colors hover:border-violet-500/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-[#8B5CF6]/60"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onLoadScenario(item);
                        switchViewTab('editor');
                      }}
                      className="flex flex-1 flex-col text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-900">
                        {item.coverUrl !== null ? (
                          <img
                            src={item.coverUrl}
                            alt={`Prévia do prompt ${item.title}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div
                            aria-hidden="true"
                            className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#8B5CF6]/25 to-[#EC4899]/25"
                          >
                            <Camera className="h-6 w-6 text-white/70" />
                          </div>
                        )}
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pt-10 pb-2.5 px-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                        >
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-white">
                            Abrir no editor
                            <ArrowRight className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1 px-3.5 py-3">
                        <span className="block truncate text-sm font-semibold text-slate-950 dark:text-white">
                          {item.title}
                        </span>
                        {summaryMeta && (
                          <span className="block line-clamp-2 text-xs text-slate-600 dark:text-[#A1A1AA]">
                            {summaryMeta}
                          </span>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteScenario(item.id)}
                      aria-label={`Excluir prompt ${item.title}`}
                      className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : !hasActiveWorkspace ? (
        /* Estado 1: Área interativa de envio/colagem + prévia interativa das camadas */
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-stretch">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`lg:col-span-7 flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed px-5 py-10 text-center transition-colors ${
              dragOver
                ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                : 'border-slate-300 bg-slate-50/75 hover:border-violet-500 dark:border-white/15 dark:bg-white/[0.025] dark:hover:border-[#8B5CF6]/60'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="space-y-1 max-w-md">
              <p className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                Envie uma foto ou pressione Ctrl+V para colar
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                Aceita print do Pinterest ou Instagram, foto da câmera ou imagem da galeria — JPG, PNG ou WebP até 6 MB.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!canUsePhotoToPrompt}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/20 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:brightness-100"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Escolher foto do aparelho
              </button>
              <button
                type="button"
                onClick={() => void handlePasteFromClipboardClick()}
                disabled={!canUsePhotoToPrompt}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:border-violet-500 hover:bg-violet-50 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-[#242234] dark:hover:text-white whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45"
              >
                <ClipboardPaste className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                Colar imagem (Ctrl+V)
              </button>
            </div>

            {!canUsePhotoToPrompt && (
              <p className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-50/90 px-3 py-2 text-xs text-amber-950 dark:border-amber-400/25 dark:bg-amber-950/30 dark:text-amber-200">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Recurso incluído nos planos PRO (10/mês) e PREMIUM (ilimitado).</span>
                <Link to="/planos" className="font-semibold underline hover:opacity-85">
                  Ver planos
                </Link>
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/75 p-4 sm:p-5 dark:border-white/10 dark:bg-[#0E0D14]">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Layers className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  Como a referência é separada
                </span>
                <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                  Toque para explorar
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Camadas extraídas da referência">
                {INCLUDE_OPTIONS.map((layer) => {
                  const selected = inspectedLayerKey === layer.key;
                  return (
                    <button
                      key={layer.key}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setInspectedLayerKey(layer.key)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                          : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#161520] dark:text-[#D4D4D8] dark:hover:text-white'
                      }`}
                    >
                      {layer.label}
                    </button>
                  );
                })}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-[#09090D]">
                <p className="text-xs font-semibold text-slate-950 dark:text-white">
                  {inspectedLayer.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                  {inspectedLayer.example}
                </p>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-white/10">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-[#A1A1AA]">
                  Cota mensal do seu plano
                </span>
                <span className="font-semibold text-violet-700 dark:text-[#C4B5FD]">
                  {photoPromptQuotaLabel}
                </span>
              </div>
              {myScenarios.length > 0 && (
                <button
                  type="button"
                  onClick={() => switchViewTab('saved')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:border-violet-500 hover:text-violet-950 dark:border-white/12 dark:bg-[#161520] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-white"
                >
                  <span>Abrir {myScenarios.length} {myScenarios.length === 1 ? 'prompt salvo' : 'prompts salvos'}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Estado 2 & 3: Estúdio lado a lado equilibrado */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Coluna esquerda: Prévia da referência + ações secundárias limpas */}
          <div className="space-y-4 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-white/12">
              {photo !== null ? (
                <div className="relative aspect-[4/5] max-h-[430px] w-full overflow-hidden bg-slate-950">
                  <img
                    src={photo.previewUrl}
                    alt="Foto de referência para extrair o prompt"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent pt-12 pb-3 px-3"
                  >
                    <p className="text-[11px] font-medium text-white/90">
                      Referência de cena · O rosto original nunca entra no prompt
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewZoomOpen(true)}
                    aria-label="Ampliar foto de referência"
                    className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-black/60 text-white backdrop-blur-sm hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#7C3AED]/20 via-[#191824] to-[#EC4899]/15 p-5 text-center">
                  <Camera className="h-7 w-7 text-[#C4B5FD]" aria-hidden="true" />
                  <p className="text-xs font-semibold text-white">Prompt salvo sem miniatura</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Todos os campos de texto deste prompt estão prontos para ajustar e copiar.
                  </p>
                </div>
              )}

              {/* Barra de utilitários limpa */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#0E0D14]">
                {description !== null && photo?.file && (
                  <button
                    type="button"
                    onClick={onDescribe}
                    disabled={describing || !canUsePhotoToPrompt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-violet-600/40 bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-950 hover:bg-violet-100 disabled:opacity-50 dark:border-[#8B5CF6]/50 dark:bg-[#7C3AED]/15 dark:text-white dark:hover:bg-[#7C3AED]/30 whitespace-nowrap"
                  >
                    {describing ? (
                      <>
                        <ButtonSpinner size="xs" />
                        Analisando...
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        Reanalisar
                      </>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={describing || !canUsePhotoToPrompt}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-500 hover:text-violet-950 disabled:opacity-50 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Nova foto
                </button>

                {description === null && (
                  <button
                    type="button"
                    onClick={() => void handlePasteFromClipboardClick()}
                    disabled={describing || !canUsePhotoToPrompt}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-500 hover:text-violet-950 disabled:opacity-50 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white whitespace-nowrap"
                  >
                    <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                    Colar
                  </button>
                )}

                <button
                  type="button"
                  onClick={onPhotoClear}
                  disabled={describing}
                  aria-label="Remover foto atual e voltar"
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:border-red-400 hover:text-red-700 disabled:opacity-50 dark:border-white/15 dark:bg-[#191824] dark:text-[#A1A1AA] dark:hover:border-red-500/50 dark:hover:text-red-300 whitespace-nowrap"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Limpar
                </button>
              </div>
            </div>

            {description !== null && onAspectRatioChange && (
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-white/10 dark:bg-[#0E0D14]">
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-[#E4E4E7]">
                    Proporção indicada no prompt
                  </span>
                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Proporção da foto">
                    {ASPECT_RATIO_OPTIONS.map((opt) => {
                      const active = aspectRatio === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onAspectRatioChange(opt.id)}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`shrink-0 rounded-[3px] border ${opt.frameClass} ${
                              active ? 'border-white/85 bg-white/15' : 'border-current opacity-65'
                            }`}
                          />
                          <span>{opt.id} {opt.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {onNegativePromptChange && (
                  <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-white/10">
                    <div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        Realismo máximo
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                        Evita pele plástica e distorções no prompt
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={useNegativePrompt}
                      aria-label="Realismo máximo"
                      onClick={() => onNegativePromptChange(!useNegativePrompt)}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                        useNegativePrompt ? 'bg-[#7C3AED]' : 'bg-slate-300 dark:bg-white/20'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                          useNegativePrompt ? 'left-[22px]' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Coluna direita: Pré-configurador interativo OU Editor completo */}
          <div className="space-y-5 lg:col-span-7">
            {description === null ? (
              <div className="flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-slate-50/75 p-4 sm:p-5 dark:border-white/10 dark:bg-[#0E0D14]">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-950 dark:text-white">
                    Configure como deseja extrair este prompt
                  </h2>
                  <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                    Defina o foco da leitura antes de analisar. Depois da extração você pode editar qualquer campo ou abrir o chatbot de IA.
                  </p>
                </div>

                {/* Seleção interativa do objetivo */}
                {onPreGoalChange && (
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                      Estilo da extração
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3" role="group" aria-label="Estilo da extração">
                      {PRE_GOAL_CARDS.map((goalCard) => {
                        const active = preGoal === goalCard.id;
                        return (
                          <button
                            key={goalCard.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onPreGoalChange(goalCard.id)}
                            className={`flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors ${
                              active
                                ? 'border-violet-600 bg-violet-50 text-slate-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-violet-400 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:border-white/25 dark:hover:text-white'
                            }`}
                          >
                            <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold">
                              <span>{goalCard.title}</span>
                              {active && (
                                <Check className="h-3.5 w-3.5 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
                              )}
                            </span>
                            <span className="text-[11px] leading-snug text-slate-600 dark:text-[#A1A1AA]">
                              {goalCard.subtitle}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Camadas interativas antes mesmo de analisar */}
                {onIncludeFlagToggle && (
                  <div className="space-y-2 border-t border-slate-200/80 pt-4 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                        Camadas incluídas no prompt
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                        Clique para ativar ou ignorar
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Camadas incluídas no prompt">
                      {INCLUDE_OPTIONS.map((opt) => {
                        const checked = includeFlags[opt.key];
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => onIncludeFlagToggle(opt.key)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              checked
                                ? 'border-violet-600 bg-violet-600/12 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/25 dark:text-white'
                                : 'border-slate-300 bg-white text-slate-500 hover:text-slate-800 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#71717A] dark:hover:text-[#D4D4D8]'
                            }`}
                          >
                            {checked ? (
                              <Check className="h-3 w-3 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
                            ) : (
                              <X className="h-3 w-3 opacity-60" aria-hidden="true" />
                            )}
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Proporção + Realismo já configuráveis aqui */}
                {onAspectRatioChange && (
                  <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
                    <div className="space-y-2">
                      <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                        Proporção indicada no prompt
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" role="group" aria-label="Proporção da foto">
                        {ASPECT_RATIO_OPTIONS.map((opt) => {
                          const active = aspectRatio === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={active}
                              onClick={() => onAspectRatioChange(opt.id)}
                              className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                                active
                                  ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                className={`shrink-0 rounded-[3px] border ${opt.frameClass} ${
                                  active ? 'border-white/85 bg-white/15' : 'border-current opacity-65'
                                }`}
                              />
                              <span>{opt.id}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {onNegativePromptChange && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div>
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            Realismo máximo
                          </p>
                          <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                            Evita pele plástica, marca d&apos;água e distorções no prompt
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={useNegativePrompt}
                          aria-label="Realismo máximo"
                          onClick={() => onNegativePromptChange(!useNegativePrompt)}
                          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                            useNegativePrompt ? 'bg-[#7C3AED]' : 'bg-slate-300 dark:bg-white/20'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                              useNegativePrompt ? 'left-[22px]' : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {!canUsePhotoToPrompt && photo?.file && (
                  <p className="rounded-xl border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    Criar prompt a partir de foto faz parte dos planos PRO (10/mês) e PREMIUM (ilimitado).{' '}
                    <Link to="/planos" className="font-semibold underline">
                      Conhecer planos
                    </Link>
                  </p>
                )}

                {/* Rodapé único de ação (sem exibição de 1 cr / crédito) */}
                <div className="flex flex-col gap-3 border-t border-slate-200/80 pt-4 sm:flex-row sm:items-center sm:justify-between dark:border-white/10">
                  <div className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                    <span className="font-semibold text-slate-900 dark:text-white">Extração com IA:</span>{' '}
                    {photoPromptQuotaLabel}
                  </div>

                  <button
                    type="button"
                    onClick={onDescribe}
                    disabled={describing || !canUsePhotoToPrompt || photo?.file === null}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    {describing ? (
                      <>
                        <ButtonSpinner size="xs" />
                        Analisando referência...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4" aria-hidden="true" />
                        Descrever foto
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Pergunta inicial quando a IA detecta uma pessoa */}
                {showPersonQuestion && (
                  <div
                    role="group"
                    aria-label="Copiar o estilo e a roupa da pessoa da foto?"
                    className="space-y-2.5 rounded-2xl border border-violet-500/45 bg-violet-50/80 p-3.5 dark:border-[#8B5CF6]/55 dark:bg-[#7C3AED]/12"
                  >
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                      <UserCheck className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      Encontramos uma pessoa na foto
                    </p>
                    <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">
                      Deseja copiar a roupa e a pose dela também, ou prefere extrair apenas o cenário e a iluminação?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onChoosePersonStyle(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#7C3AED] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#6D28D9]"
                      >
                        Sim, copiar roupa e pose
                      </button>
                      <button
                        type="button"
                        onClick={() => onChoosePersonStyle(false)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:border-slate-400 dark:border-white/15 dark:bg-[#191824] dark:text-white"
                      >
                        Não, só o cenário e luz
                      </button>
                    </div>
                  </div>
                )}

                {/* Seletor granular: O que incluir no prompt */}
                {onIncludeFlagToggle && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                        O que incluir neste prompt
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                        Ligue ou desligue cada camada no texto final
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Elementos incluídos no prompt">
                      {INCLUDE_OPTIONS.map((opt) => {
                        const checked = includeFlags[opt.key];
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => onIncludeFlagToggle(opt.key)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              checked
                                ? 'border-violet-600 bg-violet-600/12 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/25 dark:text-white'
                                : 'border-slate-300 bg-white text-slate-500 hover:text-slate-800 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#71717A] dark:hover:text-[#D4D4D8]'
                            }`}
                          >
                            {checked ? (
                              <Check className="h-3 w-3 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
                            ) : (
                              <X className="h-3 w-3 opacity-60" aria-hidden="true" />
                            )}
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Variações rápidas de Clima, Câmera e Enquadramento */}
                <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Sun className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      Direção de cena e variações
                    </span>
                    {hasEditsToRestore && onRestoreOriginal && (
                      <button
                        type="button"
                        onClick={onRestoreOriginal}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-500/10 dark:text-[#C4B5FD]"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        Restaurar original
                      </button>
                    )}
                  </div>

                  {/* Clima e horário */}
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA]">
                      Clima e horário
                    </span>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Clima e horário">
                      <button
                        type="button"
                        aria-pressed={variation === null}
                        onClick={() => onVariationChange(null)}
                        className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          variation === null
                            ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                        }`}
                      >
                        Original
                      </button>
                      {COPY_MOOD_PRESETS.map((v) => {
                        const selected = variation === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => onVariationChange(selected ? null : v.id)}
                            className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                              selected
                                ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                            }`}
                          >
                            {v.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Estilo fotográfico / lente */}
                  {onCameraPresetChange && (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA]">
                        Estilo de câmera
                      </span>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estilo de câmera">
                        <button
                          type="button"
                          aria-pressed={cameraPreset === null}
                          onClick={() => onCameraPresetChange(null)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            cameraPreset === null
                              ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                          }`}
                        >
                          Original
                        </button>
                        {COPY_CAMERA_PRESETS.map((cam) => {
                          const selected = cameraPreset === cam.id;
                          return (
                            <button
                              key={cam.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onCameraPresetChange(selected ? null : cam.id)}
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                selected
                                  ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                              }`}
                            >
                              {cam.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Enquadramento */}
                  {onFramingPresetChange && (
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA]">
                        Enquadramento
                      </span>
                      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Enquadramento">
                        <button
                          type="button"
                          aria-pressed={framingPreset === null}
                          onClick={() => onFramingPresetChange(null)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                            framingPreset === null
                              ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                          }`}
                        >
                          Original
                        </button>
                        {COPY_FRAMING_PRESETS.map((frame) => {
                          const selected = framingPreset === frame.id;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => onFramingPresetChange(selected ? null : frame.id)}
                              className={`rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                                selected
                                  ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                              }`}
                            >
                              {frame.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Campos editáveis da cena */}
                <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
                  <div>
                    <label
                      htmlFor="copy-scene-title"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                    >
                      Título do prompt
                    </label>
                    <input
                      id="copy-scene-title"
                      type="text"
                      value={title}
                      onChange={(e) => onTitleChange(e.target.value)}
                      placeholder="Ex.: Pôr do sol no mirante"
                      className={inputClassName}
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {FIELD_CONFIG.map(({ key, label, placeholder }) => {
                      const included = includeFlags[key];
                      return (
                        <div key={key} className={!included ? 'opacity-55' : ''}>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label
                              htmlFor={`copy-scene-${key}`}
                              className="text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                            >
                              {label}
                            </label>
                            {!included && onIncludeFlagToggle && (
                              <button
                                type="button"
                                onClick={() => onIncludeFlagToggle(key)}
                                className="text-[11px] font-semibold text-violet-700 underline dark:text-[#C4B5FD]"
                              >
                                Ignorado · ativar
                              </button>
                            )}
                          </div>
                          <textarea
                            id={`copy-scene-${key}`}
                            rows={2}
                            value={fields[key]}
                            placeholder={placeholder}
                            onChange={(e) => onFieldsChange({ ...fields, [key]: e.target.value })}
                            className={`${inputClassName} resize-y`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Toques finais + instrução extra */}
                {(onQuickModifierToggle || onExtraNoteChange) && (
                  <div className="space-y-2.5 border-t border-slate-200/80 pt-4 dark:border-white/10">
                    {onQuickModifierToggle && (
                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                          Toques finais rápidos
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {COPY_QUICK_MODIFIERS.map((mod) => {
                            const active = quickModifiers.includes(mod.id);
                            return (
                              <button
                                key={mod.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onQuickModifierToggle(mod.id)}
                                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                  active
                                    ? 'border-violet-600 bg-violet-600/12 font-semibold text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/25 dark:text-white'
                                    : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8] dark:hover:text-white'
                                }`}
                              >
                                {active && <Check className="h-3 w-3 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />}
                                {mod.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {onExtraNoteChange && (
                      <div>
                        <label
                          htmlFor="copy-scene-extra-note"
                          className="mb-1 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                        >
                          Detalhe adicional (opcional)
                        </label>
                        <input
                          id="copy-scene-extra-note"
                          type="text"
                          value={extraNote}
                          onChange={(e) => onExtraNoteChange(e.target.value)}
                          placeholder="Ex.: segurando uma xícara de café, vento leve no cabelo, relógio prateado"
                          className={inputClassName}
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Prévia do prompt pronto + CTAs principais da biblioteca */}
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/75 p-3.5 dark:border-white/10 dark:bg-[#0E0D14]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Eye className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      Prompt final pronto
                    </span>
                    <button
                      type="button"
                      onClick={() => setPromptExpanded((prev) => !prev)}
                      className="text-[11px] font-semibold text-violet-700 hover:underline dark:text-[#C4B5FD]"
                    >
                      {promptExpanded ? 'Recolher' : 'Ver completo'}
                    </button>
                  </div>
                  <p
                    className={`rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs leading-relaxed text-slate-800 dark:border-white/10 dark:bg-[#09090D] dark:text-[#D4D4D8] ${
                      promptExpanded ? '' : 'line-clamp-3'
                    }`}
                  >
                    {promptPreview}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onCopyPrompt}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] whitespace-nowrap"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          Copiado!
                        </>
                      ) : (
                        <>
                          <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Copiar prompt
                        </>
                      )}
                    </button>

                    {onOpenChatbotEdit && (
                      <button
                        type="button"
                        onClick={onOpenChatbotEdit}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-600/45 bg-violet-50 px-3.5 py-2.5 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#8B5CF6]/55 dark:bg-[#7C3AED]/20 dark:text-white dark:hover:bg-[#7C3AED]/30 whitespace-nowrap"
                      >
                        <Bot className="h-3.5 w-3.5" aria-hidden="true" />
                        Editar com chatbot
                      </button>
                    )}

                    {onToggleFavorite && (
                      <button
                        type="button"
                        onClick={onToggleFavorite}
                        aria-pressed={isFavorited}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          isFavorited
                            ? 'border-pink-500/50 bg-pink-500/10 text-pink-700 dark:text-pink-300'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${isFavorited ? 'fill-current' : ''}`} aria-hidden="true" />
                        {isFavorited ? 'Favoritado' : 'Favoritar'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onSaveScenario}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-violet-500 hover:text-violet-950 disabled:opacity-50 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white whitespace-nowrap"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Salvando...
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Salvar nos meus prompts
                        </>
                      )}
                    </button>
                  </div>

                  {savedNotice && (
                    <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <span>Prompt salvo com sucesso para reutilizar quando quiser.</span>
                      <button
                        type="button"
                        onClick={() => switchViewTab('saved')}
                        className="inline-flex items-center gap-1 font-semibold underline hover:opacity-85"
                      >
                        Ver em Meus prompts
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeError !== null && (
        <p
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-800 dark:text-red-300"
        >
          {activeError}
        </p>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Modal leve de ampliação da foto de referência */}
      {previewZoomOpen && photo !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Visualização ampliada da foto de referência"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewZoomOpen(false)}
        >
          <div
            className="relative max-h-[88vh] max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={photo.previewUrl}
              alt="Foto de referência ampliada"
              referrerPolicy="no-referrer"
              className="max-h-[84vh] w-auto object-contain"
            />
            <button
              type="button"
              onClick={() => setPreviewZoomOpen(false)}
              aria-label="Fechar ampliação"
              className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-black/70 text-white hover:bg-black"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
