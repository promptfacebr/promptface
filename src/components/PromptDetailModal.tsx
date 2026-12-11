import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bot,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileDown,
  FolderPlus,
  Heart,
  History,
  Lock,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  Tag,
  X,
} from 'lucide-react';
import type { ScenarioItem } from '../shared/catalog';
import type { AuthUser } from '../context/AuthContext';
import { useAuth } from '../context/AuthContext';
import {
  applyPromptChatbotEdit,
  buildScenarioFullPrompt,
  buildScenarioFullPromptEn,
  canAccessScenarioPrompt,
  canExportPromptsPdf,
  canUseFoldersAndCollections,
  canUseProVariations,
  ChatbotQuotaExceededError,
  formatPromptCreationDatePtBr,
  generateProVariations,
  getChatbotMonthlyQuota,
  getCurrentMonthKey,
  isScenarioNew,
  registerPromptCopyOnServer,
  requestPromptChatbotEdit,
  savePromptLibraryState,
  type ChatbotVersionEntry,
  type PromptLibraryStoreState,
} from '../shared/promptLibrary';
import { collectExportablePrompts, exportPromptsToPdf } from '../utils/exportPromptsPdf';
import { useToast } from '../context/ToastContext';
import { ImageWithFallback } from './ImageWithFallback';

interface PromptDetailModalProps {
  scenario: ScenarioItem;
  allScenarios: ScenarioItem[];
  overrideInitialPrompt?: string;
  user: AuthUser | null;
  libraryState: PromptLibraryStoreState;
  onUpdateLibraryState: (next: PromptLibraryStoreState) => void;
  onSelectScenario: (nextScenario: ScenarioItem) => void;
  onClose: () => void;
}

