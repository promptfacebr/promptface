import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Crown, FlaskConical, MessageCircle, Power, RotateCcw, Star, Wrench, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminAdjustCredits,
  adminCreateCategory,
  adminCreateNotice,
  adminCreateScenario,
  adminDeleteCategory,
  adminDeleteNotice,
  adminDeleteScenario,
  adminSetWhatsappGroupUrl,
  adminSetFalQuota,
  adminSetMaintenance,
  adminUpdateCategory,
  adminUpdateScenario,
  describeScene,
  getAdminOverview,
  uploadSiteImage,
  type AdminOverview,
} from '../lib/db';
import { useToast } from '../context/ToastContext';
import { notifyCreditsChanged } from '../shared/creditsEvents';
import { getSupabase } from '../lib/supabase';
import {
  CREDIT_PACKS,
  INITIAL_PLANS,
  type CategoryItem,
  type PaidPlanId,
  type PromptDifficulty,
  type PromptStatus,
  type ScenarioItem,
} from '../shared/catalog';
import { DEFAULT_MAINTENANCE_CONFIG } from '../shared/adminStats';
import { DEFAULT_FAL_FREE_LIMIT } from '../shared/providerQuota';
import {
  applyScenarioOverrides,
  filterAndSortPromptCatalog,
  getEffectiveCreditPack,
  getEffectivePlanDefinition,
  isScenarioNew,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  normalizePromptPlanTier,
  savePromptLibraryState,
  type CustomPromptRequestItem,
  type PromptLibraryStoreState,
  type ScenarioAdminOverride,
} from '../shared/promptLibrary';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { PLAN_OVERRIDE_OPTIONS } from '../shared/planOverride';
import { AdminStatsSection } from '../components/AdminStatsSection';
import { AdminHealthPanel } from '../components/AdminHealthPanel';
import { UtmLinkBuilder } from '../components/UtmLinkBuilder';

type AdminTab =
  | 'metricas'
  | 'usuarios'
  | 'cenarios'
  | 'planos'
  | 'geracoes'
  | 'avisos'
  | 'moderacao'
  | 'manutencao';

function formatUserPlanLabel(planId: string | null | undefined): string {
  const tier = normalizePromptPlanTier(planId);
  if (tier === 'premium') return 'PREMIUM';
  if (tier === 'pro') return 'PRO';
  if (tier === 'essencial') return 'Essencial';
  return 'Gratuito';
}

// Criação de cenários em massa — status de cada foto da leva.
type BulkScenarioStatus = 'enviando' | 'descrevendo' | 'tentando' | 'pronto' | 'erro';

function bulkScenarioStatusLabel(status: BulkScenarioStatus): string {
  if (status === 'enviando') return 'Enviando…';
  if (status === 'descrevendo') return 'Descrevendo…';
  if (status === 'tentando') return 'Tentando de novo…';
  if (status === 'pronto') return 'Pronto';
  return 'Erro';
}

function bulkScenarioStatusClass(status: BulkScenarioStatus): string {
  if (status === 'pronto') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300';
  if (status === 'erro') return 'bg-red-100 text-red-900 dark:bg-red-500/15 dark:text-red-300';
  if (status === 'tentando') return 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300';
  if (status === 'descrevendo') return 'bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]';
  return 'bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-[#A1A1AA]';
}

