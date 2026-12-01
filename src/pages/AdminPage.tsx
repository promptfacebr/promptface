import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wrench, Power, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  adminAdjustCredits,
  adminCreateCategory,
  adminCreateNotice,
  adminCreateScenario,
  adminDeleteCategory,
  adminDeleteNotice,
  adminDeleteScenario,
  adminExtendWaitlistInvite,
  adminListWaitlist,
  adminPrepareWaitlistEmailResend,
  adminReleaseWaitlistBatch,
  adminReleaseWaitlistOne,
  adminRemoveWaitlist,
  sendWaitlistEmail,
  adminSetWaitlistLeadpageEnabled,
  adminSetSignupWaitlistOnly,
  adminSetWhatsappGroupUrl,
  adminSetFalQuota,
  adminSetMaintenance,
  adminUpdateCategory,
  adminUpdateScenario,
  describeScene,
  getAdminOverview,
  uploadSiteImage,
  type AdminOverview,
  type AdminWaitlistRow,
} from '../lib/db';
import { deriveWaitlistOrigin, WAITLIST_GOAL_OPTIONS } from '../components/waitlistUtils';
import { useToast } from '../context/ToastContext';
import { notifyCreditsChanged } from '../shared/creditsEvents';
import type { CategoryItem, PlanDefinition, ScenarioItem } from '../shared/catalog';
import type { ReleasedWaitlistInvite } from '../lib/db';
import { DEFAULT_MAINTENANCE_CONFIG } from '../shared/adminStats';
import { DEFAULT_FAL_FREE_LIMIT } from '../shared/providerQuota';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { AdminStatsSection } from '../components/AdminStatsSection';
import { AdminHealthPanel } from '../components/AdminHealthPanel';
import { UtmLinkBuilder } from '../components/UtmLinkBuilder';

type AdminTab =
  | 'metricas'
  | 'usuarios'
  | 'cenarios'
  | 'lista-espera'
  | 'planos'
  | 'geracoes'
  | 'avisos'
  | 'moderacao'
  | 'manutencao';

const WAITLIST_PAGE_SIZE = 25;

function waitlistFeatureLabel(feature: string): string {
  if (feature === 'generation') return 'Geração';
  if (feature === 'payments') return 'Pagamentos';
  if (feature === 'general') return 'Geral';
  return feature;
}

function waitlistGoalLabel(goal: string | null): string {
  if (!goal) return '—';
  return WAITLIST_GOAL_OPTIONS.find((o) => o.id === goal)?.label ?? goal;
}

function waitlistStatusLabel(status: string): string {
  if (status === 'waiting') return 'Aguardando';
  if (status === 'invited') return 'Convidado';
  if (status === 'activated') return 'Ativado';
  if (status === 'expired') return 'Expirado';
  return status;
}