export function PromptDetailModal({
  scenario,
  allScenarios,
  overrideInitialPrompt,
  user,
  libraryState,
  onUpdateLibraryState,
  onSelectScenario,
  onClose,
}: PromptDetailModalProps) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  // Sem conta não há acesso ao conteúdo do prompt: a ação leva ao cadastro.
  const goLogin = () => navigate('/login?modo=cadastro', { state: { from: '/prompts' } });
  // Travas da biblioteca usam o plano efetivo: quando o admin está testando
  // um plano no /admin, vale o plano de teste; senão, o plano real do perfil.
  const { effectivePlanId } = useAuth();
  const unlocked = canAccessScenarioPrompt(effectivePlanId, scenario);
  const canUseFolders = canUseFoldersAndCollections(effectivePlanId);
  const canPdf = canExportPromptsPdf(effectivePlanId);
  const canProVars = canUseProVariations(effectivePlanId);
  const chatQuota = getChatbotMonthlyQuota(effectivePlanId);
  const monthKey = getCurrentMonthKey();
  const chatUsed = libraryState.chatbotUsageByMonth[monthKey] ?? 0;
  const chatRemaining =
    chatQuota === 'unlimited' ? Infinity : Math.max(0, chatQuota - chatUsed);

  const originalPrompt = useMemo(
    () => overrideInitialPrompt || buildScenarioFullPrompt(scenario),
    [overrideInitialPrompt, scenario]
  );

  // Version history (v1 Original is always preserved)
  const storedVersions = libraryState.versionsByPromptId[scenario.id];
  const versions: ChatbotVersionEntry[] = useMemo(() => {
    if (storedVersions && storedVersions.length > 0) {
      return storedVersions;
    }
    return [
      {
        id: `${scenario.id}-v1`,
        version: 1,
        label: 'Original',
        prompt: originalPrompt,
        createdAt: scenario.createdAt || new Date().toISOString(),
      },
    ];
  }, [storedVersions, scenario.id, scenario.createdAt, originalPrompt]);

  const [selectedVersionIdx, setSelectedVersionIdx] = useState(versions.length - 1);
  const [chatInput, setChatInput] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [copiedVersionId, setCopiedVersionId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  // Estado mais recente da biblioteca, para corrigir o contador de cópias
  // quando a RPC responder sem sobrescrever mudanças feitas no meio-tempo.
  const libraryStateRef = useRef(libraryState);
  libraryStateRef.current = libraryState;
  // Prompt grande começa recolhido (sanfona) para não ocupar a tela toda.
  const [promptExpanded, setPromptExpanded] = useState(false);
  // Idioma do prompt exibido: português ou inglês (versão completa com negativo).
  const [promptLang, setPromptLang] = useState<'pt' | 'en'>('pt');

  useEffect(() => {
    setSelectedVersionIdx(versions.length - 1);
    setPromptExpanded(false);
    setPromptLang('pt');
  }, [scenario.id, versions.length]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const activeVersion = versions[selectedVersionIdx] ?? versions[versions.length - 1];
  // Versão em inglês do prompt original (v1), montada dos campos em inglês
  // do cenário. Versões editadas pelo chatbot mostram o texto editado
  // (em português) nos dois idiomas, pois a edição é texto do usuário.
  const originalPromptEn = useMemo(
    () => buildScenarioFullPromptEn(scenario),
    [scenario]
  );
  const isOriginalVersion = activeVersion.version === 1;
  const displayPrompt =
    promptLang === 'en' && isOriginalVersion ? originalPromptEn : activeVersion.prompt;
  const isFavorited = libraryState.favoriteIds.includes(scenario.id);
  const currentFolder = libraryState.folderByPromptId[scenario.id] ?? '';

  const totalCopies =
    (scenario.copyCount ?? 0) + (libraryState.copyDeltaByPromptId[scenario.id] ?? 0);
  const totalFavs =
    (scenario.favoriteCount ?? 0) +
    (libraryState.favoriteDeltaByPromptId[scenario.id] ?? 0);

  const shareUrl = useMemo(() => {
    if (typeof window === 'undefined') return '';
    const url = new URL('/prompts', window.location.origin);
    url.searchParams.set('prompt', scenario.id);
    // Código de convite do perfil (users.invite_code): quem abre o link
    // chega com ?ref= e o cadastro vincula a indicação.
    const referralCode = user?.inviteCode?.trim();
    if (referralCode) url.searchParams.set('ref', referralCode);
    return url.toString();
  }, [scenario.id, user?.inviteCode]);

  const whatsappShareHref = useMemo(() => {
    const text = `Olha esse prompt do PromptFace ("${scenario.title}"): ${shareUrl}`;
    return `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
  }, [scenario.title, shareUrl]);

  const relatedScenarios = useMemo(
    () =>
      allScenarios
        .filter(
          (item) =>
            item.id !== scenario.id &&
            item.categoryId === scenario.categoryId &&
            item.active !== false &&
            item.status !== 'rascunho'
        )
        .slice(0, 3),
    [allScenarios, scenario.id, scenario.categoryId]
  );

  const persistState = (next: PromptLibraryStoreState) => {
    onUpdateLibraryState(next);
    savePromptLibraryState(next);
  };

  const handleCopyPrompt = async (promptText: string, versionId: string) => {
    if (!user) {
      goLogin();
      return;
    }
    if (!unlocked) return;
    // Trava anti-flood: enquanto o botão mostra "Copiado!", novos cliques
    // não copiam de novo nem contam outra vez (o botão também desabilita).
    if (copiedVersionId === versionId) return;
    try {
      await navigator.clipboard.writeText(promptText);
    } catch {
      // Fallback for restricted clipboard permissions
    }
    setCopiedVersionId(versionId);
    window.setTimeout(() => {
      setCopiedVersionId((prev) => (prev === versionId ? null : prev));
    }, 2200);

    // 1 cópia por conta por prompt: localmente, o delta deste prompt sobe
    // no máximo para 1 acima do que já estava salvo neste navegador.
    const prevDelta = libraryState.copyDeltaByPromptId[scenario.id] ?? 0;
    persistState({
      ...libraryState,
      copyDeltaByPromptId: {
        ...libraryState.copyDeltaByPromptId,
        [scenario.id]: Math.max(prevDelta, 1),
      },
    });
    addToast({ variant: 'success', title: 'Prompt copiado para a área de transferência!' });

    // Contador global no servidor (RPC register_prompt_copy): conta 1 por
    // conta e devolve a contagem atual, que manda no número exibido.
    // Best-effort: se falhar, o delta local acima continua valendo.
    const serverCount = await registerPromptCopyOnServer(scenario.id);
    if (serverCount != null) {
      const latest = libraryStateRef.current;
      const syncedDelta = Math.max(0, serverCount - (scenario.copyCount ?? 0));
      if ((latest.copyDeltaByPromptId[scenario.id] ?? 0) !== syncedDelta) {
        persistState({
          ...latest,
          copyDeltaByPromptId: {
            ...latest.copyDeltaByPromptId,
            [scenario.id]: syncedDelta,
          },
        });
      }
    }
  };

  const handleToggleFavorite = () => {
    if (!user) {
      goLogin();
      return;
    }
    const nextFavs = isFavorited
      ? libraryState.favoriteIds.filter((id) => id !== scenario.id)
      : [...libraryState.favoriteIds, scenario.id];
    const delta = isFavorited ? -1 : 1;
    persistState({
      ...libraryState,
      favoriteIds: nextFavs,
      favoriteDeltaByPromptId: {
        ...libraryState.favoriteDeltaByPromptId,
        [scenario.id]: Math.max(
          0,
          (libraryState.favoriteDeltaByPromptId[scenario.id] ?? 0) + delta
        ),
      },
    });
    addToast({
      variant: 'info',
      title: isFavorited ? 'Removido dos favoritos.' : 'Prompt salvo nos seus favoritos!',
    });
  };

  const handleSelectFolder = (folder: string) => {
    if (!user) {
      goLogin();
      return;
    }
    if (!canUseFolders) return;
    const nextMap = { ...libraryState.folderByPromptId };
    if (!folder) {
      delete nextMap[scenario.id];
    } else {
      nextMap[scenario.id] = folder;
    }
    const nextFavs = libraryState.favoriteIds.includes(scenario.id)
      ? libraryState.favoriteIds
      : [...libraryState.favoriteIds, scenario.id];
    persistState({
      ...libraryState,
      favoriteIds: nextFavs,
      folderByPromptId: nextMap,
    });
    addToast({
      variant: 'success',
      title: folder ? `Organizado na pasta "${folder}".` : 'Prompt removido da pasta.',
    });
  };

  const handleCreateFolder = () => {
    const clean = newFolderName.trim();
    if (!user) {
      goLogin();
      return;
    }
    if (!clean || !canUseFolders) return;
    const folders = libraryState.folders.includes(clean)
      ? libraryState.folders
      : [...libraryState.folders, clean];
    const nextFavs = libraryState.favoriteIds.includes(scenario.id)
      ? libraryState.favoriteIds
      : [...libraryState.favoriteIds, scenario.id];
    persistState({
      ...libraryState,
      folders,
      favoriteIds: nextFavs,
      folderByPromptId: {
        ...libraryState.folderByPromptId,
        [scenario.id]: clean,
      },
    });
    setNewFolderName('');
    setShowNewFolderInput(false);
    addToast({ variant: 'success', title: `Pasta "${clean}" criada e vinculada ao prompt.` });
  };

  const appendVersion = async (instruction: string, label?: string, presetPrompt?: string) => {
    if (!user) {
      goLogin();
      return;
    }
    if (!unlocked) return;
    if (chatRemaining <= 0) {
      addToast({
        variant: 'info',
        title: user
          ? 'Você atingiu o limite de 5 edições mensais do plano Essencial. Faça upgrade para PRO para editar sem limites.'
          : 'Entre com um plano Essencial, PRO ou PREMIUM para usar o chatbot de edição.',
      });
      return;
    }

    const baseList =
      libraryState.versionsByPromptId[scenario.id] &&
      libraryState.versionsByPromptId[scenario.id].length > 0
        ? libraryState.versionsByPromptId[scenario.id]
        : [
            {
              id: `${scenario.id}-v1`,
              version: 1,
              label: 'Original',
              prompt: originalPrompt,
              createdAt: scenario.createdAt || new Date().toISOString(),
            },
          ];

    const nextVersionNum = baseList.length + 1;
    let nextPromptText = presetPrompt;
    let serverVersion: number | null = null;
    let serverUsed: number | null = null;
    if (!nextPromptText) {
      try {
        const result = await requestPromptChatbotEdit({
          scenarioId: scenario.id,
          basePrompt: activeVersion.prompt,
          instruction,
          label: label || `Ajuste v${nextVersionNum}`,
        });
        nextPromptText = result.prompt;
        // Só o contador do servidor vale quando a edição passou por ele.
        if (result.usedServer) {
          serverVersion = result.version;
          serverUsed = result.used;
        }
      } catch (err) {
        if (err instanceof ChatbotQuotaExceededError) {
          addToast({
            variant: 'info',
            title:
              'Você atingiu o limite de 5 edições mensais do plano Essencial. Faça upgrade para PRO para editar sem limites.',
          });
          return;
        }
        nextPromptText = applyPromptChatbotEdit(activeVersion.prompt, instruction);
      }
    }

    const effectiveVersion = serverVersion ?? nextVersionNum;
    const nextEntry: ChatbotVersionEntry = {
      id: `${scenario.id}-v${effectiveVersion}-${Date.now()}`,
      version: effectiveVersion,
      label: label || `Ajuste v${effectiveVersion}`,
      instruction,
      prompt: nextPromptText,
      createdAt: new Date().toISOString(),
    };

    const updatedList = [...baseList, nextEntry];
    persistState({
      ...libraryState,
      versionsByPromptId: {
        ...libraryState.versionsByPromptId,
        [scenario.id]: updatedList,
      },
      chatbotUsageByMonth: {
        ...libraryState.chatbotUsageByMonth,
        [monthKey]: serverUsed ?? chatUsed + 1,
      },
    });
    setSelectedVersionIdx(updatedList.length - 1);
    setChatInput('');
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    appendVersion(clean);
  };

  const handleGenerateProVariations = () => {
    if (!user) {
      goLogin();
      return;
    }
    if (!canProVars || !unlocked) return;
    const baseList =
      libraryState.versionsByPromptId[scenario.id] &&
      libraryState.versionsByPromptId[scenario.id].length > 0
        ? libraryState.versionsByPromptId[scenario.id]
        : [
            {
              id: `${scenario.id}-v1`,
              version: 1,
              label: 'Original',
              prompt: originalPrompt,
              createdAt: scenario.createdAt || new Date().toISOString(),
            },
          ];
    const generated = generateProVariations(versions[0].prompt);
    const now = Date.now();
    const appended: ChatbotVersionEntry[] = generated.map((item, idx) => ({
      id: `${scenario.id}-var-${item.id}-${now}`,
      version: baseList.length + idx + 1,
      label: `PRO · ${item.label}`,
      instruction: item.instruction,
      prompt: item.prompt,
      createdAt: new Date().toISOString(),
    }));
    const updatedList = [...baseList, ...appended];
    persistState({
      ...libraryState,
      versionsByPromptId: {
        ...libraryState.versionsByPromptId,
        [scenario.id]: updatedList,
      },
    });
    setSelectedVersionIdx(updatedList.length - 3);
    addToast({
      variant: 'success',
      title: '3 variações PRO criadas no histórico (Mais ousado, elegante e casual)!',
    });
  };

  const handleExportPdf = () => {
    if (!user) {
      goLogin();
      return;
    }
    if (!canPdf) return;
    const single = collectExportablePrompts({
      scenarios: [scenario],
      favoriteIds: [scenario.id],
      createdPrompts: [],
      foldersByPromptId: libraryState.folderByPromptId,
      versionsByPromptId: libraryState.versionsByPromptId,
    });
    if (exportPromptsToPdf(single, user?.name)) {
      addToast({ variant: 'success', title: 'PDF do prompt baixado!' });
    }
  };

  const handleCopyShareLink = async () => {
    if (!user) {
      goLogin();
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore clipboard errors
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
    addToast({ variant: 'success', title: 'Link de compartilhamento copiado!' });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-5xl rounded-t-3xl sm:rounded-3xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#101018] shadow-2xl max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#101018]/95 backdrop-blur-md px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
              {scenario.categoryName}
            </span>
            {scenario.isPromptOfTheDay && (
              <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                Prompt do dia
              </span>
            )}
            {scenario.isFree && !scenario.isPromptOfTheDay && (
              <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                Grátis
              </span>
            )}
            {scenario.isProExclusive && (
              <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                Exclusivo PRO
              </span>
            )}
            {isScenarioNew(scenario.createdAt) && (
              <span className="rounded-md border border-violet-500/35 bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-800 dark:text-[#C4B5FD]">
                Novo
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do prompt"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8">
          {/* Left column: Image + Meta + Actions */}
          <div className="lg:col-span-5 space-y-4">
            <div className="relative aspect-[4/5] w-full rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-slate-900">
              <ImageWithFallback
                src={scenario.image}
                alt={scenario.title}
                className="w-full h-full object-cover object-top"
              />
            </div>

            <div className="space-y-2.5">
              <h2
                id="prompt-modal-title"
                className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white"
              >
                {scenario.title}
              </h2>
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                {scenario.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-[#A1A1AA] pt-1">
                <span className="inline-flex items-center gap-1 capitalize">
                  <Tag className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  Nível: {scenario.difficulty || 'iniciante'}
                </span>
                <span className="inline-flex items-center gap-1 font-mono-num">
                  <Heart className="w-3.5 h-3.5 text-rose-500" aria-hidden="true" />
                  {totalFavs} favoritos
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  {formatPromptCreationDatePtBr(scenario.createdAt)}
                </span>
              </div>

              {(scenario.tags ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(scenario.tags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="rounded-lg border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.05] dark:text-[#D4D4D8]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Quick social & collection controls */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
              {!user ? (
                <button
                  type="button"
                  onClick={goLogin}
                  className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Entrar para favoritar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleFavorite}
                  className={`inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    isFavorited
                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      : 'border-slate-300 text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 shrink-0 ${isFavorited ? 'fill-current' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isFavorited ? 'Favoritado' : 'Favoritar'}</span>
                </button>
              )}

              {!user ? (
                <button
                  type="button"
                  onClick={goLogin}
                  className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Entrar para exportar</span>
                </button>
              ) : canPdf ? (
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  <FileDown className="w-4 h-4 text-violet-700 dark:text-[#A855F7] shrink-0" aria-hidden="true" />
                  <span>Exportar PDF</span>
                </button>
              ) : (
                <Link
                  to="/planos"
                  className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>PDF (PRO)</span>
                </Link>
              )}

              {!user ? (
                <button
                  type="button"
                  onClick={goLogin}
                  className="col-span-2 sm:col-span-1 inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Entrar para compartilhar</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyShareLink()}
                    className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                  >
                    {copiedLink ? (
                      <Check className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{copiedLink ? 'Link copiado!' : 'Compartilhar'}</span>
                  </button>

                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-[38px] items-center justify-center sm:justify-start gap-1.5 px-3 py-2 rounded-xl border border-emerald-600/40 bg-emerald-500/10 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/20 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </a>
                </>
              )}
            </div>

            {/* Folders / Collections (Essencial+) */}
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#14141F] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 dark:text-white">
                  Pasta / Coleção
                </span>
                {!user ? (
                  <Link
                    to="/login?modo=cadastro"
                    className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
                  >
                    Entre para organizar em pastas
                  </Link>
                ) : (
                  !canUseFolders && (
                    <Link
                      to="/planos"
                      className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
                    >
                      Disponível no Essencial+
                    </Link>
                  )
                )}
              </div>

              {canUseFolders ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <select
                      aria-label="Selecionar pasta do prompt"
                      value={currentFolder}
                      onChange={(e) => handleSelectFolder(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white"
                    >
                      <option value="">Sem pasta específica</option>
                      {libraryState.folders.map((folder) => (
                        <option key={folder} value={folder}>
                          {folder}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setShowNewFolderInput((v) => !v)}
                      aria-label="Nova pasta"
                      className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white dark:hover:bg-white/10"
                    >
                      <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Nova</span>
                    </button>
                  </div>
                  {showNewFolderInput && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        placeholder="Nome da pasta..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={handleCreateFolder}
                        className="rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-600"
                      >
                        Salvar
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {!user
                    ? 'Crie sua conta grátis para organizar seus prompts em pastas personalizadas.'
                    : 'Organize seus prompts em pastas personalizadas assinando a partir do plano Essencial.'}
                </p>
              )}
            </div>
          </div>

          {/* Right column: Prompt Text + Chatbot Editor + History + Related */}
          <div className="lg:col-span-7 space-y-5">
            {!user ? (
              <div className="rounded-2xl border border-violet-600/35 bg-violet-50/70 dark:border-[#8B5CF6]/40 dark:bg-[#191528] p-6 sm:p-8 text-center space-y-4">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/15 text-violet-700 dark:bg-[#8B5CF6]/20 dark:text-[#C4B5FD]">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                  Entre para ver o prompt completo
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
                  Crie sua conta grátis para copiar este prompt, favoritar, editar no chatbot e muito mais.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Link
                    to="/login?modo=cadastro"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Entrar para copiar</span>
                  </Link>
                </div>
              </div>
            ) : !unlocked ? (
              <div className="rounded-2xl border border-violet-600/35 bg-violet-50/70 dark:border-[#8B5CF6]/40 dark:bg-[#191528] p-6 sm:p-8 text-center space-y-4">
                <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600/15 text-violet-700 dark:bg-[#8B5CF6]/20 dark:text-[#C4B5FD]">
                  <Lock className="w-6 h-6" aria-hidden="true" />
                </div>
                <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                  {scenario.isProExclusive
                    ? 'Prompt exclusivo dos planos PRO e PREMIUM'
                    : 'Prompt completo exclusivo para assinantes'}
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto leading-relaxed">
                  {scenario.isProExclusive
                    ? 'Este cenário faz parte da coleção exclusiva PRO. Faça upgrade para copiar o prompt estruturado e editar no chatbot.'
                    : 'Assine o plano Essencial, PRO ou PREMIUM para desbloquear todos os prompts prontos da biblioteca, copiar ilimitado e editar no chatbot.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <Link
                    to="/planos"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110"
                  >
                    <Lock className="w-4 h-4" aria-hidden="true" />
                    <span>Assine para liberar</span>
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Prompt block */}
                <div className="rounded-2xl border border-slate-300 dark:border-white/12 bg-slate-50 dark:bg-[#0B0B11] p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-violet-700 px-2 py-0.5 text-[11px] font-bold text-white font-mono-num">
                        v{activeVersion.version}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-white">
                        {activeVersion.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {/* Idioma do prompt: português ou inglês (com prompt negativo). */}
                      <div
                        role="group"
                        aria-label="Idioma do prompt"
                        className="inline-flex rounded-lg border border-slate-300 dark:border-white/15 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setPromptLang('pt')}
                          aria-pressed={promptLang === 'pt'}
                          className={`min-h-[28px] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            promptLang === 'pt'
                              ? 'bg-violet-700 text-white'
                              : 'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white'
                          }`}
                        >
                          PT
                        </button>
                        <button
                          type="button"
                          onClick={() => setPromptLang('en')}
                          aria-pressed={promptLang === 'en'}
                          className={`min-h-[28px] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                            promptLang === 'en'
                              ? 'bg-violet-700 text-white'
                              : 'bg-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white'
                          }`}
                        >
                          EN
                        </button>
                      </div>
                      <span className="text-[11px] font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                        copiado {totalCopies} vezes
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#13121C] p-4">
                    <p
                      data-testid="modal-full-prompt-text"
                      className={`text-xs sm:text-sm font-mono text-slate-900 dark:text-[#E4E4E7] leading-relaxed whitespace-pre-wrap select-all ${
                        promptExpanded ? '' : 'line-clamp-3'
                      }`}
                    >
                      {displayPrompt}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPromptExpanded((prev) => !prev)}
                    aria-expanded={promptExpanded}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-violet-700 hover:underline dark:text-[#C4B5FD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded"
                  >
                    {promptExpanded ? (
                      <>
                        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        Recolher prompt
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        Ver prompt completo
                      </>
                    )}
                  </button>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <button
                      type="button"
                      data-testid="modal-copy-prompt-btn"
                      disabled={copiedVersionId === activeVersion.id}
                      onClick={() =>
                        void handleCopyPrompt(displayPrompt, activeVersion.id)
                      }
                      className="flex-1 inline-flex min-h-[44px] items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-md shadow-[#7C3AED]/25 hover:brightness-110 transition-all disabled:opacity-80 disabled:cursor-not-allowed"
                    >
                      {copiedVersionId === activeVersion.id ? (
                        <>
                          <Check className="w-4 h-4" aria-hidden="true" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4" aria-hidden="true" />
                          <span>Copiar prompt</span>
                        </>
                      )}
                    </button>

                    <Link
                      to={`/criar?cenario=${scenario.id}`}
                      onClick={() => void handleCopyPrompt(displayPrompt, activeVersion.id)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 px-4 py-3 rounded-xl border border-violet-700 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors whitespace-nowrap"
                    >
                      <span>Usar este prompt</span>
                    </Link>
                  </div>
                </div>

                {/* Chatbot editor with version history */}
                <div className="rounded-2xl border border-slate-300 dark:border-white/12 bg-white dark:bg-[#14141F] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
                        <Bot className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                          Personalizar com Chatbot
                        </h3>
                        <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                          {chatQuota === 'unlimited'
                            ? 'Edições ilimitadas · Prompt original sempre preservado'
                            : chatQuota === 5
                              ? `${chatRemaining} de 5 edições restantes este mês`
                              : 'Disponível nos planos Essencial (5/mês), PRO e PREMIUM'}
                        </p>
                      </div>
                    </div>

                    {canProVars ? (
                      <button
                        type="button"
                        onClick={handleGenerateProVariations}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-600/40 bg-violet-500/10 px-3 py-1.5 text-[11px] font-semibold text-violet-800 hover:bg-violet-500/20 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/30 transition-colors"
                      >
                        <span>3 variações PRO</span>
                      </button>
                    ) : (
                      <Link
                        to="/planos"
                        className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
                      >
                        3 variações no PRO →
                      </Link>
                    )}
                  </div>

                  {/* Quick suggestions */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Mudar iluminação para pôr do sol',
                      'Trocar roupa para terno preto',
                      'Clima noturno cinematográfico',
                    ].map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={chatRemaining <= 0}
                        onClick={() => appendVersion(suggestion)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>

                  {/* Chat form */}
                  <form onSubmit={handleChatSubmit} className="flex gap-2">
                    <label htmlFor="prompt-chatbot-input" className="sr-only">
                      Instrução para o chatbot personalizar o prompt
                    </label>
                    <input
                      id="prompt-chatbot-input"
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={chatRemaining <= 0}
                      placeholder={
                        chatRemaining > 0
                          ? 'Ex.: coloque camisa de linho branca e fundo de praia ao entardecer'
                          : 'Assine um plano para editar prompts pelo chatbot'
                      }
                      className="flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-950 placeholder:text-slate-500 disabled:opacity-60 dark:border-white/15 dark:bg-[#0B0B11] dark:text-white dark:placeholder:text-[#A1A1AA]/60"
                    />
                    <button
                      type="submit"
                      disabled={chatRemaining <= 0 || !chatInput.trim()}
                      aria-label="Aplicar edição com chatbot"
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-violet-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-600 disabled:opacity-45 transition-colors"
                    >
                      <Send className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Gerar versão</span>
                    </button>
                  </form>

                  {/* Version History */}
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#D4D4D8]">
                      <History className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      <span>Histórico de versões ({versions.length})</span>
                    </div>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {versions.map((ver, idx) => {
                        const isSelected = idx === selectedVersionIdx;
                        return (
                          <div
                            key={ver.id}
                            className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors ${
                              isSelected
                                ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/15'
                                : 'border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0B0B11]'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-num font-bold text-violet-700 dark:text-[#C4B5FD]">
                                  v{ver.version}
                                </span>
                                <span className="font-semibold text-slate-900 dark:text-white truncate">
                                  {ver.label}
                                </span>
                              </div>
                              {ver.instruction && (
                                <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA] truncate">
                                  {ver.instruction}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {!isSelected && (
                                <button
                                  type="button"
                                  onClick={() => setSelectedVersionIdx(idx)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#151420] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                                  <span>Ver</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={copiedVersionId === ver.id}
                                onClick={() => void handleCopyPrompt(ver.prompt, ver.id)}
                                aria-label={`Copiar versão v${ver.version}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#151420] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white disabled:opacity-70 disabled:cursor-not-allowed"
                              >
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                <span>{copiedVersionId === ver.id ? 'OK' : 'Copiar'}</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Related prompts */}
            {relatedScenarios.length > 0 && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-[#A1A1AA]">
                  Prompts relacionados em {scenario.categoryName}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {relatedScenarios.map((rel) => (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectScenario(rel)}
                      className="group text-left rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#14141F] p-2.5 flex items-center gap-2.5 hover:border-violet-600/50 dark:hover:border-[#8B5CF6]/50 transition-colors"
                    >
                      <ImageWithFallback
                        src={rel.image}
                        alt={rel.title}
                        className="h-12 w-12 shrink-0 rounded-lg object-cover object-top"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                          {rel.title}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
