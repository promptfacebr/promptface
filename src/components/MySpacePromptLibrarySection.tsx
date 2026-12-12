import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  Camera,
  Check,
  ChevronDown,
  Copy,
  FileDown,
  FolderPlus,
  Heart,
  History,
  Lock,
  MessageSquarePlus,
  Plus,
  Search,
  Send,
  Trash2,
  Vote,
  X,
} from 'lucide-react';
import type { AuthUser } from '../context/AuthContext';
import type { UserScenarioItem } from '../lib/db';
import { getSupabase } from '../lib/supabase';
import { useCatalog } from '../shared/useCatalog';
import type { ScenarioItem } from '../shared/catalog';
import {
  NEXT_SCENARIO_VOTE_OPTIONS,
  applyScenarioOverrides,
  buildScenarioFullPrompt,
  canExportPromptsPdf,
  canRequestCustomPrompt,
  canUseFoldersAndCollections,
  formatPromptCreationDatePtBr,
  getCurrentMonthKey,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  savePromptLibraryState,
  setActivePromptLibraryUser,
  type CustomPromptRequestItem,
  type PromptLibraryStoreState,
} from '../shared/promptLibrary';
import {
  resolveDefaultPromptSubTab,
  type PromptLibrarySubTab,
} from '../shared/mySpaceLayout';
import { collectExportablePrompts, exportPromptsToPdf } from '../utils/exportPromptsPdf';
import { useToast } from '../context/ToastContext';
import { PromptLibrarySkeleton } from './CardSkeleton';
import { BlurredContainImage } from './BlurredContainImage';
import { PromptDetailModal } from './PromptDetailModal';

interface MySpacePromptLibrarySectionProps {
  user: AuthUser | null;
  planId?: string;
  userScenarios: UserScenarioItem[];
  onDeleteUserScenario?: (id: string) => Promise<void>;
}

