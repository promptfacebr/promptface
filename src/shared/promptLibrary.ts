import type { BillingInterval, CreditPackDefinition, PlanDefinition, PromptDifficulty, PromptStatus, ScenarioItem } from './catalog';

export type PromptPlanTier = 'free' | 'essencial' | 'pro' | 'premium';
export type PromptSortBy = 'recent' | 'copied' | 'favorited' | 'az';

export interface ChatbotVersionEntry {
  id: string;
  version: number;
  label: string;
  instruction?: string;
  prompt: string;
  createdAt: string;
}

export interface CreatedPromptEntry {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  prompt: string;
  summary: string;
  image?: string;
  createdAt: string;
}

export interface CustomPromptRequestItem {
  id: string;
  title: string;
  details: string;
  referenceStyle?: string;
  status: 'pendente' | 'em_producao' | 'entregue';
  createdAt: string;
  monthKey: string;
  userEmail?: string;
  deliveredPrompt?: string;
}

export interface ScenarioAdminOverride {
  isFree?: boolean;
  isPromptOfTheDay?: boolean;
  isProExclusive?: boolean;
  difficulty?: PromptDifficulty;
  tags?: string[];
  status?: PromptStatus;
  order?: number;
}

export interface AdminPlanPricingOverride {
  monthlyPriceBrl?: number;
  quarterlyDiscountPercent?: number;
  yearlyDiscountPercent?: number;
}

export interface AdminCreditPackOverride {
  priceBrl?: number;
}

export interface PromptLibraryStoreState {
  favoriteIds: string[];
  folders: string[];
  folderByPromptId: Record<string, string>;
  copyDeltaByPromptId: Record<string, number>;
  favoriteDeltaByPromptId: Record<string, number>;
  versionsByPromptId: Record<string, ChatbotVersionEntry[]>;
  createdPrompts: CreatedPromptEntry[];
  chatbotUsageByMonth: Record<string, number>;
  photoPromptUsageByMonth: Record<string, number>;
  customPromptRequests: CustomPromptRequestItem[];
  votedNextScenariosByMonth: Record<string, string[]>;
  scenarioOverrides: Record<string, ScenarioAdminOverride>;
  planOverrides: Partial<Record<'essencial' | 'pro' | 'premium', AdminPlanPricingOverride>>;
  creditPackOverrides: Record<string, AdminCreditPackOverride>;
}

const STORAGE_KEY = 'pf_prompt_library_v1';

export const DEFAULT_FOLDERS = ['Perfil & Carreira', 'Redes Sociais', 'Editorial & Viagens'];

export const NEXT_SCENARIO_VOTE_OPTIONS = [
  { id: 'vote-podcast', title: 'Estúdio de podcast escuro com néon violeta', category: 'Redes sociais' },
  { id: 'vote-amalfi', title: 'Conversível clássico na Costa Amalfitana', category: 'Viagens pelo mundo' },
  { id: 'vote-golf', title: 'Clube de golfe no amanhecer em Lisboa', category: 'Luxo e riqueza' },
  { id: 'vote-minimal', title: 'Retrato P&B editorial estilo revista GQ', category: 'Fotografia profissional' },
  { id: 'vote-coffee', title: 'Cafeteria de vidro em Tóquio com chuva leve', category: 'Estilo de vida' },
];

