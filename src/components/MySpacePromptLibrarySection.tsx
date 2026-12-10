import { useEffect, useMemo, useState, type FormEvent } from 'react';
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
  Search,
  Send,
  Trash2,
  Vote,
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
  type CustomPromptRequestItem,
  type PromptLibraryStoreState,
} from '../shared/promptLibrary';
import { collectExportablePrompts, exportPromptsToPdf } from '../utils/exportPromptsPdf';
import { useToast } from '../context/ToastContext';
import { ImageWithFallback } from './ImageWithFallback';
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
  const { scenarios } = useCatalog();
  const [libraryState, setLibraryState] = useState<PromptLibraryStoreState>(() =>
    loadPromptLibraryState()
  );

  const effectivePlanId = planId ?? user?.planId;
  const canUseFolders = canUseFoldersAndCollections(effectivePlanId);
  const canPdf = canExportPromptsPdf(effectivePlanId);
  const canCustomRequest = canRequestCustomPrompt(effectivePlanId);
  const monthKey = getCurrentMonthKey();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('all');
  const [newFolderName, setNewFolderName] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedVersionsId, setExpandedVersionsId] = useState<string | null>(null);
  const [activeModalScenario, setActiveModalScenario] = useState<{
    scenario: ScenarioItem;
    overridePrompt?: string;
  } | null>(null);

  // PREMIUM custom prompt request form
  const [reqTitle, setReqTitle] = useState('');
  const [reqDetails, setReqDetails] = useState('');
  const [reqStyle, setReqStyle] = useState('');

  const persistState = (next: PromptLibraryStoreState) => {
    setLibraryState(next);
    savePromptLibraryState(next);
  };

  // Hidrata favoritos, pastas, versões do chatbot, votos e pedidos com os
  // dados do servidor (migração 29) na montagem. Junção por união, sem
  // perder o que só existe no local.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const server = await loadPromptLibraryStateFromSupabase();
      if (!alive || !server) return;
      setLibraryState((prev) => mergeServerLibrarySnapshot(prev, server));
    })();
    return () => {
      alive = false;
    };
  }, []);

  const mergedScenarios = useMemo(
    () =>
      applyScenarioOverrides(scenarios, libraryState.scenarioOverrides).filter(
        (s) => s.active !== false && s.status !== 'rascunho'
      ),
    [scenarios, libraryState.scenarioOverrides]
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

  const createdPromptsList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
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

    return [...localItems, ...dbItems].filter((item) => {
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.prompt.toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q)
      );
    });
  }, [libraryState.createdPrompts, userScenarios, searchQuery]);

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

  const votedIdsThisMonth = libraryState.votedNextScenariosByMonth[monthKey] ?? [];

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
      return;
    }
    persistState({
      ...libraryState,
      folders: [...libraryState.folders, clean],
    });
    setNewFolderName('');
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

  // Pedido personalizado (1/mês, PREMIUM): grava na tabela
  // custom_prompt_requests (migração 29) e usa o id do servidor na lista
  // local, para o admin conseguir entregar depois. Se o banco ainda não
  // tiver a tabela, segue só com o pedido local.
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
          // Já existe um pedido neste mês no servidor (ex.: outro aparelho):
          // não cria duplicata local.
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

  // Voto mensal nos próximos cenários: persiste em scenario_votes
  // (migração 29). O estado local é atualizado na hora (otimista) e a
  // escrita no servidor é best-effort.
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

  return (
    <div className="space-y-6">
      {/* KPIs + Ações rápidas */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4">
          <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Prompts favoritados</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {libraryState.favoriteIds.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4">
          <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Pastas / coleções</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {canUseFolders ? libraryState.folders.length : 'Essencial+'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4">
          <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Criados por foto</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {createdPromptsList.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4">
          <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Versões no chatbot</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {totalChatbotVersions}
          </p>
        </div>
      </div>

      {/* Barra de busca, filtro por pastas e exportação PDF */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-500 dark:text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar nos seus prompts favoritos, pastas ou criados..."
              aria-label="Buscar em Meus prompts"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs sm:text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/criar?modo=copiar"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-md shadow-[#7C3AED]/20 hover:brightness-110 whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Criar prompt de foto</span>
            </Link>

            {canPdf ? (
              <button
                type="button"
                onClick={handleExportAllPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-violet-600 hover:text-violet-800 dark:border-white/15 dark:bg-[#13121C] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap"
              >
                <FileDown className="w-4 h-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Exportar PDF</span>
              </button>
            ) : (
              <Link
                to="/planos"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-700 hover:border-violet-600 dark:border-white/15 dark:bg-[#13121C] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white transition-colors whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Exportar PDF (PRO)</span>
              </Link>
            )}
          </div>
        </div>

        {/* Pastas / Coleções (Essencial+) */}
        <div
          data-myspace-tour="folders"
          className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-[#A1A1AA]">
              Pastas e coleções
            </span>
            {!canUseFolders && (
              <Link
                to="/planos"
                className="text-xs font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
              >
                Liberar pastas no plano Essencial →
              </Link>
            )}
          </div>

          {canUseFolders ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedFolder('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  selectedFolder === 'all'
                    ? 'bg-violet-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#101018] dark:text-[#D4D4D8] dark:hover:text-white'
                }`}
              >
                Todas
              </button>
              <button
                type="button"
                onClick={() => setSelectedFolder('none')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  selectedFolder === 'none'
                    ? 'bg-violet-700 text-white'
                    : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#101018] dark:text-[#D4D4D8] dark:hover:text-white'
                }`}
              >
                Sem pasta
              </button>
              {libraryState.folders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setSelectedFolder(folder)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    selectedFolder === folder
                      ? 'bg-violet-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#101018] dark:text-[#D4D4D8] dark:hover:text-white'
                  }`}
                >
                  {folder}
                </button>
              ))}

              <form onSubmit={handleCreateFolder} className="inline-flex items-center gap-1.5 ml-auto">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nova pasta..."
                  aria-label="Nome da nova pasta"
                  className="w-36 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-violet-600/50 bg-violet-50 text-xs font-semibold text-violet-800 hover:bg-violet-100 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/25 transition-colors"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Criar</span>
                </button>
              </form>
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
              No plano Gratuito você pode favoritar prompts. Organize-os em pastas personalizadas assinando o plano Essencial ou superior.
            </p>
          )}
        </div>
      </div>

      {/* Prompts favoritados & editados */}
      <section data-myspace-tour="prompts" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
            Prompts salvos e editados ({savedCatalogPrompts.length})
          </h2>
          <Link
            to="/cenarios"
            className="text-xs font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
          >
            Explorar biblioteca →
          </Link>
        </div>

        {savedCatalogPrompts.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-white/15 pf-card-surface p-8 text-center space-y-3">
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
              Nenhum prompt salvo com esses filtros ainda. Favorite qualquer prompt na biblioteca ou personalize pelo chatbot.
            </p>
            <Link
              to="/cenarios"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
            >
              Ver prompts prontos
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
                  className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4 flex flex-col gap-3 shadow-sm dark:shadow-none"
                >
                  <div className="flex gap-3.5 items-start">
                    <div className="w-20 aspect-[3/4] rounded-xl overflow-hidden bg-slate-200 dark:bg-[#08080C] shrink-0">
                      <ImageWithFallback
                        src={sc.image}
                        alt={sc.title}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                          {sc.categoryName}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-md bg-violet-700/15 px-2 py-0.5 text-[10px] font-bold text-violet-800 dark:text-[#C4B5FD] font-mono-num">
                            v{latest.version} · {versions.length}{' '}
                            {versions.length === 1 ? 'versão' : 'versões'}
                          </span>
                          {isFav && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFavorite(sc.id)}
                              aria-label={`Remover ${sc.title} dos favoritos`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                            >
                              <Heart className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white truncate">
                        {sc.title}
                      </h3>

                      {canUseFolders && (
                        <select
                          aria-label={`Pasta do prompt ${sc.title}`}
                          value={folder}
                          onChange={(e) => handleAssignFolder(sc.id, e.target.value)}
                          className="w-full sm:w-56 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                        >
                          <option value="">Sem pasta</option>
                          {libraryState.folders.map((f) => (
                            <option key={f} value={f}>
                              Pasta: {f}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <p className="text-xs font-mono text-slate-800 dark:text-[#E4E4E7] bg-slate-50 dark:bg-[#08080C] border border-slate-200 dark:border-white/10 rounded-xl p-3 leading-relaxed line-clamp-3">
                    {latest.prompt}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(latest.id, latest.prompt)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white hover:brightness-110 transition-all"
                    >
                      {copiedId === latest.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiado!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Copiar prompt</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveModalScenario({ scenario: sc })}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-600/50 text-xs font-semibold text-violet-900 hover:bg-violet-50 dark:border-[#8B5CF6]/50 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/15 transition-colors"
                    >
                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar no chatbot</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedVersionsId(versionsExpanded ? null : sc.id)
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white ml-auto"
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Versões</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          versionsExpanded ? 'rotate-180' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {versionsExpanded && (
                    <div className="pt-2 border-t border-slate-200 dark:border-white/10 space-y-1.5">
                      {versions.map((ver) => (
                        <div
                          key={ver.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0B0B11] px-3 py-2 flex items-center justify-between gap-2 text-xs"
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
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#151420] dark:text-[#D4D4D8] dark:hover:text-white shrink-0"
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

      {/* Prompts criados a partir de fotos ("Criar prompt") */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
            Prompts criados a partir de fotos ({createdPromptsList.length})
          </h2>
          <Link
            to="/criar?modo=copiar"
            className="text-xs font-semibold text-violet-700 dark:text-[#C4B5FD] hover:underline"
          >
            + Novo prompt de foto
          </Link>
        </div>

        {createdPromptsList.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-6 text-sm text-slate-600 dark:text-[#A1A1AA] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span>
              Envie qualquer foto de referência no modo Criar prompt para extrair roupa, ambiente, pose e luz sem descrever o rosto.
            </span>
            <Link
              to="/criar?modo=copiar"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-violet-600/40 text-xs font-semibold text-violet-800 hover:bg-violet-50 dark:border-[#8B5CF6]/45 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/15 whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ir para Criar prompt</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                  className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                        {item.categoryName} · {formatPromptCreationDatePtBr(item.createdAt)}
                      </span>
                      <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                        {item.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRemoveCreatedPrompt(item)}
                      aria-label={`Excluir ${item.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-500 hover:text-red-600 dark:border-white/10 dark:text-[#A1A1AA] dark:hover:border-red-500/40 dark:hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="text-xs font-mono text-slate-800 dark:text-[#E4E4E7] bg-slate-50 dark:bg-[#08080C] border border-slate-200 dark:border-white/10 rounded-xl p-3 leading-relaxed line-clamp-3">
                    {item.prompt}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.id, item.prompt)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{copiedId === item.id ? 'Copiado!' : 'Copiar prompt'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveModalScenario({
                          scenario: syntheticScenario,
                          overridePrompt: item.prompt,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-violet-600/50 text-xs font-semibold text-violet-900 hover:bg-violet-50 dark:border-[#8B5CF6]/50 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/15"
                    >
                      <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Editar no chatbot</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Benefícios exclusivos PREMIUM: Prompt sob medida (1/mês) + Votar nos próximos cenários */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Solicitar prompt personalizado */}
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                <MessageSquarePlus className="w-4 h-4" aria-hidden="true" />
                <span>Exclusivo PREMIUM · 1 por mês</span>
              </span>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-white">
                Solicitar prompt personalizado
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Peça um cenário sob medida e nossa equipe monta o prompt estruturado para o seu objetivo.
              </p>
            </div>
          </div>

          {!canCustomRequest ? (
            <div className="rounded-xl border border-violet-600/30 bg-violet-50/70 dark:border-[#8B5CF6]/35 dark:bg-[#7C3AED]/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">
                Disponível no plano <strong>PREMIUM</strong> para pedir 1 prompt sob encomenda por mês.
              </p>
              <Link
                to="/planos"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 text-xs font-semibold text-white hover:bg-violet-600 whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Conhecer PREMIUM</span>
              </Link>
            </div>
          ) : (
            <>
              <form onSubmit={handleSubmitCustomRequest} className="space-y-3">
                <input
                  type="text"
                  required
                  disabled={requestsThisMonth.length >= 1}
                  value={reqTitle}
                  onChange={(e) => setReqTitle(e.target.value)}
                  placeholder="Título do prompt desejado (ex.: Palestra no TEDx)"
                  aria-label="Título do prompt personalizado"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-950 disabled:opacity-60 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                />
                <textarea
                  required
                  rows={2}
                  disabled={requestsThisMonth.length >= 1}
                  value={reqDetails}
                  onChange={(e) => setReqDetails(e.target.value)}
                  placeholder="Descreva roupa, ambiente, iluminação e pose que você quer..."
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
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-50"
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
        <section className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                <Vote className="w-4 h-4" aria-hidden="true" />
                <span>Exclusivo PREMIUM</span>
              </span>
              <h2 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-white">
                Vote nos próximos cenários da semana
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                Escolha quais novos cenários devem entrar primeiro no catálogo.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {NEXT_SCENARIO_VOTE_OPTIONS.map((opt) => {
              const voted = votedIdsThisMonth.includes(opt.id);
              return (
                <div
                  key={opt.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#08080C] px-3.5 py-2.5 flex items-center justify-between gap-3"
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
                      className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        voted
                          ? 'bg-violet-700 text-white'
                          : 'border border-slate-300 bg-white text-slate-700 hover:border-violet-600 dark:border-white/15 dark:bg-[#13121C] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]'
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