export function MySpacePromptLibrarySection({
  user,
  planId,
  userScenarios,
  onDeleteUserScenario,
}: MySpacePromptLibrarySectionProps) {
  const { addToast } = useToast();
  const { scenarios, catalogLoading } = useCatalog();
  const [libraryState, setLibraryState] = useState<PromptLibraryStoreState>(() =>
    loadPromptLibraryState(user?.id ?? null)
  );
  const [serverHydrated, setServerHydrated] = useState<boolean>(() => !user?.id);

  const effectivePlanId = planId ?? user?.planId;
  const canUseFolders = canUseFoldersAndCollections(effectivePlanId);
  const canPdf = canExportPromptsPdf(effectivePlanId);
  const canCustomRequest = canRequestCustomPrompt(effectivePlanId);
  const monthKey = getCurrentMonthKey();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedVersionsId, setExpandedVersionsId] = useState<string | null>(null);
  const [activeModalScenario, setActiveModalScenario] = useState<{
    scenario: ScenarioItem;
    overridePrompt?: string;
  } | null>(null);

  // Sub-aba ativa: alterna entre Salvos/Editados, Criados por foto e Sob medida (PREMIUM)
  // sem empilhar tudo ao mesmo tempo e sem ocupar espaço vertical excessivo.
  const [subTab, setSubTab] = useState<PromptLibrarySubTab>('salvos');
  const userPickedSubTabRef = useRef(false);

  // Formulário de pedido personalizado (PREMIUM)
  const [reqTitle, setReqTitle] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqStyle, setReqStyle] = useState('');

  const persistState = (next: PromptLibraryStoreState) => {
    setLibraryState(next);
    savePromptLibraryState(next, user?.id ?? null);
  };

  useEffect(() => {
    setActivePromptLibraryUser(user?.id ?? null);
    setLibraryState(loadPromptLibraryState(user?.id ?? null));
    userPickedSubTabRef.current = false;

    if (!user?.id) {
      setServerHydrated(true);
      return;
    }

    let alive = true;
    setServerHydrated(false);
    void loadPromptLibraryStateFromSupabase()
      .then((server) => {
        if (!alive || !server) return;
        setLibraryState((prev) => mergeServerLibrarySnapshot(prev, server));
      })
      .finally(() => {
        if (alive) setServerHydrated(true);
      });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const mergedScenarios = useMemo(
    () =>
      applyScenarioOverrides(scenarios, libraryState.scenarioOverrides).filter(
        (s) => s.active !== false && s.status !== 'rascunho'
      ),
    [scenarios, libraryState.scenarioOverrides]
  );

  const allSavedCatalogCount = useMemo(
    () =>
      mergedScenarios.filter((sc) => {
        const isFav = libraryState.favoriteIds.includes(sc.id);
        const hasEdits = (libraryState.versionsByPromptId[sc.id]?.length ?? 0) > 1;
        const folderName = libraryState.folderByPromptId[sc.id] ?? '';
        return isFav || hasEdits || Boolean(folderName);
      }).length,
    [
      mergedScenarios,
      libraryState.favoriteIds,
      libraryState.versionsByPromptId,
      libraryState.folderByPromptId,
    ]
  );

  const savedCatalogPrompts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedScenarios.filter((sc) => {
      const isFav = libraryState.favoriteIds.includes(sc.id);
      const hasEdits = (libraryState.versionsByPromptId[sc.id]?.length ?? 0) > 1;
      const folderName = libraryState.folderByPromptId[sc.id] ?? '';
      if (!isFav && !hasEdits && !folderName) return false;

      if (selectedFolder === 'none' && folderName !== '') return false;
      if (selectedFolder !== 'all' && selectedFolder !== 'none' && folderName !== selectedFolder) {
        return false;
      }

      if (!q) return true;
      return (
        sc.title.toLowerCase().includes(q) ||
        sc.categoryName.toLowerCase().includes(q) ||
        sc.description.toLowerCase().includes(q) ||
        folderName.toLowerCase().includes(q)
      );
    });
  }, [
    mergedScenarios,
    libraryState.favoriteIds,
    libraryState.versionsByPromptId,
    libraryState.folderByPromptId,
    selectedFolder,
    searchQuery,
  ]);

  const allCreatedPromptsList = useMemo(() => {
    const localItems = libraryState.createdPrompts.map((entry) => ({
      id: entry.id,
      title: entry.title,
      categoryName: entry.categoryName || 'Criado por foto',
      prompt: entry.prompt,
      image: entry.image,
      createdAt: entry.createdAt,
      source: 'local' as const,
    }));

    const seenTitles = new Set(localItems.map((i) => i.title.toLowerCase()));
    const dbItems = userScenarios
      .filter((us) => !seenTitles.has(us.title.toLowerCase()))
      .map((us) => ({
        id: `db-${us.id}`,
        dbId: us.id,
        title: us.title,
        categoryName: 'Criado por foto',
        prompt: [
          `Cenário: ${us.title}.`,
          us.description,
          us.outfit ? `Roupa e estilo: ${us.outfit}.` : '',
          us.environment ? `Ambiente e fundo: ${us.environment}.` : '',
          us.pose ? `Pose e expressão: ${us.pose}.` : '',
          us.lighting ? `Iluminação: ${us.lighting}.` : '',
          us.style ? `Estilo fotográfico e lente: ${us.style}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
        image: us.coverUrl ?? undefined,
        createdAt: us.createdAt,
        source: 'db' as const,
      }));

    return [...localItems, ...dbItems];
  }, [libraryState.createdPrompts, userScenarios]);

  const createdPromptsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allCreatedPromptsList;
    return allCreatedPromptsList.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q)
    );
  }, [allCreatedPromptsList, searchQuery]);

  // Seleciona automaticamente "Criados por foto" quando não há salvos mas existem criados por foto
  useEffect(() => {
    if (catalogLoading || !serverHydrated || userPickedSubTabRef.current) return;
    setSubTab(
      resolveDefaultPromptSubTab({
        savedCount: allSavedCatalogCount,
        createdCount: allCreatedPromptsList.length,
      })
    );
  }, [catalogLoading, serverHydrated, allSavedCatalogCount, allCreatedPromptsList.length]);

  const totalChatbotVersions = useMemo(
    () =>
      Object.values(libraryState.versionsByPromptId).reduce(
        (acc, list) => acc + list.length,
        0
      ),
    [libraryState.versionsByPromptId]
  );

  const requestsThisMonth = useMemo(
    () => libraryState.customPromptRequests.filter((r) => r.monthKey === monthKey),
    [libraryState.customPromptRequests, monthKey]
  );

  const hasDeliveredCustomRequest = useMemo(
    () => libraryState.customPromptRequests.some((r) => r.status === 'entregue'),
    [libraryState.customPromptRequests]
  );

  const votedIdsThisMonth = libraryState.votedNextScenariosByMonth[monthKey] ?? [];

  const handleSelectSubTab = (next: PromptLibrarySubTab) => {
    userPickedSubTabRef.current = true;
    setSubTab(next);
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // fallback
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    addToast({ variant: 'success', title: 'Prompt copiado!' });
  };

  const handleCreateFolder = (e: FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean || !canUseFolders) return;
    if (libraryState.folders.includes(clean)) {
      setSelectedFolder(clean);
      setNewFolderName('');
      setShowNewFolderInput(false);
      return;
    }
    persistState({
      ...libraryState,
      folders: [...libraryState.folders, clean],
    });
    setNewFolderName('');
    setShowNewFolderInput(false);
    setSelectedFolder(clean);
    addToast({ variant: 'success', title: `Pasta "${clean}" criada.` });
  };

  const handleAssignFolder = (scenarioId: string, folder: string) => {
    if (!canUseFolders) return;
    const nextMap = { ...libraryState.folderByPromptId };
    if (!folder) {
      delete nextMap[scenarioId];
    } else {
      nextMap[scenarioId] = folder;
    }
    persistState({
      ...libraryState,
      folderByPromptId: nextMap,
    });
    addToast({
      variant: 'success',
      title: folder ? `Movido para "${folder}".` : 'Removido da pasta.',
    });
  };

  const handleRemoveFavorite = (scenarioId: string) => {
    persistState({
      ...libraryState,
      favoriteIds: libraryState.favoriteIds.filter((id) => id !== scenarioId),
    });
    addToast({ variant: 'info', title: 'Removido dos favoritos.' });
  };

  const handleRemoveCreatedPrompt = async (item: (typeof createdPromptsList)[number]) => {
    if (item.source === 'local') {
      persistState({
        ...libraryState,
        createdPrompts: libraryState.createdPrompts.filter((p) => p.id !== item.id),
      });
      addToast({ variant: 'info', title: 'Prompt criado removido da sua lista.' });
    } else if ('dbId' in item && onDeleteUserScenario) {
      await onDeleteUserScenario(item.dbId);
    }
  };

  const handleExportAllPdf = () => {
    if (!canPdf) return;
    const items = collectExportablePrompts({
      scenarios: mergedScenarios,
      favoriteIds: libraryState.favoriteIds,
      createdPrompts: libraryState.createdPrompts,
      foldersByPromptId: libraryState.folderByPromptId,
      versionsByPromptId: libraryState.versionsByPromptId,
    });
    if (items.length === 0) {
      addToast({
        variant: 'info',
        title: 'Favorite ou crie ao menos 1 prompt para exportar em PDF.',
      });
      return;
    }
    exportPromptsToPdf(items, user?.name);
    addToast({ variant: 'success', title: `${items.length} prompts exportados em PDF!` });
  };

  const handleSubmitCustomRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCustomRequest) return;
    if (requestsThisMonth.length >= 1) {
      addToast({
        variant: 'info',
        title: 'Você já enviou seu pedido personalizado deste mês.',
      });
      return;
    }
    const cleanTitle = reqTitle.trim();
    const cleanDetails = reqDetails.trim();
    if (!cleanTitle || !cleanDetails) return;

    let serverId: string | null = null;
    if (user) {
      try {
        const supabase = getSupabase();
        const { data, error } = await supabase
          .from('custom_prompt_requests')
          .insert({
            user_id: user.id,
            title: cleanTitle,
            details: cleanDetails,
            reference_style: reqStyle.trim() || null,
            status: 'pendente',
            month_key: monthKey,
          })
          .select('id')
          .single();
        if (error) {
          if ((error as { code?: string }).code === '23505') {
            addToast({
              variant: 'info',
              title: 'Você já enviou seu pedido personalizado deste mês.',
            });
            return;
          }
        } else if (data) {
          serverId = String((data as { id: unknown }).id ?? '');
        }
      } catch {
        // best-effort: segue com o pedido local.
      }
    }

    const newItem: CustomPromptRequestItem = {
      id: serverId || `req-${Date.now()}`,
      title: cleanTitle,
      details: cleanDetails,
      referenceStyle: reqStyle.trim() || undefined,
      status: 'pendente',
      createdAt: new Date().toISOString(),
      monthKey,
      userEmail: user?.email,
    };

    persistState({
      ...libraryState,
      customPromptRequests: [newItem, ...libraryState.customPromptRequests],
    });
    setReqTitle('');
    setReqDetails('');
    setReqStyle('');
    addToast({
      variant: 'success',
      title: 'Pedido personalizado enviado! Nossa equipe vai preparar seu prompt.',
    });
  };

  const handleToggleScenarioVote = async (optionId: string) => {
    if (!canCustomRequest) return;
    const alreadyVoted = votedIdsThisMonth.includes(optionId);
    const nextVotes = alreadyVoted
      ? votedIdsThisMonth.filter((id) => id !== optionId)
      : [...votedIdsThisMonth, optionId];
    persistState({
      ...libraryState,
      votedNextScenariosByMonth: {
        ...libraryState.votedNextScenariosByMonth,
        [monthKey]: nextVotes,
      },
    });
    if (!user) return;
    try {
      const supabase = getSupabase();
      if (alreadyVoted) {
        await supabase
          .from('scenario_votes')
          .delete()
          .eq('user_id', user.id)
          .eq('option_id', optionId)
          .eq('month_key', monthKey);
      } else {
        await supabase.from('scenario_votes').upsert(
          { user_id: user.id, option_id: optionId, month_key: monthKey },
          { onConflict: 'user_id,option_id,month_key' },
        );
      }
    } catch {
      // best-effort: o voto local já foi salvo.
    }
  };

  if (catalogLoading || !serverHydrated) {
    return <PromptLibrarySkeleton count={4} />;
  }

  return (
    <div className="space-y-4">
      {/* Navegação enxuta da biblioteca pessoal + resumo discreto em texto */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Coleções de prompts"
          className="grid grid-cols-3 sm:inline-flex w-full sm:w-auto items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-white/10 dark:bg-[#121219]"
        >
          <button
            type="button"
            role="tab"
            aria-label={`Salvos e editados (${allSavedCatalogCount})`}
            aria-selected={subTab === 'salvos'}
            onClick={() => handleSelectSubTab('salvos')}
            className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'salvos'
                ? 'bg-violet-700 text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            <span className="sm:hidden">Salvos</span>
            <span className="hidden sm:inline">Salvos e editados</span>
            <span
              className={`font-mono-num text-[11px] ${
                subTab === 'salvos' ? 'text-white/90' : 'text-slate-500 dark:text-[#71717A]'
              }`}
            >
              {allSavedCatalogCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-label={`Criados por foto (${allCreatedPromptsList.length})`}
            aria-selected={subTab === 'criados'}
            onClick={() => handleSelectSubTab('criados')}
            className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'criados'
                ? 'bg-violet-700 text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            <span className="sm:hidden">Por foto</span>
            <span className="hidden sm:inline">Criados por foto</span>
            <span
              className={`font-mono-num text-[11px] ${
                subTab === 'criados' ? 'text-white/90' : 'text-slate-500 dark:text-[#71717A]'
              }`}
            >
              {allCreatedPromptsList.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-label="Sob medida"
            aria-selected={subTab === 'exclusivo'}
            onClick={() => handleSelectSubTab('exclusivo')}
            className={`min-h-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
              subTab === 'exclusivo'
                ? 'bg-violet-700 text-white shadow-sm'
                : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5'
            }`}
          >
            <span>Sob medida</span>
            {hasDeliveredCustomRequest && (
              <Check className="w-3 h-3 shrink-0" aria-label="Prompt entregue" />
            )}
          </button>
        </div>

        <p className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA] whitespace-nowrap px-0.5">
          <span className="font-mono-num">{libraryState.favoriteIds.length}</span>{' '}
          {libraryState.favoriteIds.length === 1 ? 'favorito' : 'favoritos'} ·{' '}
          <span className="font-mono-num">{totalChatbotVersions}</span>{' '}
          {totalChatbotVersions === 1 ? 'versão no chatbot' : 'versões no chatbot'}
        </p>
      </div>

      {/* Barra única compacta: busca + pastas + exportação PDF */}
      {subTab !== 'exclusivo' && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-3 sm:p-4 space-y-2.5 sm:space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div data-myspace-tour="search" className="relative flex-1 min-w-0">
              <Search
                className="w-4 h-4 text-slate-400 dark:text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nos seus prompts ou pastas..."
                aria-label="Buscar em Meus prompts"
                className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:bg-[#0B0B11] dark:border-white/10 dark:text-white dark:placeholder:text-[#71717A]"
              />
            </div>

            <div className="grid grid-cols-2 sm:flex items-center gap-2 shrink-0">
              <Link
                to="/criar?modo=copiar"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-violet-600/35 bg-violet-50 text-xs font-semibold text-violet-900 hover:bg-violet-100 hover:text-violet-950 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 dark:hover:text-white transition-colors whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Novo de foto</span>
              </Link>

              {canPdf ? (
                <button
                  type="button"
                  data-myspace-tour="batch"
                  onClick={handleExportAllPdf}
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 hover:border-violet-600 hover:text-violet-800 hover:bg-slate-50 dark:border-white/10 dark:bg-[#14141C] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD] dark:hover:bg-white/5 transition-colors whitespace-nowrap"
                >
                  <FileDown className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  <span>PDF</span>
                </button>
              ) : (
                <Link
                  to="/planos"
                  data-myspace-tour="batch"
                  className="inline-flex min-h-[40px] items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 hover:border-violet-600 hover:text-slate-900 hover:bg-slate-100 dark:border-white/10 dark:bg-[#14141C] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white dark:hover:bg-white/5 transition-colors whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>PDF · PRO</span>
                </Link>
              )}
            </div>
          </div>

          {/* Linha enxuta de pastas (rolagem horizontal única no mobile; wraps limpos no desktop) */}
          <div
            data-myspace-tour="folders"
            className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06]"
          >
            {canUseFolders ? (
              <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => setSelectedFolder('all')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedFolder === 'all'
                      ? 'bg-violet-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0E0E15] dark:text-[#D4D4D8] dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  Todas
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFolder('none')}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedFolder === 'none'
                      ? 'bg-violet-700 text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0E0E15] dark:text-[#D4D4D8] dark:hover:text-white dark:hover:bg-white/5'
                  }`}
                >
                  Sem pasta
                </button>
                {libraryState.folders.map((folder) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedFolder === folder
                        ? 'bg-violet-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0E0E15] dark:text-[#D4D4D8] dark:hover:text-white dark:hover:bg-white/5'
                    }`}
                  >
                    {folder}
                  </button>
                ))}

                {showNewFolderInput ? (
                  <form onSubmit={handleCreateFolder} className="inline-flex items-center gap-1 shrink-0 sm:ml-auto">
                    <input
                      type="text"
                      value={newFolderName}
                      onChange={(e) => setNewFolderName(e.target.value)}
                      placeholder="Nome da pasta..."
                      aria-label="Nome da nova pasta"
                      autoFocus
                      className="w-32 px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[32px] items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-700 text-xs font-semibold text-white hover:bg-violet-600 transition-colors shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Criar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewFolderInput(false);
                        setNewFolderName('');
                      }}
                      aria-label="Cancelar nova pasta"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewFolderInput(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-slate-300 text-xs font-medium text-slate-600 hover:text-violet-800 hover:border-violet-600 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-[#C4B5FD] dark:hover:border-[#8B5CF6] sm:ml-auto transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nova pasta</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600 dark:text-[#A1A1AA]">
                  Organize prompts em pastas personalizadas a partir do plano Essencial.
                </span>
                <Link
                  to="/planos"
                  className="font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  Ver planos →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-ABA 1: PROMPTS SALVOS E EDITADOS */}
      {subTab === 'salvos' && (
        <section data-myspace-tour="prompts" className="space-y-3">
          {savedCatalogPrompts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 pf-card-surface p-6 sm:p-8 text-center space-y-3">
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                {allSavedCatalogCount === 0
                  ? 'Nenhum prompt favoritado ou editado no chatbot ainda.'
                  : 'Nenhum prompt salvo corresponde a esta busca ou pasta.'}
              </p>
              <Link
                to="/prompts"
                className="inline-flex min-h-[40px] items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white"
              >
                Explorar prompts prontos
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {savedCatalogPrompts.map((sc) => {
                const versions = libraryState.versionsByPromptId[sc.id] ?? [
                  {
                    id: `${sc.id}-v1`,
                    version: 1,
                    label: 'Original',
                    prompt: buildScenarioFullPrompt(sc),
                    createdAt: sc.createdAt || new Date().toISOString(),
                  },
                ];
                const latest = versions[versions.length - 1];
                const isFav = libraryState.favoriteIds.includes(sc.id);
                const folder = libraryState.folderByPromptId[sc.id] ?? '';
                const versionsExpanded = expandedVersionsId === sc.id;

                return (
                  <article
                    key={sc.id}
                    data-testid={`myspace-saved-prompt-${sc.id}`}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-3.5 sm:p-4 space-y-2.5 shadow-sm dark:shadow-none hover:border-violet-300 dark:hover:border-white/20 transition-colors"
                  >
                    <div className="flex gap-3 items-start">
                      <button
                        type="button"
                        onClick={() => setActiveModalScenario({ scenario: sc })}
                        aria-label={`Abrir prompt ${sc.title}`}
                        className="relative w-14 h-[72px] rounded-xl overflow-hidden bg-slate-200 dark:bg-[#08080C] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                      >
                        <BlurredContainImage
                          src={sc.image}
                          alt={sc.title}
                          fill
                        />
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-violet-700 dark:text-[#C4B5FD] truncate">
                            {sc.categoryName} · <span className="font-mono-num">v{latest.version} ({versions.length}v)</span>
                          </p>
                          {isFav && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFavorite(sc.id)}
                              aria-label={`Remover ${sc.title} dos favoritos`}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10 transition-colors"
                            >
                              <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => setActiveModalScenario({ scenario: sc })}
                          className="block w-full text-left font-display text-sm sm:text-[15px] font-semibold text-slate-950 hover:text-violet-700 dark:text-white dark:hover:text-[#C4B5FD] truncate transition-colors"
                        >
                          {sc.title}
                        </button>

                        <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA] truncate">
                          {latest.prompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => void handleCopy(latest.id, latest.prompt)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap"
                      >
                        {copiedId === latest.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveModalScenario({ scenario: sc })}
                        className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-600/35 text-xs font-semibold text-violet-900 hover:bg-violet-50 hover:text-violet-950 dark:border-[#8B5CF6]/45 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/15 dark:hover:text-white transition-colors whitespace-nowrap"
                      >
                        <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chatbot</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedVersionsId(versionsExpanded ? null : sc.id)
                        }
                        aria-expanded={versionsExpanded}
                        className="inline-flex min-h-[36px] items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5 transition-colors whitespace-nowrap"
                      >
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="font-mono-num">{versions.length}</span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform ${
                            versionsExpanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {canUseFolders && (
                        <select
                          aria-label={`Pasta do prompt ${sc.title}`}
                          value={folder}
                          onChange={(e) => handleAssignFolder(sc.id, e.target.value)}
                          className="ml-auto min-h-[34px] max-w-[172px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 dark:border-white/10 dark:bg-[#0B0B11] dark:text-[#D4D4D8]"
                        >
                          <option value="">Sem pasta</option>
                          {libraryState.folders.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {versionsExpanded && (
                      <div className="pt-2 border-t border-slate-100 dark:border-white/[0.06] divide-y divide-slate-100 dark:divide-white/5">
                        {versions.map((ver) => (
                          <div
                            key={ver.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-num font-bold text-violet-700 dark:text-[#C4B5FD]">
                                v{ver.version}
                              </span>{' '}
                              <span className="font-medium text-slate-900 dark:text-white">
                                {ver.label}
                              </span>
                              {ver.instruction && (
                                <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA] truncate">
                                  {ver.instruction}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleCopy(ver.id, ver.prompt)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-50 dark:border-white/10 dark:bg-[#151420] dark:text-[#D4D4D8] dark:hover:text-white dark:hover:bg-white/10 shrink-0"
                            >
                              <Copy className="w-3 h-3" aria-hidden="true" />
                              <span>{copiedId === ver.id ? 'OK' : 'Copiar'}</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-ABA 2: PROMPTS CRIADOS A PARTIR DE FOTOS */}
      {subTab === 'criados' && (
        <section data-myspace-tour="prompts" className="space-y-3">
          {createdPromptsList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 pf-card-surface p-6 sm:p-8 text-center space-y-3">
              <p className="text-sm text-slate-600 dark:text-[#A1A1AA] max-w-md mx-auto">
                {allCreatedPromptsList.length === 0
                  ? 'Envie qualquer foto no modo Criar prompt para extrair roupa, ambiente, pose e iluminação sem descrever o rosto.'
                  : 'Nenhum prompt criado corresponde à busca atual.'}
              </p>
              <Link
                to="/criar?modo=copiar"
                className="inline-flex min-h-[40px] items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white"
              >
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Criar prompt de foto</span>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {createdPromptsList.map((item) => {
                const syntheticScenario: ScenarioItem = {
                  id: item.id,
                  categoryId: 'criado-foto',
                  categoryName: item.categoryName,
                  title: item.title,
                  description: item.prompt,
                  image:
                    item.image ||
                    mergedScenarios[0]?.image ||
                    '/src/assets/images/hero_paris_editorial_1795644049860.jpg',
                  defaultOutfit: '',
                  defaultEnvironment: '',
                  defaultPose: '',
                  defaultLighting: '',
                  defaultStyle: '',
                  active: true,
                  isFree: true,
                  createdAt: item.createdAt,
                };
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-3.5 sm:p-4 space-y-2.5 shadow-sm dark:shadow-none hover:border-violet-300 dark:hover:border-white/20 transition-colors"
                  >
                    <div className="flex gap-3 items-start">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveModalScenario({
                            scenario: syntheticScenario,
                            overridePrompt: item.prompt,
                          })
                        }
                        aria-label={`Abrir prompt ${item.title}`}
                        className="relative w-14 h-[72px] rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0B0B11] border border-slate-200 dark:border-white/10 shrink-0 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                      >
                        {item.image ? (
                          <BlurredContainImage
                            src={item.image}
                            alt={item.title}
                            fill
                          />
                        ) : (
                          <Camera className="w-5 h-5 text-violet-600/70 dark:text-[#A78BFA]" aria-hidden="true" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] font-medium text-violet-700 dark:text-[#C4B5FD] truncate">
                            {item.categoryName} · {formatPromptCreationDatePtBr(item.createdAt)}
                          </p>
                          <button
                            type="button"
                            onClick={() => void handleRemoveCreatedPrompt(item)}
                            aria-label={`Excluir ${item.title}`}
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 dark:text-[#71717A] dark:hover:bg-red-500/10 dark:hover:text-red-400 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setActiveModalScenario({
                              scenario: syntheticScenario,
                              overridePrompt: item.prompt,
                            })
                          }
                          className="block w-full text-left font-display text-sm sm:text-[15px] font-semibold text-slate-950 hover:text-violet-700 dark:text-white dark:hover:text-[#C4B5FD] truncate transition-colors"
                        >
                          {item.title}
                        </button>

                        <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA] truncate">
                          {item.prompt}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
                      <button
                        type="button"
                        onClick={() => void handleCopy(item.id, item.prompt)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap"
                      >
                        {copiedId === item.id ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setActiveModalScenario({
                            scenario: syntheticScenario,
                            overridePrompt: item.prompt,
                          })
                        }
                        className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1.5 rounded-xl border border-violet-600/35 text-xs font-semibold text-violet-900 hover:bg-violet-50 hover:text-violet-950 dark:border-[#8B5CF6]/45 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/15 dark:hover:text-white transition-colors whitespace-nowrap"
                      >
                        <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Chatbot</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* SUB-ABA 3: PEDIDOS SOB MEDIDA & VOTAÇÃO (EXCLUSIVO PREMIUM) */}
      {subTab === 'exclusivo' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Solicitar prompt personalizado */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-5 space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                <span>Exclusivo PREMIUM · 1 por mês</span>
              </span>
              <h2 className="mt-1 font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                Solicitar prompt personalizado
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Peça um cenário sob medida e nossa equipe monta o prompt estruturado para você.
              </p>
            </div>

            {!canCustomRequest ? (
              <div className="rounded-xl border border-violet-600/25 bg-violet-50/70 dark:border-[#8B5CF6]/30 dark:bg-[#7C3AED]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">
                  Disponível no plano <strong>PREMIUM</strong> para pedir 1 prompt sob encomenda por mês.
                </p>
                <Link
                  to="/planos"
                  className="inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 text-xs font-semibold text-white hover:bg-violet-600 whitespace-nowrap shrink-0"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Conhecer PREMIUM</span>
                </Link>
              </div>
            ) : (
              <>
                <form onSubmit={handleSubmitCustomRequest} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    disabled={requestsThisMonth.length >= 1}
                    value={reqTitle}
                    onChange={(e) => setReqTitle(e.target.value)}
                    placeholder="Título desejado (ex.: Palestra no TEDx)"
                    aria-label="Título do prompt personalizado"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-950 disabled:opacity-60 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                  />
                  <textarea
                    required
                    rows={2}
                    disabled={requestsThisMonth.length >= 1}
                    value={reqDetails}
                    onChange={(e) => setReqDetails(e.target.value)}
                    placeholder="Descreva roupa, ambiente, iluminação e pose..."
                    aria-label="Detalhes do prompt personalizado"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-950 disabled:opacity-60 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                  />
                  <input
                    type="text"
                    disabled={requestsThisMonth.length >= 1}
                    value={reqStyle}
                    onChange={(e) => setReqStyle(e.target.value)}
                    placeholder="Estilo ou lente de preferência (opcional)"
                    aria-label="Estilo de referência opcional"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-950 disabled:opacity-60 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={requestsThisMonth.length >= 1 || !reqTitle.trim() || !reqDetails.trim()}
                    className="inline-flex min-h-[40px] items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {requestsThisMonth.length >= 1
                        ? 'Pedido deste mês enviado (1/1)'
                        : 'Enviar pedido sob medida'}
                    </span>
                  </button>
                </form>

                {libraryState.customPromptRequests.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
                    <p className="text-xs font-semibold text-slate-800 dark:text-white">
                      Seus pedidos ({libraryState.customPromptRequests.length})
                    </p>
                    {libraryState.customPromptRequests.map((req) => (
                      <div
                        key={req.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#08080C] p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-950 dark:text-white">
                            {req.title}
                          </span>
                          <span className="rounded-md bg-violet-600/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-violet-700 dark:text-[#C4B5FD]">
                            {req.status === 'entregue'
                              ? 'Entregue'
                              : req.status === 'em_producao'
                              ? 'Em produção'
                              : 'Pendente'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                          {req.details}
                        </p>
                        {req.deliveredPrompt && (
                          <div className="pt-1 flex items-center justify-between gap-2">
                            <p className="text-[11px] font-mono text-emerald-800 dark:text-emerald-300 line-clamp-2">
                              {req.deliveredPrompt}
                            </p>
                            <button
                              type="button"
                              onClick={() => void handleCopy(req.id, req.deliveredPrompt!)}
                              className="shrink-0 rounded-lg border border-emerald-500/40 px-2 py-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300"
                            >
                              Copiar
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Votação nos próximos cenários */}
          <section className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-5 space-y-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                <Vote className="w-4 h-4" aria-hidden="true" />
                <span>Exclusivo PREMIUM</span>
              </span>
              <h2 className="mt-1 font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                Vote nos próximos cenários
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Escolha quais novos cenários devem entrar primeiro no catálogo.
              </p>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {NEXT_SCENARIO_VOTE_OPTIONS.map((opt) => {
                const voted = votedIdsThisMonth.includes(opt.id);
                return (
                  <div
                    key={opt.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                        {opt.category}
                      </p>
                    </div>
                    {canCustomRequest ? (
                      <button
                        type="button"
                        aria-pressed={voted}
                        onClick={() => handleToggleScenarioVote(opt.id)}
                        className={`shrink-0 min-h-[34px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                          voted
                            ? 'bg-violet-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:border-violet-600 hover:text-violet-800 hover:bg-slate-50 dark:border-white/15 dark:bg-[#13121C] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6] dark:hover:text-white dark:hover:bg-white/5'
                        }`}
                      >
                        {voted ? 'Votado' : 'Votar'}
                      </button>
                    ) : (
                      <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-[#71717A]">
                        PREMIUM
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {activeModalScenario && (
        <PromptDetailModal
          scenario={activeModalScenario.scenario}
          allScenarios={mergedScenarios}
          overrideInitialPrompt={activeModalScenario.overridePrompt}
          user={user}
          libraryState={libraryState}
          onUpdateLibraryState={persistState}
          onSelectScenario={(nextScenario) =>
            setActiveModalScenario({ scenario: nextScenario })
          }
          onClose={() => setActiveModalScenario(null)}
        />
      )}
    </div>
  );
}