export function getCurrentMonthKey(referenceDate = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function normalizePromptPlanTier(planId: string | null | undefined): PromptPlanTier {
  if (planId === 'essencial') return 'essencial';
  if (planId === 'pro') return 'pro';
  if (planId === 'premium') return 'premium';
  return 'free';
}

export function isPaidPromptTier(planId: string | null | undefined): boolean {
  return normalizePromptPlanTier(planId) !== 'free';
}

export function canUseFoldersAndCollections(planId: string | null | undefined): boolean {
  return isPaidPromptTier(planId);
}

export function canExportPromptsPdf(planId: string | null | undefined): boolean {
  const tier = normalizePromptPlanTier(planId);
  return tier === 'pro' || tier === 'premium';
}

export function canUseProVariations(planId: string | null | undefined): boolean {
  const tier = normalizePromptPlanTier(planId);
  return tier === 'pro' || tier === 'premium';
}

export function canRequestCustomPrompt(planId: string | null | undefined): boolean {
  return normalizePromptPlanTier(planId) === 'premium';
}

export function getChatbotMonthlyQuota(planId: string | null | undefined): number | 'unlimited' {
  const tier = normalizePromptPlanTier(planId);
  if (tier === 'pro' || tier === 'premium') return 'unlimited';
  if (tier === 'essencial') return 5;
  return 0;
}

export function getPhotoToPromptMonthlyQuota(planId: string | null | undefined): number | 'unlimited' {
  const tier = normalizePromptPlanTier(planId);
  if (tier === 'premium') return 'unlimited';
  if (tier === 'pro') return 10;
  return 0;
}

export function canAccessScenarioPrompt(
  planId: string | null | undefined,
  scenario: Pick<ScenarioItem, 'isFree' | 'isPromptOfTheDay' | 'isProExclusive'>
): boolean {
  if (scenario.isPromptOfTheDay || scenario.isFree) {
    return true;
  }
  const tier = normalizePromptPlanTier(planId);
  if (tier === 'free') return false;
  if (scenario.isProExclusive && tier === 'essencial') {
    return false;
  }
  return true;
}

export function buildScenarioSummaryPrompt(scenario: ScenarioItem): string {
  return `${scenario.defaultStyle}. ${scenario.defaultEnvironment}, ${scenario.defaultLighting}.`;
}

export function buildScenarioFullPrompt(scenario: ScenarioItem): string {
  const parts = [
    `Cenário: ${scenario.title}.`,
    `Descrição da cena: ${scenario.description}`,
    scenario.defaultOutfit ? `Roupa e estilo: ${scenario.defaultOutfit}.` : '',
    scenario.defaultEnvironment ? `Ambiente e fundo: ${scenario.defaultEnvironment}.` : '',
    scenario.defaultPose ? `Pose e expressão: ${scenario.defaultPose}.` : '',
    scenario.defaultLighting ? `Iluminação: ${scenario.defaultLighting}.` : '',
    scenario.defaultStyle ? `Estilo fotográfico e lente: ${scenario.defaultStyle}.` : '',
    'Fidelidade facial e realismo: preservar exatamente os traços do meu rosto da foto de referência, pele com textura natural e poro real, fotografia autêntica sem aparência artificial ou CGI.',
  ].filter(Boolean);
  return parts.join(' ');
}

export function applyScenarioOverrides(
  scenarios: ScenarioItem[],
  overrides: Record<string, ScenarioAdminOverride>
): ScenarioItem[] {
  return scenarios
    .map((sc) => {
      const ov = overrides[sc.id];
      if (!ov) return sc;
      return {
        ...sc,
        isFree: ov.isFree ?? sc.isFree,
        isPromptOfTheDay: ov.isPromptOfTheDay ?? sc.isPromptOfTheDay,
        isProExclusive: ov.isProExclusive ?? sc.isProExclusive,
        difficulty: ov.difficulty ?? sc.difficulty,
        tags: ov.tags ?? sc.tags,
        status: ov.status ?? sc.status,
        order: ov.order ?? sc.order,
      };
    })
    .sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999));
}

export function getPromptOfTheDay(scenarios: ScenarioItem[]): ScenarioItem | null {
  const published = scenarios.filter(
    (s) => s.active !== false && s.status !== 'rascunho'
  );
  if (published.length === 0) return null;
  return published.find((s) => s.isPromptOfTheDay) ?? published[0];
}

export function filterAndSortPromptCatalog(
  scenarios: ScenarioItem[],
  options: {
    categoryId?: string;
    searchQuery?: string;
    freeOnly?: boolean;
    favoritesOnly?: boolean;
    favoriteIds?: string[];
    sortBy?: PromptSortBy;
    includeDrafts?: boolean;
    copyDeltas?: Record<string, number>;
    favoriteDeltas?: Record<string, number>;
  }
): ScenarioItem[] {
  const categoryId = options.categoryId ?? 'all';
  const q = (options.searchQuery ?? '').trim().toLowerCase();
  const favSet = new Set(options.favoriteIds ?? []);
  const sortBy = options.sortBy ?? 'recent';

  const filtered = scenarios.filter((item) => {
    if (item.active === false) return false;
    if (!options.includeDrafts && item.status === 'rascunho') return false;
    if (categoryId !== 'all' && item.categoryId !== categoryId) return false;
    if (options.freeOnly && !item.isFree && !item.isPromptOfTheDay) return false;
    if (options.favoritesOnly && !favSet.has(item.id)) return false;
    if (!q) return true;
    const tagMatch = (item.tags ?? []).some((t) => t.toLowerCase().includes(q));
    return (
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.categoryName.toLowerCase().includes(q) ||
      tagMatch
    );
  });

  return [...filtered].sort((a, b) => {
    if (sortBy === 'az') {
      return a.title.localeCompare(b.title, 'pt-BR');
    }
    if (sortBy === 'copied') {
      const aCount = (a.copyCount ?? 0) + (options.copyDeltas?.[a.id] ?? 0);
      const bCount = (b.copyCount ?? 0) + (options.copyDeltas?.[b.id] ?? 0);
      return bCount - aCount;
    }
    if (sortBy === 'favorited') {
      const aCount = (a.favoriteCount ?? 0) + (options.favoriteDeltas?.[a.id] ?? 0);
      const bCount = (b.favoriteCount ?? 0) + (options.favoriteDeltas?.[b.id] ?? 0);
      return bCount - aCount;
    }
    // 'recent'
    const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    if (bTime !== aTime) return bTime - aTime;
    return (a.order ?? 9999) - (b.order ?? 9999);
  });
}

