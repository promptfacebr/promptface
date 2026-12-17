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
import { BlurredContainImage } from '../components/BlurredContainImage';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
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


  // Banner do plano Básico para usuário gratuito: "Ver depois" fecha só
  // nesta sessão; "Não quero mais que apareça" fecha para sempre aqui.
  const [upgradeBannerDismissed, setUpgradeBannerDismissed] = useState(() => {
    try {
      return (
        window.localStorage.getItem('pf-upgrade-banner-hidden') === '1' ||
        window.sessionStorage.getItem('pf-upgrade-banner-later') === '1'
      );
    } catch {
      return false;
    }
  });
  const [upgradeBannerOptionsOpen, setUpgradeBannerOptionsOpen] = useState(false);
  const showUpgradeBanner =
    Boolean(user) && effectivePlanId === 'free_trial' && !upgradeBannerDismissed;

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
        title: 'A exportação em PDF está disponível no plano Básico.',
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

  const hasActiveFilters =
    (activeTab === 'catalog' &&
      (selectedCategory !== 'all' || freeOnly || favoritesOnly || sortBy !== 'random')) ||
    Boolean(query.trim());

  const canPdf = canExportPromptsPdf(effectivePlanId);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* Header + Dynamic Prompt Counter */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-4">
        <div className="min-w-0">
          <p className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-violet-700 dark:text-[#C4B5FD]">
            {catalogLoading
              ? 'Biblioteca de prompts atualizada'
              : formatPromptCounterText(mergedScenarios.length)}
          </p>
          <h1 className="mt-0.5 font-display text-2xl sm:text-[30px] font-bold tracking-tight text-slate-950 dark:text-white leading-tight">
            Biblioteca de Prompts
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canPdf ? (
            <button
              type="button"
              onClick={handleExportAllFavoritesPdf}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 hover:border-slate-300 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <FileDown className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              <span>Exportar prompts em PDF</span>
            </button>
          ) : !user ? (
            <Link
              to="/login?modo=cadastro"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-violet-600/30 bg-violet-50/90 px-4 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {catalogLoading
                  ? 'Entrar para liberar todos'
                  : `Entrar para liberar todos (${mergedScenarios.length})`}
              </span>
            </Link>
          ) : (
            <Link
              to="/planos"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-violet-600/30 bg-violet-50/90 px-4 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 transition-colors whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {catalogLoading
                  ? 'Assinar para liberar todos'
                  : `Assinar para liberar todos (${mergedScenarios.length})`}
              </span>
            </Link>
          )}
        </div>
      </div>


      {/* Banner do plano Básico — só para usuário logado no gratuito */}
      {activeTab === 'catalog' && showUpgradeBanner && (
        <section
          aria-label="Plano Básico"
          className="relative rounded-2xl border border-violet-300 bg-violet-50 dark:border-[#8B5CF6]/40 dark:bg-[#17122B] px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 pr-8 sm:pr-0">
            <p className="text-sm font-bold text-slate-950 dark:text-white">
              Libere todos os prompts por apenas R$ 9,90/mês
            </p>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA] leading-snug">
              Com o plano Básico você acessa a biblioteca completa e a Comunidade.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to="/planos"
              className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-[#7C3AED] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] transition-colors whitespace-nowrap"
            >
              Assinar o Básico
            </Link>
          </div>
          <button
            type="button"
            aria-label="Fechar aviso do plano Básico"
            aria-expanded={upgradeBannerOptionsOpen}
            onClick={() => setUpgradeBannerOptionsOpen((v) => !v)}
            className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-violet-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          {upgradeBannerOptionsOpen && (
            <div className="absolute right-2.5 top-11 z-20 w-60 max-w-[calc(100vw-3rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-white/10 dark:bg-[#1A1A25]">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.sessionStorage.setItem('pf-upgrade-banner-later', '1');
                  } catch { /* ignora */ }
                  setUpgradeBannerDismissed(true);
                }}
                className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-white dark:hover:bg-white/10 transition-colors"
              >
                Ver depois
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.setItem('pf-upgrade-banner-hidden', '1');
                  } catch { /* ignora */ }
                  setUpgradeBannerDismissed(true);
                }}
                className="flex w-full items-center rounded-lg px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:text-white dark:hover:bg-white/10 transition-colors"
              >
                Não quero mais que apareça
              </button>
            </div>
          )}
        </section>
      )}

      {/* GRÁTIS ESTA SEMANA: faixa compacta para liberar a primeira dobra */}
      {activeTab === 'catalog' && !catalogLoading && showFreeWeekBanner && (
        <section
          aria-label="Prompts grátis desta semana"
          className="rounded-2xl border border-emerald-600/30 bg-gradient-to-r from-emerald-50 via-white to-teal-50/70 dark:border-emerald-500/25 dark:from-[#0C1F18] dark:via-[#12141C] dark:to-[#0E1B22] px-4 py-3 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 shadow-xs"
        >
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs sm:text-sm font-bold text-slate-950 dark:text-white">
              Grátis esta semana: 10 prompts liberados
            </p>
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-snug">
              Copie os 10 prompts com selo verde sem assinar.
              {freeWeekDaysLeft !== null &&
                (freeWeekDaysLeft === 1
                  ? ' Último dia — amanhã entram 10 novos.'
                  : ` Trocam em ${freeWeekDaysLeft} dias (segunda-feira).`)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setFreeOnly((v) => !v)}
            className="shrink-0 inline-flex min-h-[38px] items-center justify-center rounded-xl bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 transition-colors whitespace-nowrap"
          >
            {freeOnly ? 'Mostrar todos' : 'Ver os 10 grátis'}
          </button>
        </section>
      )}

      {/* PROMPT DO DIA SPOTLIGHT — compacto no mobile para o catálogo aparecer na 1a dobra */}
      {activeTab === 'catalog' && !catalogLoading && promptOfTheDay && (
        <section
          aria-label="Prompt do dia liberado"
          className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-50/90 via-white to-fuchsia-50/60 dark:border-[#8B5CF6]/35 dark:from-[#19132B] dark:via-[#14141E] dark:to-[#1D1126] p-3.5 sm:p-4 grid grid-cols-[76px_1fr] md:grid-cols-[118px_1fr] gap-x-3.5 gap-y-3 sm:gap-5 items-center shadow-xs"
        >
          <div className="md:row-span-2 aspect-[4/5] w-full rounded-xl overflow-hidden border border-slate-200 dark:border-white/10">
            <BlurredContainImage
              src={promptOfTheDay.image}
              alt={promptOfTheDay.title}
              fill
              showSkeleton
            />
          </div>

          <div className="min-w-0 space-y-1 sm:space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold text-white whitespace-nowrap">
                Prompt do dia · Liberado hoje
              </span>
              <span className="text-xs text-slate-600 dark:text-[#A1A1AA] truncate">
                {promptOfTheDay.categoryName}
              </span>
            </div>

            <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug line-clamp-2 sm:line-clamp-none">
              {promptOfTheDay.title}
            </h2>

            <p className="text-xs sm:text-sm text-slate-700 dark:text-[#D4D4D8] line-clamp-1 sm:line-clamp-2">
              {buildScenarioSummaryPrompt(promptOfTheDay)}
            </p>
          </div>

          <div className="col-span-2 md:col-span-1 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={copiedPotd}
              onClick={() => void handleCopyPromptOfTheDay()}
              className="flex-1 sm:flex-initial inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:brightness-110 transition-all disabled:opacity-80 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {copiedPotd ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Copiado!</span>
                </>
              ) : user ? (
                <>
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Copiar Prompt do dia</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Entrar para copiar</span>
                </>
              )}
            </button>
            {!user ? (
              <button
                type="button"
                onClick={() => navigate('/login?modo=cadastro', { state: { from: '/prompts' } })}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 dark:border-white/15 dark:bg-[#1A1A25] dark:text-white dark:hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Personalizar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenScenarioModal(promptOfTheDay)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 sm:px-4 py-1.5 text-xs font-semibold text-slate-900 hover:bg-slate-50 dark:border-white/15 dark:bg-[#1A1A25] dark:text-white dark:hover:bg-white/10 transition-colors whitespace-nowrap"
              >
                <span>Abrir no chatbot</span>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Abas (quando logado) + Barra unificada de Busca e Filtros */}
      <div className="space-y-3">
        {user && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div
              role="tablist"
              aria-label="Tipo de biblioteca"
              className="grid grid-cols-2 sm:inline-flex rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-white/10 dark:bg-white/[0.04] w-full sm:w-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => handleTabSwitch('catalog')}
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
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
                className={`inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'saved'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Criados por foto ({myScenarios.length})</span>
              </button>
            </div>

            <div className="hidden sm:flex items-center gap-3 text-xs text-slate-600 dark:text-[#A1A1AA] font-mono-num">
              <span>
                {activeTab === 'saved'
                  ? `Exibindo ${filteredSavedScenarios.length} ${
                      filteredSavedScenarios.length === 1 ? 'prompt criado' : 'prompts criados'
                    }`
                  : catalogLoading
                  ? 'Carregando prompts...'
                  : `Exibindo ${filtered.length} prompts`}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="font-sans font-medium text-violet-700 dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          </div>
        )}

        {/* Barra única de busca, categoria, ordenação e filtros rápidos */}
        <div className="rounded-2xl border border-slate-200/90 bg-white/90 dark:border-white/10 dark:bg-[#12121A]/90 p-2.5 sm:p-3 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            {/* Search input — placeholder conciso para caber com folga até em 360px */}
            <div className="relative flex-1 min-w-0 lg:min-w-[320px]">
              <Search
                className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
                    : 'Buscar prompt (ex.: Dubai, CEO)'
                }
                className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-950 placeholder:text-slate-500 dark:bg-[#191924] dark:border-white/10 dark:text-white dark:placeholder:text-[#A1A1AA]/70 focus:outline-none focus:border-[#8B5CF6] focus:ring-2 focus:ring-[#8B5CF6]/25 transition-[border-color,box-shadow]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {activeTab === 'catalog' && (
              <div className="flex flex-wrap items-center gap-2">
                {/* Mobile category trigger + Sort em 1 linha */}
                <div className="flex sm:hidden items-center gap-2 w-full">
                  <button
                    type="button"
                    data-testid="mobile-category-filter-trigger"
                    aria-expanded={mobileFilterOpen}
                    aria-haspopup="dialog"
                    onClick={() => setMobileFilterOpen(true)}
                    className={`flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs font-medium transition-colors ${
                      selectedCategory !== 'all'
                        ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/15 dark:text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-900 dark:border-white/10 dark:bg-[#191924] dark:text-white'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                      <span className="truncate">{activeCategoryName}</span>
                    </span>
                    <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </button>

                  <div className="relative shrink-0">
                    <label htmlFor="scenarios-sort-mobile" className="sr-only">
                      Ordenar prompts por
                    </label>
                    <select
                      id="scenarios-sort-mobile"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as PromptSortBy)}
                      className="min-h-[42px] pl-3 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 dark:bg-[#191924] dark:border-white/10 dark:text-white appearance-none cursor-pointer"
                    >
                      <option value="random">Aleatório</option>
                      <option value="recent">Mais recentes</option>
                      <option value="copied">Mais copiados</option>
                      <option value="favorited">Mais favoritados</option>
                      <option value="az">A – Z</option>
                    </select>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 dark:text-[#A1A1AA] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* Desktop category + sort */}
                <div className="hidden sm:flex items-center gap-2">
                  <div className="relative">
                    <label htmlFor="scenarios-category" className="sr-only">
                      Filtrar por categoria
                    </label>
                    <SlidersHorizontal className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                    <select
                      id="scenarios-category"
                      value={selectedCategory}
                      onChange={(e) => handleCategorySelect(e.target.value)}
                      className="min-h-[42px] pl-8 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 dark:bg-[#191924] dark:border-white/10 dark:text-white appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-white/20 transition-[border-color,box-shadow]"
                    >
                      <option value="all">Todas categorias ({mergedScenarios.length})</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name} ({categoryCounts[cat.id] || 0})
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-[#A1A1AA] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>

                  <div className="relative">
                    <label htmlFor="scenarios-sort" className="sr-only">
                      Ordenar prompts por
                    </label>
                    <select
                      id="scenarios-sort"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as PromptSortBy)}
                      className="min-h-[42px] pl-3 pr-8 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 dark:bg-[#191924] dark:border-white/10 dark:text-white appearance-none cursor-pointer hover:border-slate-300 dark:hover:border-white/20 transition-[border-color,box-shadow]"
                    >
                      <option value="random">Aleatório</option>
                      <option value="recent">Mais recentes</option>
                      <option value="copied">Mais copiados</option>
                      <option value="favorited">Mais favoritados</option>
                      <option value="az">A – Z</option>
                    </select>
                    <ArrowUpDown className="w-3.5 h-3.5 text-slate-500 dark:text-[#A1A1AA] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                  </div>
                </div>

                {/* Quick Filter Toggles + mobile count balance */}
                <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={freeOnly}
                      onClick={() => setFreeOnly((v) => !v)}
                      className={`min-h-[38px] sm:min-h-[42px] px-3.5 py-1.5 sm:py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        freeOnly
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#191924] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                      }`}
                    >
                      Só gratuitos
                    </button>

                    {user && (
                      <button
                        type="button"
                        aria-pressed={favoritesOnly}
                        onClick={() => setFavoritesOnly((v) => !v)}
                        className={`inline-flex items-center gap-1.5 min-h-[38px] sm:min-h-[42px] px-3.5 py-1.5 sm:py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          favoritesOnly
                            ? 'border-rose-600 bg-rose-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#191924] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 shrink-0 ${favoritesOnly ? 'fill-current' : ''}`} aria-hidden="true" />
                        <span>Favoritos ({libraryState.favoriteIds.length})</span>
                      </button>
                    )}
                  </div>

                  <span className="sm:hidden text-[11px] font-mono-num text-slate-600 dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
                    {catalogLoading ? 'Carregando...' : `${filtered.length} prompts`}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Contador de resultados + Limpar filtros (desktop deslogado ou reset no mobile) */}
        <div
          className={`flex items-center justify-between gap-3 px-0.5 text-xs text-slate-600 dark:text-[#A1A1AA] ${
            activeTab === 'catalog'
              ? hasActiveFilters
                ? user
                  ? 'sm:hidden'
                  : ''
                : user
                ? 'hidden'
                : 'hidden sm:flex'
              : user
              ? 'sm:hidden'
              : ''
          }`}
        >
          <span className="font-mono-num">
            {activeTab === 'saved'
              ? `Exibindo ${filteredSavedScenarios.length} ${
                  filteredSavedScenarios.length === 1 ? 'prompt criado' : 'prompts criados'
                }`
              : catalogLoading
              ? 'Carregando prompts...'
              : `Exibindo ${filtered.length} prompts`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="font-medium text-violet-700 dark:text-[#C4B5FD] hover:underline whitespace-nowrap"
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      {activeTab === 'saved' && user ? (
        loadingSaved ? (
          <MediaCardSkeletonGrid
            count={4}
            aspectClassName="aspect-[4/5]"
            columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
            showFooterLines
            showActionBar
            testId="saved-prompts-skeleton"
          />
        ) : filteredSavedScenarios.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-10 sm:p-12 text-center space-y-4">
            <Bookmark className="h-8 w-8 mx-auto text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              {myScenarios.length === 0
                ? 'Você ainda não criou prompts a partir de fotos'
                : 'Nenhum prompt criado por foto encontrado'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA] max-w-md mx-auto">
              {myScenarios.length === 0
                ? 'Os prompts que você salvar aparecem aqui para reutilizar quando quiser.'
                : 'Limpe a busca para visualizar todos os seus prompts criados por foto.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="px-5 py-2.5 rounded-xl border border-violet-600/40 text-xs font-semibold text-violet-900 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                >
                  Limpar busca
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {filteredSavedScenarios.map((item) => (
              <article
                key={item.id}
                className="group rounded-2xl border border-slate-200/90 pf-card-surface dark:border-white/10 overflow-hidden flex flex-col transition-all duration-200 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/45"
              >
                <div className="relative aspect-[4/5] overflow-hidden bg-slate-100 dark:bg-[#12121B]">
                  {item.coverUrl ? (
                    <BlurredContainImage
                      src={item.coverUrl}
                      alt={item.title}
                      fill
                      showSkeleton
                      loading="lazy"
                      decoding="async"
                      imageClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-100 dark:bg-[#151420] text-violet-700 dark:text-[#C4B5FD]">
                      <Copy className="h-10 w-10 opacity-70" aria-hidden="true" />
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                  <span className="absolute top-3 left-3 rounded-md bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-xs">
                    {item.hasPerson ? 'Com estilo e pose' : 'Só ambiente e luz'}
                  </span>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">Cenário salvo</p>
                    <h2 className="mt-1 font-display text-[15px] font-semibold text-slate-950 dark:text-white leading-snug">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-xs sm:text-[13px] text-slate-600 dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                      {item.description || item.environment}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Link
                      to={`/criar?modo=copiar&cenarioSalvo=${item.id}`}
                      className="flex-1 inline-flex min-h-[40px] items-center justify-center px-4 py-2 rounded-xl border border-violet-600/40 text-xs font-semibold text-violet-900 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors whitespace-nowrap"
                    >
                      Abrir prompt
                    </Link>
                    <button
                      type="button"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeleteSaved(item.id)}
                      aria-label={`Excluir cenário ${item.title}`}
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:border-red-500 hover:bg-red-50 hover:text-red-700 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:border-red-500/60 dark:hover:bg-red-500/15 dark:hover:text-red-300 disabled:opacity-50 transition-colors"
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
          {/* Grid */}
          {catalogLoading ? (
            <MediaCardSkeletonGrid
              count={8}
              aspectClassName="aspect-[4/5]"
              columnsClassName="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
              showFooterLines
              showActionBar
              testId="prompts-catalog-skeleton"
            />
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F] p-10 sm:p-12 text-center space-y-4">
              <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                Nenhum prompt encontrado
              </h2>
              <p className="text-sm text-slate-600 dark:text-[#A1A1AA] max-w-md mx-auto">
                Nenhum cenário corresponde aos filtros atuais. Limpe os filtros para ver toda a biblioteca.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-5 py-2.5 rounded-xl border border-violet-600/40 text-xs font-semibold text-violet-900 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                >
                  Limpar filtros
                </button>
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
                    style={{ animationDelay: `${Math.min(idx, 11) * 30}ms` }}
                    className="pf-card-enter group rounded-2xl border border-slate-200/90 pf-card-surface dark:border-white/10 overflow-hidden flex flex-col transition-all duration-200 ease-out hover:border-violet-500/45 dark:hover:border-[#8B5CF6]/50 hover:shadow-lg hover:shadow-violet-950/10"
                  >
                    <div className="relative aspect-[4/5] overflow-hidden bg-slate-100 dark:bg-[#12121B]">
                      <BlurredContainImage
                        src={scenario.image}
                        alt={scenario.title}
                        fill
                        showSkeleton
                        loading={idx < 4 ? 'eager' : 'lazy'}
                        decoding="async"
                        imageClassName="transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                      {/* Top status badge — conciso, 1 marcador principal */}
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        {scenario.isPromptOfTheDay ? (
                          <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                            Prompt do dia
                          </span>
                        ) : scenario.isFree ? (
                          <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                            Grátis
                          </span>
                        ) : !unlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white backdrop-blur-xs">
                            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {'Assinante'}
                          </span>
                        ) : null}
                      </div>

                      {/* Favorite quick heart */}
                      <button
                        type="button"
                        aria-label={isFav ? `Remover ${scenario.title} dos favoritos` : `Favoritar ${scenario.title}`}
                        onClick={() => handleToggleFavorite(scenario.id)}
                        className={`absolute top-2.5 right-2.5 inline-flex h-9 w-9 items-center justify-center rounded-full backdrop-blur-xs transition-colors ${
                          isFav
                            ? 'bg-rose-600 text-white'
                            : 'bg-black/55 text-white/90 hover:bg-black/80'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} aria-hidden="true" />
                      </button>

                      {/* Metadata sobre o scrim inferior */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3.5 flex items-center justify-between gap-2 text-[11px] text-white/90">
                        <span className="truncate font-medium">{scenario.categoryName}</span>
                        {copies >= 5 ? (
                          <span className="font-mono-num shrink-0 text-white/85">{copies} cópias</span>
                        ) : isScenarioNew(scenario.createdAt, undefined, 7) ? (
                          <span className="shrink-0 rounded bg-[#7C3AED] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                            Novo
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <h2 className="font-display text-[15px] font-semibold text-slate-950 dark:text-white leading-snug">
                          {scenario.title}
                        </h2>
                        <p className="text-xs sm:text-[13px] text-slate-600 dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                          {unlocked
                            ? buildScenarioSummaryPrompt(scenario)
                            : scenario.description}
                        </p>
                      </div>

                      {!user ? (
                        <button
                          type="button"
                          onClick={() => navigate('/login?modo=cadastro', { state: { from: '/prompts' } })}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white shadow-xs hover:brightness-110 transition-all whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Entrar para copiar</span>
                        </button>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() => handleOpenScenarioModal(scenario)}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white shadow-xs hover:brightness-110 transition-all whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Ver e copiar prompt</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenScenarioModal(scenario)}
                          className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-violet-600/35 bg-violet-50/60 text-xs font-semibold text-violet-900 hover:bg-violet-100 dark:border-[#7C3AED]/70 dark:bg-transparent dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Assinar para liberar</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {filtered.length > visibleCount && (
            <div ref={loadMoreRef} className="flex flex-col items-center gap-2 pt-3">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                className="min-h-[42px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white hover:brightness-110 transition-all"
              >
                Mostrar mais prompts
              </button>
              <span className="text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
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