function waitlistStatusBadge(status: string): string {
  if (status === 'waiting')
    return 'bg-amber-100 text-amber-900 dark:bg-amber-500/15 dark:text-amber-300';
  if (status === 'invited')
    return 'bg-sky-100 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300';
  if (status === 'activated')
    return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300';
  return 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-[#A1A1AA]';
}

function waitlistOriginLabel(kind: string): string {
  if (kind === 'whatsapp') return 'WhatsApp';
  if (kind === 'invite') return 'Convite';
  if (kind === 'utm') return 'UTM / campanha';
  return 'Direto';
}

function waitlistOriginBadge(kind: string): string {
  if (kind === 'whatsapp')
    return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300';
  if (kind === 'invite')
    return 'bg-violet-100 text-violet-900 dark:bg-violet-500/15 dark:text-violet-300';
  if (kind === 'utm') return 'bg-sky-100 text-sky-900 dark:bg-sky-500/15 dark:text-sky-300';
  return 'bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-[#A1A1AA]';
}

/** Selo de origem de uma pessoa da fila (WhatsApp / Direto / Convite / UTM + detalhe). */
function WaitlistOriginCell({ row }: { row: AdminWaitlistRow }) {
  const origin = deriveWaitlistOrigin({
    utmSource: row.utmSource,
    utmMedium: row.utmMedium,
    utmCampaign: row.utmCampaign,
    referredByCode: row.referredByCode,
  });
  return (
    <span className="flex flex-col gap-0.5">
      <span
        className={`inline-flex w-fit px-2 py-0.5 rounded-full text-[11px] font-semibold ${waitlistOriginBadge(origin.kind)}`}
      >
        {origin.label}
      </span>
      {origin.detail && (
        <span className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">{origin.detail}</span>
      )}
    </span>
  );
}

function formatWaitlistDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const { refreshConfig, config } = useAuth();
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
  const [updatingPlanKey, setUpdatingPlanKey] = useState<string | null>(null);
  const [creatingNotice, setCreatingNotice] = useState(false);
  const [deletingNoticeId, setDeletingNoticeId] = useState<string | null>(null);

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
  const [catalogSubTab, setCatalogSubTab] = useState<'cenarios' | 'categorias'>('cenarios');
  const [scenarioModalOpen, setScenarioModalOpen] = useState(false);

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
  // Limite CONFIRMADO nos logs da função (30/11/2026 ~13:45): o plano
  // gratuito do Gemini permite 5 descrições por minuto (429
  // RESOURCE_EXHAUSTED, "limit: 5") — e o modelo ainda devolve 503
  // quando está sobrecarregado. Uma foto por vez, com 13s entre o
  // início de cada descrição, fica dentro do limite.
  const BULK_DESCRIBE_GAP_MS = 13000;
  // Quando uma descrição falha, tenta de novo sozinha 1 vez após 20s.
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

  // Categorias — formulário criar/editar
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '', image: '' });
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [savingCategory, setSavingCategory] = useState(false);
  const [uploadingCategoryCover, setUploadingCategoryCover] = useState(false);
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);

  // Lista de espera — liberação por lotes
  const [releaseLimit, setReleaseLimit] = useState('50');
  const [releaseFeatureFilter, setReleaseFeatureFilter] = useState<'all' | 'generation' | 'payments'>('all');
  const [releasingBatch, setReleasingBatch] = useState(false);
  const [lastReleased, setLastReleased] = useState<ReleasedWaitlistInvite[]>([]);
  const [leadpageEnabled, setLeadpageEnabled] = useState(config.waitlistLeadpageEnabled);
  const [savingLeadpage, setSavingLeadpage] = useState(false);
  const [signupGated, setSignupGated] = useState(config.signupWaitlistOnly);
  const [savingSignupGate, setSavingSignupGate] = useState(false);
  const [groupUrl, setGroupUrl] = useState(config.whatsappGroupUrl ?? '');
  const [savingGroupUrl, setSavingGroupUrl] = useState(false);

  useEffect(() => {
    setLeadpageEnabled(config.waitlistLeadpageEnabled);
  }, [config.waitlistLeadpageEnabled]);

  useEffect(() => {
    setSignupGated(config.signupWaitlistOnly);
  }, [config.signupWaitlistOnly]);

  useEffect(() => {
    setGroupUrl(config.whatsappGroupUrl ?? '');
  }, [config.whatsappGroupUrl]);

  // Lista de espera — tabela completa + prévia do lote (migração 21)
  const [waitlistSearch, setWaitlistSearch] = useState('');
  const [waitlistSearchDebounced, setWaitlistSearchDebounced] = useState('');
  const [waitlistStatusFilter, setWaitlistStatusFilter] = useState<
    'all' | 'waiting' | 'invited' | 'activated' | 'expired'
  >('all');
  const [waitlistFeatureFilter, setWaitlistFeatureFilter] = useState<
    'all' | 'generation' | 'payments' | 'general'
  >('all');
  const [waitlistSourceFilter, setWaitlistSourceFilter] = useState<
    'all' | 'whatsapp' | 'invite' | 'utm' | 'direct'
  >('all');
  const [waitlistPage, setWaitlistPage] = useState(0);
  const [waitlistRows, setWaitlistRows] = useState<AdminWaitlistRow[]>([]);
  const [waitlistTotal, setWaitlistTotal] = useState(0);
  const [loadingWaitlist, setLoadingWaitlist] = useState(false);
  const [releasePreview, setReleasePreview] = useState<AdminWaitlistRow[]>([]);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [waitlistRefreshKey, setWaitlistRefreshKey] = useState(0);
  const [pendingRowKey, setPendingRowKey] = useState<string | null>(null);
  const [confirmRemoveKey, setConfirmRemoveKey] = useState<string | null>(null);
  const [exportingFullCsv, setExportingFullCsv] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setWaitlistSearchDebounced(waitlistSearch), 300);
    return () => clearTimeout(timer);
  }, [waitlistSearch]);

  useEffect(() => {
    if (tab !== 'lista-espera') return;
    let cancelled = false;
    setLoadingWaitlist(true);
    adminListWaitlist({
      status: waitlistStatusFilter === 'all' ? null : waitlistStatusFilter,
      feature: waitlistFeatureFilter === 'all' ? null : waitlistFeatureFilter,
      source: waitlistSourceFilter === 'all' ? null : waitlistSourceFilter,
      search: waitlistSearchDebounced.trim() || null,
      limit: WAITLIST_PAGE_SIZE,
      offset: waitlistPage * WAITLIST_PAGE_SIZE,
    })
      .then(({ rows, total }) => {
        if (cancelled) return;
        // A página passou do fim (ex.: depois de remover o último da
        // página): volta para a 1ª e o efeito recarrega.
        if (rows.length === 0 && waitlistPage > 0 && total > 0) {
          setWaitlistPage(0);
          return;
        }
        setWaitlistRows(rows);
        setWaitlistTotal(total);
      })
      .catch((err) => {
        if (!cancelled) {
          addToast({
            title: 'Erro ao listar a fila',
            description:
              err instanceof Error ? err.message : 'Não foi possível carregar as pessoas da fila.',
            variant: 'error',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingWaitlist(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    tab,
    waitlistStatusFilter,
    waitlistFeatureFilter,
    waitlistSourceFilter,
    waitlistSearchDebounced,
    waitlistPage,
    waitlistRefreshKey,
  ]);

  // Prévia de quem entra no próximo lote (primeiros 5 por prioridade).
  const releaseLimitNumber = Math.max(1, Math.min(500, Number(releaseLimit) || 50));
  useEffect(() => {
    if (tab !== 'lista-espera') return;
    let cancelled = false;
    setLoadingPreview(true);
    adminListWaitlist({
      status: 'waiting',
      feature: releaseFeatureFilter === 'all' ? null : releaseFeatureFilter,
      limit: 5,
      offset: 0,
    })
      .then(({ rows }) => {
        if (!cancelled) setReleasePreview(rows);
      })
      .catch(() => {
        if (!cancelled) setReleasePreview([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [tab, releaseFeatureFilter, releaseLimit, waitlistRefreshKey]);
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

  const filteredScenarios = useMemo(() => {
    const q = scenarioSearch.trim().toLowerCase();
    return (data?.scenarios ?? []).filter((s) => {
      if (scenarioFilterCategory !== 'all' && s.categoryId !== scenarioFilterCategory) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.categoryName.toLowerCase().includes(q)
      );
    });
  }, [data, scenarioFilterCategory, scenarioSearch]);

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
    });
    setEditingScenarioId(scenario.id);
    setScenarioModalOpen(true);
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
      if (editingScenarioId) {
        await adminUpdateScenario(editingScenarioId, input);
        setFeedback('Cenário atualizado.');
      } else {
        await adminCreateScenario(input);
        setFeedback('Cenário criado.');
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

  const handleReleaseBatch = async () => {
    const limit = Math.max(1, Math.min(500, Number(releaseLimit) || 50));
    setReleasingBatch(true);
    try {
      const released = await adminReleaseWaitlistBatch(
        limit,
        null,
        releaseFeatureFilter === 'all' ? null : releaseFeatureFilter
      );
      setLastReleased(released);
      // E-mail 2 ("vaga abriu") para cada liberado, com o token novo
      // rotacionado na liberação. A liberação já está garantida — falha
      // de e-mail não desfaz nada, só é reportada aqui.
      let emailsSent = 0;
      let emailsFailed = 0;
      for (const invite of released) {
        if (!invite.accessToken) {
          emailsFailed += 1;
          continue;
        }
        const result = await sendWaitlistEmail({
          kind: 'invited',
          email: invite.email,
          feature: invite.feature,
          token: invite.accessToken,
          referralCode: invite.referralCode,
          referralsCount: invite.referralsCount,
          inviteExpiresAt: invite.inviteExpiresAt,
        });
        if (result.sent || result.alreadySent) emailsSent += 1;
        else emailsFailed += 1;
      }
      setFeedback(
        released.length > 0
          ? `${released.length} ${released.length === 1 ? 'convidado liberado' : 'convidados liberados'} da fila (48h para ativar). E-mails de liberação enviados: ${emailsSent} de ${released.length}${emailsFailed > 0 ? ` — ${emailsFailed} ${emailsFailed === 1 ? 'falhou' : 'falharam'} (o link novo está no CSV; reenvie manualmente se precisar).` : '.'}`
          : 'Ninguém na fila para liberar.'
      );
      await loadAdmin();
    } catch (err) {
      addToast({
        title: 'Erro ao liberar o lote',
        description:
          err instanceof Error ? err.message : 'Não foi possível liberar o lote.',
        variant: 'error',
      });
    } finally {
      setReleasingBatch(false);
    }
  };

  const refreshWaitlist = async () => {
    setWaitlistRefreshKey((k) => k + 1);
    await loadAdmin();
  };

  const handleReleaseOne = async (row: AdminWaitlistRow) => {
    const key = `${row.email}|${row.feature}|release`;
    setPendingRowKey(key);
    try {
      const invite = await adminReleaseWaitlistOne(row.email, row.feature);
      let emailMsg = '';
      if (invite.accessToken) {
        const result = await sendWaitlistEmail({
          kind: 'invited',
          email: invite.email,
          feature: invite.feature,
          token: invite.accessToken,
          referralCode: invite.referralCode,
          referralsCount: invite.referralsCount,
          inviteExpiresAt: invite.inviteExpiresAt,
        });
        emailMsg =
          result.sent || result.alreadySent
            ? ' E-mail de liberação enviado.'
            : ' E-mail de liberação falhou — reenvie pelo botão na tabela.';
      }
      setLastReleased([invite]);
      setFeedback(`${invite.email} liberado (48h para ativar).${emailMsg}`);
      await refreshWaitlist();
    } catch (err) {
      addToast({
        title: 'Erro ao liberar',
        description: err instanceof Error ? err.message : 'Não foi possível liberar este convidado.',
        variant: 'error',
      });
    } finally {
      setPendingRowKey(null);
    }
  };

  const handleResendWaitlistEmail = async (
    row: AdminWaitlistRow,
    kind: 'joined' | 'invited'
  ) => {
    const key = `${row.email}|${row.feature}|resend-${kind}`;
    setPendingRowKey(key);
    try {
      const prep = await adminPrepareWaitlistEmailResend(row.email, row.feature, kind);
      const result = await sendWaitlistEmail({
        kind,
        email: prep.email,
        feature: prep.feature,
        token: prep.accessToken,
        queuePosition: prep.queuePosition,
        referralCode: prep.referralCode,
        referralsCount: prep.referralsCount,
        inviteExpiresAt: prep.inviteExpiresAt,
      });
      setFeedback(
        result.sent
          ? `E-mail ${kind === 'joined' ? 'de entrada na fila' : 'de liberação'} reenviado para ${prep.email}. O link do painel mudou — o antigo deixou de valer.`
          : 'Não foi possível enviar o e-mail agora — tente de novo em instantes.'
      );
      await refreshWaitlist();
    } catch (err) {
      addToast({
        title: 'Erro ao reenviar o e-mail',
        description:
          err instanceof Error ? err.message : 'Não foi possível reenviar o e-mail.',
        variant: 'error',
      });
    } finally {
      setPendingRowKey(null);
    }
  };

  const handleExtendInvite = async (row: AdminWaitlistRow) => {
    const key = `${row.email}|${row.feature}|extend`;
    setPendingRowKey(key);
    try {
      const newExpiry = await adminExtendWaitlistInvite(row.email, row.feature, 48);
      setFeedback(
        `Prazo de ${row.email} prorrogado por 48h — agora expira em ${formatWaitlistDate(newExpiry)}.`
      );
      await refreshWaitlist();
    } catch (err) {
      addToast({
        title: 'Erro ao prorrogar',
        description:
          err instanceof Error ? err.message : 'Não foi possível prorrogar o convite.',
        variant: 'error',
      });
    } finally {
      setPendingRowKey(null);
    }
  };

  const handleRemoveWaitlist = async (row: AdminWaitlistRow) => {
    const key = `${row.email}|${row.feature}`;
    setPendingRowKey(`${key}|remove`);
    try {
      const removed = await adminRemoveWaitlist(row.email, row.feature);
      setFeedback(
        removed
          ? `${row.email} removido da fila.`
          : `${row.email} já não estava na fila.`
      );
      setConfirmRemoveKey(null);
      await refreshWaitlist();
    } catch (err) {
      addToast({
        title: 'Erro ao remover',
        description:
          err instanceof Error ? err.message : 'Não foi possível remover da fila.',
        variant: 'error',
      });
    } finally {
      setPendingRowKey(null);
    }
  };

  const exportFullWaitlistCsv = async () => {
    setExportingFullCsv(true);
    try {
      const all: AdminWaitlistRow[] = [];
      const pageSize = 100;
      for (let offset = 0; offset < 10000; offset += pageSize) {
        const { rows, total } = await adminListWaitlist({
          status: waitlistStatusFilter === 'all' ? null : waitlistStatusFilter,
          feature: waitlistFeatureFilter === 'all' ? null : waitlistFeatureFilter,
          source: waitlistSourceFilter === 'all' ? null : waitlistSourceFilter,
          search: waitlistSearchDebounced.trim() || null,
          limit: pageSize,
          offset,
        });
        all.push(...rows);
        if (rows.length === 0 || all.length >= total) break;
      }
      if (all.length === 0) {
        setFeedback('Nada para exportar com esses filtros.');
        return;
      }
      const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const header =
        'email,feature,status,queue_position,priority_score,referral_code,referred_by_code,origin,utm_source,utm_medium,utm_campaign,goal,whatsapp,notify_whatsapp,referrals_count,joined_email_sent_at,invited_email_sent_at,created_at,invited_at,invite_expires_at';
      const lines = all.map((r) =>
        [
          r.email,
          r.feature,
          r.status,
          r.queuePosition,
          r.priorityScore,
          r.referralCode,
          r.referredByCode,
          deriveWaitlistOrigin({
            utmSource: r.utmSource,
            utmMedium: r.utmMedium,
            utmCampaign: r.utmCampaign,
            referredByCode: r.referredByCode,
          }).kind,
          r.utmSource,
          r.utmMedium,
          r.utmCampaign,
          r.goal,
          r.whatsapp,
          r.notifyWhatsapp ? 'sim' : 'nao',
          r.referralsCount,
          r.joinedEmailSentAt,
          r.invitedEmailSentAt,
          r.createdAt,
          r.invitedAt,
          r.inviteExpiresAt,
        ]
          .map(esc)
          .join(',')
      );
      const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `promptface-fila-completa-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback(`${all.length} ${all.length === 1 ? 'pessoa exportada' : 'pessoas exportadas'} em CSV.`);
    } catch (err) {
      addToast({
        title: 'Erro ao exportar o CSV',
        description:
          err instanceof Error ? err.message : 'Não foi possível exportar a fila.',
        variant: 'error',
      });
    } finally {
      setExportingFullCsv(false);
    }
  };

  const handleToggleLeadpage = async (next: boolean) => {
    setLeadpageEnabled(next);
    setSavingLeadpage(true);
    try {
      await adminSetWaitlistLeadpageEnabled(next);
      await refreshConfig();
      setFeedback(
        next
          ? 'Leadpage ativada na raiz (/) para visitantes deslogados.'
          : 'Leadpage desligada — visitantes deslogados voltam a ver a Home completa.'
      );
    } catch (err) {
      setLeadpageEnabled(!next);
      addToast({
        title: 'Erro ao salvar a Leadpage',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar a Leadpage.',
        variant: 'error',
      });
    } finally {
      setSavingLeadpage(false);
    }
  };

  const handleToggleSignupGate = async (next: boolean) => {
    setSignupGated(next);
    setSavingSignupGate(true);
    try {
      await adminSetSignupWaitlistOnly(next);
      await refreshConfig();
      setFeedback(
        next
          ? 'Cadastro travado: só e-mails liberados na fila criam conta.'
          : 'Cadastro aberto para todos — a trava da fila foi desligada.'
      );
    } catch (err) {
      setSignupGated(!next);
      addToast({
        title: 'Erro ao salvar a trava de cadastro',
        description:
          err instanceof Error ? err.message : 'Não foi possível salvar a trava de cadastro.',
        variant: 'error',
      });
    } finally {
      setSavingSignupGate(false);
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
          ? 'Link do grupo salvo — ele já aparece no painel, no card da fila e no e-mail de entrada.'
          : 'Link do grupo removido — o botão do grupo some do painel, do card e do e-mail.'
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

  const exportReleasedCsv = () => {
    if (lastReleased.length === 0) return;
    const esc = (v: string | number | null) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const header =
      'email,feature,referral_code,referrals_count,goal,whatsapp,notify_whatsapp,priority_score,invited_at,invite_expires_at';
    const lines = lastReleased.map((r) =>
      [
        r.email,
        r.feature,
        r.referralCode,
        r.referralsCount,
        r.goal,
        r.whatsapp,
        r.notifyWhatsapp ? 'sim' : 'nao',
        r.priorityScore,
        r.invitedAt,
        r.inviteExpiresAt,
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promptface-convidados-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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

  const updatePlan = async (plan: PlanDefinition, priceBrl: number, creditsMonthly: number, deltaTag: number) => {
    // Fase 1: edição de cenários e planos pelo painel está pausada — o
    // catálogo agora vem do código do site (src/shared/catalog.ts).
    setFeedback(
      'A edição de cenários e planos pelo painel está pausada nesta fase — o catálogo agora vem do código do site.'
    );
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
            ['metricas', 'Estatísticas e Receita'],
            ['usuarios', `Usuários (${data.users.length})`],
            ['cenarios', `Cenários (${data.scenarios.length})`],
            ['lista-espera', `Lista de espera (${data.waitlistSummary.waiting})`],
            ['planos', 'Planos e Preços'],
            ['geracoes', 'Consumo de API'],
            ['avisos', 'Novidades e Avisos'],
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

      {tab === 'metricas' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                label: 'MRR (Receita mensal)',
                val: `R$ ${data.metrics.mrrBrl.toFixed(2).replace('.', ',')}`,
              },
              { label: 'Assinaturas ativas', val: String(data.metrics.activeSubscriptions) },
              { label: 'Cancelamentos', val: String(data.metrics.canceledSubscriptions) },
              { label: 'Usuários cadastrados', val: String(data.metrics.totalUsers) },
              { label: 'Gerações hoje', val: String(data.metrics.generationsToday) },
              { label: 'Total de gerações', val: String(data.metrics.totalGenerations) },
              { label: 'Custo médio / imagem', val: `US$ ${data.metrics.avgCostUsd.toFixed(3)}` },
              { label: 'Lista de espera', val: String(data.waitlistCount) },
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
      )}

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
                  <td className="py-3 px-4 text-xs uppercase text-slate-700 dark:text-[#A1A1AA]">{u.planId}</td>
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
                ['cenarios', `Cenários (${data.scenarios.length})`],
                ['categorias', `Categorias (${data.categories.length})`],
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
                      <th className="py-3 px-4">Título</th>
                      <th className="py-3 px-4">Categoria</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Popular</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {filteredScenarios.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5 px-4">
                          <img
                            src={s.image}
                            alt=""
                            className="w-10 h-12 object-cover rounded-lg border border-slate-300 dark:border-white/15"
                          />
                        </td>
                        <td className="py-2.5 px-4 text-slate-950 dark:text-white">{s.title}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">{s.categoryName}</td>
                        <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white">
                          {s.active ? 'Ativo' : 'Desativado'}
                        </td>
                        <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white">
                          {s.popular ? 'Sim' : 'Não'}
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
                    ))}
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
                      <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        A imagem enviada é comprimida e vai para o Storage do site. Use o botão
                        "Enviar foto e descrever" acima para a IA preencher os campos da foto.
                      </p>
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
                    <div className="flex items-center gap-6">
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

      {tab === 'lista-espera' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            {(() => {
              const total =
                data.waitlistSummary.waiting +
                data.waitlistSummary.invited +
                data.waitlistSummary.activated +
                data.waitlistSummary.expired;
              const released =
                data.waitlistSummary.invited +
                data.waitlistSummary.activated +
                data.waitlistSummary.expired;
              const activationRate =
                released > 0
                  ? Math.round((data.waitlistSummary.activated / released) * 100)
                  : 0;
              return [
                { label: 'Aguardando', val: String(data.waitlistSummary.waiting) },
                { label: 'Convidados', val: String(data.waitlistSummary.invited) },
                { label: 'Ativados', val: String(data.waitlistSummary.activated) },
                { label: 'Expirados', val: String(data.waitlistSummary.expired) },
                { label: 'Total na fila', val: String(total) },
                { label: 'Taxa de ativação', val: `${activationRate}%` },
              ];
            })().map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-4 shadow-sm dark:shadow-none"
              >
                <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">{kpi.label}</p>
                <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white">
                  {kpi.val}
                </p>
              </div>
            ))}
          </div>

          {data.waitlistSummary.byFeature.length > 0 && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-4 shadow-sm dark:shadow-none">
              <ul className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                {data.waitlistSummary.byFeature.map((f) => (
                  <li key={f.feature}>
                    <strong className="text-slate-950 dark:text-white">
                      {f.feature === 'generation' ? 'Geração' : f.feature === 'payments' ? 'Pagamentos' : f.feature}
                    </strong>
                    {': '}
                    {f.waiting} aguardando · {f.invited} convidados · {f.activated} ativados
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-2xl border border-violet-300/70 bg-violet-50/70 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/10 p-6 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  Liberar próximo lote
                </h2>
                <p className="mt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  Libera os próximos da fila por prioridade (maior pontuação, depois os mais antigos).
                  Quem for liberado tem 48h para entrar e ativar — e resgata o bônus das indicações
                  (+10 créditos com 3 amigos, +20 com 5).
                </p>
              </div>
              <span className="inline-flex shrink-0 px-2.5 py-1 rounded-full bg-violet-600/10 text-violet-800 dark:text-[#C4B5FD] text-xs font-semibold">
                {data.waitlistSummary.waiting} aguardando
              </span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">
                  Fila
                </label>
                <select
                  value={releaseFeatureFilter}
                  onChange={(e) =>
                    setReleaseFeatureFilter(e.target.value as 'all' | 'generation' | 'payments')
                  }
                  className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                >
                  <option value="all">Todas as filas</option>
                  <option value="generation">Geração (Leadpage / Criar)</option>
                  <option value="payments">Pagamentos (Home / Planos)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-700 dark:text-[#A1A1AA] mb-1">
                  Quantidade
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={releaseLimit}
                  onChange={(e) => setReleaseLimit(e.target.value)}
                  className="w-24 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
                />
              </div>
              <button
                type="button"
                disabled={releasingBatch}
                onClick={() => void handleReleaseBatch()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-60"
              >
                {releasingBatch && <ButtonSpinner size="sm" />}
                <span>{releasingBatch ? 'Liberando...' : 'Liberar próximo lote'}</span>
              </button>
              {lastReleased.length > 0 && (
                <button
                  type="button"
                  onClick={exportReleasedCsv}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white"
                >
                  Exportar CSV dos liberados ({lastReleased.length})
                </button>
              )}
            </div>
            <div className="rounded-xl border border-violet-200/70 bg-white/80 dark:border-white/10 dark:bg-[#17171F]/70 p-4">
              <p className="text-xs font-semibold text-slate-950 dark:text-white">
                Quem entra neste lote
              </p>
              {loadingPreview ? (
                <p className="mt-2 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  Carregando prévia…
                </p>
              ) : releasePreview.length === 0 ? (
                <p className="mt-2 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  Ninguém aguardando nesta fila.
                </p>
              ) : (
                <ul className="mt-2 space-y-1.5">
                  {releasePreview.map((r) => (
                    <li
                      key={`${r.email}|${r.feature}`}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span className="text-slate-950 dark:text-white">{r.email}</span>
                      <span className="flex items-center gap-2 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        <span>
                          #{r.queuePosition ?? '—'} · {r.priorityScore} pts
                        </span>
                        <WaitlistOriginCell row={r} />
                      </span>
                    </li>
                  ))}
                  {releaseLimitNumber > releasePreview.length && (
                    <li className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                      + {releaseLimitNumber - releasePreview.length}{' '}
                      {releaseLimitNumber - releasePreview.length === 1
                        ? 'pessoa neste lote'
                        : 'pessoas neste lote'}
                    </li>
                  )}
                </ul>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-5 shadow-sm dark:shadow-none">
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Origens e conversão
            </h2>
            {data.waitlistSummary.byOrigin.length === 0 ? (
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Nenhuma inscrição com origem registrada ainda.
              </p>
            ) : (
              <div className="space-y-4">
                {data.waitlistSummary.byOrigin.map((o) => {
                  const total = o.waiting + o.invited + o.activated + o.expired;
                  const released = o.invited + o.activated + o.expired;
                  const conversion =
                    released > 0 ? Math.round((o.activated / released) * 100) : 0;
                  const max = Math.max(total, 1);
                  return (
                    <div key={o.origin} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${waitlistOriginBadge(o.origin)}`}
                          >
                            {waitlistOriginLabel(o.origin)}
                          </span>
                          <strong className="text-slate-950 dark:text-white">
                            {total} {total === 1 ? 'pessoa' : 'pessoas'}
                          </strong>
                        </span>
                        <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                          {conversion}% dos liberados ativaram
                        </span>
                      </div>
                      <div
                        className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10"
                        role="img"
                        aria-label={`${o.waiting} aguardando, ${o.invited} convidados, ${o.activated} ativados, ${o.expired} expirados`}
                      >
                        <div
                          className="bg-amber-400"
                          style={{ width: `${(o.waiting / max) * 100}%` }}
                        />
                        <div
                          className="bg-sky-400"
                          style={{ width: `${(o.invited / max) * 100}%` }}
                        />
                        <div
                          className="bg-emerald-500"
                          style={{ width: `${(o.activated / max) * 100}%` }}
                        />
                        <div
                          className="bg-slate-400"
                          style={{ width: `${(o.expired / max) * 100}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-slate-700 dark:text-[#A1A1AA]">
                        {o.waiting} aguardando · {o.invited} convidados · {o.activated} ativados
                        {' · '}
                        {o.expired} expirados
                      </p>
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-700 dark:text-[#A1A1AA]">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400" />
                    Aguardando
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-sky-400" />
                    Convidados
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Ativados
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block w-2.5 h-2.5 rounded-full bg-slate-400" />
                    Expirados
                  </span>
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 dark:border-white/10 pt-4">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Origens que mais trazem gente
              </h3>
              {data.waitlistSummary.topSources.length === 0 ? (
                <p className="mt-2 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  Nenhuma inscrição com origem registrada ainda.
                </p>
              ) : (
                <ul className="mt-3 space-y-2 text-sm">
                  {data.waitlistSummary.topSources.map((t) => {
                    const max = Math.max(
                      ...data.waitlistSummary.topSources.map((s) => s.count),
                      1
                    );
                    return (
                      <li key={t.source} className="space-y-1">
                        <span className="flex items-center justify-between gap-3 text-slate-950 dark:text-white">
                          <span>{t.source}</span>
                          <span className="font-mono-num text-xs text-slate-700 dark:text-[#A1A1AA]">
                            {t.count}
                          </span>
                        </span>
                        <span className="block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
                          <span
                            className="block h-full rounded-full bg-gradient-to-r from-[#A855F7] to-[#EC4899]"
                            style={{ width: `${(t.count / max) * 100}%` }}
                          />
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-slate-200 dark:border-white/10 pt-4 text-center">
              {[
                {
                  label: 'e-mails "entrou na fila" enviados',
                  val: data.waitlistSummary.emailStats.joinedSent,
                },
                {
                  label: 'e-mails de liberação enviados',
                  val: data.waitlistSummary.emailStats.invitedSent,
                },
                {
                  label: 'sem e-mail de entrada',
                  val: data.waitlistSummary.emailStats.joinedPending,
                },
                {
                  label: 'convidados sem e-mail de liberação',
                  val: data.waitlistSummary.emailStats.invitedPending,
                },
              ].map((s) => (
                <div key={s.label}>
                  <p className="font-display text-xl font-bold text-slate-950 dark:text-white">
                    {s.val}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-tight text-slate-700 dark:text-[#A1A1AA]">
                    {s.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-5 shadow-sm dark:shadow-none">
            <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
              Controles gerais
            </h2>
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Leadpage na raiz (/)
              </h3>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Quando ligada, visitantes deslogados veem a Leadpage de pré-lançamento na raiz
                em vez da Home completa. Desligue no dia do lançamento oficial — sem mexer no código.
              </p>
              <label className="flex items-center gap-3 text-sm text-slate-950 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={leadpageEnabled}
                  disabled={savingLeadpage}
                  onChange={(e) => void handleToggleLeadpage(e.target.checked)}
                  className="w-5 h-5 accent-[#7C3AED]"
                />
                <span>{leadpageEnabled ? 'Leadpage ativa' : 'Leadpage desligada'}</span>
                {savingLeadpage && <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">Salvando...</span>}
              </label>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                A chave já está salva no banco; ela passa a valer quando o modo Leadpage estiver
                no código do site (ainda não chegou no GitHub).
              </p>
            </div>
            <div className="space-y-3 border-t border-slate-200 dark:border-white/10 pt-5">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Cadastro só para convidados
              </h3>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Enquanto ligado, só e-mails liberados na fila (status convidado, dentro das
                48h) conseguem criar conta — o resto vê o aviso no /login. Desligue no
                lançamento oficial para abrir o cadastro para todos.
              </p>
              <label className="flex items-center gap-3 text-sm text-slate-950 dark:text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={signupGated}
                  disabled={savingSignupGate}
                  onChange={(e) => void handleToggleSignupGate(e.target.checked)}
                  className="w-5 h-5 accent-[#7C3AED]"
                />
                <span>{signupGated ? 'Cadastro travado (só convidados)' : 'Cadastro aberto'}</span>
                {savingSignupGate && <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">Salvando...</span>}
              </label>
            </div>
            <div className="space-y-3 border-t border-slate-200 dark:border-white/10 pt-5">
              <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                Grupo de WhatsApp da fila
              </h3>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Link de convite do grupo fechado “PromptFace | Acesso VIP”. Ele aparece no painel
                pessoal, no card da fila e no e-mail de entrada — para a pessoa escolher ser
                avisada por lá em vez de só por e-mail. Vazio esconde o botão em todos os lugares.
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={groupUrl}
                  onChange={(e) => setGroupUrl(e.target.value)}
                  placeholder="https://chat.whatsapp.com/..."
                  aria-label="Link do grupo de WhatsApp"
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
              {config.whatsappGroupUrl && (
                <a
                  href={config.whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-semibold text-violet-700 hover:underline dark:text-[#A855F7]"
                >
                  Abrir grupo ↗
                </a>
              )}
            </div>
          </div>

          <UtmLinkBuilder />

              <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                Pessoas na fila
              </h2>
              <button
                type="button"
                disabled={exportingFullCsv || waitlistTotal === 0}
                onClick={() => void exportFullWaitlistCsv()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
              >
                {exportingFullCsv
                  ? 'Exportando…'
                  : `Exportar CSV completo (${waitlistTotal})`}
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                type="search"
                value={waitlistSearch}
                onChange={(e) => {
                  setWaitlistSearch(e.target.value);
                  setWaitlistPage(0);
                }}
                placeholder="Buscar por e-mail…"
                aria-label="Buscar por e-mail"
                className="min-w-52 flex-1 px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 placeholder:text-slate-400 dark:bg-[#08080C] dark:border-white/15 dark:text-white dark:placeholder:text-[#71717A]"
              />
              <select
                value={waitlistStatusFilter}
                onChange={(e) => {
                  setWaitlistStatusFilter(
                    e.target.value as 'all' | 'waiting' | 'invited' | 'activated' | 'expired'
                  );
                  setWaitlistPage(0);
                }}
                aria-label="Filtrar por status"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
              >
                <option value="all">Todos os status</option>
                <option value="waiting">Aguardando</option>
                <option value="invited">Convidados</option>
                <option value="activated">Ativados</option>
                <option value="expired">Expirados</option>
              </select>
              <select
                value={waitlistFeatureFilter}
                onChange={(e) => {
                  setWaitlistFeatureFilter(
                    e.target.value as 'all' | 'generation' | 'payments' | 'general'
                  );
                  setWaitlistPage(0);
                }}
                aria-label="Filtrar por fila"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
              >
                <option value="all">Todas as filas</option>
                <option value="generation">Geração</option>
                <option value="payments">Pagamentos</option>
                <option value="general">Geral</option>
              </select>
              <select
                value={waitlistSourceFilter}
                onChange={(e) => {
                  setWaitlistSourceFilter(
                    e.target.value as 'all' | 'whatsapp' | 'invite' | 'utm' | 'direct'
                  );
                  setWaitlistPage(0);
                }}
                aria-label="Filtrar por origem"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-950 dark:bg-[#08080C] dark:border-white/15 dark:text-white"
              >
                <option value="all">Todas as origens</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="invite">Convite</option>
                <option value="utm">UTM / campanha</option>
                <option value="direct">Direto</option>
              </select>
            </div>
            <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
              {loadingWaitlist
                ? 'Carregando…'
                : `${waitlistTotal} ${waitlistTotal === 1 ? 'pessoa' : 'pessoas'} · página ${waitlistPage + 1} de ${Math.max(1, Math.ceil(waitlistTotal / WAITLIST_PAGE_SIZE))}`}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1080px] text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  <tr>
                    <th className="py-3 px-4 whitespace-nowrap">E-mail</th>
                    <th className="py-3 px-4 whitespace-nowrap">Pos.</th>
                    <th className="py-3 px-4 whitespace-nowrap">Pontos</th>
                    <th className="py-3 px-4 whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 whitespace-nowrap">Fila</th>
                    <th className="py-3 px-4 whitespace-nowrap">Origem</th>
                    <th className="py-3 px-4 whitespace-nowrap">Indicado por</th>
                    <th className="py-3 px-4 whitespace-nowrap">Objetivo</th>
                    <th className="py-3 px-4 whitespace-nowrap">WhatsApp</th>
                    <th className="py-3 px-4 whitespace-nowrap">E-mails</th>
                    <th className="py-3 px-4 whitespace-nowrap">Expira em</th>
                    <th className="py-3 px-4 whitespace-nowrap">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                  {loadingWaitlist ? (
                    <tr>
                      <td colSpan={12} className="py-6 px-4 text-center text-xs text-slate-700 dark:text-[#A1A1AA]">
                        Carregando pessoas da fila…
                      </td>
                    </tr>
                  ) : waitlistRows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-6 px-4 text-center text-xs text-slate-700 dark:text-[#A1A1AA]">
                        Ninguém na fila com esses filtros.
                      </td>
                    </tr>
                  ) : (
                    waitlistRows.map((row) => {
                      const rowKey = `${row.email}|${row.feature}`;
                      const expired =
                        row.status === 'invited' &&
                        row.inviteExpiresAt !== null &&
                        new Date(row.inviteExpiresAt).getTime() < Date.now();
                      return (
                        <tr key={rowKey}>
                          <td className="py-2.5 px-4 text-slate-950 dark:text-white">
                            <span
                              className="block max-w-[190px] truncate"
                              title={row.email}
                            >
                              {row.email}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white">
                            {row.queuePosition ?? '—'}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white">
                            {row.priorityScore}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${waitlistStatusBadge(row.status)}`}
                            >
                              {waitlistStatusLabel(row.status)}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                            {waitlistFeatureLabel(row.feature)}
                          </td>
                          <td className="py-2.5 px-4">
                            <WaitlistOriginCell row={row} />
                          </td>
                          <td className="py-2.5 px-4 text-xs font-mono-num text-slate-700 dark:text-[#A1A1AA]">
                            {row.referredByCode ?? '—'}
                          </td>
                          <td className="py-2.5 px-4 text-xs whitespace-nowrap text-slate-700 dark:text-[#A1A1AA]">
                            {waitlistGoalLabel(row.goal)}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                            <span className="flex flex-col gap-0.5">
                              <span className="whitespace-nowrap">{row.whatsapp ?? '—'}</span>
                              {row.notifyWhatsapp && (
                                <span className="inline-flex w-fit px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300 text-[11px] font-semibold">
                                  Aviso autorizado
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-[11px] leading-relaxed">
                            <span className="flex flex-col gap-0.5">
                              <span
                                className={
                                  row.joinedEmailSentAt
                                    ? 'whitespace-nowrap text-emerald-700 dark:text-emerald-300'
                                    : 'whitespace-nowrap text-slate-500 dark:text-[#A1A1AA]'
                                }
                              >
                                {row.joinedEmailSentAt ? '✓ Entrada enviada' : '○ Entrada pendente'}
                              </span>
                              <span
                                className={
                                  row.invitedEmailSentAt
                                    ? 'whitespace-nowrap text-emerald-700 dark:text-emerald-300'
                                    : 'whitespace-nowrap text-slate-500 dark:text-[#A1A1AA]'
                                }
                              >
                                {row.invitedEmailSentAt
                                  ? '✓ Liberação enviada'
                                  : row.status === 'invited'
                                    ? '○ Liberação pendente'
                                    : '—'}
                              </span>
                            </span>
                          </td>
                          <td
                            className={`py-2.5 px-4 text-xs whitespace-nowrap ${
                              expired
                                ? 'font-semibold text-red-600 dark:text-red-400'
                                : 'text-slate-700 dark:text-[#A1A1AA]'
                            }`}
                          >
                            {row.status === 'invited'
                              ? `${expired ? 'Expirou em ' : ''}${formatWaitlistDate(row.inviteExpiresAt)}`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="flex min-w-[136px] flex-col items-stretch gap-1.5">
                              {row.status === 'waiting' && (
                                <button
                                  type="button"
                                  disabled={pendingRowKey !== null}
                                  onClick={() => void handleReleaseOne(row)}
                                  className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-violet-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-violet-700 disabled:opacity-50"
                                >
                                  {pendingRowKey === `${rowKey}|release`
                                    ? 'Liberando…'
                                    : 'Liberar'}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={pendingRowKey !== null}
                                onClick={() => void handleResendWaitlistEmail(row, 'joined')}
                                className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950 disabled:opacity-50 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white"
                              >
                                {pendingRowKey === `${rowKey}|resend-joined`
                                  ? 'Enviando…'
                                  : 'Reenviar e-mail 1'}
                              </button>
                              {row.status === 'invited' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={pendingRowKey !== null}
                                    onClick={() => void handleResendWaitlistEmail(row, 'invited')}
                                    className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950 disabled:opacity-50 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white"
                                  >
                                    {pendingRowKey === `${rowKey}|resend-invited`
                                      ? 'Enviando…'
                                      : 'Reenviar e-mail 2'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={pendingRowKey !== null}
                                    onClick={() => void handleExtendInvite(row)}
                                    className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950 disabled:opacity-50 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white"
                                  >
                                    {pendingRowKey === `${rowKey}|extend`
                                      ? 'Prorrogando…'
                                      : '+48h'}
                                  </button>
                                </>
                              )}
                              {confirmRemoveKey === rowKey ? (
                                <span className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={pendingRowKey !== null}
                                    onClick={() => void handleRemoveWaitlist(row)}
                                    className="inline-flex items-center justify-center whitespace-nowrap rounded-lg bg-red-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveKey(null)}
                                    className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-slate-400 hover:text-slate-950 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:border-white/30 dark:hover:text-white"
                                  >
                                    Cancelar
                                  </button>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  disabled={pendingRowKey !== null}
                                  onClick={() => setConfirmRemoveKey(rowKey)}
                                  className="inline-flex items-center justify-center whitespace-nowrap rounded-lg border border-red-300 px-2.5 py-1.5 text-[11px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:text-red-400 dark:hover:bg-red-500/10"
                                >
                                  Remover
                                </button>
                              )}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={waitlistPage === 0 || loadingWaitlist}
                onClick={() => setWaitlistPage((p) => Math.max(0, p - 1))}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-50"
              >
                ← Anterior
              </button>
              <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Página {waitlistPage + 1} de{' '}
                {Math.max(1, Math.ceil(waitlistTotal / WAITLIST_PAGE_SIZE))}
              </span>
              <button
                type="button"
                disabled={
                  loadingWaitlist ||
                  waitlistPage + 1 >= Math.ceil(waitlistTotal / WAITLIST_PAGE_SIZE)
                }
                onClick={() => setWaitlistPage((p) => p + 1)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-50"
              >
                Próxima →
              </button>
            </div>
          </div>

          {lastReleased.length > 0 && (
            <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] overflow-x-auto shadow-sm dark:shadow-none">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-700 dark:text-[#A1A1AA]">
                  <tr>
                    <th className="py-3 px-4">E-mail</th>
                    <th className="py-3 px-4">Fila</th>
                    <th className="py-3 px-4">Código</th>
                    <th className="py-3 px-4">Indicações</th>
                    <th className="py-3 px-4">Objetivo</th>
                    <th className="py-3 px-4">WhatsApp</th>
                    <th className="py-3 px-4">Expira em</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                  {lastReleased.map((r) => (
                    <tr key={r.email}>
                      <td className="py-2.5 px-4 text-slate-950 dark:text-white">{r.email}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        {r.feature === 'generation' ? 'Geração' : r.feature === 'payments' ? 'Pagamentos' : r.feature}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono-num text-slate-700 dark:text-[#A1A1AA]">
                        {r.referralCode}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-950 dark:text-white">
                        {r.referralsCount}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        {r.goal ?? '—'}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        {r.notifyWhatsapp ? (
                          <span className="inline-flex px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 dark:bg-emerald-500/15 dark:text-emerald-300 font-semibold">
                            Aviso autorizado
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
                        {r.inviteExpiresAt
                          ? new Date(r.inviteExpiresAt).toLocaleString('pt-BR')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'planos' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {data.plans.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-4 shadow-sm dark:shadow-none">
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">{p.name}</h2>
              <div className="space-y-1 text-sm text-slate-700 dark:text-[#A1A1AA] font-mono-num">
                <p>Mensal: {p.priceFormatted}</p>
                <p>Trimestral: R$ {p.quarterlyPriceBrl.toFixed(2).replace('.', ',')}</p>
                <p>Anual: R$ {p.yearlyPriceBrl.toFixed(2).replace('.', ',')}</p>
                <p className="pt-1 text-slate-950 dark:text-white">
                  Créditos: {p.creditsMonthly}/mês ({p.maxPhotosMonthly} fotos)
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={updatingPlanKey === `${p.id}:50`}
                  onClick={() => updatePlan(p, p.priceBrl, p.creditsMonthly + 50, 50)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-violet-700 text-xs font-medium text-violet-950 hover:bg-violet-50 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 disabled:opacity-60"
                >
                  {updatingPlanKey === `${p.id}:50` && <ButtonSpinner size="xs" />}
                  <span>+50 créditos mensais</span>
                </button>
                <button
                  type="button"
                  disabled={updatingPlanKey === `${p.id}:-50`}
                  onClick={() => updatePlan(p, p.priceBrl, Math.max(50, p.creditsMonthly - 50), -50)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-700 hover:text-slate-950 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:text-white disabled:opacity-60"
                >
                  {updatingPlanKey === `${p.id}:-50` && <ButtonSpinner size="xs" />}
                  <span>-50 créditos mensais</span>
                </button>
              </div>
            </div>
          ))}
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