// BACKEND_INTEGRATION (Muse): Substituir pela Edge Function de edição via chatbot com Gemini mantendo o histórico versionado no banco
export function applyPromptChatbotEdit(basePrompt: string, instruction: string): string {
  const cleanPrompt = basePrompt.trim();
  const cleanInstruction = instruction.trim();
  if (!cleanInstruction) return cleanPrompt;

  const lower = cleanInstruction.toLowerCase();
  let updated = cleanPrompt;

  if (/noite|noturn|escuro|lua|néon|neon/.test(lower)) {
    updated = updated.replace(
      /Iluminação: [^.]+\./i,
      'Iluminação: luz noturna cinematográfica com reflexos suaves e contraste elegante.'
    );
    if (updated === cleanPrompt) {
      updated += ' Iluminação noturna cinematográfica com contraste suave.';
    }
  } else if (/golden hour|pôr do sol|dourad|amanhecer/.test(lower)) {
    updated = updated.replace(
      /Iluminação: [^.]+\./i,
      'Iluminação: luz natural dourada de golden hour envolvendo a cena com calor suave.'
    );
    if (updated === cleanPrompt) {
      updated += ' Luz natural dourada de golden hour.';
    }
  } else if (/preto e branco|monocrom|p&b/.test(lower)) {
    updated = updated.replace(
      /Estilo fotográfico e lente: [^.]+\./i,
      'Estilo fotográfico e lente: Leica M Monochrom em preto e branco clássico com tons médios ricos e grão sutil.'
    );
    if (updated === cleanPrompt) {
      updated += ' Fotografia em preto e branco monocromático clássico com grão fino.';
    }
  }

  if (/terno|blazer|social|alfaiataria|elegante/.test(lower)) {
    updated = updated.replace(
      /Roupa e estilo: [^.]+\./i,
      `Roupa e estilo: alfaiataria impecável alinhada ao pedido (${cleanInstruction}).`
    );
  } else if (/casual|jaqueta|camiseta|moletom|descontraid/.test(lower)) {
    updated = updated.replace(
      /Roupa e estilo: [^.]+\./i,
      `Roupa e estilo: visual casual contemporâneo conforme pedido (${cleanInstruction}).`
    );
  }

  const normalizedDirective = cleanInstruction.replace(/[.!?]+$/, '');
  if (!updated.toLowerCase().includes(normalizedDirective.toLowerCase())) {
    const marker = 'Fidelidade facial e realismo:';
    if (updated.includes(marker)) {
      updated = updated.replace(
        marker,
        `Ajuste personalizado: ${normalizedDirective}. ${marker}`
      );
    } else {
      updated = `${updated} Ajuste personalizado: ${normalizedDirective}.`;
    }
  }

  return updated.trim();
}

export function generateProVariations(basePrompt: string): Array<{
  id: 'ousado' | 'elegante' | 'casual';
  label: string;
  instruction: string;
  prompt: string;
}> {
  const presets: Array<{
    id: 'ousado' | 'elegante' | 'casual';
    label: string;
    instruction: string;
  }> = [
    {
      id: 'ousado',
      label: 'Mais ousado',
      instruction:
        'dramaticidade alta, ângulo levemente contrapicado, contraste marcante e presença cinematográfica intensa',
    },
    {
      id: 'elegante',
      label: 'Mais elegante',
      instruction:
        'alfaiataria refinada em tons neutros, luz lateral suave de revista e composição editorial atemporal',
    },
    {
      id: 'casual',
      label: 'Mais casual',
      instruction:
        'expressão espontânea, roupa leve do dia a dia e luz natural orgânica como foto autêntica',
    },
  ];

  return presets.map((preset) => ({
    ...preset,
    prompt: applyPromptChatbotEdit(basePrompt, preset.instruction),
  }));
}

