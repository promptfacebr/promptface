import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Gift,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  PenLine,
  RotateCcw,
  SlidersHorizontal,
  User,
  Wand2,
  X,
} from 'lucide-react';
import type { CategoryItem, ScenarioItem } from '../shared/catalog';
import { CUSTOMIZATION_OPTIONS } from '../shared/catalog';
import { CREDIT_COSTS } from '../shared/rules';
import {
  PREFERRED_AI_MODELS,
  canUseProModel,
  type PreferredAiModelId,
} from '../shared/aiModels';
import { ButtonSpinner } from './ButtonSpinner';
import type { CopyScenePanelProps } from './CopyScenePanel';
import { ExpandableTextField } from './ExpandableTextField';
import { ImageWithFallback } from './ImageWithFallback';
import { Tooltip } from './Tooltip';
import type { GenerationProgressSnapshot } from '../shared/generationStatus';

export type CreateDockKind = 'preset' | 'free' | 'copy' | 'video';

interface CreateDockProps {
  mode: 'preset' | 'free' | 'copy';
  onModeChange: (nextMode: 'preset' | 'free' | 'copy') => void;
  dockKind: CreateDockKind;
  onDockKindChange: (kind: CreateDockKind) => void;
  /** Estado do painel Copiar foto (só usado quando dockKind é 'copy'). */
  copy: CopyScenePanelProps;
  categories: CategoryItem[];
  selectedCategoryFilter: string;
  onCategoryChange: (categoryId: string) => void;
  scenarios: ScenarioItem[];
  filteredScenarios: ScenarioItem[];
  selectedScenarioId: string;
  selectedScenario: ScenarioItem | undefined;
  onScenarioChange: (scenarioId: string) => void;
  onOpenScenarioPicker: () => void;
  freePrompt: string;
  onFreePromptChange: (value: string) => void;
  enhancedDraft: string | null;
  onEnhancedDraftChange: (value: string | null) => void;
  enhancing: boolean;
  onEnhanceDescription: () => void;
  outfit: string;
  onOutfitChange: (value: string) => void;
  environment: string;
  onEnvironmentChange: (value: string) => void;
  pose: string;
  onPoseChange: (value: string) => void;
  lighting: string;
  onLightingChange: (value: string) => void;
  style: string;
  onStyleChange: (value: string) => void;
  aspectRatio: string;
  onAspectRatioChange: (value: string) => void;
  customizedCount: number;
  hasAnyCustomization: boolean;
  onRestoreDefaults: () => void;
  modelLabel: string;
  preferredModel: PreferredAiModelId;
  onPreferredModelChange: (model: PreferredAiModelId) => void;
  useNegativePrompt: boolean;
  onNegativePromptChange: (value: boolean) => void;
  userCredits: number;
  costCredits: number;
  hasFaces: boolean;
  hasEnoughCredits: boolean;
  generating: boolean;
  generationProgress?: GenerationProgressSnapshot;
  falBlocked: boolean;
  falLimit: number;
  canShareInvite: boolean;
  copiedInviteNotice: boolean;
  onShareScenarioInvite: () => void;
  onOpenFaceUpload?: () => void;
  onGenerate: () => void;
  getMediaUrl: (path: string) => string;
}

const ASPECT_RATIO_UI: Record<string, { shortName: string; frameClass: string }> = {
  '3:4': { shortName: 'Retrato', frameClass: 'w-3.5 h-4.5' },
  '1:1': { shortName: 'Quadrado', frameClass: 'w-4 h-4' },
  '16:9': { shortName: 'Paisagem', frameClass: 'w-5 h-3' },
  '9:16': { shortName: 'Stories', frameClass: 'w-2.5 h-4.5' },
};

/**
 * Barra fixa estilo estúdio de IA para configurar e disparar criações sem sair
 * da biblioteca de resultados. Todos os ajustes detalhados abrem em um painel
 * acoplado logo acima da barra.
 */
