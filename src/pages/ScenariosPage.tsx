import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  FileDown,
  Heart,
  Lock,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useCatalog } from '../shared/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteUserScenario,
  fetchFreeWeekPrompts,
  listUserScenarios,
  type FreeWeekPrompts,
  type UserScenarioItem,
} from '../lib/db';
import type { ScenarioItem } from '../shared/catalog';
import { formatPromptCounterText } from '../shared/promptCounter';
import {
  applyScenarioOverrides,
  buildScenarioFullPrompt,
  buildScenarioSummaryPrompt,
  canAccessScenarioPrompt,
  canExportPromptsPdf,
  filterAndSortPromptCatalog,
  getPromptOfTheDay,
  isScenarioNew,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  registerPromptCopyOnServer,
  savePromptLibraryState,
  setActivePromptLibraryUser,
  type PromptSortBy,
} from '../shared/promptLibrary';
import { collectExportablePrompts, exportPromptsToPdf } from '../utils/exportPromptsPdf';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { PromptDetailModal } from '../components/PromptDetailModal';

export function ScenariosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = searchParams.get('categoria') || 'all';
  const initialTab = searchParams.get('aba') === 'meus' ? 'saved' : 'catalog';

  const { user, effectivePlanId } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { categories, scenarios, catalogLoading } = useCatalog();
  const [libraryState, setLibraryState] = useState(() => loadPromptLibraryState(user?.id ?? null));
  // Estado mais recente da biblioteca, para corrigir o contador de cópias
  // quando a RPC responder sem sobrescrever mudanças feitas no meio-tempo.
  const libraryStateRef = useRef(libraryState);
  libraryStateRef.current = libraryState;
  const [activeTab, setActiveTab] = useState<'catalog' | 'saved'>(initialTab);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<PromptSortBy>('random');
  // Semente nova a cada visita: o catálogo abre embaralhado, mas a ordem
  // não muda enquanto a pessoa filtra/busca na mesma visita.
  const [randomSeed] = useState(() => Math.floor(Math.random() * 1_000_000_000));
  // Limite por tela: mostra uma leva por vez e carrega mais ao rolar,
  // tudo na mesma página (sem paginação numerada).
  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Trocar filtro/busca/ordem volta para a primeira leva.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, query, freeOnly, favoritesOnly, sortBy]);
  const [selectedScenario, setSelectedScenario] = useState<ScenarioItem | null>(null);
  const [copiedPotd, setCopiedPotd] = useState(false);

  const [myScenarios, setMyScenarios] = useState<UserScenarioItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 10 prompts grátis da semana (rotação no servidor, migração 33).
  const [freeWeek, setFreeWeek] = useState<FreeWeekPrompts | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchFreeWeekPrompts().then((result) => {
      if (alive && result) setFreeWeek(result);
    });
    return () => {
      alive = false;
    };
  }, []);

  const mergedScenarios = useMemo(() => {
    const base = applyScenarioOverrides(
      scenarios,
      libraryState.scenarioOverrides
    ).filter((s) => s.active !== false && s.status !== 'rascunho');
    if (!freeWeek) return base;
    const freeIds = new Set(freeWeek.scenarioIds);
    return base.map((s) => ({ ...s, isFree: freeIds.has(s.id) }));
  }, [scenarios, libraryState.scenarioOverrides, freeWeek]);

  const freeWeekDaysLeft = useMemo(() => {
    if (!freeWeek?.nextChangeAt) return null;
    const ms = new Date(freeWeek.nextChangeAt).getTime() - Date.now();
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return Math.max(1, Math.ceil(ms / 86_400_000));
  }, [freeWeek]);
  const showFreeWeekBanner =
    Boolean(freeWeek) &&
    (!user || effectivePlanId === 'free_trial');

  const promptOfTheDay = useMemo(
    () => getPromptOfTheDay(mergedScenarios),
    [mergedScenarios]
  );

  // Sync URL params (?categoria=, ?aba=, ?prompt=)
  useEffect(() => {
    const paramCat = searchParams.get('categoria') || 'all';
    setSelectedCategory(paramCat);
    if (searchParams.get('aba') === 'meus' && user) {
      setActiveTab('saved');
    } else if (searchParams.get('aba') !== 'meus') {
      setActiveTab('catalog');
    }
    const promptIdParam = searchParams.get('prompt');
    if (promptIdParam) {
      const match = mergedScenarios.find((s) => s.id === promptIdParam);
      if (match) setSelectedScenario(match);
    }
  }, [searchParams, user, mergedScenarios]);

  useEffect(() => {
    setActivePromptLibraryUser(user?.id ?? null);
    setLibraryState(loadPromptLibraryState(user?.id ?? null));
    if (!user?.id) return;
    let alive = true;
    void loadPromptLibraryStateFromSupabase().then((server) => {
      if (!alive || !server) return;
      setLibraryState((prev) => mergeServerLibrarySnapshot(prev, server));
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user) {
      setMyScenarios([]);
      return;
    }
    let cancelled = false;
    setLoadingSaved(true);
    listUserScenarios()
      .then((items) => {
        if (!cancelled) setMyScenarios(items);
      })
      .catch(() => {
        if (!cancelled) setMyScenarios([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSaved(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!mobileFilterOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileFilterOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileFilterOpen]);

  const filtered = useMemo(
    () =>
      filterAndSortPromptCatalog(mergedScenarios, {
        categoryId: selectedCategory,
        searchQuery: query,
        freeOnly,
        favoritesOnly,
        favoriteIds: libraryState.favoriteIds,
        sortBy,
        randomSeed,
        copyDeltas: libraryState.copyDeltaByPromptId,
        favoriteDeltas: libraryState.favoriteDeltaByPromptId,
      }),
    [
      mergedScenarios,
      selectedCategory,
      query,
      freeOnly,
      favoritesOnly,
      libraryState.favoriteIds,
      libraryState.copyDeltaByPromptId,
      libraryState.favoriteDeltaByPromptId,
      sortBy,
      randomSeed,
    ]
  );

  // Carrega a próxima leva sozinho ao chegar perto do fim da lista.
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || visibleCount >= filtered.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => count + PAGE_SIZE);
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, filtered.length]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of mergedScenarios) {
      counts[s.categoryId] = (counts[s.categoryId] || 0) + 1;
    }
    return counts;
  }, [mergedScenarios]);

  const activeCategoryName = useMemo(() => {
    if (selectedCategory === 'all') return `Todas (${mergedScenarios.length})`;
    return categories.find((c) => c.id === selectedCategory)?.name || 'Todas';
  }, [categories, mergedScenarios.length, selectedCategory]);

  const handleOpenScenarioModal = (scenario: ScenarioItem) => {
    setSelectedScenario(scenario);
    const next = new URLSearchParams(searchParams);
    next.set('prompt', scenario.id);
    setSearchParams(next, { replace: true });
  };

  const handleCloseScenarioModal = () => {
    setSelectedScenario(null);
    const next = new URLSearchParams(searchParams);
    next.delete('prompt');
    setSearchParams(next, { replace: true });
  };

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    const next = new URLSearchParams(searchParams);
    if (catId === 'all') {
      next.delete('categoria');
    } else {
      next.set('categoria', catId);
    }
    setSearchParams(next, { replace: true });
    setMobileFilterOpen(false);
  };

  const filteredSavedScenarios = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return myScenarios;
    return myScenarios.filter((item) => {
      const hay = `${item.title} ${item.description} ${item.environment} ${item.outfit}`.toLowerCase();
      return hay.includes(q);
    });
  }, [myScenarios, query]);

  const handleTabSwitch = (nextTab: 'catalog' | 'saved') => {
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'saved') {
      nextParams.set('aba', 'meus');
    } else {
      nextParams.delete('aba');
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleDeleteSaved = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteUserScenario(id);
      setMyScenarios((prev) => prev.filter((item) => item.id !== id));
      addToast({
        variant: 'info',
        title: 'Cenário removido',
        description: 'O cenário saiu da sua lista salva.',
      });
    } catch (err) {
      addToast({
        variant: 'error',
        title: 'Não foi possível excluir',
        description: err instanceof Error ? err.message : 'Tente novamente em instantes.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyPromptOfTheDay = async () => {
    if (!promptOfTheDay) return;
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/prompts' } });
      return;
    }
    // Trava anti-flood: enquanto o botão mostra "Copiado!", novos cliques
    // não copiam de novo nem contam outra vez (o botão também desabilita).
    if (copiedPotd) return;
    const text = buildScenarioFullPrompt(promptOfTheDay);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    setCopiedPotd(true);
    window.setTimeout(() => setCopiedPotd(false), 2000);
    // 1 cópia por conta por prompt: localmente, o delta sobe no máximo
    // para 1 acima do que já estava salvo neste navegador.
    const prevDelta = libraryState.copyDeltaByPromptId[promptOfTheDay.id] ?? 0;
    const next = {
      ...libraryState,
      copyDeltaByPromptId: {
        ...libraryState.copyDeltaByPromptId,
        [promptOfTheDay.id]: Math.max(prevDelta, 1),
      },
    };
    setLibraryState(next);
    savePromptLibraryState(next);
    addToast({ variant: 'success', title: 'Prompt do dia copiado!' });

    // Contador global no servidor (RPC register_prompt_copy): conta 1 por
    // conta e devolve a contagem atual, que manda no número exibido.
    // Best-effort: se falhar, o delta local acima continua valendo.
    const serverCount = await registerPromptCopyOnServer(promptOfTheDay.id);
    if (serverCount != null) {
      const latest = libraryStateRef.current;
      const syncedDelta = Math.max(0, serverCount - (promptOfTheDay.copyCount ?? 0));
      if ((latest.copyDeltaByPromptId[promptOfTheDay.id] ?? 0) !== syncedDelta) {
        const corrected = {
          ...latest,
          copyDeltaByPromptId: {
            ...latest.copyDeltaByPromptId,
            [promptOfTheDay.id]: syncedDelta,
          },
        };
        setLibraryState(corrected);
        savePromptLibraryState(corrected);
      }
    }
  };

  const handleToggleFavorite = (scenarioId: string) => {
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/prompts' } });
      return;
    }
    const isFav = libraryState.favoriteIds.includes(scenarioId);
    const nextIds = isFav
      ? libraryState.favoriteIds.filter((id) => id !== scenarioId)
      : [...libraryState.favoriteIds, scenarioId];
    const next = {
      ...libraryState,
      favoriteIds: nextIds,
      favoriteDeltaByPromptId: {
        ...libraryState.favoriteDeltaByPromptId,
        [scenarioId]: Math.max(
          0,
          (libraryState.favoriteDeltaByPromptId[scenarioId] ?? 0) + (isFav ? -1 : 1)
        ),
      },
    };
    setLibraryState(next);
    savePromptLibraryState(next);
  };

  const handleExportAllFavoritesPdf = () => {
    if (!canExportPromptsPdf(effectivePlanId)) {
      addToast({
        variant: 'info',
        title: 'A exportação em PDF está disponível nos planos PRO e PREMIUM.',
      });
      return;
    }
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
        title: 'Favorite ou crie pelo menos 1 prompt antes de exportar para PDF.',
      });
      return;
    }
    exportPromptsToPdf(items, user?.name);
    addToast({ variant: 'success', title: `${items.length} prompts exportados em PDF!` });
  };

  const clearFilters = () => {
    setQuery('');
    setFreeOnly(false);
    setFavoritesOnly(false);
    setSortBy('random');
    handleCategorySelect('all');
  };

  const canPdf = canExportPromptsPdf(effectivePlanId);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-5">
      {/* Header + Dynamic Prompt Counter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
            {catalogLoading
              ? 'Biblioteca de prompts atualizada'
              : formatPromptCounterText(mergedScenarios.length)}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
            Biblioteca de Prompts
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPdf ? (
            <button
              type="button"
              onClick={handleExportAllFavoritesPdf}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
            >
              <FileDown className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              <span>Exportar prompts em PDF</span>
            </button>
          ) : !user ? (
            <Link
              to="/login?modo=cadastro"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-violet-600/35 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {catalogLoading
                  ? 'Entrar para liberar todos'
                  : `Entrar para liberar todos (${mergedScenarios.length})`}
              </span>
            </Link>
          ) : (
            <Link
              to="/planos"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-violet-600/35 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {catalogLoading
                  ? 'Assinar para liberar todos'
                  : `Assinar para liberar todos (${mergedScenarios.length})`}
              </span>
            </Link>
          )}
        </div>
      </div>

      {/* GRÁTIS ESTA SEMANA: 10 prompts liberados, trocam segunda 00h */}
      {activeTab === 'catalog' && !catalogLoading && showFreeWeekBanner && (
        <section
          aria-label="Prompts grátis desta semana"
          className="rounded-2xl border border-emerald-600/35 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:border-emerald-500/30 dark:from-[#0C1F18] dark:via-[#12141C] dark:to-[#0E1B22] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5 shadow-sm"
        >
          <div className="flex-1 space-y-1">
            <p className="text-sm font-bold text-slate-950 dark:text-white">
              Grátis esta semana: 10 prompts liberados
            </p>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
              Copie os 10 prompts com selo verde sem assinar.
              {freeWeekDaysLeft !== null &&
                (freeWeekDaysLeft === 1
                  ? ' Último dia — amanhã eles travam e entram 10 novos.'
                  : ` Eles trocam em ${freeWeekDaysLeft} dias (segunda-feira) e travam de novo.`)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFreeOnly((v) => !v)}
            className="shrink-0 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors"
          >
            {freeOnly ? 'Mostrar todos' : 'Ver os 10 grátis'}
          </button>
        </section>
      )}

      {/* PROMPT DO DIA SPOTLIGHT (copiar exige conta — deslogado vai para o cadastro) */}
      {activeTab === 'catalog' && !catalogLoading && promptOfTheDay && (
        <section
          aria-label="Prompt do dia liberado"
          className="rounded-2xl border border-violet-600/35 bg-gradient-to-br from-violet-100/80 via-white to-fuchsia-50/70 dark:border-[#8B5CF6]/40 dark:from-[#1B1330] dark:via-[#14141E] dark:to-[#1F1028] p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 items-center shadow-sm"
        >
          <div className="md:col-span-3 lg:col-span-2 aspect-[4/3] md:aspect-[5/6] rounded-xl overflow-hidden bg-slate-900 border border-slate-300 dark:border-white/10">
            <ImageWithFallback
              src={promptOfTheDay.image}
              alt={promptOfTheDay.title}
              className="w-full h-full object-cover object-top"
            />
          </div>

          <div className="md:col-span-9 lg:col-span-10 space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                Prompt do dia · Liberado hoje
              </span>
              <span className="text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">
                {promptOfTheDay.categoryName}
              </span>
            </div>

            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
              {promptOfTheDay.title}
            </h2>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-[#D4D4D8] line-clamp-2">
              {buildScenarioSummaryPrompt(promptOfTheDay)}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={copiedPotd}
                onClick={() => void handleCopyPromptOfTheDay()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all disabled:opacity-80 disabled:cursor-not-allowed"
              >
                {copiedPotd ? (
                  <>
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiado!</span>
                  </>
                ) : user ? (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copiar Prompt do dia</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Entrar para copiar</span>
                  </>
                )}
              </button>
              {!user ? (
                <button
                  type="button"
                  onClick={() => navigate('/login?modo=cadastro', { state: { from: '/prompts' } })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Entrar para personalizar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenScenarioModal(promptOfTheDay)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 transition-colors"
                >
                  <span>Abrir e personalizar no chatbot</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
          {user && (
            <div
              role="tablist"
              aria-label="Tipo de biblioteca"
              className="grid grid-cols-2 sm:inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.04] w-full sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => handleTabSwitch('catalog')}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'catalog'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{catalogLoading ? 'Catálogo' : `Catálogo (${mergedScenarios.length})`}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'saved'}
                onClick={() => handleTabSwitch('saved')}
                className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'saved'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Criados por foto ({myScenarios.length})</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            <span>
              {activeTab === 'saved'
                ? `Exibindo ${filteredSavedScenarios.length} ${
                    filteredSavedScenarios.length === 1 ? 'prompt criado' : 'prompts criados'
                  }`
                : catalogLoading
                ? 'Carregando prompts...'
                : `Exibindo ${filtered.length} prompts`}
            </span>
            {((activeTab === 'catalog' &&
              (selectedCategory !== 'all' || freeOnly || favoritesOnly)) ||
              query) && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-violet-700 dark:text-[#8B5CF6] hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>
        </div>

        <div className="relative w-full lg:w-80 shrink-0">
          <Search
            className="w-4 h-4 text-slate-600 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="scenarios-search" className="sr-only">
            Buscar prompts por título, tema ou tags
          </label>
          <input
            id="scenarios-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'saved'
                ? 'Buscar nos prompts criados por foto...'
                : 'Buscar prompt (ex.: Dubai, CEO, Paris)'
            }
            className="w-full min-h-[40px] pl-10 pr-9 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 placeholder:text-slate-500 dark:bg-[#17171F] dark:border-white/15 dark:text-white dark:placeholder:text-[#A1A1AA]/70 focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/30"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {activeTab === 'saved' && user ? (
        loadingSaved ? (
          <MediaCardSkeletonGrid
            count={4}
            aspectClassName="aspect-[5/6]"
            columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            showFooterLines
            showActionBar
            testId="saved-prompts-skeleton"
          />
        ) : filteredSavedScenarios.length === 0 ? (
          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-10 sm:p-12 text-center space-y-4">
            <Bookmark className="h-8 w-8 mx-auto text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              {myScenarios.length === 0
                ? 'Você ainda não criou prompts a partir de fotos'
                : 'Nenhum prompt criado por foto encontrado'}
            </h2>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto">
              {myScenarios.length === 0
                ? 'No modo Criar prompt você pode analisar qualquer foto de referência e salvar o prompt aqui para reutilizar quando quiser.'
                : 'Limpe a busca para visualizar todos os seus prompts criados por foto.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="px-5 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  Limpar busca
                </button>
              )}
              <Link
                to="/criar?modo=copiar"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Criar prompt por foto</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {filteredSavedScenarios.map((item) => (
              <article
                key={item.id}
                className="group rounded-2xl border border-slate-300 pf-card-surface dark:border-white/10 overflow-hidden flex flex-col shadow-sm transition-all duration-200 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/45"
              >
                <div className="relative aspect-[5/6] overflow-hidden bg-slate-900">
                  {item.coverUrl ? (
                    <ImageWithFallback
                      src={item.coverUrl}
                      alt={item.title}
                      showSkeleton
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[#151420] text-[#C4B5FD]">
                      <Copy className="h-10 w-10 opacity-70" aria-hidden="true" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08080C]/85 via-transparent to-transparent" />
                  <span className="absolute top-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    {item.hasPerson ? 'Com estilo e pose' : 'Só ambiente e luz'}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Cenário salvo</p>
                    <h2 className="mt-1 font-display text-base font-semibold text-slate-950 dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-sm text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                      {item.description || item.environment}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/criar?modo=copiar&cenarioSalvo=${item.id}`}
                      className="flex-1 inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                    >
                      Abrir prompt
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeleteSaved(item.id)}
                      aria-label={`Excluir cenário ${item.title}`}
                      className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 text-slate-600 hover:border-red-500 hover:bg-red-50 hover:text-red-700 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:border-red-500/60 dark:hover:bg-red-500/15 dark:hover:text-red-300 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <>
          {/* Filters & Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {/* Mobile category trigger */}
              <button
                type="button"
                data-testid="mobile-category-filter-trigger"
                aria-expanded={mobileFilterOpen}
                aria-haspopup="dialog"
                onClick={() => setMobileFilterOpen(true)}
                className={`sm:hidden flex-1 min-w-0 min-h-[42px] px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium transition-colors ${
                  selectedCategory !== 'all'
                    ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/15 dark:text-white'
                    : 'border-slate-300 bg-white text-slate-900 dark:border-white/15 dark:bg-[#17171F] dark:text-white'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  <span className="truncate">{activeCategoryName}</span>
                </span>
                <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>

              {/* Desktop category select */}
              <div className="hidden sm:flex items-center gap-2">
                <label
                  htmlFor="scenarios-category"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-[#A1A1AA]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                  Categoria:
                </label>
                <div className="relative">
                  <select
                    id="scenarios-category"
                    value={selectedCategory}
                    onChange={(e) => handleCategorySelect(e.target.value)}
                    className="min-h-[38px] pl-3 pr-8 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-medium text-slate-900 dark:bg-[#17171F] dark:border-white/15 dark:text-white appearance-none cursor-pointer"
                  >
                    <option value="all">Todas ({mergedScenarios.length})</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} ({categoryCounts[cat.id] || 0})
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-600 dark:text-[#A1A1AA] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                </div>
              </div>

              {/* Sort select */}
              <div className="relative">
                <label htmlFor="scenarios-sort" className="sr-only">
                  Ordenar prompts por
                </label>
                <select
                  id="scenarios-sort"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PromptSortBy)}
                  className="min-h-[38px] pl-3 pr-8 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-medium text-slate-900 dark:bg-[#17171F] dark:border-white/15 dark:text-white appearance-none cursor-pointer"
                >
                  <option value="random">Aleatório</option>
                  <option value="recent">Mais recentes</option>
                  <option value="copied">Mais copiados</option>
                  <option value="favorited">Mais favoritados</option>
                  <option value="az">A – Z</option>
                </select>
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-600 dark:text-[#A1A1AA] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              </div>
            </div>

            {/* Filter toggles */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={freeOnly}
                onClick={() => setFreeOnly((v) => !v)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                  freeOnly
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#17171F] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                }`}
              >
                Só gratuitos
              </button>

              {user && (
                <button
                  type="button"
                  aria-pressed={favoritesOnly}
                  onClick={() => setFavoritesOnly((v) => !v)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    favoritesOnly
                      ? 'border-rose-600 bg-rose-600 text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-[#17171F] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${favoritesOnly ? 'fill-current' : ''}`} aria-hidden="true" />
                  <span>Meus favoritos ({libraryState.favoriteIds.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Grid */}
          {catalogLoading ? (
            <MediaCardSkeletonGrid
              count={8}
              aspectClassName="aspect-[5/6]"
              columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              showFooterLines
              showActionBar
              testId="prompts-catalog-skeleton"
            />
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-12 text-center space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                Nenhum prompt encontrado
              </h2>
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto">
                Nenhum cenário corresponde aos filtros atuais. Limpe os filtros ou crie um prompt a partir de qualquer foto.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-5 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                >
                  Limpar filtros
                </button>
                <Link
                  to="/criar?modo=copiar"
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Criar prompt por foto
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {filtered.slice(0, visibleCount).map((scenario, idx) => {
                const unlocked = canAccessScenarioPrompt(effectivePlanId, scenario);
                const isFav = libraryState.favoriteIds.includes(scenario.id);
                const copies =
                  (scenario.copyCount ?? 0) +
                  (libraryState.copyDeltaByPromptId[scenario.id] ?? 0);

                return (
                  <article
                    key={scenario.id}
                    style={{ animationDelay: `${Math.min(idx, 11) * 35}ms` }}
                    className="pf-card-enter group rounded-2xl border border-slate-300 pf-card-surface dark:border-white/10 overflow-hidden flex flex-col shadow-sm transition-all duration-200 ease-out hover:scale-[1.01] hover:shadow-xl hover:shadow-[#7C3AED]/15 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/45"
                  >
                    <div className="relative aspect-[5/6] overflow-hidden bg-slate-900">
                      <ImageWithFallback
                        src={scenario.image}
                        alt={scenario.title}
                        showSkeleton
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#08080C]/85 via-transparent to-transparent" />

                      {/* Top status badge */}
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        {scenario.isPromptOfTheDay && (
                          <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                            Prompt do dia
                          </span>
                        )}
                        {scenario.isFree && !scenario.isPromptOfTheDay && (
                          <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                            Grátis esta semana
                          </span>
                        )}
                        {!unlocked && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            {scenario.isProExclusive ? 'PRO' : 'Assinante'}
                          </span>
                        )}
                      </div>

                      {/* Favorite quick heart */}
                      <button
                        type="button"
                        aria-label={isFav ? `Remover ${scenario.title} dos favoritos` : `Favoritar ${scenario.title}`}
                        onClick={() => handleToggleFavorite(scenario.id)}
                        className={`absolute top-3 right-3 inline-flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-xs transition-colors ${
                          isFav
                            ? 'bg-rose-600 text-white'
                            : 'bg-black/55 text-white/90 hover:bg-black/80'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>

                      <div className="absolute inset-x-0 bottom-0 p-3.5 flex items-center justify-between gap-2 text-[11px] text-[#E4E4E7]">
                        <span className="truncate">{scenario.categoryName}</span>
                        {copies >= 5 ? (
                          <span className="font-mono-num shrink-0">{copies} cópias</span>
                        ) : isScenarioNew(scenario.createdAt, undefined, 7) ? (
                          <span className="shrink-0 rounded-md bg-[#7C3AED] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">
                            Novo
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                          {scenario.title}
                        </h2>
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                          {unlocked
                            ? buildScenarioSummaryPrompt(scenario)
                            : scenario.description}
                        </p>
                      </div>

                      {!user ? (
                        <button
                          type="button"
                          onClick={() => navigate('/login?modo=cadastro', { state: { from: '/prompts' } })}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-sm hover:brightness-110 transition-all"
                        >
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Entrar para copiar</span>
                        </button>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() => handleOpenScenarioModal(scenario)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-sm hover:brightness-110 transition-all"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Ver e copiar prompt</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenScenarioModal(scenario)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                        >
                          <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Assine para liberar</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {filtered.length > visibleCount && (
            <div ref={loadMoreRef} className="flex flex-col items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:opacity-90 transition-opacity"
              >
                Mostrar mais prompts
              </button>
              <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Mostrando {Math.min(visibleCount, filtered.length)} de {filtered.length}
              </span>
            </div>
          )}
        </>
      )}

      {/* Mobile category picker bottom sheet */}
      {mobileFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtrar prompts por categoria"
          className="fixed inset-0 z-50 sm:hidden bg-black/60 backdrop-blur-sm flex items-end"
          onClick={() => setMobileFilterOpen(false)}
        >
          <div
            className="w-full rounded-t-3xl bg-white dark:bg-[#12121A] border-t border-slate-300 dark:border-white/15 max-h-[80vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-white/20 mx-auto mt-3 mb-1 shrink-0"
            />
            <div className="px-5 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Filtrar por categoria
                </h2>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {categories.length} categorias disponíveis
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar filtro de categorias"
                onClick={() => setMobileFilterOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-4 py-3 space-y-1.5 pb-6">
              <button
                type="button"
                onClick={() => handleCategorySelect('all')}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors ${
                  selectedCategory === 'all'
                    ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
                    : 'bg-slate-50 text-slate-900 hover:bg-slate-100 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/10'
                }`}
              >
                <span>Todas as categorias</span>
                <span className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-xs font-mono-num ${
                      selectedCategory === 'all' ? 'text-white/90' : 'text-slate-500 dark:text-[#A1A1AA]'
                    }`}
                  >
                    {mergedScenarios.length}
                  </span>
                  {selectedCategory === 'all' && <Check className="w-4 h-4" aria-hidden="true" />}
                </span>
              </button>

              {categories.map((cat) => {
                const active = selectedCategory === cat.id;
                const count = categoryCounts[cat.id] || 0;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategorySelect(cat.id)}
                    className={`w-full min-h-[46px] px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
                        : 'bg-slate-50 text-slate-900 hover:bg-slate-100 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    <span className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-mono-num ${
                          active ? 'text-white/90' : 'text-slate-500 dark:text-[#A1A1AA]'
                        }`}
                      >
                        {count}
                      </span>
                      {active && <Check className="w-4 h-4" aria-hidden="true" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Prompt Detail Modal with Chatbot + Version History */}
      {selectedScenario && (
        <PromptDetailModal
          scenario={selectedScenario}
          allScenarios={mergedScenarios}
          user={user}
          libraryState={libraryState}
          onUpdateLibraryState={setLibraryState}
          onSelectScenario={handleOpenScenarioModal}
          onClose={handleCloseScenarioModal}
        />
      )}
    </div>
  );
}
