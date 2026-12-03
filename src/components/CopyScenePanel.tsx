import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  Camera,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy as CopyIcon,
  Eye,
  ImagePlus,
  Loader2,
  Maximize2,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { UserScenarioItem, UserSceneDescription } from '../lib/db';
import { CUSTOMIZATION_OPTIONS } from '../shared/catalog';
import { CREDIT_COSTS } from '../shared/rules';
import {
  COPY_CAMERA_PRESETS,
  COPY_FRAMING_PRESETS,
  COPY_MOOD_PRESETS,
  COPY_QUICK_MODIFIERS,
  filterUserScenarios,
  validateCopyPhotoFile,
  type CopySceneElementKey,
  type CopySceneFields,
  type CopySceneIncludeFlags,
} from '../shared/copySceneOptions';
import { ButtonSpinner } from './ButtonSpinner';

export type { CopySceneFields, CopySceneIncludeFlags, CopySceneElementKey };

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
  myScenarios: UserScenarioItem[];
  myScenariosLoading: boolean;
  onLoadScenario: (item: UserScenarioItem) => void;
  onDeleteScenario: (id: string) => void;
}

const INCLUDE_OPTIONS: Array<{ key: CopySceneElementKey; label: string }> = [
  { key: 'environment', label: 'Cenário' },
  { key: 'lighting', label: 'Iluminação' },
  { key: 'style', label: 'Estilo' },
  { key: 'outfit', label: 'Roupa' },
  { key: 'pose', label: 'Pose' },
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

const ASPECT_RATIO_LABELS: Record<string, string> = {
  '3:4': '3:4 Retrato',
  '1:1': '1:1 Quadrado',
  '16:9': '16:9 Paisagem',
  '9:16': '9:16 Stories',
};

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
    userCredits,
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
    onGenerateHere,
    onSaveScenario,
    saving,
    savedNotice,
    myScenarios,
    myScenariosLoading,
    onLoadScenario,
    onDeleteScenario,
  } = props;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [localUploadError, setLocalUploadError] = useState<string | null>(null);
  const [showMyScenarios, setShowMyScenarios] = useState(true);
  const [scenariosQuery, setScenariosQuery] = useState('');
  const [previewZoomOpen, setPreviewZoomOpen] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);

  const hasEnoughCredits = userCredits >= CREDIT_COSTS.describe_scene;
  const showPersonQuestion = description !== null && description.hasPerson && withPersonStyle === null;
  const hasActiveWorkspace = photo !== null || description !== null;
  const currentStep = description !== null ? 3 : photo !== null ? 2 : 1;

  const filteredScenarios = useMemo(
    () => filterUserScenarios(myScenarios, scenariosQuery),
    [myScenarios, scenariosQuery]
  );

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    const validation = validateCopyPhotoFile(file);
    if (!validation.ok) {
      setLocalUploadError(validation.error);
      return;
    }
    setLocalUploadError(null);
    onPhotoSelect(file);
  };

  // Suporte global a Ctrl+V / Cmd+V dentro da aba Copiar foto para colar
  // prints ou fotos direto da área de transferência.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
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
  }, [onPhotoSelect]);

  const handlePasteFromClipboardClick = async () => {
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
      aria-label="Copiar foto"
      className="space-y-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-white/10 dark:bg-[#13121A]"
    >
      {/* Cabeçalho limpo + linha de progresso */}
      <div className="flex flex-col gap-3 border-b border-slate-200/80 pb-4 dark:border-white/10 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="font-display flex items-center gap-2 text-lg sm:text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              <CopyIcon className="h-5 w-5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              Copiar foto
            </h1>
            <span className="text-xs text-slate-400 dark:text-white/25" aria-hidden="true">·</span>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Rosto original nunca entra no prompt
            </p>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA]">
            Envie ou cole (Ctrl+V) uma referência — a IA extrai cenário, luz e estilo para gerar com o seu rosto.
          </p>
        </div>

        <ol className="flex items-center gap-2 text-xs tabular-nums shrink-0" aria-label="Etapas do modo Copiar foto">
          <li className={currentStep >= 1 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
            1. Foto
          </li>
          <li aria-hidden="true" className="text-slate-400 dark:text-white/25">/</li>
          <li className={currentStep >= 2 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
            2. Analisar (1 cr)
          </li>
          <li aria-hidden="true" className="text-slate-400 dark:text-white/25">/</li>
          <li className={currentStep >= 3 ? 'font-semibold text-violet-700 dark:text-[#C4B5FD]' : 'text-slate-500 dark:text-[#71717A]'}>
            3. Editar e gerar
          </li>
        </ol>
      </div>

      {/* Estado 1: Área de envio / colagem */}
      {!hasActiveWorkspace ? (
        <div className="space-y-4">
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
            className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-4 py-9 sm:py-11 text-center transition-colors ${
              dragOver
                ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
                : 'border-slate-300 bg-slate-50/75 hover:border-violet-500 dark:border-white/15 dark:bg-white/[0.025] dark:hover:border-[#8B5CF6]/60'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-500/25 bg-violet-500/10 text-violet-700 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <ImagePlus className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="space-y-1 max-w-lg">
              <p className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                Envie uma foto ou pressione Ctrl+V para colar
              </p>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Aceita print do Pinterest/Instagram, foto da câmera ou imagem da galeria — JPG, PNG ou WebP até 6 MB.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/20 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] whitespace-nowrap"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                Escolher foto do aparelho
              </button>
              <button
                type="button"
                onClick={() => void handlePasteFromClipboardClick()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:border-violet-500 hover:bg-violet-50 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-[#242234] dark:hover:text-white whitespace-nowrap"
              >
                <ClipboardPaste className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                Colar imagem (Ctrl+V)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-t border-slate-200/80 pt-3 sm:grid-cols-3 dark:border-white/10">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Escolha o que copiar</p>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Separe cenário, luz, estilo, roupa e pose antes de gerar.
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Direção de câmera e clima</p>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Troque horário, lente e enquadramento sem gastar novos créditos.
              </p>
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">Salve seus favoritos</p>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Guarde cenários prontos em Meus cenários para reutilizar depois.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* Estado 2: Estúdio lado a lado (Referência + Controles de edição) */
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Coluna esquerda: Prévia da referência + formato e realismo */}
          <div className="space-y-4 lg:col-span-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-white/12">
              {photo !== null ? (
                <div className="relative aspect-[4/5] max-h-[380px] w-full overflow-hidden bg-slate-950">
                  <img
                    src={photo.previewUrl}
                    alt="Foto de referência para copiar o cenário"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent pt-12 pb-3 px-3"
                  >
                    <p className="text-[11px] font-medium text-white/90">
                      Referência de cena · Seu rosto substitui o original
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
                  <p className="text-xs font-semibold text-white">Cenário salvo sem miniatura</p>
                  <p className="text-[11px] text-[#A1A1AA]">
                    Todos os campos de texto deste cenário estão prontos para editar e gerar.
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-[#0E0D14]">
                {photo?.file && (
                  <button
                    type="button"
                    onClick={onDescribe}
                    disabled={describing || !hasEnoughCredits}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-3 py-2 text-xs font-semibold text-white shadow-md shadow-[#7C3AED]/20 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
                  >
                    {describing ? (
                      <>
                        <ButtonSpinner size="xs" />
                        Analisando...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {description === null ? 'Descrever foto · 1 cr' : 'Reanalisar · 1 cr'}
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={describing}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-violet-500 hover:text-violet-950 disabled:opacity-50 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white whitespace-nowrap"
                >
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Nova foto
                </button>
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

            {!hasEnoughCredits && photo?.file && (
              <p className="rounded-xl border border-amber-500/40 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                Você precisa de 1 crédito para descrever esta foto.{' '}
                <Link to="/planos" className="font-semibold underline">
                  Ver planos
                </Link>
              </p>
            )}

            {/* Formato de saída & Realismo máximo */}
            {onAspectRatioChange && (
              <div className="space-y-3 border-t border-slate-200 pt-3.5 dark:border-white/10">
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-slate-800 dark:text-[#E4E4E7]">
                    Proporção da nova foto
                  </span>
                  <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Proporção da foto">
                    {CUSTOMIZATION_OPTIONS.aspectRatios.map((opt) => {
                      const active = aspectRatio === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onAspectRatioChange(opt.id)}
                          className={`rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors whitespace-nowrap ${
                            active
                              ? 'border-violet-600 bg-violet-600 text-white dark:border-[#8B5CF6] dark:bg-[#7C3AED]'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
                          }`}
                        >
                          {ASPECT_RATIO_LABELS[opt.id] ?? opt.label}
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

          {/* Coluna direita: Editor estruturado de cenário e variações */}
          <div className="space-y-5 lg:col-span-8">
            {description === null ? (
              <div className="space-y-4 border-t border-slate-200 pt-4 lg:border-t-0 lg:pt-0 dark:border-white/10">
                <div className="space-y-1">
                  <h2 className="text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                    Pronto para extrair o cenário desta imagem
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA]">
                    A leitura custa apenas 1 crédito e separa automaticamente o ambiente, iluminação, lente, roupa e pose.
                    Em seguida você escolhe exatamente o que manter ou modificar.
                  </p>
                </div>

                <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-slate-700 dark:text-[#D4D4D8]">
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Preserva sua identidade visual no lugar do modelo
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Permite mudar horário, clima, câmera e plano
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Libera ajuste fino de roupa e pose ou só o fundo
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Pode salvar em Meus cenários para uso ilimitado
                  </li>
                </ul>

                <div>
                  <button
                    type="button"
                    onClick={onDescribe}
                    disabled={describing || !hasEnoughCredits || photo?.file === null}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {describing ? (
                      <>
                        <ButtonSpinner size="xs" />
                        Extraindo detalhes da cena...
                      </>
                    ) : (
                      <>
                        <Wand2 className="h-4 w-4" aria-hidden="true" />
                        Descrever foto agora · 1 crédito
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
                      <Sparkles className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      Encontramos uma pessoa na foto
                    </p>
                    <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">
                      Deseja copiar a roupa e a pose dela também, ou prefere aplicar apenas o cenário e a iluminação?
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

                {/* Seletor granular: O que copiar da foto */}
                {onIncludeFlagToggle && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                        <SlidersHorizontal className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                        O que copiar desta foto
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                        Ligue ou desligue cada camada no prompt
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
                      Direção de cena e variações (sem custo extra)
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
                            : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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
                                : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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
                              : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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

                {/* Campos editáveis da cena (todos multilinha para leitura completa) */}
                <div className="space-y-3 border-t border-slate-200/80 pt-4 dark:border-white/10">
                  <div>
                    <label
                      htmlFor="copy-scene-title"
                      className="mb-1 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                    >
                      Título do cenário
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
                                    : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/12 dark:bg-[#0B0B10] dark:text-[#D4D4D8]'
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

                {/* Prévia do prompt pronto + CTAs principais */}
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
                      onClick={onGenerateHere}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] whitespace-nowrap"
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Gerar com meu rosto
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={onCopyPrompt}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:border-violet-500 hover:text-violet-950 dark:border-white/15 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white whitespace-nowrap"
                    >
                      {copiedPrompt ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Copiar prompt
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={onSaveScenario}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-violet-600/45 bg-violet-50 px-3.5 py-2.5 text-xs font-semibold text-violet-950 hover:bg-violet-100 disabled:opacity-50 dark:border-[#8B5CF6]/55 dark:bg-[#7C3AED]/20 dark:text-white dark:hover:bg-[#7C3AED]/30 whitespace-nowrap"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Salvando...
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                          Salvar em Meus cenários
                        </>
                      )}
                    </button>
                  </div>

                  {savedNotice && (
                    <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      Cenário salvo nos seus cenários — você pode reutilizar sem mandar a foto de novo.
                    </p>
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

      {/* Biblioteca de cenários salvos */}
      <div className="border-t border-slate-200 pt-4 dark:border-white/10">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <button
            type="button"
            onClick={() => setShowMyScenarios((prev) => !prev)}
            aria-expanded={showMyScenarios}
            className="inline-flex items-center gap-1.5 self-start rounded-lg text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#C4B5FD] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showMyScenarios ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
            <span>Meus cenários salvos</span>
            <span className="font-mono-num text-slate-500 dark:text-[#A1A1AA]">
              ({myScenarios.length})
            </span>
          </button>

          {showMyScenarios && myScenarios.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#71717A]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={scenariosQuery}
                onChange={(e) => setScenariosQuery(e.target.value)}
                placeholder="Buscar cenário salvo..."
                aria-label="Buscar nos meus cenários salvos"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-950 placeholder:text-slate-400 focus:border-violet-600 focus:outline-none dark:border-white/12 dark:bg-[#0B0B10] dark:text-white dark:placeholder:text-[#71717A]"
              />
              {scenariosQuery && (
                <button
                  type="button"
                  onClick={() => setScenariosQuery('')}
                  aria-label="Limpar busca de cenários"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {showMyScenarios && (
          <div className="mt-3">
            {myScenariosLoading ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                <ButtonSpinner size="xs" className="text-violet-700 dark:text-[#A855F7]" />
                Carregando seus cenários...
              </p>
            ) : myScenarios.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                Nenhum cenário salvo ainda. Descreva uma foto acima e clique em &ldquo;Salvar em Meus cenários&rdquo; para reutilizar quando quiser.
              </p>
            ) : filteredScenarios.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                Nenhum cenário encontrado para &ldquo;{scenariosQuery.trim()}&rdquo;.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredScenarios.map((item) => {
                  const summaryMeta = [item.environment, item.lighting].filter(Boolean).join(' · ');
                  return (
                    <li
                      key={item.id}
                      className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition-colors hover:border-violet-500/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-[#8B5CF6]/60"
                    >
                      <button
                        type="button"
                        onClick={() => onLoadScenario(item)}
                        className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                      >
                        <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                          {item.coverUrl !== null ? (
                            <img
                              src={item.coverUrl}
                              alt={`Prévia do cenário ${item.title}`}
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
                            className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent pt-10 pb-2 px-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                          >
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white">
                              Carregar no editor
                              <ArrowRight className="h-3 w-3" />
                            </span>
                          </div>
                        </div>

                        <div className="space-y-0.5 px-3 py-2.5">
                          <span className="block truncate text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                            {item.title}
                          </span>
                          {summaryMeta && (
                            <span className="block truncate text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                              {summaryMeta}
                            </span>
                          )}
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteScenario(item.id)}
                        aria-label={`Excluir cenário ${item.title}`}
                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-red-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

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