export function CreateDock({
  mode,
  onModeChange,
  dockKind,
  onDockKindChange,
  copy,
  categories,
  selectedCategoryFilter,
  onCategoryChange,
  scenarios,
  filteredScenarios,
  selectedScenarioId,
  selectedScenario,
  onScenarioChange,
  onOpenScenarioPicker,
  freePrompt,
  onFreePromptChange,
  enhancedDraft,
  onEnhancedDraftChange,
  enhancing,
  onEnhanceDescription,
  outfit,
  onOutfitChange,
  environment,
  onEnvironmentChange,
  pose,
  onPoseChange,
  lighting,
  onLightingChange,
  style,
  onStyleChange,
  aspectRatio,
  onAspectRatioChange,
  customizedCount,
  hasAnyCustomization,
  onRestoreDefaults,
  modelLabel,
  preferredModel,
  onPreferredModelChange,
  useNegativePrompt,
  onNegativePromptChange,
  userCredits,
  costCredits,
  hasFaces,
  hasEnoughCredits,
  generating,
  generationProgress,
  falBlocked,
  falLimit,
  canShareInvite,
  copiedInviteNotice,
  onShareScenarioInvite,
  onOpenFaceUpload,
  onGenerate,
  getMediaUrl,
}: CreateDockProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);

  useEffect(() => {
    if (!settingsOpen && !modelMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSettingsOpen(false);
        setModelMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, modelMenuOpen]);

  const canUsePro = canUseProModel(userCredits);

  /**
   * Escolha do modelo ali mesmo no /criar, sem sair da página: as 3
   * opções do Perfil Visual, com o custo de cada uma. O Pro fica travado
   * quando o saldo não cobre 1 foto Pro (20 créditos) — mesma trava do
   * Perfil Visual — e o botão some para o plano quando travado.
   */
  const renderModelOptions = () => (
    <div role="listbox" aria-label="Modelo da foto" className="space-y-1.5">
      {PREFERRED_AI_MODELS.map((option) => {
        const isPro = option.id === 'gemini-nano-banana-pro';
        const locked = isPro && !canUsePro;
        const selected = preferredModel === option.id;
        const cost = isPro ? CREDIT_COSTS.generate_pro : CREDIT_COSTS.generate;
        return (
          <button
            key={option.id}
            type="button"
            role="option"
            aria-selected={selected}
            disabled={locked}
            onClick={() => {
              onPreferredModelChange(option.id);
              setModelMenuOpen(false);
            }}
            className={`flex w-full items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
              selected
                ? 'border-violet-600/60 bg-violet-50 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/20'
                : 'border-slate-200 bg-white hover:border-violet-400 dark:border-white/10 dark:bg-[#0B0B10] dark:hover:border-white/25'
            } ${locked ? 'cursor-not-allowed opacity-70' : ''}`}
          >
            <span
              className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                selected
                  ? 'border-[#7C3AED] bg-[#7C3AED] text-white'
                  : 'border-slate-300 dark:border-white/25'
              }`}
              aria-hidden="true"
            >
              {selected && <Check className="h-3 w-3" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="text-xs font-semibold text-slate-950 dark:text-white">
                  {option.label}
                </span>
                <span className="rounded-full bg-violet-600/10 px-1.5 py-px text-[10px] font-bold text-violet-700 dark:bg-white/10 dark:text-[#C4B5FD]">
                  {cost} créditos
                </span>
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-slate-600 dark:text-[#A1A1AA]">
                {locked
                  ? 'Precisa de 20 créditos para 1 foto Pro — recarregue para desbloquear.'
                  : option.description}
              </span>
              {locked && (
                <Link
                  to="/planos"
                  onClick={(e) => e.stopPropagation()}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 hover:underline dark:text-[#A855F7]"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Ver planos
                </Link>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );

  const isVideo = dockKind === 'video';
  const isPreset = dockKind === 'preset';
  const isFree = dockKind === 'free';
  const isCopy = dockKind === 'copy';
  const generateDisabled = !isVideo && (!hasFaces || !hasEnoughCredits || falBlocked || generating);

  return (
    <div className="sticky bottom-2 sm:bottom-4 z-30 mx-auto w-full max-w-6xl">
      {/* Backdrop discreto quando o painel de ajustes está aberto */}
      {settingsOpen && (
        <button
          type="button"
          aria-label="Fechar ajustes da criação"
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-20 bg-black/40 backdrop-blur-[1px]"
        />
      )}

      {/* Backdrop transparente para fechar o menu de modelo ao clicar fora */}
      {modelMenuOpen && (
        <button
          type="button"
          aria-label="Fechar escolha de modelo"
          onClick={() => setModelMenuOpen(false)}
          className="fixed inset-0 z-20 bg-transparent"
        />
      )}

      <div className="relative z-30">
        {/* Painel suspenso de configurações completas */}
        {settingsOpen && (
          <section
            aria-label="Configurações detalhadas da foto"
            className="mb-2.5 max-h-[68vh] overflow-y-auto rounded-2xl border border-slate-300 bg-white/98 p-4 sm:p-5 shadow-2xl shadow-slate-900/20 backdrop-blur-xl dark:border-white/15 dark:bg-[#13121A]/98 dark:shadow-black/80 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-white/10">
              <div>
                <h2 className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                  {mode === 'preset' ? 'Personalizar cenário e cena' : 'Detalhes da criação livre'}
                </h2>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Suas alterações são salvas automaticamente neste navegador para a próxima foto.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {hasAnyCustomization && (
                  <button
                    type="button"
                    onClick={onRestoreDefaults}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-violet-600 hover:text-slate-950 dark:border-white/15 dark:bg-[#1B1A24] dark:text-[#D4D4D8] dark:hover:text-white transition-colors"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restaurar padrão</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  aria-label="Fechar painel de ajustes"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Mobile: escolha do modelo ali mesmo + formato */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  Modelo da foto — toque para trocar sem sair daqui
                </span>
                {renderModelOptions()}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  Formato
                </span>
                <select
                  value={aspectRatio}
                  onChange={(e) => onAspectRatioChange(e.target.value)}
                  aria-label="Formato da foto"
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-950 dark:border-white/15 dark:bg-[#0B0B10] dark:text-white"
                >
                  {CUSTOMIZATION_OPTIONS.aspectRatios.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {mode === 'preset' ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5 space-y-1.5">
                    <label
                      htmlFor="dock-select-category"
                      className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                    >
                      Categoria
                    </label>
                    <select
                      id="dock-select-category"
                      value={selectedCategoryFilter}
                      onChange={(e) => onCategoryChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-950 focus:border-violet-700 focus:outline-none dark:border-white/15 dark:bg-[#0B0B10] dark:text-white dark:focus:border-[#8B5CF6]"
                    >
                      <option value="all">Todas as categorias ({scenarios.length})</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-7 space-y-1.5">
                    <label
                      htmlFor="dock-select-scenario"
                      className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                    >
                      Cenário ({filteredScenarios.length}{' '}
                      {filteredScenarios.length === 1 ? 'opção' : 'opções'})
                    </label>
                    <select
                      id="dock-select-scenario"
                      value={selectedScenarioId}
                      onChange={(e) => onScenarioChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-950 focus:border-violet-700 focus:outline-none dark:border-white/15 dark:bg-[#0B0B10] dark:text-white dark:focus:border-[#8B5CF6]"
                    >
                      {filteredScenarios.map((s) => (
                        <option key={s.id} value={s.id}>
                          {selectedCategoryFilter === 'all'
                            ? `${s.categoryName} — ${s.title}`
                            : s.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {selectedScenario && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-[#0B0B10]">
                    <div className="flex min-w-0 items-center gap-3">
                      <ImageWithFallback
                        src={getMediaUrl(selectedScenario.image)}
                        alt={selectedScenario.title}
                        showSkeleton
                        wrapperClassName="h-12 w-10 shrink-0 rounded-lg"
                        className="h-full w-full object-cover object-top"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                          {selectedScenario.categoryName}
                        </p>
                        <p className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                          {selectedScenario.title}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {canShareInvite && (
                        <button
                          type="button"
                          onClick={onShareScenarioInvite}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-1.5 text-xs font-medium text-violet-800 hover:bg-violet-500/20 dark:text-[#C4B5FD]"
                        >
                          <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{copiedInviteNotice ? 'Convite copiado!' : 'Convidar neste cenário'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsOpen(false);
                          onOpenScenarioPicker();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-700 bg-white px-3 py-1.5 text-xs font-semibold text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:bg-transparent dark:text-white dark:hover:bg-[#7C3AED]/15"
                      >
                        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Escolher vendo as fotos</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <ExpandableTextField
                    id="dock-custom-outfit"
                    label="Roupa e acessórios"
                    value={outfit}
                    onChange={onOutfitChange}
                    defaultRows={2}
                    expandedRows={5}
                    placeholder="Ex.: Terno preto elegante com camisa branca"
                  />
                  <ExpandableTextField
                    id="dock-custom-env"
                    label="Ambiente e fundo"
                    value={environment}
                    onChange={onEnvironmentChange}
                    defaultRows={2}
                    expandedRows={5}
                    placeholder="Ex.: Terraço panorâmico ao entardecer"
                  />
                  <ExpandableTextField
                    id="dock-custom-pose"
                    label="Pose e expressão"
                    value={pose}
                    onChange={onPoseChange}
                    defaultRows={2}
                    expandedRows={5}
                    placeholder="Ex.: Olhando para a câmera com sorriso natural"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <ExpandableTextField
                  id="dock-free-prompt"
                  label="Sua descrição principal"
                  hint="Inclua lugar, roupa, horário do dia e expressão."
                  value={freePrompt}
                  onChange={onFreePromptChange}
                  defaultRows={3}
                  expandedRows={7}
                  placeholder="Quero estar em Dubai, encostado em uma Lamborghini preta, usando roupa social elegante, durante o pôr do sol..."
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={enhancing}
                    onClick={onEnhanceDescription}
                    className="inline-flex items-center gap-2 rounded-xl border border-violet-700 px-3.5 py-2 text-xs font-semibold text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 disabled:opacity-50"
                  >
                    {enhancing ? (
                      <ButtonSpinner size="md" className="text-violet-700 dark:text-[#8B5CF6]" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5 text-violet-700 dark:text-[#8B5CF6]" aria-hidden="true" />
                    )}
                    <span>
                      {enhancing
                        ? 'Melhorando...'
                        : `Melhorar minha descrição (${CREDIT_COSTS.enhance_prompt} crédito)`}
                    </span>
                  </button>
                  <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                    Reescreve com detalhes fotográficos para você aprovar antes de gerar.
                  </span>
                </div>

                {enhancedDraft !== null && (
                  <div className="rounded-xl border border-violet-500/45 bg-slate-50 p-3 space-y-2 dark:bg-[#0B0B10]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-violet-700 dark:text-[#A855F7]">
                        Sugestão otimizada
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onFreePromptChange(enhancedDraft);
                          onEnhancedDraftChange(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-950 hover:text-violet-700 dark:text-white dark:hover:text-[#A855F7]"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        Aplicar
                      </button>
                    </div>
                    <ExpandableTextField
                      id="dock-enhanced-draft"
                      label="Texto sugerido"
                      value={enhancedDraft}
                      onChange={onEnhancedDraftChange}
                      defaultRows={3}
                      expandedRows={6}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Iluminação, Estilo e Formato visual */}
            <div className="space-y-4 pt-2 border-t border-slate-200 dark:border-white/10">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                    Iluminação
                  </span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Iluminação">
                    {CUSTOMIZATION_OPTIONS.lighting.map((opt) => {
                      const selected = lighting === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onLightingChange(opt)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                            selected
                              ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-1.5">
                  <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                    Estilo fotográfico
                  </span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estilo fotográfico">
                    {CUSTOMIZATION_OPTIONS.styles.map((opt) => {
                      const selected = style === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onStyleChange(opt)}
                          className={`rounded-xl border px-2.5 py-1.5 text-xs font-medium text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                            selected
                              ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  Proporção
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CUSTOMIZATION_OPTIONS.aspectRatios.map((opt) => {
                    const selected = aspectRatio === opt.id;
                    const ui = ASPECT_RATIO_UI[opt.id] || {
                      shortName: opt.label,
                      frameClass: 'w-4 h-4',
                    };
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => onAspectRatioChange(opt.id)}
                        className={`flex items-center justify-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                          selected
                            ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-500 hover:text-slate-950 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6]/60 dark:hover:text-white'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="flex h-5 w-5 shrink-0 items-center justify-center"
                        >
                          <span
                            className={`rounded-[3px] border-2 ${ui.frameClass} ${
                              selected
                                ? 'border-violet-700 bg-violet-500/20 dark:border-[#C4B5FD]'
                                : 'border-slate-400 dark:border-white/35'
                            }`}
                          />
                        </span>
                        <span className="min-w-0 leading-tight">
                          <span className="block font-mono-num text-xs font-bold">{opt.id}</span>
                          <span className="block text-[10px] opacity-85 truncate">
                            {ui.shortName}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Qualidade: prompt negativo (Realismo máximo) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-white/10 dark:bg-[#0B0B10]">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-slate-950 dark:text-white">
                    Realismo máximo — evitar defeitos
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                    Adiciona ao prompt o que a IA deve evitar: rosto deformado, dedos extras, pele
                    plástica, cara de desenho e marca d&apos;água. Não custa crédito nenhum.
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={useNegativePrompt}
                  aria-label="Realismo máximo — evitar defeitos"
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
            </div>
          </section>
        )}

        {/* Barra principal fixa embaixo (estilo estúdio de criação em massa) */}
        <form
          data-tour="scenario"
          data-generating={generating ? 'true' : 'false'}
          onSubmit={(e) => {
            e.preventDefault();
            if (isCopy) return;
            onGenerate();
          }}
          className="pf-dock-glow rounded-2xl p-[1.5px] shadow-2xl shadow-slate-900/15 dark:shadow-black/80"
        >
          <div className="relative z-10 rounded-[calc(1rem-1.5px)] bg-white p-2 sm:p-3 dark:bg-[#13121A] space-y-2">
          {generating && generationProgress && (
            <div
              data-testid="create-dock-progress"
              className="rounded-xl border border-violet-500/30 bg-violet-50/75 px-3 py-2 dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/12 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-violet-950 dark:text-white truncate">
                  <ButtonSpinner size="xs" className="text-violet-700 dark:text-[#C4B5FD]" />
                  <span className="truncate">{generationProgress.label}</span>
                </span>
                <span className="font-mono-num text-[10px] font-semibold text-violet-800 dark:text-[#DDD6FE] shrink-0">
                  Etapa {generationProgress.stepNumber}/{generationProgress.totalSteps} · {generationProgress.percent}%
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-violet-200/80 dark:bg-white/10"
                role="progressbar"
                aria-valuenow={generationProgress.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progresso da geração"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] transition-all duration-500 ease-out"
                  style={{ width: `${generationProgress.percent}%` }}
                />
              </div>
            </div>
          )}
          {/* Linha 1: Cenário ativo (Modo 1) OU Prompt livre/vídeo OU resumo do Copiar foto */}
          {isPreset ? (
            <div className="flex items-center justify-between gap-2.5 rounded-xl bg-slate-100/80 px-2.5 py-2 dark:bg-white/[0.04]">
              <button
                type="button"
                onClick={onOpenScenarioPicker}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left group focus-visible:outline-none"
              >
                {selectedScenario && (
                  <ImageWithFallback
                    src={getMediaUrl(selectedScenario.image)}
                    alt={selectedScenario.title}
                    showSkeleton
                    wrapperClassName="h-9 w-8 shrink-0 rounded-lg border border-slate-300 dark:border-white/15"
                    className="h-full w-full object-cover object-top"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                    {selectedScenario?.categoryName || 'Cenário pronto'}
                  </span>
                  <span className="block truncate text-xs sm:text-sm font-semibold text-slate-950 group-hover:text-violet-700 dark:text-white dark:group-hover:text-[#C4B5FD]">
                    {selectedScenario?.title || 'Escolher cenário'}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenScenarioPicker}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:border-violet-600 hover:text-violet-950 dark:border-white/12 dark:bg-[#1B1A24] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-[#7C3AED]/15 dark:hover:text-[#C4B5FD]"
              >
                <LayoutGrid className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span className="hidden sm:inline">Trocar cenário ({scenarios.length})</span>
                <span className="sm:hidden">Trocar</span>
              </button>
            </div>
          ) : isCopy ? (
            <div className="flex items-center gap-2.5 rounded-xl bg-slate-100/80 px-2.5 py-2 dark:bg-white/[0.04]">
              {copy.photo !== null ? (
                <img
                  src={copy.photo.previewUrl}
                  alt=""
                  aria-hidden="true"
                  className="h-9 w-8 shrink-0 rounded-lg border border-slate-300 object-cover dark:border-white/15"
                />
              ) : (
                <span className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white dark:border-white/15 dark:bg-[#1B1A24]">
                  <Copy className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                  Copiar foto
                </span>
                <span className="block truncate text-xs sm:text-sm font-semibold text-slate-950 dark:text-white">
                  {copy.description !== null
                    ? copy.title || 'Cenário copiado'
                    : copy.photo !== null
                      ? 'Foto enviada — descreva para ver o cenário'
                      : 'Envie uma foto para copiar o cenário'}
                </span>
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <label htmlFor="create-dock-prompt" className="sr-only">
                Descreva a fotografia que deseja criar
              </label>
              <input
                id="create-dock-prompt"
                type="text"
                value={freePrompt}
                onChange={(e) => onFreePromptChange(e.target.value)}
                placeholder={
                  isVideo
                    ? 'Descreva o vídeo com o seu rosto (chega na Fase 3, em breve)…'
                    : 'Descreva a foto que você quer criar (lugar, roupa, iluminação e pose)…'
                }
                className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm text-slate-950 placeholder:text-slate-400 focus-visible:outline-none dark:text-white dark:placeholder:text-[#71717A]"
              />
              {isFree && (
                <Tooltip content={`Melhorar descrição com IA (${CREDIT_COSTS.enhance_prompt} crédito)`}>
                  <button
                    type="button"
                    disabled={enhancing}
                    onClick={onEnhanceDescription}
                    aria-label={`Melhorar descrição (${CREDIT_COSTS.enhance_prompt} crédito)`}
                    className="hidden sm:inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-violet-600 hover:text-slate-950 disabled:opacity-50 dark:border-white/12 dark:bg-white/[0.04] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6] dark:hover:text-white"
                  >
                    {enhancing ? (
                      <ButtonSpinner size="xs" className="text-violet-700 dark:text-[#A855F7]" />
                    ) : (
                      <Wand2 className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                    )}
                    <span>{enhancing ? 'Melhorando...' : 'Melhorar'}</span>
                  </button>
                </Tooltip>
              )}
            </div>
          )}

          {/* Linha 2: Controles inline + Botão Criar */}
          <div className="mt-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 sm:gap-2 border-t border-slate-200/80 pt-2 dark:border-white/10">
            <div className="flex min-w-0 flex-wrap sm:flex-nowrap items-center gap-1 sm:gap-1.5">
              {/* Seletor de Modo: Cenário | Livre | Copiar */}
              <div
                role="group"
                aria-label="Modo de criação"
                className="inline-flex shrink-0 rounded-xl bg-slate-100 p-0.5 dark:bg-white/[0.06]"
              >
                <button
                  type="button"
                  aria-pressed={isPreset}
                  onClick={() => {
                    onDockKindChange('preset');
                    onModeChange('preset');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                    isPreset
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  <ImageIcon className="hidden sm:inline h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cenário</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isFree}
                  onClick={() => {
                    onDockKindChange('free');
                    onModeChange('free');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                    isFree
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  <PenLine className="hidden sm:inline h-3.5 w-3.5" aria-hidden="true" />
                  <span>Livre</span>
                </button>
                <button
                  type="button"
                  aria-pressed={isCopy}
                  onClick={() => {
                    onDockKindChange('copy');
                    onModeChange('copy');
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                    isCopy
                      ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                      : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  <Copy className="hidden sm:inline h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copiar</span>
                </button>
              </div>

              {/* Botão Ajustes / Personalização completa */}
              <button
                type="button"
                onClick={() => setSettingsOpen((prev) => !prev)}
                aria-expanded={settingsOpen}
                className={`inline-flex shrink-0 items-center gap-1 sm:gap-1.5 rounded-xl border px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                  settingsOpen || customizedCount > 0
                    ? 'border-violet-600/50 bg-violet-50 text-violet-900 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/20 dark:text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D4D4D8] dark:hover:border-white/25'
                }`}
              >
                <SlidersHorizontal className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Ajustes</span>
                {customizedCount > 0 && (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-700 px-1 text-[10px] font-bold text-white dark:bg-[#A855F7]">
                    {customizedCount}
                  </span>
                )}
              </button>

              {/* Modelo da foto: escolhe ali mesmo, sem sair do /criar */}
              <div className="relative hidden md:block">
                <button
                  type="button"
                  onClick={() => setModelMenuOpen((prev) => !prev)}
                  aria-expanded={modelMenuOpen}
                  aria-haspopup="listbox"
                  title="Escolher o modelo da foto sem sair daqui"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-violet-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                >
                  <span className="max-w-32 truncate">{modelLabel}</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${modelMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
                {modelMenuOpen && (
                  <div className="absolute bottom-full right-0 z-30 mb-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-300 bg-white p-3 shadow-2xl shadow-slate-900/20 dark:border-white/15 dark:bg-[#13121A] dark:shadow-black/80">
                    <p className="mb-2 px-1 text-xs font-semibold text-slate-950 dark:text-white">
                      Modelo da foto
                    </p>
                    {renderModelOptions()}
                  </div>
                )}
              </div>

              <select
                value={aspectRatio}
                onChange={(e) => onAspectRatioChange(e.target.value)}
                aria-label="Formato da imagem"
                title="Formato da imagem"
                className="hidden md:block rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-white/10 dark:bg-[#191824] dark:text-[#D4D4D8]"
              >
                {CUSTOMIZATION_OPTIONS.aspectRatios.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {hasFaces ? (
                <span
                  title="Sua foto de referência está ativa — a IA preserva o seu rosto"
                  className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-800 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]"
                >
                  <User className="h-3 w-3" aria-hidden="true" />
                  <span>Seu rosto</span>
                  <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                </span>
              ) : onOpenFaceUpload ? (
                <button
                  type="button"
                  onClick={onOpenFaceUpload}
                  className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-amber-500/45 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <User className="h-3 w-3" aria-hidden="true" />
                  <span>Enviar rosto</span>
                </button>
              ) : (
                <Link
                  to="/perfil-visual"
                  className="hidden lg:inline-flex items-center gap-1 rounded-xl border border-amber-500/45 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                >
                  <User className="h-3 w-3" aria-hidden="true" />
                  <span>Enviar rosto</span>
                </Link>
              )}
            </div>

            {/* Direita: custo + CTA principal */}
            <div className="flex shrink-0 items-center gap-2 ml-auto">
              <span
                title={isCopy ? '1 crédito por descrição' : isVideo ? 'Chega na Fase 3' : `${costCredits} créditos por foto`}
                className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-[#A1A1AA] font-mono-num whitespace-nowrap"
              >
                {isCopy ? (
                  '1 crédito por descrição'
                ) : isVideo ? (
                  'Fase 3'
                ) : (
                  <>
                    {costCredits} créditos<span className="hidden xl:inline"> por foto</span>
                  </>
                )}
              </span>
              {!isCopy && (
              <button
                type="submit"
                data-tour="generate"
                disabled={generateDisabled}
                className="inline-flex shrink-0 items-center justify-center gap-1 sm:gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-2.5 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] whitespace-nowrap"
              >
                {generating && <ButtonSpinner size="md" />}
                <span>
                  {generating ? (
                    'Gerando...'
                  ) : falBlocked ? (
                    `Limite (${falLimit})`
                  ) : isVideo ? (
                    'Em breve'
                  ) : (
                    <>
                      <span className="sm:hidden">Criar</span>
                      <span className="hidden sm:inline">Criar foto</span>
                    </>
                  )}
                </span>
                {!generating && !isVideo && (
                  <>
                    <span className="sm:hidden font-mono-num opacity-90">· {costCredits}</span>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </>
                )}
              </button>
              )}
            </div>
          </div>
          </div>
        </form>
      </div>
    </div>
  );
}