export function getEffectivePlanDefinition(
  plan: PlanDefinition,
  override?: AdminPlanPricingOverride
): PlanDefinition {
  if (!override) return plan;
  const monthlyPrice =
    typeof override.monthlyPriceBrl === 'number' && override.monthlyPriceBrl > 0
      ? Number(override.monthlyPriceBrl.toFixed(2))
      : plan.priceBrl;
  const qDiscount =
    typeof override.quarterlyDiscountPercent === 'number'
      ? Math.max(0, Math.min(60, override.quarterlyDiscountPercent))
      : 10;
  const yDiscount =
    typeof override.yearlyDiscountPercent === 'number'
      ? Math.max(0, Math.min(60, override.yearlyDiscountPercent))
      : 20;

  const qMonthly = Number((monthlyPrice * (1 - qDiscount / 100)).toFixed(2));
  const yMonthly = Number((monthlyPrice * (1 - yDiscount / 100)).toFixed(2));

  return {
    ...plan,
    priceBrl: monthlyPrice,
    priceFormatted: monthlyPrice.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
    }),
    quarterlyMonthlyPriceBrl: qMonthly,
    quarterlyPriceBrl: Number((qMonthly * 3).toFixed(2)),
    yearlyMonthlyPriceBrl: yMonthly,
    yearlyPriceBrl: Number((yMonthly * 12).toFixed(2)),
  };
}

export function getEffectiveCreditPack(
  pack: CreditPackDefinition,
  override?: AdminCreditPackOverride
): CreditPackDefinition {
  if (!override || typeof override.priceBrl !== 'number' || override.priceBrl <= 0) {
    return pack;
  }
  const priceBrl = Number(override.priceBrl.toFixed(2));
  return {
    ...pack,
    priceBrl,
    priceFormatted: priceBrl.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: 2,
    }),
  };
}

export function getCreditPackPriceForPlan(
  pack: CreditPackDefinition,
  planId: string | null | undefined
): { finalPriceBrl: number; hasPremiumDiscount: boolean } {
  const isPremium = normalizePromptPlanTier(planId) === 'premium';
  if (!isPremium) {
    return { finalPriceBrl: pack.priceBrl, hasPremiumDiscount: false };
  }
  return {
    finalPriceBrl: Number((pack.priceBrl * 0.9).toFixed(2)),
    hasPremiumDiscount: true,
  };
}

export function getMonthlySavingsHeadlineForInterval(
  plans: PlanDefinition[],
  interval: BillingInterval
): { discountPercent: number; maxSavingsBrl: number } {
  if (interval === 'monthly' || plans.length === 0) {
    return { discountPercent: 0, maxSavingsBrl: 0 };
  }
  const months = interval === 'quarterly' ? 3 : 12;
  let maxSavingsBrl = 0;
  let discountPercent = interval === 'quarterly' ? 10 : 20;

  for (const plan of plans) {
    const cycleTotal = interval === 'quarterly' ? plan.quarterlyPriceBrl : plan.yearlyPriceBrl;
    const fullTotal = plan.priceBrl * months;
    const savings = Math.max(0, Number((fullTotal - cycleTotal).toFixed(2)));
    if (savings > maxSavingsBrl) {
      maxSavingsBrl = savings;
      if (fullTotal > 0) {
        discountPercent = Math.round((savings / fullTotal) * 100);
      }
    }
  }
  return { discountPercent, maxSavingsBrl };
}

export function createDefaultPromptLibraryState(): PromptLibraryStoreState {
  return {
    favoriteIds: [],
    folders: [...DEFAULT_FOLDERS],
    folderByPromptId: {},
    copyDeltaByPromptId: {},
    favoriteDeltaByPromptId: {},
    versionsByPromptId: {},
    createdPrompts: [],
    chatbotUsageByMonth: {},
    photoPromptUsageByMonth: {},
    customPromptRequests: [],
    votedNextScenariosByMonth: {},
    scenarioOverrides: {},
    planOverrides: {},
    creditPackOverrides: {},
  };
}

// BACKEND_INTEGRATION (Muse): Substituir persistência localStorage pelas tabelas Supabase de favoritos, pastas, versões do chatbot, pedidos PREMIUM e métricas de cópia
export function loadPromptLibraryState(): PromptLibraryStoreState {
  const fallback = createDefaultPromptLibraryState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PromptLibraryStoreState>;
    return {
      ...fallback,
      ...parsed,
      folders:
        Array.isArray(parsed.folders) && parsed.folders.length > 0
          ? parsed.folders
          : fallback.folders,
    };
  } catch {
    return fallback;
  }
}

export function savePromptLibraryState(state: PromptLibraryStoreState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function formatPromptCreationDatePtBr(iso?: string): string {
  if (!iso) return 'Atualizado recentemente';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return 'Atualizado recentemente';
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isScenarioNew(iso?: string, referenceDate = new Date()): boolean {
  if (!iso) return false;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  const diffDays = (referenceDate.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= 14;
}
