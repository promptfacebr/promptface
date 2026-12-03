import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark,
  Check,
  ChevronDown,
  Copy,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { filterScenarios } from '../shared/rules';
import { useCatalog } from '../shared/useCatalog';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  deleteUserScenario,
  listUserScenarios,
  type UserScenarioItem,
} from '../lib/db';
import { ImageWithFallback } from '../components/ImageWithFallback';

export function ScenariosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCat = searchParams.get('categoria') || 'all';
  const initialTab = searchParams.get('aba') === 'meus' ? 'saved' : 'catalog';

  const { user } = useAuth();
  const { addToast } = useToast();
  const { categories, scenarios } = useCatalog();
  const [activeTab, setActiveTab] = useState<'catalog' | 'saved'>(initialTab);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [query, setQuery] = useState('');
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [myScenarios, setMyScenarios] = useState<UserScenarioItem[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const paramCat = searchParams.get('categoria') || 'all';
    setSelectedCategory(paramCat);
    if (searchParams.get('aba') === 'meus' && user) {
      setActiveTab('saved');
    } else if (searchParams.get('aba') !== 'meus') {
      setActiveTab('catalog');
    }
  }, [searchParams, user]);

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

  const activeScenarios = useMemo(
    () => scenarios.filter((s) => s.active !== false),
    [scenarios]
  );

  const filtered = useMemo(
    () => filterScenarios(activeScenarios, selectedCategory, query),
    [activeScenarios, selectedCategory, query]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of activeScenarios) {
      counts[s.categoryId] = (counts[s.categoryId] || 0) + 1;
    }
    return counts;
  }, [activeScenarios]);

  const activeCategoryName = useMemo(() => {
    if (selectedCategory === 'all') return `Todas (${activeScenarios.length})`;
    return categories.find((c) => c.id === selectedCategory)?.name || 'Todas';
  }, [categories, activeScenarios.length, selectedCategory]);

  const handleCategorySelect = (catId: string) => {
    setSelectedCategory(catId);
    if (catId === 'all') {
      searchParams.delete('categoria');
    } else {
      searchParams.set('categoria', catId);
    }
    setSearchParams(searchParams, { replace: true });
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

  const clearFilters = () => {
    setQuery('');
    handleCategorySelect('all');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-4 sm:space-y-5">
      <h1 className="sr-only">Cenários</h1>

      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {user && (
            <div
              role="tablist"
              aria-label="Tipo de cenários"
              className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.04]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'catalog'}
                onClick={() => handleTabSwitch('catalog')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'catalog'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Catálogo ({activeScenarios.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'saved'}
                onClick={() => handleTabSwitch('saved')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeTab === 'saved'
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Meus cenários salvos ({myScenarios.length})</span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-3 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            <span>
              {activeTab === 'saved'
                ? `Exibindo ${filteredSavedScenarios.length} ${
                    filteredSavedScenarios.length === 1 ? 'cenário salvo' : 'cenários salvos'
                  }`
                : `Exibindo ${filtered.length} cenários`}
            </span>
            {((activeTab === 'catalog' && selectedCategory !== 'all') || query) && (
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
            Buscar cenários por título, tema ou categoria
          </label>
          <input
            id="scenarios-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeTab === 'saved'
                ? 'Buscar nos meus cenários salvos...'
                : 'Buscar cenário (ex.: Dubai, CEO, Paris)'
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div
                key={idx}
                className="h-80 rounded-2xl border border-slate-200 bg-slate-100 animate-pulse dark:border-white/10 dark:bg-white/[0.04]"
              />
            ))}
          </div>
        ) : filteredSavedScenarios.length === 0 ? (
          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-10 sm:p-12 text-center space-y-4">
            <Bookmark className="h-8 w-8 mx-auto text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
              {myScenarios.length === 0
                ? 'Você ainda não salvou cenários personalizados'
                : 'Nenhum cenário salvo encontrado'}
            </h2>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto">
              {myScenarios.length === 0
                ? 'No modo Copiar foto você pode analisar qualquer referência e salvar o cenário aqui para reutilizar quantas vezes quiser.'
                : 'Limpe a busca para visualizar todos os seus cenários salvos.'}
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
                <span>Extrair cenário de uma foto</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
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

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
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
                      Usar cenário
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
      {/* Mobile: compact category selector trigger (replaces 8 rows of wrapped buttons) */}
      <div className="flex sm:hidden items-center gap-2">
        <button
          type="button"
          data-testid="mobile-category-filter-trigger"
          aria-expanded={mobileFilterOpen}
          aria-haspopup="dialog"
          onClick={() => setMobileFilterOpen(true)}
          className={`flex-1 min-w-0 min-h-[44px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-sm transition-colors ${
            selectedCategory !== 'all'
              ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/15 dark:text-white'
              : 'border-slate-300 bg-white text-slate-900 dark:border-white/15 dark:bg-[#17171F] dark:text-white'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal
              className="w-4 h-4 shrink-0 text-violet-700 dark:text-[#A855F7]"
              aria-hidden="true"
            />
            <span className="text-slate-600 dark:text-[#A1A1AA] shrink-0">Categoria:</span>
            <span className="font-semibold truncate">{activeCategoryName}</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 shrink-0 text-slate-600 dark:text-[#A1A1AA] transition-transform ${
              mobileFilterOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {selectedCategory !== 'all' && (
          <button
            type="button"
            onClick={() => handleCategorySelect('all')}
            aria-label="Limpar categoria selecionada"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-300 bg-white text-slate-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Desktop / Tablet: Category tabs cleanly wrapped in rows */}
      <div
        role="tablist"
        aria-label="Categorias de cenários"
        className="hidden sm:flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          onClick={() => handleCategorySelect('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedCategory === 'all'
              ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
              : 'bg-white text-slate-800 border border-slate-300 hover:text-slate-950 hover:border-slate-500 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white'
          }`}
        >
          Todas ({activeScenarios.length})
        </button>

        {categories.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleCategorySelect(cat.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-gradient-to-r from-[#7C3AED] to-[#A855F7] text-white shadow-md shadow-[#7C3AED]/25'
                  : 'bg-white text-slate-800 border border-slate-300 hover:text-slate-950 hover:border-slate-500 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white'
              }`}
            >
              {cat.name}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-12 text-center space-y-4">
          <h2 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
            Nenhum cenário encontrado
          </h2>
          <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-md mx-auto">
            Não encontramos cenários com os filtros atuais. Você pode limpar os filtros ou usar o modo Criação Livre.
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
              to="/criar?modo=livre"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
            >
              Ir para Criação Livre
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((scenario, idx) => (
            <article
              key={scenario.id}
              style={{ animationDelay: `${Math.min(idx, 11) * 35}ms` }}
              className="pf-card-enter group rounded-2xl border border-slate-300 pf-card-surface dark:border-white/10 overflow-hidden flex flex-col shadow-sm transition-all duration-200 ease-out hover:scale-[1.02] hover:shadow-xl hover:shadow-[#7C3AED]/15 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/45 dark:hover:shadow-[#8B5CF6]/20"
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
                <span className="absolute bottom-3 left-4 text-[11px] text-[#E4E4E7]">
                  Demonstração · Foto gerada por IA
                </span>
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">{scenario.categoryName}</p>
                  <h2 className="mt-1 font-display text-base font-semibold text-slate-950 dark:text-white">
                    {scenario.title}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                    {scenario.description}
                  </p>
                </div>

                <Link
                  to={`/criar?cenario=${scenario.id}`}
                  className="inline-flex items-center justify-center px-4 py-3 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                >
                  Usar este cenário
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
        </>
      )}

      {/* Mobile category picker bottom sheet */}
      {mobileFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtrar cenários por categoria"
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
                    {activeScenarios.length}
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
    </div>
  );
}