export function AdminPage() {
  const { refreshConfig, config, user, planOverride, setPlanOverride } = useAuth();
  const { addToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const [tab, setTab] = useState<AdminTab>(
    initialTabParam === 'manutencao' ? 'manutencao' : 'metricas'
  );
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Forms & action pending states
  const [newNoticeTitle, setNewNoticeTitle] = useState('');
  const [newNoticeMsg, setNewNoticeMsg] = useState('');
  const [pendingCreditKey, setPendingCreditKey] = useState<string | null>(null);
  const [creatingNotice, setCreatingNotice] = useState(false);
  const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);
  const [libraryState, setLibraryState] = useState<PromptLibraryStoreState>(() =>
    loadPromptLibraryState()
  );

  const persistLibraryState = (next: PromptLibraryStoreState) => {
    setLibraryState(next);
    savePromptLibraryState(next);
  };

  // Hidrata favoritos, pastas, versões do chatbot, votos e pedidos com os
  // dados do servidor (migração 29) na montagem. A junção é por união e usa
  // o estado mais recente, então não perde mudanças feitas durante a leitura.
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

  // Cenários — formulário criar/editar
  interface ScenarioFormState {
    title: string;
    categoryId: string;
    description: string;
    image: string;
    outfit: string;
    environment: string;
    pose: string;
    lighting: string;
    style: string;
    popular: boolean;
    active: boolean;
    isFree: boolean;
    isPromptOfTheDay: boolean;
    isProExclusive: boolean;
    difficulty: PromptDifficulty;
    tagsInput: string;
    status: PromptStatus;
    order: number;
  }
  const EMPTY_SCENARIO_FORM: ScenarioFormState = {
    title: '',
    categoryId: 'luxo',
    description: '',
    image: '',
    outfit: '',
    environment: '',
    pose: '',
    lighting: '',
    style: '',
    popular: false,
    active: true,
    isFree: false,
    isPromptOfTheDay: false,
    isProExclusive: false,
    difficulty: 'intermediário',
    tagsInput: '',
    status: 'publicado',
    order: 99,
  };
  const [scenarioForm, setScenarioForm] = useState<ScenarioFormState>(EMPTY_SCENARIO_FORM);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(null);
  const [savingScenario, setSavingScenario] = useState(false);
  const [describingScene, setDescribingScene] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [togglingScenarioId, setTogglingScenarioId] = useState<string | null>(null);
  const [deletingScenarioId, setDeletingScenarioId] = useState<string | null>(null);
  const [scenarioFilterCategory, setScenarioFilterCategory] = useState('all');
  const [scenarioSearch, setScenarioSearch] = useState('');
  const [catalogSubTab, setCatalogSubTab] = useState<'cenarios' | 'categorias' | 'pedidos'>(
    'cenarios'
  );
  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);

  // Pedidos personalizados PREMIUM
  const [requestEdits, setRequestEdits] = useState<
    Record<string, { status: CustomPromptRequestItem['status']; deliveredPrompt: string }>
  >({});

  // Preços editáveis (localStorage até Muse conectar Stripe/DB)
  const [planDrafts, setPlanDrafts] = useState<
    Record<
      PaidPlanId,
      {
        monthlyPriceBrl: string;
        quarterlyDiscountPercent: string;
        yearlyDiscountPercent: string;
      }
    >
  >(() => {
    const initial = loadPromptLibraryState();
    const buildDraft = (id: PaidPlanId) => {
      const base = INITIAL_PLANS.find((p) => p.id === id)!;
      const ov = initial.planOverrides[id];
      return {
        monthlyPriceBrl: String(ov?.monthlyPriceBrl ?? base.priceBrl),
        quarterlyDiscountPercent: String(ov?.quarterlyDiscountPercent ?? 10),
        yearlyDiscountPercent: String(ov?.yearlyDiscountPercent ?? 20),
      };
    };
    return {
      essencial: buildDraft('essencial'),
      pro: buildDraft('pro'),
      premium: buildDraft('premium'),
    };
  });

  const [packDrafts, setPackDrafts] = useState<Record<string, string>>(() => {
    const initial = loadPromptLibraryState();
    const out: Record<string, string> = {};
    for (const pack of CREDIT_PACKS) {
      out[pack.id] = String(initial.creditPackOverrides[pack.id]?.priceBrl ?? pack.priceBrl);
    }
    return out;
  });

  // Cenários em massa — criar vários de uma vez a partir de fotos
  interface BulkScenarioDraft {
    id: string;
    file: File;
    fileName: string;
    imageUrl: string;
    title: string;
    description: string;
    outfit: string;
    environment: string;
    pose: string;
    lighting: string;
    style: string;
    categoryId: string;
    popular: boolean;
    active: boolean;
    status: BulkScenarioStatus;
    error: string | null;
  }
  const BULK_MAX_PHOTOS = 10;
  const BULK_DESCRIBE_GAP_MS = 13000;
  const BULK_RETRY_DELAY_MS = 20000;
  const BULK_MAX_DESCRIBE_ATTEMPTS = 2;
  const [bulkDrafts, setBulkDrafts] = useState<BulkScenarioDraft[]>([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkSaveProgress, setBulkSaveProgress] = useState('');
  const [bulkExpandedId, setBulkExpandedId] = useState<string | null>(null);
  const [confirmClearBulk, setConfirmClearBulk] = useState(false);
  const bulkLastDescribeStartRef = useRef(0);
  const bulkReadyCount = bulkDrafts.filter((d) => d.status === 'pronto').length;
  const bulkDoneCount = bulkDrafts.filter(
    (d) => d.status === 'pronto' || d.status === 'erro',
  ).length;

  // Importar lote de prompts (JSON) — prompts prontos com foto, sem a IA
  // redescrever nada: o JSON já traz título, categoria, os 5 campos em PT
  // e EN e o nome da foto; aqui só sobe a foto e cria o cenário com o
  // texto exato do lote. O título é a chave de idempotência: item com
  // título já existente no site é pulado (não duplica).
  type LoteImportStatus = 'pendente' | 'enviando' | 'ok' | 'existe' | 'erro';
  interface LoteImportItem {
    numero: number;
    titulo: string;
    tituloEn?: string;
    categoria: string;
    categoriaId?: string;
    lugar: string;
    formato: string;
    foto: string;
    descricao: string;
    descricaoEn: string;
    ambiente: string;
    ambienteEn: string;
    pose: string;
    poseEn: string;
    roupa: string;
    roupaEn: string;
    iluminacao: string;
    iluminacaoEn: string;
    estilo: string;
    estiloEn: string;
  }
  const LOTE_CATEGORY_BY_NAME: Record<string, string> = {
    Luxo: 'luxo',
    Viagem: 'viagens',
    Praia: 'praia',
    Noite: 'festas',
    Urbano: 'lifestyle',
    'Negócios': 'profissoes',
    Gastronomia: 'lifestyle',
    Moda: 'moda',
    Esporte: 'academia',
    Editorial: 'fotografia',
    Festa: 'festas',
    Natureza: 'praia',
  };
  const [loteItems, setLoteItems] = useState<LoteImportItem[]>([]);
  const [lotePhotos, setLotePhotos] = useState<File[]>([]);
  const [loteStatus, setLoteStatus] = useState<
    Record<number, { status: LoteImportStatus; message?: string }>
  >({});
  const [loteImporting, setLoteImporting] = useState(false);
  const [loteProgress, setLoteProgress] = useState('');
  const [loteFileName, setLoteFileName] = useState('');
  const lotePhotoByName = (name: string) => lotePhotos.find((f) => f.name === name);
  const loteStatusLabel: Record<LoteImportStatus, string> = {
    pendente: 'Pendente',
    enviando: 'Importando…',
    ok: 'No site',
    existe: 'Já existe',
    erro: 'Erro',
  };

  // URLs de prévia das fotos do lote (miniaturas na lista de conferência).
  const loteThumbUrls = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of lotePhotos) {
      if (!map.has(f.name)) map.set(f.name, URL.createObjectURL(f));
    }
    return map;
  }, [lotePhotos]);
  useEffect(() => {
    return () => {
      for (const url of loteThumbUrls.values()) URL.revokeObjectURL(url);
    };
  }, [loteThumbUrls]);

  // Categorias — formulário criar/editar
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '', image: '' });
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [uploadingCategoryCover, setUploadingCategoryCover] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);

  // Grupo VIP do WhatsApp
  const [groupUrl, setGroupUrl] = useState(config.whatsappGroupUrl ?? '');
  const [savingGroupUrl, setSavingGroupUrl] = useState(false);

  useEffect(() => {
    setGroupUrl(config.whatsappGroupUrl ?? '');
  }, [config.whatsappGroupUrl]);

  const [pendingDeleteTarget, setPendingDeleteTarget] = useState<
    | { type: 'scenario'; item: ScenarioItem }
    | { type: 'category'; item: CategoryItem }
    | null
  >(null);

  useEffect(() => {
    if (!pendingDeleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !deletingScenarioId && !deletingCategoryId) {
        setPendingDeleteTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDeleteTarget, deletingScenarioId, deletingCategoryId]);

  const mergedScenarios = useMemo(
    () => applyScenarioOverrides(data?.scenarios ?? [], libraryState.scenarioOverrides),
    [data?.scenarios, libraryState.scenarioOverrides]
  );

  const filteredScenarios = useMemo(() => {
    const q = scenarioSearch.trim().toLowerCase();
    return mergedScenarios.filter((s) => {
      if (scenarioFilterCategory !== 'all' && s.categoryId !== scenarioFilterCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.categoryName.toLowerCase().includes(q)
      );
    });
  }, [mergedScenarios, scenarioFilterCategory, scenarioSearch]);

  // Maintenance mode form states
  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintTitle, setMaintTitle] = useState(DEFAULT_MAINTENANCE_CONFIG.title);
  const [maintMessage, setMaintMessage] = useState(DEFAULT_MAINTENANCE_CONFIG.message);
  const [maintEstimatedReturn, setMaintEstimatedReturn] = useState(
    DEFAULT_MAINTENANCE_CONFIG.estimatedReturn
  );
  const [savingMaintenance, setSavingMaintenance] = useState(false);

  // fal.ai quota guard state
  const [falLimitInput, setFalLimitInput] = useState(String(DEFAULT_FAL_FREE_LIMIT));
  const [savingFalQuota, setSavingFalQuota] = useState(false);

  const loadAdmin = async () => {
    setLoading(true);
    try {
      const overview = await getAdminOverview();
      setData(overview);
      if (overview.maintenance) {
        setMaintEnabled(overview.maintenance.enabled);
        setMaintTitle(overview.maintenance.title);
        setMaintMessage(overview.maintenance.message);
        setMaintEstimatedReturn(overview.maintenance.estimatedReturn);
      }
      if (overview.falQuota) {
        setFalLimitInput(String(overview.falQuota.limit));
      }
    } catch (err) {
      addToast({
        title: 'Erro ao carregar o painel',
        description:
          err instanceof Error
            ? err.message
            : 'Não foi possível carregar o painel de administração.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdmin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'manutencao') {
      setTab('manutencao');
    }
  }, [searchParams]);

  const adjustCredits = async (userId: string, delta: number) => {
    const key = `${userId}:${delta}`;
    setPendingCreditKey(key);
    try {
      await adminAdjustCredits(userId, delta, 'Ajuste manual pelo painel admin');
      setFeedback('Créditos atualizados.');
      notifyCreditsChanged();
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao ajustar créditos',
        description:
          err instanceof Error ? err.message : 'Não foi possível ajustar os créditos.',
        variant: 'error',
      });
    } finally {
      setPendingCreditKey(null);
    }
  };

  const resetScenarioForm = () => {
    setScenarioForm(EMPTY_SCENARIO_FORM);
    setEditingScenarioId(null);
  };

  const closeScenarioModal = () => {
    resetScenarioForm();
    setScenarioModalOpen(false);
  };

  const openNewScenario = () => {
    resetScenarioForm();
    setScenarioModalOpen(true);
  };

  const startEditScenario = (scenario: ScenarioItem) => {
    setScenarioForm({
      title: scenario.title,
      categoryId: scenario.categoryId,
      description: scenario.description,
      image: scenario.image,
      outfit: scenario.defaultOutfit,
      environment: scenario.defaultEnvironment,
      pose: scenario.defaultPose,
      lighting: scenario.defaultLighting,
      style: scenario.defaultStyle,
      popular: scenario.popular ?? false,
      active: scenario.active !== false,
      isFree: Boolean(scenario.isFree),
      isPromptOfTheDay: Boolean(scenario.isPromptOfTheDay),
      isProExclusive: Boolean(scenario.isProExclusive),
      difficulty: scenario.difficulty ?? 'intermediário',
      tagsInput: (scenario.tags ?? []).join(', '),
      status: scenario.status ?? 'publicado',
      order: scenario.order ?? 99,
    });
    setEditingScenarioId(scenario.id);
    setScenarioModalOpen(true);
  };

  // Metadados do cenário: o override local continua valendo na hora (a
  // leitura do catálogo ainda vem dos seeds + overrides) e a mesma mudança
  // é persistida na tabela scenarios (migração 29). Se a migração ainda
  // não foi aplicada ou o cenário só existe no seed, a escrita no banco
  // falha em silêncio e só o override local vale.
  const persistScenarioMetadataToSupabase = async (
    scenarioId: string,
    override: ScenarioAdminOverride,
  ) => {
    try {
      const supabase = getSupabase();
      const patch: Record<string, unknown> = {};
      if (override.isFree !== undefined) patch.is_free = override.isFree;
      if (override.isPromptOfTheDay !== undefined) {
        patch.is_prompt_of_the_day = override.isPromptOfTheDay;
        if (override.isPromptOfTheDay) {
          patch.prompt_of_the_day_at = new Date().toISOString();
          // Só um Prompt do dia por vez no banco também.
          await supabase
            .from('scenarios')
            .update({ is_prompt_of_the_day: false })
            .neq('id', scenarioId);
        }
      }
      if (override.isProExclusive !== undefined) {
        patch.is_pro_exclusive = override.isProExclusive;
      }
      if (override.difficulty !== undefined) patch.difficulty = override.difficulty;
      if (override.tags !== undefined) patch.tags = override.tags;
      if (override.status !== undefined) patch.status = override.status;
      if (override.order !== undefined) patch.sort_order = override.order;
      if (Object.keys(patch).length === 0) return;
      await supabase.from('scenarios').update(patch).eq('id', scenarioId);
    } catch {
      // best-effort: o override local já foi salvo.
    }
  };

  const applyScenarioMetadataOverride = (
    scenarioId: string,
    override: ScenarioAdminOverride
  ) => {
    const nextOverrides: Record<string, ScenarioAdminOverride> = {
      ...libraryState.scenarioOverrides,
    };
    if (override.isPromptOfTheDay) {
      for (const existing of data?.scenarios ?? []) {
        if (existing.id !== scenarioId) {
          nextOverrides[existing.id] = {
            ...nextOverrides[existing.id],
            isPromptOfTheDay: false,
          };
        }
      }
    }
    nextOverrides[scenarioId] = {
      ...nextOverrides[scenarioId],
      ...override,
    };
    persistLibraryState({
      ...libraryState,
      scenarioOverrides: nextOverrides,
    });
    void persistScenarioMetadataToSupabase(scenarioId, override);
  };

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingScenario(true);
    try {
      const input = {
        categoryId: scenarioForm.categoryId,
        title: scenarioForm.title,
        description: scenarioForm.description,
        image: scenarioForm.image,
        defaultOutfit: scenarioForm.outfit,
        defaultEnvironment: scenarioForm.environment,
        defaultPose: scenarioForm.pose,
        defaultLighting: scenarioForm.lighting,
        defaultStyle: scenarioForm.style,
        popular: scenarioForm.popular,
        active: scenarioForm.active,
      };
      let savedId = editingScenarioId;
      if (editingScenarioId) {
        await adminUpdateScenario(editingScenarioId, input);
        setFeedback('Cenário e configurações de prompt atualizados.');
      } else {
        const created = await adminCreateScenario(input);
        savedId = created.id;
        setFeedback('Cenário criado na biblioteca.');
      }
      if (savedId) {
        const parsedTags = scenarioForm.tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        applyScenarioMetadataOverride(savedId, {
          isFree: scenarioForm.isFree,
          isPromptOfTheDay: scenarioForm.isPromptOfTheDay,
          isProExclusive: scenarioForm.isProExclusive,
          difficulty: scenarioForm.difficulty,
          tags: parsedTags,
          status: scenarioForm.status,
          order: Number.isFinite(scenarioForm.order) ? scenarioForm.order : 99,
        });
      }
      resetScenarioForm();
      setScenarioModalOpen(false);
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao salvar cenário',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar o cenário.',
        variant: 'error',
      });
    } finally {
      setSavingScenario(false);
    }
  };

  useEffect(() => {
    if (!scenarioModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeScenarioModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [scenarioModalOpen]);

  const handleDescribeFromPhoto = async (file: File) => {
    setDescribingScene(true);
    try {
      const url = await uploadSiteImage(file, 'cenario-foto');
      const scene = await describeScene(
        url,
        (data?.categories ?? []).map((c) => ({ id: c.id, name: c.name })),
      );
      setScenarioForm((f) => ({
        ...f,
        image: url,
        title: scene.title,
        description: scene.description,
        outfit: scene.outfit,
        environment: scene.environment,
        pose: scene.pose,
        lighting: scene.lighting,
        style: scene.style,
        // A IA sugere a categoria; se não sugeriu nada, mantém a atual.
        categoryId: scene.categoryId !== '' ? scene.categoryId : f.categoryId,
      }));
      setEditingScenarioId(null);
      setFeedback(
        scene.categoryId !== ''
          ? 'Campos preenchidos pela IA a partir da foto, incluindo a categoria sugerida — revise antes de salvar.'
          : 'Campos preenchidos pela IA a partir da foto — revise antes de salvar.',
      );
    } catch (err) {
      addToast({
        title: 'Erro ao descrever a foto',
        description:
          err instanceof Error ? err.message : 'Não foi possível descrever a foto.',
        variant: 'error',
      });
    } finally {
      setDescribingScene(false);
    }
  };

  // --- Cenários em massa: enviar várias fotos, descrever e salvar tudo ---
  const bulkCategories = () =>
    (data?.categories ?? []).map((c) => ({ id: c.id, name: c.name }));

  const bulkFallbackCategoryId = () => bulkCategories()[0]?.id ?? 'luxo';

  const updateBulkDraft = (id: string, patch: Partial<BulkScenarioDraft>) => {
    setBulkDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  // Espera o intervalo entre descrições antes de chamar a IA de novo —
  // é o que mantém a leva dentro do limite gratuito do Gemini.
  const throttledDescribeScene = async (imageUrl: string) => {
    const elapsed = Date.now() - bulkLastDescribeStartRef.current;
    if (elapsed < BULK_DESCRIBE_GAP_MS) await sleep(BULK_DESCRIBE_GAP_MS - elapsed);
    bulkLastDescribeStartRef.current = Date.now();
    return describeScene(imageUrl, bulkCategories());
  };

  // Mensagem curta para a lista: o erro técnico do navegador não ajuda ninguém.
  const friendlyBulkError = (err: unknown): string => {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('non-2xx')) return 'A IA não respondeu dessa vez.';
    return message !== '' ? message : 'Não foi possível descrever a foto.';
  };

  const processBulkPhoto = async (draft: BulkScenarioDraft) => {
    try {
      const url = await uploadSiteImage(draft.file, 'cenario-foto');
      updateBulkDraft(draft.id, { imageUrl: url, status: 'descrevendo' });
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= BULK_MAX_DESCRIBE_ATTEMPTS; attempt++) {
        try {
          const scene = await throttledDescribeScene(url);
          updateBulkDraft(draft.id, {
            title: scene.title,
            description: scene.description,
            outfit: scene.outfit,
            environment: scene.environment,
            pose: scene.pose,
            lighting: scene.lighting,
            style: scene.style,
            // A IA sugere a categoria; se não sugeriu nada, mantém a atual.
            categoryId: scene.categoryId !== '' ? scene.categoryId : draft.categoryId,
            status: 'pronto',
            error: null,
          });
          return;
        } catch (err) {
          lastError = err;
          if (attempt < BULK_MAX_DESCRIBE_ATTEMPTS) {
            updateBulkDraft(draft.id, { status: 'tentando', error: null });
            await sleep(BULK_RETRY_DELAY_MS);
            updateBulkDraft(draft.id, { status: 'descrevendo' });
          }
        }
      }
      updateBulkDraft(draft.id, { status: 'erro', error: friendlyBulkError(lastError) });
    } catch (err) {
      updateBulkDraft(draft.id, {
        status: 'erro',
        error: friendlyBulkError(err),
      });
    }
  };

  const handleBulkFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const picked = files;
    const limited = picked.slice(0, BULK_MAX_PHOTOS);
    if (picked.length > BULK_MAX_PHOTOS) {
      setFeedback(
        `Só as ${BULK_MAX_PHOTOS} primeiras fotos foram adicionadas — escolha o restante numa próxima leva.`,
      );
    }
    const fallbackCategoryId = bulkFallbackCategoryId();
    const drafts: BulkScenarioDraft[] = limited.map((file) => ({
      id: crypto.randomUUID(),
      file,
      fileName: file.name,
      imageUrl: '',
      title: '',
      description: '',
      outfit: '',
      environment: '',
      pose: '',
      lighting: '',
      style: '',
      categoryId: fallbackCategoryId,
      popular: false,
      active: true,
      status: 'enviando',
      error: null,
    }));
    setBulkDrafts((prev) => [...prev, ...drafts]);
    setBulkProcessing(true);
    try {
      // Uma foto por vez, com pausa entre as descrições: o plano gratuito
      // do Gemini aceita 5 descrições por minuto — mandar 2 juntas
      // fazia algumas caírem no limite (429) ou no modelo sobrecarregado
      // (503) e falharem.
      for (const draft of drafts) {
        await processBulkPhoto(draft);
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  const retryBulkDraft = async (draft: BulkScenarioDraft) => {
    updateBulkDraft(draft.id, { status: 'enviando', error: null });
    await processBulkPhoto(draft);
  };

  const handleSaveBulk = async () => {
    const ready = bulkDrafts.filter((d) => d.status === 'pronto');
    const valid = ready.filter(
      (d) =>
        d.title.trim() !== '' &&
        d.description.trim() !== '' &&
        d.imageUrl.trim() !== '' &&
        d.categoryId.trim() !== '',
    );
    const skipped = ready.length - valid.length;
    if (valid.length === 0) {
      addToast({
        title: 'Nada para adicionar',
        description:
          skipped > 0
            ? 'Os cenários prontos estão com algum campo vazio — preencha título, descrição e categoria antes de salvar.'
            : 'Nenhum cenário pronto para adicionar.',
        variant: 'error',
      });
      return;
    }
    setBulkSaving(true);
    let saved = 0;
    const failedNames: string[] = [];
    try {
      for (let i = 0; i < valid.length; i += 1) {
        const d = valid[i]!;
        setBulkSaveProgress(`Salvando ${i + 1}/${valid.length}…`);
        try {
          await adminCreateScenario({
            categoryId: d.categoryId,
            title: d.title,
            description: d.description,
            image: d.imageUrl,
            defaultOutfit: d.outfit,
            defaultEnvironment: d.environment,
            defaultPose: d.pose,
            defaultLighting: d.lighting,
            defaultStyle: d.style,
            popular: d.popular,
            active: d.active,
          });
          saved += 1;
          setBulkDrafts((prev) => prev.filter((x) => x.id !== d.id));
        } catch (err) {
          failedNames.push(d.fileName);
          updateBulkDraft(d.id, {
            status: 'erro',
            error: err instanceof Error ? err.message : 'Não foi possível criar o cenário.',
          });
        }
      }
      const parts = [`${saved} ${saved === 1 ? 'cenário adicionado' : 'cenários adicionados'}.`];
      if (failedNames.length > 0) {
        parts.push(`Falharam ${failedNames.length}: ${failedNames.join(', ')} — ficaram na lista para tentar de novo.`);
      }
      if (skipped > 0) {
        parts.push(`${skipped} ${skipped === 1 ? 'ficou' : 'ficaram'} de fora por estar com algum campo vazio.`);
      }
      setFeedback(parts.join(' '));
      setBulkExpandedId(null);
      await loadAdmin();
    } finally {
      setBulkSaving(false);
      setBulkSaveProgress('');
    }
  };

  // --- Importar lote de prompts (JSON) ---
  const handleLoteJsonFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as
        | { itens?: unknown; items?: unknown }
        | unknown[];
      const rawItems = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.itens)
          ? parsed.itens
          : Array.isArray(parsed.items)
            ? parsed.items
            : [];
      const required = [
        'titulo',
        'categoria',
        'foto',
        'descricao',
        'ambiente',
        'pose',
        'roupa',
        'iluminacao',
        'estilo',
      ] as const;
      const items: LoteImportItem[] = [];
      for (const raw of rawItems as Array<Record<string, unknown>>) {
        if (!raw || typeof raw !== 'object') continue;
        const missing = required.filter(
          (key) => typeof raw[key] !== 'string' || (raw[key] as string).trim() === '',
        );
        if (missing.length > 0) continue;
        const numero =
          typeof raw.numero === 'number'
            ? raw.numero
            : items.length + 1;
        items.push({
          numero,
          titulo: (raw.titulo as string).trim(),
          tituloEn:
            typeof raw.tituloEn === 'string' && (raw.tituloEn as string).trim() !== ''
              ? (raw.tituloEn as string).trim()
              : (raw.titulo as string).trim(),
          categoria: (raw.categoria as string).trim(),
          categoriaId:
            typeof raw.categoriaId === 'string' && (raw.categoriaId as string).trim() !== ''
              ? (raw.categoriaId as string).trim()
              : undefined,
          lugar: typeof raw.lugar === 'string' ? (raw.lugar as string).trim() : '',
          formato: typeof raw.formato === 'string' ? (raw.formato as string).trim() : '9:16',
          foto: (raw.foto as string).trim(),
          descricao: (raw.descricao as string).trim(),
          descricaoEn:
            typeof raw.descricaoEn === 'string' ? (raw.descricaoEn as string).trim() : '',
          ambiente: (raw.ambiente as string).trim(),
          ambienteEn:
            typeof raw.ambienteEn === 'string' ? (raw.ambienteEn as string).trim() : '',
          pose: (raw.pose as string).trim(),
          poseEn: typeof raw.poseEn === 'string' ? (raw.poseEn as string).trim() : '',
          roupa: (raw.roupa as string).trim(),
          roupaEn: typeof raw.roupaEn === 'string' ? (raw.roupaEn as string).trim() : '',
          iluminacao: (raw.iluminacao as string).trim(),
          iluminacaoEn:
            typeof raw.iluminacaoEn === 'string' ? (raw.iluminacaoEn as string).trim() : '',
          estilo: (raw.estilo as string).trim(),
          estiloEn: typeof raw.estiloEn === 'string' ? (raw.estiloEn as string).trim() : '',
        });
      }
      if (items.length === 0) {
        addToast({
          title: 'JSON sem itens válidos',
          description:
            'O arquivo precisa ter uma lista de itens com título, categoria, foto, descrição, ambiente, pose, roupa, iluminação e estilo.',
          variant: 'error',
        });
        return;
      }
      setLoteItems(items);
      setLoteStatus({});
      setLoteFileName(file.name);
      setFeedback(`${items.length} ${items.length === 1 ? 'item lido' : 'itens lidos'} do lote — agora escolha as fotos.`);
    } catch {
      addToast({
        title: 'Não foi possível ler o JSON',
        description: 'Confira se o arquivo é um JSON válido no formato do lote.',
        variant: 'error',
      });
    }
  };

  const handleLotePhotos = (files: File[]) => {
    if (files.length === 0) return;
    setLotePhotos((prev) => {
      const byName = new Map(prev.map((f) => [f.name, f]));
      for (const f of files) byName.set(f.name, f);
      return [...byName.values()];
    });
  };

  const clearLoteImport = () => {
    setLoteItems([]);
    setLotePhotos([]);
    setLoteStatus({});
    setLoteProgress('');
    setLoteFileName('');
  };

  const runLoteImport = async () => {
    if (loteItems.length === 0 || loteImporting) return;
    const normalizeTitle = (t: string) => t.trim().toLowerCase();
    const existingTitles = new Set(
      (data?.scenarios ?? []).map((s) => normalizeTitle(s.title)),
    );
    const categoryIds = new Set((data?.categories ?? []).map((c) => c.id));
    const fallbackCategoryId = data?.categories[0]?.id ?? 'lifestyle';
    setLoteImporting(true);
    let created = 0;
    let skippedExisting = 0;
    let skippedNoPhoto = 0;
    const failed: string[] = [];
    try {
      for (let i = 0; i < loteItems.length; i += 1) {
        const item = loteItems[i]!;
        if (existingTitles.has(normalizeTitle(item.titulo))) {
          skippedExisting += 1;
          setLoteStatus((prev) => ({
            ...prev,
            [item.numero]: { status: 'existe', message: 'Título já existe no site' },
          }));
          continue;
        }
        const file = lotePhotoByName(item.foto);
        if (!file) {
          skippedNoPhoto += 1;
          setLoteStatus((prev) => ({
            ...prev,
            [item.numero]: { status: 'erro', message: `Foto não enviada: ${item.foto}` },
          }));
          continue;
        }
        setLoteProgress(`Importando ${i + 1}/${loteItems.length}…`);
        setLoteStatus((prev) => ({
          ...prev,
          [item.numero]: { status: 'enviando' },
        }));
        try {
          const imageUrl = await uploadSiteImage(file, item.titulo);
          const wantedCategoryId =
            item.categoriaId ?? LOTE_CATEGORY_BY_NAME[item.categoria] ?? 'lifestyle';
          const categoryId = categoryIds.has(wantedCategoryId)
            ? wantedCategoryId
            : fallbackCategoryId;
          await adminCreateScenario({
            categoryId,
            title: item.titulo,
            titleEn: item.tituloEn ?? item.titulo,
            description: item.descricao,
            descriptionEn: item.descricaoEn || item.descricao,
            image: imageUrl,
            defaultOutfit: item.roupa,
            defaultOutfitEn: item.roupaEn || item.roupa,
            defaultEnvironment: item.ambiente,
            defaultEnvironmentEn: item.ambienteEn || item.ambiente,
            defaultPose: item.pose,
            defaultPoseEn: item.poseEn || item.pose,
            defaultLighting: item.iluminacao,
            defaultLightingEn: item.iluminacaoEn || item.iluminacao,
            defaultStyle: item.estilo,
            defaultStyleEn: item.estiloEn || item.estilo,
            popular: false,
            active: true,
          });
          existingTitles.add(normalizeTitle(item.titulo));
          created += 1;
          setLoteStatus((prev) => ({
            ...prev,
            [item.numero]: { status: 'ok' },
          }));
        } catch (err) {
          failed.push(item.titulo);
          setLoteStatus((prev) => ({
            ...prev,
            [item.numero]: {
              status: 'erro',
              message: err instanceof Error ? err.message : 'Não foi possível importar.',
            },
          }));
        }
      }
      const parts = [`${created} ${created === 1 ? 'prompt importado' : 'prompts importados'}.`];
      if (skippedExisting > 0) parts.push(`${skippedExisting} já ${skippedExisting === 1 ? 'existia' : 'existiam'} no site.`);
      if (skippedNoPhoto > 0) parts.push(`${skippedNoPhoto} sem foto enviada.`);
      if (failed.length > 0) parts.push(`Falharam ${failed.length}: ${failed.join(', ')}.`);
      setFeedback(parts.join(' '));
      await loadAdmin();
    } finally {
      setLoteImporting(false);
      setLoteProgress('');
    }
  };

  const handleScenarioCoverUpload = async (file: File) => {
    setUploadingCover(true);
    try {
      const url = await uploadSiteImage(file, scenarioForm.title || 'cenario');
      setScenarioForm((f) => ({ ...f, image: url }));
      setFeedback('Imagem de capa enviada.');
    } catch (err) {
      addToast({
        title: 'Erro ao enviar imagem',
        description: err instanceof Error ? err.message : 'Não foi possível enviar a imagem.',
        variant: 'error',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const toggleScenarioActive = async (scenario: ScenarioItem) => {
    setTogglingScenarioId(scenario.id);
    try {
      await adminUpdateScenario(scenario.id, { active: !scenario.active });
      setFeedback(scenario.active ? 'Cenário desativado.' : 'Cenário ativado.');
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao alterar cenário',
        description:
          err instanceof Error ? err.message : 'Não foi possível alterar o cenário.',
        variant: 'error',
      });
    } finally {
      setTogglingScenarioId(null);
    }
  };

  const deleteScenario = async (scenario: ScenarioItem) => {
    setDeletingScenarioId(scenario.id);
    try {
      await adminDeleteScenario(scenario.id);
      setFeedback(`Cenário "${scenario.title}" excluído.`);
      if (editingScenarioId === scenario.id) {
        resetScenarioForm();
        setScenarioModalOpen(false);
      }
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao excluir cenário',
        description:
          err instanceof Error ? err.message : 'Não foi possível excluir o cenário.',
        variant: 'error',
      });
    } finally {
      setDeletingScenarioId(null);
    }
  };

  const handleSaveGroupUrl = async () => {
    setSavingGroupUrl(true);
    try {
      const saved = await adminSetWhatsappGroupUrl(groupUrl);
      await refreshConfig();
      setGroupUrl(saved ?? '');
      setFeedback(
        saved
          ? 'Link do grupo VIP salvo e exibido para os usuários.'
          : 'Link do grupo removido.'
      );
    } catch (err) {
      addToast({
        title: 'Erro ao salvar o link do grupo',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar o link do grupo.',
        variant: 'error',
      });
    } finally {
      setSavingGroupUrl(false);
    }
  };

  const toggleScenarioOverrideFlag = (
    scenario: ScenarioItem,
    flag: 'isFree' | 'isPromptOfTheDay' | 'isProExclusive' | 'status'
  ) => {
    if (flag === 'status') {
      const nextStatus: PromptStatus = scenario.status === 'rascunho' ? 'publicado' : 'rascunho';
      applyScenarioMetadataOverride(scenario.id, { status: nextStatus });
      setFeedback(
        nextStatus === 'rascunho'
          ? `"${scenario.title}" movido para rascunho.`
          : `"${scenario.title}" publicado na biblioteca.`
      );
      return;
    }
    const nextValue = !scenario[flag];
    applyScenarioMetadataOverride(scenario.id, { [flag]: nextValue });
    if (flag === 'isPromptOfTheDay' && nextValue) {
      setFeedback(`"${scenario.title}" definido como Prompt do dia.`);
    }
  };

  // Entrega do pedido personalizado: salva no local (a lista que o admin vê
  // na hora) e na tabela custom_prompt_requests (migração 29) quando o
  // pedido veio do servidor (id UUID). Pedidos antigos só-locais (id req-*)
  // não existem no banco e seguem só no local.
  const handleSaveCustomRequestAdmin = (req: CustomPromptRequestItem) => {
    const draft = requestEdits[req.id] ?? {
      status: req.status,
      deliveredPrompt: req.deliveredPrompt ?? '',
    };
    const nextRequests = libraryState.customPromptRequests.map((item) =>
      item.id === req.id
        ? {
            ...item,
            status: draft.status,
            deliveredPrompt: draft.deliveredPrompt.trim() || undefined,
          }
        : item
    );
    persistLibraryState({
      ...libraryState,
      customPromptRequests: nextRequests,
    });
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.id)) {
      void (async () => {
        try {
          const supabase = getSupabase();
          await supabase
            .from('custom_prompt_requests')
            .update({
              status: draft.status,
              delivered_prompt: draft.deliveredPrompt.trim() || null,
            })
            .eq('id', req.id);
        } catch {
          // best-effort: a lista local já foi atualizada.
        }
      })();
    }
    setFeedback(`Pedido "${req.title}" atualizado.`);
  };

  // BACKEND_INTEGRATION (Muse): Sincronizar valores de planos e pacotes com tabela plans e Price IDs do Stripe
  const handleSavePlanPricing = (planId: PaidPlanId) => {
    const draft = planDrafts[planId];
    const monthlyPriceBrl = Number(draft.monthlyPriceBrl.replace(',', '.'));
    const quarterlyDiscountPercent = Number(draft.quarterlyDiscountPercent.replace(',', '.'));
    const yearlyDiscountPercent = Number(draft.yearlyDiscountPercent.replace(',', '.'));
    if (!Number.isFinite(monthlyPriceBrl) || monthlyPriceBrl <= 0) {
      addToast({ title: 'Valor mensal inválido', variant: 'error' });
      return;
    }
    persistLibraryState({
      ...libraryState,
      planOverrides: {
        ...libraryState.planOverrides,
        [planId]: {
          monthlyPriceBrl,
          quarterlyDiscountPercent: Number.isFinite(quarterlyDiscountPercent)
            ? quarterlyDiscountPercent
            : 10,
          yearlyDiscountPercent: Number.isFinite(yearlyDiscountPercent)
            ? yearlyDiscountPercent
            : 20,
        },
      },
    });
    setFeedback(`Preços do plano ${planId.toUpperCase()} salvos para exibição no site.`);
  };

  const handleSavePackPrice = (packId: string) => {
    const raw = packDrafts[packId] ?? '';
    const parsed = Number(raw.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      addToast({ title: 'Preço do pacote inválido', variant: 'error' });
      return;
    }
    persistLibraryState({
      ...libraryState,
      creditPackOverrides: {
        ...libraryState.creditPackOverrides,
        [packId]: { priceBrl: parsed },
      },
    });
    setFeedback('Preço do pacote de créditos atualizado.');
  };

  const handleResetPricingDefaults = () => {
    persistLibraryState({
      ...libraryState,
      planOverrides: {},
      creditPackOverrides: {},
    });
    setPlanDrafts({
      essencial: {
        monthlyPriceBrl: String(INITIAL_PLANS[0].priceBrl),
        quarterlyDiscountPercent: '10',
        yearlyDiscountPercent: '20',
      },
      pro: {
        monthlyPriceBrl: String(INITIAL_PLANS[1].priceBrl),
        quarterlyDiscountPercent: '10',
        yearlyDiscountPercent: '20',
      },
      premium: {
        monthlyPriceBrl: String(INITIAL_PLANS[2].priceBrl),
        quarterlyDiscountPercent: '10',
        yearlyDiscountPercent: '20',
      },
    });
    const resetPacks: Record<string, string> = {};
    for (const pack of CREDIT_PACKS) {
      resetPacks[pack.id] = String(pack.priceBrl);
    }
    setPackDrafts(resetPacks);
    setFeedback('Preços restaurados para os valores padrão.');
  };

  const resetCategoryForm = () => {
    setCategoryForm({ name: '', description: '', image: '' });
    setEditingCategoryId(null);
  };

  const startEditCategory = (category: CategoryItem) => {
    setCategoryForm({ name: category.name, description: category.description, image: category.image });
    setEditingCategoryId(category.id);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCategory(true);
    try {
      if (editingCategoryId) {
        await adminUpdateCategory(editingCategoryId, categoryForm);
        setFeedback('Categoria atualizada.');
      } else {
        await adminCreateCategory(categoryForm);
        setFeedback('Categoria criada.');
      }
      resetCategoryForm();
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao salvar categoria',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar a categoria.',
        variant: 'error',
      });
    } finally {
      setSavingCategory(false);
    }
  };

  const handleCategoryCoverUpload = async (file: File) => {
    setUploadingCategoryCover(true);
    try {
      const url = await uploadSiteImage(file, categoryForm.name || 'categoria');
      setCategoryForm((f) => ({ ...f, image: url }));
      setFeedback('Imagem de capa enviada.');
    } catch (err) {
      addToast({
        title: 'Erro ao enviar imagem',
        description: err instanceof Error ? err.message : 'Não foi possível enviar a imagem.',
        variant: 'error',
      });
    } finally {
      setUploadingCategoryCover(false);
    }
  };

  const deleteCategory = async (category: CategoryItem) => {
    setDeletingCategoryId(category.id);
    try {
      await adminDeleteCategory(category.id);
      setFeedback(`Categoria "${category.name}" excluída.`);
      if (editingCategoryId === category.id) resetCategoryForm();
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao excluir categoria',
        description:
          err instanceof Error ? err.message : 'Não foi possível excluir a categoria.',
        variant: 'error',
      });
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const handleCreateNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingNotice(true);
    try {
      await adminCreateNotice(newNoticeTitle, newNoticeMsg);
      setNewNoticeTitle('');
      setNewNoticeMsg('');
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao publicar aviso',
        description:
          err instanceof Error ? err.message : 'Não foi possível criar o aviso.',
        variant: 'error',
      });
    } finally {
      setCreatingNotice(false);
    }
  };

  const deleteNotice = async (id: string) => {
    setDeletingNoticeId(id);
    try {
      await adminDeleteNotice(id);
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao remover aviso',
        description:
          err instanceof Error ? err.message : 'Não foi possível excluir o aviso.',
        variant: 'error',
      });
    } finally {
      setDeletingNoticeId(null);
    }
  };

  const saveMaintenanceSettings = async (nextEnabled: boolean) => {
    setSavingMaintenance(true);
    setFeedback(null);
    try {
      const maintenance = await adminSetMaintenance({
        enabled: nextEnabled,
        title: maintTitle,
        message: maintMessage,
        estimatedReturn: maintEstimatedReturn,
      });
      setMaintEnabled(maintenance.enabled);
      setMaintTitle(maintenance.title);
      setMaintMessage(maintenance.message);
      setMaintEstimatedReturn(maintenance.estimatedReturn);
      setData((prev) => (prev ? { ...prev, maintenance } : prev));
      await refreshConfig();
      const statusMsg = maintenance.enabled
        ? 'Modo de manutenção ativado para os usuários.'
        : 'Modo de manutenção desativado. Plataforma online para todos.';
      setFeedback(statusMsg);
      addToast({
        title: maintenance.enabled ? 'Manutenção ativada' : 'Manutenção desativada',
        description: statusMsg,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Erro ao atualizar manutenção',
        description:
          err instanceof Error ? err.message : 'Tente novamente em alguns segundos.',
        variant: 'error',
      });
    } finally {
      setSavingMaintenance(false);
    }
  };

  const handleMaintenanceFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveMaintenanceSettings(maintEnabled);
  };

  const handleSaveFalQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLimit = Math.max(0, Math.floor(Number(falLimitInput) || 0));
    setSavingFalQuota(true);
    try {
      const falQuota = await adminSetFalQuota(parsedLimit, data?.falQuota?.used ?? 0);
      setData((prev) => (prev ? { ...prev, falQuota } : prev));
      setFalLimitInput(String(falQuota.limit));
      await refreshConfig();
      addToast({
        title: 'Limite atualizado',
        description: `Limite de proteção da fal.ai definido para ${falQuota.limit} imagens.`,
        variant: 'success',
      });
    } catch (err) {
      addToast({
        title: 'Erro ao atualizar limite',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar a cota Fal.',
        variant: 'error',
      });
    } finally {
      setSavingFalQuota(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12">
        <div className="h-72 rounded-2xl skeleton-violet border border-slate-300 dark:border-white/10" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
          Administração restrita
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-slate-950 dark:text-white">
          Painel Administrativo PromptFace
        </h1>
      </div>

      {feedback && (
        <div className="rounded-xl border border-emerald-600/45 bg-emerald-50 text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/30 px-4 py-3 text-xs dark:text-emerald-200">
          {feedback}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-white/10 pb-4">
        {(
          [
            ['metricas', 'Estatísticas e Biblioteca'],
            ['usuarios', `Usuários (${data.users.length})`],
            ['cenarios', `Biblioteca & Pedidos (${data.scenarios.length})`],
            ['planos', 'Planos e Pacotes'],
            ['geracoes', 'Consumo de API'],
            ['avisos', 'Avisos, VIP e UTMs'],
            ['moderacao', `Moderação (${data.moderationLogs.length})`],
            [
              'manutencao',
              data.maintenance?.enabled ? 'Modo de Manutenção (Ativo)' : 'Modo de Manutenção',
            ],
          ] as [AdminTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setTab(id);
              if (id === 'manutencao') {
                setSearchParams({ tab: 'manutencao' }, { replace: true });
              } else if (searchParams.has('tab')) {
                setSearchParams({}, { replace: true });
              }
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === id
                ? 'bg-[#7C3AED] text-white'
                : id === 'manutencao' && data.maintenance?.enabled
                ? 'bg-amber-100 text-amber-950 border border-amber-400 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-500/40'
                : 'bg-white text-slate-700 border border-slate-300 hover:text-slate-950 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'metricas' && (() => {
        const publishedScenarios = mergedScenarios.filter(
          (s) => s.active !== false && s.status !== 'rascunho'
        );
        const totalCopies = mergedScenarios.reduce(
          (acc, s) => acc + (s.copyCount ?? 0) + (libraryState.copyDeltaByPromptId[s.id] ?? 0),
          0
        );
        const totalFavorites = mergedScenarios.reduce(
          (acc, s) =>
            acc + (s.favoriteCount ?? 0) + (libraryState.favoriteDeltaByPromptId[s.id] ?? 0),
          0
        );
        const addedRecently = publishedScenarios.filter((s) => isScenarioNew(s.createdAt)).length;
        const topCopied = filterAndSortPromptCatalog(mergedScenarios, {
          sortBy: 'copied',
          copyDeltas: libraryState.copyDeltaByPromptId,
          favoriteDeltas: libraryState.favoriteDeltaByPromptId,
        }).slice(0, 5);
        const topFavorited = filterAndSortPromptCatalog(mergedScenarios, {
          sortBy: 'favorited',
          copyDeltas: libraryState.copyDeltaByPromptId,
          favoriteDeltas: libraryState.favoriteDeltaByPromptId,
        }).slice(0, 5);
        const planCounts = { free: 0, essencial: 0, pro: 0, premium: 0 };
        for (const u of data.users) {
          planCounts[normalizePromptPlanTier(u.planId)] += 1;
        }

        return (
          <div className="space-y-8">
            {/* Testar como plano — override de plano só para o admin. Não
                muda a assinatura nem o plano real (users.plan_id): o plano
                escolhido vale só neste navegador, até voltar ao plano real,
                e serve para testar as travas e os benefícios de cada plano
                (biblioteca, chatbot, PDF, pedido personalizado, votos e
                Criar prompt por foto). */}
            <div className="rounded-2xl border border-violet-300/60 bg-violet-50/60 dark:border-[#7C3AED]/40 dark:bg-[#7C3AED]/10 p-5 space-y-3 shadow-sm dark:shadow-none">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                    <FlaskConical className="w-4 h-4" aria-hidden="true" />
                    <span>Testar como plano</span>
                  </span>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-950 dark:text-white">
                    Use qualquer plano para testar
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
                    Seu plano real é{' '}
                    <strong className="text-slate-950 dark:text-white">
                      {formatUserPlanLabel(user?.planId)}
                    </strong>{' '}
                    e não muda. O plano escolhido aqui vale só neste navegador
                    e só para você, até você voltar ao seu plano real.
                  </p>
                </div>
                {planOverride && (
                  <span className="shrink-0 rounded-full bg-[#7C3AED] px-2.5 py-1 text-[11px] font-bold text-white">
                    Testando como {formatUserPlanLabel(planOverride)}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {PLAN_OVERRIDE_OPTIONS.map((option) => {
                  const selected = planOverride === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setPlanOverride(option.id)}
                      aria-pressed={selected}
                      className={`inline-flex flex-col items-start gap-0.5 rounded-xl px-3.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] ${
                        selected
                          ? 'bg-[#7C3AED] text-white'
                          : 'bg-white text-slate-700 border border-slate-300 hover:text-slate-950 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold">
                        {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        {option.label}
                      </span>
                      <span
                        className={`text-[11px] ${
                          selected ? 'text-violet-100' : 'text-slate-500 dark:text-[#71717A]'
                        }`}
                      >
                        {option.hint}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPlanOverride(null)}
                  disabled={!planOverride}
                  title={planOverride ? 'Voltar a usar seu plano real' : 'Você já está usando seu plano real'}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C3AED] bg-white text-slate-700 border border-slate-300 hover:text-slate-950 disabled:opacity-50 disabled:cursor-not-allowed dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Usar meu plano real
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'MRR (Receita mensal)',
                  val: `R$ ${data.metrics.mrrBrl.toFixed(2).replace('.', ',')}`,
                },
                { label: 'Assinaturas ativas', val: String(data.metrics.activeSubscriptions) },
                { label: 'Usuários cadastrados', val: String(data.metrics.totalUsers) },
                { label: 'Prompts ativos', val: String(publishedScenarios.length) },
                { label: 'Prompts novos (14 dias)', val: String(addedRecently) },
                { label: 'Total de cópias', val: totalCopies.toLocaleString('pt-BR') },
                { label: 'Total de favoritos', val: totalFavorites.toLocaleString('pt-BR') },
                {
                  label: 'Pedidos sob medida (PREMIUM)',
                  val: String(libraryState.customPromptRequests.length),
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 shadow-sm dark:shadow-none"
                >
                  <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">{kpi.label}</p>
                  <p className="mt-2 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
                    {kpi.val}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 space-y-3 shadow-sm dark:shadow-none">
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Prompts mais copiados
                </h2>
                <ul className="space-y-2 text-xs">
                  {topCopied.map((s, idx) => {
                    const count =
                      (s.copyCount ?? 0) + (libraryState.copyDeltaByPromptId[s.id] ?? 0);
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-800 dark:text-[#E4E4E7]">
                          {idx + 1}. {s.title}
                        </span>
                        <span className="font-mono-num font-semibold text-violet-700 dark:text-[#C4B5FD] shrink-0">
                          {count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 space-y-3 shadow-sm dark:shadow-none">
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Prompts mais favoritados
                </h2>
                <ul className="space-y-2 text-xs">
                  {topFavorited.map((s, idx) => {
                    const count =
                      (s.favoriteCount ?? 0) + (libraryState.favoriteDeltaByPromptId[s.id] ?? 0);
                    return (
                      <li key={s.id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-slate-800 dark:text-[#E4E4E7]">
                          {idx + 1}. {s.title}
                        </span>
                        <span className="font-mono-num font-semibold text-rose-600 dark:text-rose-300 shrink-0">
                          {count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 space-y-3 shadow-sm dark:shadow-none">
                <h2 className="font-display text-base font-bold text-slate-950 dark:text-white">
                  Cadastros por plano
                </h2>
                <div className="space-y-2 text-xs">
                  {(
                    [
                      ['Gratuito', planCounts.free],
                      ['Essencial', planCounts.essencial],
                      ['PRO', planCounts.pro],
                      ['PREMIUM', planCounts.premium],
                    ] as const
                  ).map(([label, qty]) => (
                    <div key={label} className="flex items-center justify-between gap-2">
                      <span className="text-slate-700 dark:text-[#D4D4D8]">{label}</span>
                      <span className="font-mono-num font-semibold text-slate-950 dark:text-white">
                        {qty}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <AdminHealthPanel
              users={data.users}
              generations={data.generations}
              plans={data.plans}
            />

            <AdminStatsSection
              dailyStats30d={data.dailyStats30d}
              users={data.users}
              generations={data.generations}
            />
          </div>
        );
      })()}

      {tab === 'usuarios' && (
        <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
              <tr>
                <th className="py-3.5 px-4">Nome</th>
                <th className="py-3.5 px-4">E-mail</th>
                <th className="py-3.5 px-4">Plano</th>
                <th className="py-3.5 px-4 text-right">Créditos</th>
                <th className="py-3.5 px-4 text-right">Ajustar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-white/5">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4 text-slate-950 dark:text-white">{u.name}</td>
                  <td className="py-3 px-4 text-slate-700 dark:text-[#A1A1AA]">{u.email}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-violet-700 dark:text-[#C4B5FD]">
                    {formatUserPlanLabel(u.planId)}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num text-slate-950 dark:text-white">{u.credits}</td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button
                      type="button"
                      disabled={pendingCreditKey === `${u.id}:10`}
                      onClick={() => adjustCredits(u.id, 10)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#7C3AED] text-xs text-white disabled:opacity-60"
                    >
                      {pendingCreditKey === `${u.id}:10` && <ButtonSpinner size="xs" />}
                      <span>+10</span>
                    </button>
                    <button
                      type="button"
                      disabled={pendingCreditKey === `${u.id}:-10`}
                      onClick={() => adjustCredits(u.id, -10)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
                    >
                      {pendingCreditKey === `${u.id}:-10` && <ButtonSpinner size="xs" />}
                      <span>-10</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'cenarios' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['cenarios', `Prompts e Cenários (${data.scenarios.length})`],
                ['categorias', `Categorias (${data.categories.length})`],
                ['pedidos', `Pedidos sob medida (${libraryState.customPromptRequests.length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCatalogSubTab(id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  catalogSubTab === id
                    ? 'bg-[#7C3AED] text-white'
                    : 'bg-white text-slate-700 border border-slate-300 hover:text-slate-950 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:border-white/10 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {catalogSubTab === 'cenarios' && (
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      Criar vários cenários de uma vez
                    </h2>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                      Escolha até {BULK_MAX_PHOTOS} fotos — a IA descreve cada uma (título,
                      descrição, roupa, ambiente, pose, luz, estilo e categoria) e você revisa
                      tudo antes de adicionar ao site. O rosto das fotos nunca é descrito. A
                      IA descreve uma foto por vez, com uma pausa entre elas, para não bater
                      no limite gratuito — 10 fotos levam cerca de 3 minutos.
                    </p>
                  </div>
                  <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap disabled:opacity-60">
                    {bulkProcessing && <ButtonSpinner size="xs" />}
                    <span>{bulkProcessing ? 'Descrevendo…' : 'Escolher fotos'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      disabled={bulkProcessing || bulkSaving}
                      onChange={(e) => {
                        // Copia os arquivos ANTES de limpar o input: FileList é
                        // "viva" e esvazia junto quando o valor é limpo.
                        const files = Array.from(e.target.files ?? []);
                        e.target.value = '';
                        if (files.length > 0) void handleBulkFiles(files);
                      }}
                    />
                  </label>
                </div>

                {bulkDrafts.length > 0 && (
                  <>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      {bulkDrafts.length} {bulkDrafts.length === 1 ? 'foto' : 'fotos'} ·{' '}
                      {bulkReadyCount} {bulkReadyCount === 1 ? 'pronta' : 'prontas'} para adicionar
                    </p>
                    {bulkProcessing && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-medium text-violet-700 dark:text-[#C4B5FD]">
                          Descrevendo {bulkDoneCount} de {bulkDrafts.length}… uma por vez, com uma
                          pausa entre elas.
                        </p>
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#7C3AED] transition-all duration-500 animate-pulse"
                            style={{
                              width: `${Math.round((bulkDoneCount / bulkDrafts.length) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                    <ul className="space-y-3">
                      {bulkDrafts.map((d) => (
                        <li
                          key={d.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 dark:border-white/10 dark:bg-[#101018] p-3 space-y-3"
                        >
                          <div className="flex gap-3">
                            {d.imageUrl !== '' ? (
                              <img
                                src={d.imageUrl}
                                alt=""
                                className="w-14 h-[4.5rem] shrink-0 object-cover rounded-lg border border-slate-300 dark:border-white/15"
                              />
                            ) : (
                              <div className="w-14 h-[4.5rem] shrink-0 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 flex items-center justify-center animate-pulse">
                                <ButtonSpinner size="xs" />
                              </div>
                            )}
                            <div className="flex-1 min-w-0 space-y-2">
                              <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                  type="text"
                                  value={d.title}
                                  onChange={(e) => updateBulkDraft(d.id, { title: e.target.value })}
                                  placeholder="Título do cenário"
                                  aria-label={`Título de ${d.fileName}`}
                                  disabled={bulkSaving}
                                  className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                                <select
                                  value={d.categoryId}
                                  onChange={(e) => updateBulkDraft(d.id, { categoryId: e.target.value })}
                                  aria-label={`Categoria de ${d.fileName}`}
                                  disabled={bulkSaving}
                                  className="w-full sm:w-44 shrink-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                >
                                  {data.categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                      {c.name}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBulkDrafts((prev) => prev.filter((x) => x.id !== d.id));
                                    if (bulkExpandedId === d.id) setBulkExpandedId(null);
                                  }}
                                  disabled={bulkSaving}
                                  aria-label={`Remover ${d.fileName} da lista`}
                                  className="inline-flex items-center justify-center w-9 h-9 shrink-0 rounded-xl border border-slate-300 text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-50"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${bulkScenarioStatusClass(d.status)} ${
                                    d.status === 'enviando' || d.status === 'descrevendo' || d.status === 'tentando'
                                      ? 'animate-pulse'
                                      : ''
                                  }`}
                                >
                                  {(d.status === 'enviando' || d.status === 'descrevendo' || d.status === 'tentando') && (
                                    <ButtonSpinner size="xs" />
                                  )}
                                  {bulkScenarioStatusLabel(d.status)}
                                </span>
                                <span className="text-slate-500 dark:text-[#A1A1AA] truncate max-w-56">
                                  {d.fileName}
                                </span>
                                {d.status === 'erro' && (
                                  <>
                                    <span className="text-red-600 dark:text-red-400">{d.error}</span>
                                    <button
                                      type="button"
                                      disabled={bulkSaving}
                                      onClick={() => void retryBulkDraft(d)}
                                      className="font-semibold text-violet-700 hover:underline disabled:opacity-50 dark:text-[#A855F7]"
                                    >
                                      Tentar de novo
                                    </button>
                                  </>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setBulkExpandedId(bulkExpandedId === d.id ? null : d.id)}
                                className="text-xs font-semibold text-violet-700 hover:underline dark:text-[#A855F7]"
                              >
                                {bulkExpandedId === d.id ? 'Esconder detalhes' : 'Editar detalhes'}
                              </button>
                            </div>
                          </div>
                          {bulkExpandedId === d.id && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div className="sm:col-span-2">
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Descrição</label>
                                <input
                                  type="text"
                                  value={d.description}
                                  onChange={(e) => updateBulkDraft(d.id, { description: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Roupa padrão</label>
                                <input
                                  type="text"
                                  value={d.outfit}
                                  onChange={(e) => updateBulkDraft(d.id, { outfit: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Ambiente padrão</label>
                                <input
                                  type="text"
                                  value={d.environment}
                                  onChange={(e) => updateBulkDraft(d.id, { environment: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Pose padrão</label>
                                <input
                                  type="text"
                                  value={d.pose}
                                  onChange={(e) => updateBulkDraft(d.id, { pose: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Iluminação padrão</label>
                                <input
                                  type="text"
                                  value={d.lighting}
                                  onChange={(e) => updateBulkDraft(d.id, { lighting: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div>
                                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Estilo fotográfico padrão</label>
                                <input
                                  type="text"
                                  value={d.style}
                                  onChange={(e) => updateBulkDraft(d.id, { style: e.target.value })}
                                  disabled={bulkSaving}
                                  className="w-full px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                                />
                              </div>
                              <div className="sm:col-span-2 flex items-center gap-6">
                                <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={d.popular}
                                    onChange={(e) => updateBulkDraft(d.id, { popular: e.target.checked })}
                                    disabled={bulkSaving}
                                    className="h-4 w-4 accent-[#7C3AED]"
                                  />
                                  Popular
                                </label>
                                <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={d.active}
                                    onChange={(e) => updateBulkDraft(d.id, { active: e.target.checked })}
                                    disabled={bulkSaving}
                                    className="h-4 w-4 accent-[#7C3AED]"
                                  />
                                  Ativo no site
                                </label>
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={bulkSaving || bulkProcessing || bulkReadyCount === 0}
                        onClick={() => void handleSaveBulk()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
                      >
                        {bulkSaving && <ButtonSpinner size="sm" />}
                        <span>
                          {bulkSaving
                            ? bulkSaveProgress || 'Salvando…'
                            : `Adicionar todos ao site (${bulkReadyCount})`}
                        </span>
                      </button>
                      {confirmClearBulk ? (
                        <span className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setBulkDrafts([]);
                              setBulkExpandedId(null);
                              setConfirmClearBulk(false);
                            }}
                            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
                          >
                            Confirmar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearBulk(false)}
                            className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white"
                          >
                            Cancelar
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={bulkProcessing || bulkSaving}
                          onClick={() => setConfirmClearBulk(true)}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
                        >
                          Limpar lista
                        </button>
                      )}
                      {bulkProcessing && (
                        <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                          Descrevendo as fotos, 2 por vez…
                        </span>
                      )}
                    </div>
                  </>
                )}
              </div>
              {/* Importar lote de prompts (JSON) — sem a IA redescrever nada */}
              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 space-y-1">
                    <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                      Importar lote de prompts (JSON)
                    </h2>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                      Para os lotes de 100 prompts/dia: escolha o arquivo JSON do lote e as
                      fotos. Cada prompt casa com a foto pelo nome exato do arquivo (ex.:
                      01-lamborghini-...jpg) — não é pela ordem, então não mistura. O
                      importador sobe cada foto e cria o cenário com o prompt exato do lote,
                      em PT e EN, sem a IA redescrever nada. Confira a miniatura ao lado de
                      cada título antes de importar. Itens com o título já existente no site
                      são pulados, então dá para importar o mesmo lote de novo sem duplicar.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2 shrink-0">
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap disabled:opacity-60">
                      <span>{loteFileName !== '' ? 'Trocar JSON' : 'Escolher JSON do lote'}</span>
                      <input
                        type="file"
                        accept="application/json,.json"
                        className="hidden"
                        disabled={loteImporting}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleLoteJsonFile(file);
                        }}
                      />
                    </label>
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold uppercase tracking-wider text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white cursor-pointer whitespace-nowrap disabled:opacity-60">
                      <span>Escolher fotos ({lotePhotos.length})</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="hidden"
                        disabled={loteImporting}
                        onChange={(e) => {
                          const files = Array.from(e.target.files ?? []);
                          e.target.value = '';
                          if (files.length > 0) handleLotePhotos(files);
                        }}
                      />
                    </label>
                  </div>
                </div>

                {loteItems.length > 0 && (
                  <>
                    <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      {loteFileName !== '' && <span className="font-medium">{loteFileName} · </span>}
                      {loteItems.length} {loteItems.length === 1 ? 'item' : 'itens'} ·{' '}
                      {loteItems.filter((it) => lotePhotoByName(it.foto)).length} com foto
                      encontrada
                    </p>
                    {loteImporting && loteProgress !== '' && (
                      <p className="text-xs font-medium text-violet-700 dark:text-[#C4B5FD]">
                        {loteProgress}
                      </p>
                    )}
                    <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {loteItems.map((item) => {
                        const photo = lotePhotoByName(item.foto);
                        const thumb = photo ? loteThumbUrls.get(photo.name) : undefined;
                        const st = loteStatus[item.numero];
                        return (
                          <li
                            key={item.numero}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/60 dark:border-white/10 dark:bg-[#101018] p-2.5"
                          >
                            {thumb ? (
                              <img
                                src={thumb}
                                alt=""
                                className="w-10 h-14 shrink-0 object-cover rounded-lg border border-slate-300 dark:border-white/15"
                              />
                            ) : (
                              <div className="w-10 h-14 shrink-0 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-300 dark:border-white/10 flex items-center justify-center text-[10px] text-slate-400">
                                sem foto
                              </div>
                            )}
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-950 dark:text-white truncate">
                                {String(item.numero).padStart(2, '0')} · {item.titulo}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA] truncate">
                                {item.categoria} · {item.foto}
                                {st?.message ? ` · ${st.message}` : ''}
                              </p>
                            </div>
                            <span
                              className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                st?.status === 'ok'
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : st?.status === 'existe'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300'
                                    : st?.status === 'erro'
                                      ? 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                                      : st?.status === 'enviando'
                                        ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 animate-pulse'
                                        : photo
                                          ? 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-[#A1A1AA]'
                                          : 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'
                              }`}
                            >
                              {st ? loteStatusLabel[st.status] : photo ? 'Foto ok' : 'Falta foto'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={
                          loteImporting ||
                          loteItems.filter((it) => lotePhotoByName(it.foto)).length === 0
                        }
                        onClick={() => void runLoteImport()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
                      >
                        {loteImporting && <ButtonSpinner size="sm" />}
                        <span>
                          {loteImporting
                            ? loteProgress || 'Importando…'
                            : `Importar lote (${loteItems.filter((it) => lotePhotoByName(it.foto)).length})`}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={loteImporting}
                        onClick={clearLoteImport}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
                      >
                        Limpar lote
                      </button>
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={openNewScenario}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Novo cenário
                </button>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                <select
                  value={scenarioFilterCategory}
                  onChange={(e) => setScenarioFilterCategory(e.target.value)}
                  aria-label="Filtrar cenários por categoria"
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                >
                  <option value="all">Todas as categorias ({data.scenarios.length})</option>
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  value={scenarioSearch}
                  onChange={(e) => setScenarioSearch(e.target.value)}
                  placeholder="Buscar cenário..."
                  aria-label="Buscar cenário"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                />
                <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                  {filteredScenarios.length} {filteredScenarios.length === 1 ? 'cenário' : 'cenários'}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    <tr>
                      <th className="py-3 px-4">Capa</th>
                      <th className="py-3 px-4">Prompt / Categoria</th>
                      <th className="py-3 px-4">Acesso e Destaques</th>
                      <th className="py-3 px-4">Cópias / Favs</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {filteredScenarios.map((s) => {
                      const copies =
                        (s.copyCount ?? 0) + (libraryState.copyDeltaByPromptId[s.id] ?? 0);
                      const favs =
                        (s.favoriteCount ?? 0) + (libraryState.favoriteDeltaByPromptId[s.id] ?? 0);
                      const isDraft = s.status === 'rascunho';
                      return (
                        <tr key={s.id}>
                          <td className="py-2.5 px-4">
                            <img
                              src={s.image}
                              alt=""
                              className="w-10 h-12 object-cover rounded-lg border border-slate-300 dark:border-white/15"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-slate-950 dark:text-white">{s.title}</p>
                            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                              {s.categoryName} · {s.difficulty ?? 'intermediário'}
                            </p>
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleScenarioOverrideFlag(s, 'isFree')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  s.isFree
                                    ? 'bg-emerald-600 text-white'
                                    : 'border border-slate-300 text-slate-700 hover:border-emerald-500 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                                }`}
                              >
                                <Check className="h-3 w-3" aria-hidden="true" />
                                <span>Gratuito</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleScenarioOverrideFlag(s, 'isPromptOfTheDay')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  s.isPromptOfTheDay
                                    ? 'bg-amber-500 text-slate-950'
                                    : 'border border-slate-300 text-slate-700 hover:border-amber-500 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                                }`}
                              >
                                <Star className="h-3 w-3" aria-hidden="true" />
                                <span>Do dia</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleScenarioOverrideFlag(s, 'isProExclusive')}
                                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                  s.isProExclusive
                                    ? 'bg-violet-700 text-white'
                                    : 'border border-slate-300 text-slate-700 hover:border-violet-500 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white'
                                }`}
                              >
                                <Crown className="h-3 w-3" aria-hidden="true" />
                                <span>PRO</span>
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono-num text-slate-700 dark:text-[#D4D4D8]">
                            {copies} / {favs}
                          </td>
                          <td className="py-2.5 px-4">
                            <button
                              type="button"
                              onClick={() => toggleScenarioOverrideFlag(s, 'status')}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                !isDraft && s.active !== false
                                  ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300'
                                  : 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-[#A1A1AA]'
                              }`}
                            >
                              {s.active === false ? 'Oculto' : isDraft ? 'Rascunho' : 'Publicado'}
                            </button>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <div className="inline-flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => startEditScenario(s)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-violet-700 text-xs text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                disabled={togglingScenarioId === s.id}
                                onClick={() => void toggleScenarioActive(s)}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-slate-300 text-xs text-slate-900 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 disabled:opacity-60"
                              >
                                {togglingScenarioId === s.id && <ButtonSpinner size="xs" />}
                                <span>{s.active ? 'Desativar' : 'Ativar'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={deletingScenarioId === s.id}
                                onClick={() => setPendingDeleteTarget({ type: 'scenario', item: s })}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-red-600/50 text-xs text-red-800 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-950/30 disabled:opacity-60"
                              >
                                {deletingScenarioId === s.id && <ButtonSpinner size="xs" />}
                                <span>Excluir</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredScenarios.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 px-4 text-center text-xs text-slate-700 dark:text-[#A1A1AA]">
                          Nenhum cenário encontrado para esse filtro.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {catalogSubTab === 'categorias' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">Categorias</h2>
              <form onSubmit={handleSaveCategory} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Nome</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.name}
                    onChange={(e) => setCategoryForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Ex.: Viagens pelo mundo"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Descrição</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.description}
                    onChange={(e) => setCategoryForm((f) => ({ ...f, description: e.target.value }))}
                    placeholder="Breve descrição da categoria"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    value={categoryForm.image}
                    onChange={(e) => setCategoryForm((f) => ({ ...f, image: e.target.value }))}
                    placeholder="URL da imagem de capa"
                    aria-label="URL da imagem de capa da categoria"
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                  />
                  <label className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 cursor-pointer whitespace-nowrap">
                    {uploadingCategoryCover ? <ButtonSpinner size="xs" /> : null}
                    <span>{uploadingCategoryCover ? 'Enviando...' : 'Enviar'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploadingCategoryCover}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (file) void handleCategoryCoverUpload(file);
                      }}
                    />
                  </label>
                </div>
                <div className="md:col-span-3 flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={savingCategory}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
                  >
                    {savingCategory && <ButtonSpinner size="sm" />}
                    <span>
                      {savingCategory ? 'Salvando...' : editingCategoryId ? 'Salvar alterações' : 'Adicionar categoria'}
                    </span>
                  </button>
                  {editingCategoryId && (
                    <button
                      type="button"
                      onClick={resetCategoryForm}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>
              </form>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                    <tr>
                      <th className="py-3 px-4">Nome</th>
                      <th className="py-3 px-4">Cenários</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {data.categories.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 text-slate-950 dark:text-white">
                          {c.name}
                          <span className="block text-xs text-slate-700 dark:text-[#A1A1AA]">{c.slug}</span>
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white font-mono-num">
                          {data.scenarios.filter((s) => s.categoryId === c.id).length}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => startEditCategory(c)}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-violet-700 text-xs text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              disabled={deletingCategoryId === c.id}
                              onClick={() => setPendingDeleteTarget({ type: 'category', item: c })}
                              className="inline-flex items-center gap-1.5 px-3 py-1 rounded border border-red-600/50 text-xs text-red-800 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-950/30 disabled:opacity-60"
                            >
                              {deletingCategoryId === c.id && <ButtonSpinner size="xs" />}
                              <span>Excluir</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {catalogSubTab === 'pedidos' && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Pedidos de prompt personalizado (PREMIUM)
                </h2>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                  Atualize o andamento e cole o prompt pronto para aparecer no Meu Espaço do assinante.
                </p>
              </div>
              {libraryState.customPromptRequests.length === 0 ? (
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                  Nenhum pedido personalizado enviado ainda.
                </p>
              ) : (
                <div className="space-y-4">
                  {libraryState.customPromptRequests.map((req) => {
                    const draft = requestEdits[req.id] ?? {
                      status: req.status,
                      deliveredPrompt: req.deliveredPrompt ?? '',
                    };
                    return (
                      <div
                        key={req.id}
                        className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-[#0B0B11] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-slate-950 dark:text-white">
                              {req.title}
                            </h3>
                            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                              {req.userEmail || 'Assinante PREMIUM'} · {req.monthKey}
                            </p>
                          </div>
                          <select
                            aria-label={`Status do pedido ${req.title}`}
                            value={draft.status}
                            onChange={(e) =>
                              setRequestEdits((prev) => ({
                                ...prev,
                                [req.id]: {
                                  ...draft,
                                  status: e.target.value as CustomPromptRequestItem['status'],
                                },
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white"
                          >
                            <option value="pendente">Pendente</option>
                            <option value="em_producao">Em produção</option>
                            <option value="entregue">Entregue</option>
                          </select>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">{req.details}</p>
                        {req.referenceStyle && (
                          <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                            Estilo preferido: {req.referenceStyle}
                          </p>
                        )}
                        <textarea
                          rows={2}
                          value={draft.deliveredPrompt}
                          onChange={(e) =>
                            setRequestEdits((prev) => ({
                              ...prev,
                              [req.id]: { ...draft, deliveredPrompt: e.target.value },
                            }))
                          }
                          placeholder="Cole aqui o prompt estruturado pronto para entregar ao cliente..."
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-950 dark:border-white/15 dark:bg-[#08080C] dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveCustomRequestAdmin(req)}
                          className="px-4 py-2 rounded-xl bg-[#7C3AED] text-xs font-semibold text-white hover:bg-[#6D28D9]"
                        >
                          Salvar entrega
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {scenarioModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={editingScenarioId ? 'Editar cenário' : 'Novo cenário'}
              className="fixed inset-0 z-50 bg-slate-950/80 dark:bg-[#08080C]/95 backdrop-blur-md flex items-center justify-center p-3 sm:p-6"
            >
              <div className="relative w-full max-w-2xl max-h-[94vh] overflow-y-auto rounded-2xl border border-slate-300 bg-white shadow-2xl dark:border-white/15 dark:bg-[#17171F]">
                <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-6 py-4 border-b border-slate-200 bg-white dark:border-white/10 dark:bg-[#17171F]">
                  <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    {editingScenarioId ? 'Editar cenário' : 'Novo cenário'}
                  </h2>
                  <button
                    type="button"
                    onClick={closeScenarioModal}
                    aria-label="Fechar"
                    className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-300 text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <form
                  id="scenario-form"
                  onSubmit={handleSaveScenario}
                  className="p-6 space-y-4"
                >
                  <div className="rounded-xl border border-dashed border-violet-400/60 bg-violet-50/50 dark:bg-[#7C3AED]/5 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 space-y-1">
                      <p className="text-sm font-medium text-slate-950 dark:text-white">
                        Criar a partir de foto
                      </p>
                      <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                        Envie a foto da cena e a IA preenche título, descrição, roupa, ambiente,
                        pose, luz e estilo. Você revisa tudo antes de salvar — o rosto da foto
                        nunca é descrito.
                      </p>
                    </div>
                    <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#6D28D9] cursor-pointer whitespace-nowrap">
                      {describingScene && <ButtonSpinner size="xs" />}
                      <span>{describingScene ? 'Descrevendo...' : 'Enviar foto e descrever'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={describingScene}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          if (file) void handleDescribeFromPhoto(file);
                        }}
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Título</label>
                      <input
                        type="text"
                        required
                        value={scenarioForm.title}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, title: e.target.value }))}
                        placeholder="Ex.: Pôr do sol em Tóquio"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Categoria</label>
                      <select
                        value={scenarioForm.categoryId}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, categoryId: e.target.value }))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      >
                        {data.categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Descrição</label>
                      <input
                        type="text"
                        required
                        value={scenarioForm.description}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, description: e.target.value }))}
                        placeholder="Breve descrição do cenário"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">
                        Imagem de capa (URL ou envio)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                        <input
                          type="text"
                          required
                          value={scenarioForm.image}
                          onChange={(e) => setScenarioForm((f) => ({ ...f, image: e.target.value }))}
                          placeholder="https://... ou envie um arquivo"
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                        />
                        <label className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 cursor-pointer whitespace-nowrap">
                          {uploadingCover ? <ButtonSpinner size="xs" /> : null}
                          <span>{uploadingCover ? 'Enviando...' : 'Enviar imagem'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={uploadingCover}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) void handleScenarioCoverUpload(file);
                            }}
                          />
                        </label>
                        {scenarioForm.image && (
                          <img
                            src={scenarioForm.image}
                            alt="Prévia da capa do cenário"
                            className="w-16 h-20 object-cover rounded-xl border border-slate-300 dark:border-white/15"
                          />
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Roupa padrão</label>
                      <input
                        type="text"
                        value={scenarioForm.outfit}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, outfit: e.target.value }))}
                        placeholder="Ex.: Terno grafite sob medida"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Ambiente padrão</label>
                      <input
                        type="text"
                        value={scenarioForm.environment}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, environment: e.target.value }))}
                        placeholder="Ex.: Terraço panorâmico em Dubai"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Pose padrão</label>
                      <input
                        type="text"
                        value={scenarioForm.pose}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, pose: e.target.value }))}
                        placeholder="Ex.: Apoiado no carro olhando para a câmera"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Iluminação padrão</label>
                      <input
                        type="text"
                        value={scenarioForm.lighting}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, lighting: e.target.value }))}
                        placeholder="Ex.: Golden hour quente com contraluz"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Estilo fotográfico padrão</label>
                      <input
                        type="text"
                        value={scenarioForm.style}
                        onChange={(e) => setScenarioForm((f) => ({ ...f, style: e.target.value }))}
                        placeholder="Ex.: Editorial Leica 50mm f/1.4"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Nível de detalhe</label>
                      <select
                        value={scenarioForm.difficulty}
                        onChange={(e) =>
                          setScenarioForm((f) => ({
                            ...f,
                            difficulty: e.target.value as PromptDifficulty,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      >
                        <option value="iniciante">Iniciante</option>
                        <option value="intermediário">Intermediário</option>
                        <option value="avançado">Avançado</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Status de publicação</label>
                      <select
                        value={scenarioForm.status}
                        onChange={(e) =>
                          setScenarioForm((f) => ({ ...f, status: e.target.value as PromptStatus }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      >
                        <option value="publicado">Publicado</option>
                        <option value="rascunho">Rascunho</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">Ordem de exibição</label>
                      <input
                        type="number"
                        min={1}
                        max={9999}
                        value={scenarioForm.order}
                        onChange={(e) =>
                          setScenarioForm((f) => ({ ...f, order: Number(e.target.value) || 99 }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">
                        Tags da biblioteca (separadas por vírgula)
                      </label>
                      <input
                        type="text"
                        value={scenarioForm.tagsInput}
                        onChange={(e) =>
                          setScenarioForm((f) => ({ ...f, tagsInput: e.target.value }))
                        }
                        placeholder="Ex.: editorial, noite, terno, leica"
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div className="md:col-span-2 flex flex-wrap items-center gap-4 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scenarioForm.isFree}
                          onChange={(e) => setScenarioForm((f) => ({ ...f, isFree: e.target.checked }))}
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        Prompt gratuito
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scenarioForm.isPromptOfTheDay}
                          onChange={(e) =>
                            setScenarioForm((f) => ({ ...f, isPromptOfTheDay: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        Prompt do dia
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scenarioForm.isProExclusive}
                          onChange={(e) =>
                            setScenarioForm((f) => ({ ...f, isProExclusive: e.target.checked }))
                          }
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        Exclusivo PRO/PREMIUM
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scenarioForm.popular}
                          onChange={(e) => setScenarioForm((f) => ({ ...f, popular: e.target.checked }))}
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        Popular
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-900 dark:text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scenarioForm.active}
                          onChange={(e) => setScenarioForm((f) => ({ ...f, active: e.target.checked }))}
                          className="h-4 w-4 accent-[#7C3AED]"
                        />
                        Ativo no site
                      </label>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={savingScenario}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
                    >
                      {savingScenario && <ButtonSpinner size="sm" />}
                      <span>
                        {savingScenario ? 'Salvando...' : editingScenarioId ? 'Salvar alterações' : 'Adicionar cenário'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={closeScenarioModal}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'planos' && (
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 shadow-sm dark:shadow-none">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Preços e descontos da biblioteca de prompts
              </h2>
              <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                Ajuste os valores mensais e descontos trimestral/anual dos planos e pacotes avulsos (modo demonstração local até integração Stripe no back-end).
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetPricingDefaults}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:text-slate-950 hover:bg-slate-100 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/10"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar padrões</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {INITIAL_PLANS.map((basePlan) => {
              const effective = getEffectivePlanDefinition(
                basePlan,
                libraryState.planOverrides[basePlan.id]
              );
              const draft = planDrafts[basePlan.id];
              return (
                <div
                  key={basePlan.id}
                  className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        {basePlan.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                        {basePlan.audience}
                      </p>
                    </div>
                    {basePlan.badge && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] text-[11px] font-semibold">
                        <Crown className="w-3 h-3" />
                        <span>{basePlan.badge}</span>
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0B10] border border-slate-200 dark:border-white/10 p-3 space-y-1 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
                    <p>
                      Mensal:{' '}
                      <strong className="text-slate-950 dark:text-white">
                        {effective.priceFormatted}
                      </strong>
                    </p>
                    <p>
                      Trimestral: R$ {effective.quarterlyPriceBrl.toFixed(2).replace('.', ',')} (
                      {Math.round(Number(draft.quarterlyDiscountPercent || 0))}% OFF)
                    </p>
                    <p>
                      Anual: R$ {effective.yearlyPriceBrl.toFixed(2).replace('.', ',')} (
                      {Math.round(Number(draft.yearlyDiscountPercent || 0))}% OFF)
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 dark:text-[#A1A1AA] mb-1">
                        Valor mensal (R$)
                      </label>
                      <input
                        type="text"
                        value={draft.monthlyPriceBrl}
                        onChange={(e) =>
                          setPlanDrafts((prev) => ({
                            ...prev,
                            [basePlan.id]: {
                              ...prev[basePlan.id],
                              monthlyPriceBrl: e.target.value,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 dark:text-[#A1A1AA] mb-1">
                          Desc. trimestral (%)
                        </label>
                        <input
                          type="text"
                          value={draft.quarterlyDiscountPercent}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [basePlan.id]: {
                                ...prev[basePlan.id],
                                quarterlyDiscountPercent: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 dark:text-[#A1A1AA] mb-1">
                          Desc. anual (%)
                        </label>
                        <input
                          type="text"
                          value={draft.yearlyDiscountPercent}
                          onChange={(e) =>
                            setPlanDrafts((prev) => ({
                              ...prev,
                              [basePlan.id]: {
                                ...prev[basePlan.id],
                                yearlyDiscountPercent: e.target.value,
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSavePlanPricing(basePlan.id)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Salvar plano {basePlan.name}</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
            <div>
              <h3 className="font-display text-base font-bold text-slate-950 dark:text-white">
                Pacotes avulsos de créditos (Criar prompt)
              </h3>
              <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                Planos da biblioteca não incluem créditos mensais. Assinantes PREMIUM recebem 10% de desconto automático na exibição desses pacotes.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {CREDIT_PACKS.map((pack) => {
                const effectivePack = getEffectiveCreditPack(
                  pack,
                  libraryState.creditPackOverrides[pack.id]
                );
                return (
                  <div
                    key={pack.id}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0B0B10] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-slate-950 dark:text-white">
                        {pack.credits} créditos
                      </span>
                      <span className="font-mono-num text-sm font-semibold text-violet-700 dark:text-[#C4B5FD]">
                        {effectivePack.priceFormatted}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
                      {pack.description}
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        aria-label={`Preço do pacote de ${pack.credits} créditos`}
                        value={packDrafts[pack.id] ?? String(pack.priceBrl)}
                        onChange={(e) =>
                          setPackDrafts((prev) => ({
                            ...prev,
                            [pack.id]: e.target.value,
                          }))
                        }
                        className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white border border-slate-300 text-sm text-slate-950 dark:bg-[#17171F] dark:border-white/15 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleSavePackPrice(pack.id)}
                        className="px-3.5 py-2 rounded-xl border border-violet-600 text-xs font-semibold text-violet-800 hover:bg-violet-50 dark:border-[#8B5CF6]/50 dark:text-[#C4B5FD] dark:hover:bg-[#7C3AED]/20 dark:hover:text-white"
                      >
                        Salvar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'geracoes' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveFalQuota}
            data-testid="admin-fal-quota-card"
            className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 flex flex-col md:flex-row md:items-end justify-between gap-4 shadow-sm dark:shadow-none"
          >
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
                Proteção contra cobrança · fal.ai
              </p>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Cota gratuita controlada: {data.falQuota?.used ?? 0} / {data.falQuota?.limit ?? DEFAULT_FAL_FREE_LIMIT} imagens usadas
              </h2>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                {data.falQuota?.active
                  ? `Chave FAL_API_KEY conectada. Restam ${data.falQuota.remaining} imagens antes do bloqueio automático.`
                  : `Chave FAL_API_KEY ainda não detectada no servidor. Quando ativada, o sistema bloqueia automaticamente ao atingir ${data.falQuota?.limit ?? DEFAULT_FAL_FREE_LIMIT} imagens.`}
              </p>
            </div>

            <div className="flex items-end gap-3 shrink-0">
              <div>
                <label
                  htmlFor="fal-limit-input"
                  className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1"
                >
                  Limite máximo
                </label>
                <input
                  id="fal-limit-input"
                  type="number"
                  min={0}
                  max={1000}
                  value={falLimitInput}
                  onChange={(e) => setFalLimitInput(e.target.value)}
                  className="w-28 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm font-mono-num text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={savingFalQuota}
                data-testid="save-fal-quota-button"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#7C3AED] text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#6D28D9] disabled:opacity-60"
              >
                {savingFalQuota && <ButtonSpinner size="xs" />}
                <span>{savingFalQuota ? 'Salvando...' : 'Salvar limite'}</span>
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Cenário</th>
                  <th className="py-3 px-4">Provedor / Modelo</th>
                  <th className="py-3 px-4 text-right">Custo API</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                {data.generations.map((g) => (
                  <tr key={g.id}>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
                      {new Date(g.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-4 text-slate-950 dark:text-white">{g.scenarioTitle}</td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                      {g.provider} · {g.model}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-950 dark:text-white">
                      US$ {(g.estimatedCostUsd || 0).toFixed(3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'avisos' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateNotice}
            className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none"
          >
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">Publicar novidade</h2>
            <input
              type="text"
              required
              value={newNoticeTitle}
              onChange={(e) => setNewNoticeTitle(e.target.value)}
              placeholder="Título do aviso"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
            />
            <textarea
              required
              rows={2}
              value={newNoticeMsg}
              onChange={(e) => setNewNoticeMsg(e.target.value)}
              placeholder="Mensagem para os usuários"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
            />
            <button
              type="submit"
              disabled={creatingNotice}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
            >
              {creatingNotice && <ButtonSpinner size="sm" />}
              <span>{creatingNotice ? 'Publicando...' : 'Publicar aviso'}</span>
            </button>
          </form>

          <div className="space-y-3">
            {data.notices.map((n) => (
              <div
                key={n.id}
                className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-5 flex items-start justify-between gap-4 shadow-sm dark:shadow-none"
              >
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-950 dark:text-white">{n.title}</h3>
                  <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">{n.message}</p>
                </div>
                <button
                  type="button"
                  disabled={deletingNoticeId === n.id}
                  onClick={() => deleteNotice(n.id)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:underline disabled:opacity-60 shrink-0"
                >
                  {deletingNoticeId === n.id && <ButtonSpinner size="xs" />}
                  <span>{deletingNoticeId === n.id ? 'Removendo...' : 'Remover'}</span>
                </button>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Grupo VIP no WhatsApp
              </h2>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
              Link do grupo fechado exibido na área logada, rodapé e Meu Espaço para os membros acompanharem novos prompts. Deixe vazio para ocultar.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={groupUrl}
                onChange={(e) => setGroupUrl(e.target.value)}
                placeholder="https://chat.whatsapp.com/..."
                aria-label="Link do grupo de WhatsApp VIP"
                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
              />
              <button
                type="button"
                disabled={savingGroupUrl}
                onClick={() => void handleSaveGroupUrl()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap transition-colors"
              >
                {savingGroupUrl ? 'Salvando...' : 'Salvar link'}
              </button>
            </div>
          </div>

          <UtmLinkBuilder />
        </div>
      )}

      {tab === 'moderacao' && (
        <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
          {data.moderationLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-700 dark:text-[#A1A1AA]">
              Nenhum bloqueio de moderação registrado.
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                <tr>
                  <th className="py-3 px-4">Data</th>
                  <th className="py-3 px-4">Usuário</th>
                  <th className="py-3 px-4">Trecho</th>
                  <th className="py-3 px-4">Motivo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                {data.moderationLogs.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
                      {new Date(m.createdAt).toLocaleString('pt-BR')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-950 dark:text-white">{m.userEmail || '—'}</td>
                    <td className="py-3 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">{m.inputSnippet}</td>
                    <td className="py-3 px-4 text-xs text-red-700 dark:text-red-300">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'manutencao' && (
        <div className="space-y-6" data-testid="admin-maintenance-panel">
          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm dark:shadow-none">
            <div className="flex items-start gap-3.5">
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                  maintEnabled
                    ? 'border-amber-500/40 bg-amber-100 text-amber-900 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-emerald-500/40 bg-emerald-100 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300'
                }`}
              >
                <Wrench className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  {maintEnabled
                    ? 'Modo de Manutenção Ativo'
                    : 'Plataforma Online (Manutenção Desativada)'}
                </h2>
                <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA] max-w-xl">
                  {maintEnabled
                    ? 'Visitantes e usuários comuns visualizam a tela amigável de manutenção. Administradores permanecem com acesso livre para validar atualizações.'
                    : 'Todos os usuários acessam normalmente o catálogo, estúdio e gerações. Ative o modo de manutenção durante atualizações do sistema.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={savingMaintenance}
              data-testid="toggle-maintenance-button"
              onClick={() => saveMaintenanceSettings(!maintEnabled)}
              className={`inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider whitespace-nowrap shrink-0 transition-all disabled:opacity-60 ${
                maintEnabled
                  ? 'border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white shadow-lg shadow-[#7C3AED]/20 hover:brightness-110'
              }`}
            >
              {savingMaintenance ? (
                <ButtonSpinner size="sm" />
              ) : (
                <Power className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {savingMaintenance
                  ? 'Atualizando...'
                  : maintEnabled
                  ? 'Desativar modo de manutenção'
                  : 'Ativar modo de manutenção'}
              </span>
            </button>
          </div>

          <form
            onSubmit={handleMaintenanceFormSubmit}
            className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none"
          >
            <div>
              <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Mensagem exibida aos usuários
              </h3>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Personalize o comunicado exibido enquanto o modo de manutenção estiver ligado.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="maintenance-title-input"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA] mb-1.5"
                >
                  Título do aviso
                </label>
                <input
                  id="maintenance-title-input"
                  type="text"
                  required
                  maxLength={120}
                  value={maintTitle}
                  onChange={(e) => setMaintTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                />
              </div>

              <div>
                <label
                  htmlFor="maintenance-return-input"
                  className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA] mb-1.5"
                >
                  Previsão de retorno (opcional)
                </label>
                <input
                  id="maintenance-return-input"
                  type="text"
                  maxLength={100}
                  value={maintEstimatedReturn}
                  onChange={(e) => setMaintEstimatedReturn(e.target.value)}
                  placeholder="Ex.: Retorno previsto às 15h30"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="maintenance-message-input"
                className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA] mb-1.5"
              >
                Mensagem amigável
              </label>
              <textarea
                id="maintenance-message-input"
                rows={3}
                required
                maxLength={500}
                value={maintMessage}
                onChange={(e) => setMaintMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-600 dark:text-[#71717A]">
                Ao salvar, a mensagem é atualizada imediatamente no servidor.
              </p>
              <button
                type="submit"
                disabled={savingMaintenance}
                data-testid="save-maintenance-button"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-violet-700 bg-violet-700 text-xs font-semibold uppercase tracking-wider text-white hover:bg-violet-800 dark:border-[#7C3AED] dark:bg-[#7C3AED] dark:hover:bg-[#6D28D9] whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {savingMaintenance && <ButtonSpinner size="sm" />}
                <span>{savingMaintenance ? 'Salvando...' : 'Salvar configurações'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {pendingDeleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-confirm-delete-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            if (!deletingScenarioId && !deletingCategoryId) setPendingDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#17171F] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3
                  id="admin-confirm-delete-title"
                  className="font-display text-lg font-bold text-slate-950 dark:text-white"
                >
                  {pendingDeleteTarget.type === 'scenario'
                    ? 'Excluir cenário?'
                    : 'Excluir categoria?'}
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                  {pendingDeleteTarget.type === 'scenario' ? (
                    <>
                      O cenário <strong className="text-slate-950 dark:text-white">&ldquo;{pendingDeleteTarget.item.title}&rdquo;</strong> será removido do catálogo. Esta ação não pode ser desfeita.
                    </>
                  ) : (
                    <>
                      A categoria <strong className="text-slate-950 dark:text-white">&ldquo;{pendingDeleteTarget.item.name}&rdquo;</strong> será removida do catálogo. Esta ação não pode ser desfeita.
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fechar confirmação"
                disabled={Boolean(deletingScenarioId || deletingCategoryId)}
                onClick={() => setPendingDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:bg-white/10 disabled:opacity-50"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={Boolean(deletingScenarioId || deletingCategoryId)}
                onClick={() => setPendingDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/5 disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={Boolean(deletingScenarioId || deletingCategoryId)}
                onClick={async () => {
                  const target = pendingDeleteTarget;
                  if (!target) return;
                  if (target.type === 'scenario') {
                    await deleteScenario(target.item);
                  } else {
                    await deleteCategory(target.item);
                  }
                  setPendingDeleteTarget(null);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {(deletingScenarioId || deletingCategoryId) && <ButtonSpinner size="xs" />}
                <span>Confirmar exclusão</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
