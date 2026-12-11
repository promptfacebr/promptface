import type { BillingInterval, CreditPackDefinition, PlanDefinition, PromptDifficulty, PromptStatus, ScenarioItem } from './catalog';
import { getSupabase } from '../lib/supabase';
import {
  getActivePromptLibraryUser,
  getPromptLibraryStorageKey,
  setActivePromptLibraryUser,
} from './promptLibraryStorage';

export {
  getActivePromptLibraryUser,
  getPromptLibraryStorageKey,
  setActivePromptLibraryUser,
};

export type PromptPlanTier = 'free' | 'essencial' | 'pro' | 'premium';
export type PromptSortBy = 'random' | 'recent' | 'copied' | 'favorited' | 'az';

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

/** Prompt negativo completo (português) — acompanha todo prompt da biblioteca. */
export const NEGATIVE_PROMPT_PT =
  'rosto diferente, identidade alterada, rosto de IA, pele plástica, músculos irreais, retoque excessivo, CGI, render 3D, aparência de videogame, comercial profissional, iluminação artificial, flare de lente falso, carro distorcido, design de carro incorreto, rodas deformadas, objetos flutuantes, dedos extras, pessoas duplicadas, anatomia não natural, ambiente vazio, árvores falsas, reflexos artificiais, marca d\'água, texto.';

/** Prompt negativo completo (inglês) — acompanha todo prompt da biblioteca. */
export const NEGATIVE_PROMPT_EN =
  'different face, altered identity, AI face, plastic skin, unrealistic muscles, excessive retouching, CGI, 3D render, video game appearance, professional commercial, artificial lighting, fake lens flare, distorted car, incorrect car design, malformed wheels, floating objects, extra fingers, duplicated people, unnatural anatomy, empty environment, fake trees, artificial reflections, watermark, text.';

function scenarioEnField(scenario: ScenarioItem, pt: string, en?: string): string {
  return (en ?? '').trim() || pt;
}

/**
 * Prompt completo em português, estruturado como o modelo do JR: referência
 * de identidade, cena, pose, realismo fotográfico e prompt negativo.
 */
export function buildScenarioFullPrompt(scenario: ScenarioItem): string {
  const parts = [
    'Use a foto de referência anexa como referência exata de identidade do homem. Mantenha a identidade facial real dele com máxima precisão. Não mude a estrutura facial, o penteado, o tom de pele, os olhos, o nariz ou os lábios.',
    '',
    'Crie uma fotografia completamente realista de iPhone 16 Pro Max em São Paulo, Brasil.',
    '',
    `CENA: ${scenario.description} ${scenario.defaultEnvironment}`,
    '',
    `POSE: ${scenario.defaultPose} ${scenario.defaultOutfit}`,
    '',
    `REALISMO FOTOGRÁFICO: ${scenario.defaultLighting} ${scenario.defaultStyle} Foto feita por um amigo com iPhone 16 Pro Max, composição natural de mão, exposição real, sombras realistas, HDR autêntico de smartphone, poros naturais da pele, granulado sutil, reflexos realistas e luz ambiente. Sem estética de fotografia comercial.`,
    '',
    `PROMPT NEGATIVO: ${NEGATIVE_PROMPT_PT}`,
  ];
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Prompt completo em inglês, mesma estrutura do português. Usa os campos
 * em inglês do cenário quando existem; senão, usa o campo em português.
 */
export function buildScenarioFullPromptEn(scenario: ScenarioItem): string {
  const description = scenarioEnField(scenario, scenario.description, scenario.descriptionEn);
  const environment = scenarioEnField(scenario, scenario.defaultEnvironment, scenario.defaultEnvironmentEn);
  const pose = scenarioEnField(scenario, scenario.defaultPose, scenario.defaultPoseEn);
  const outfit = scenarioEnField(scenario, scenario.defaultOutfit, scenario.defaultOutfitEn);
  const lighting = scenarioEnField(scenario, scenario.defaultLighting, scenario.defaultLightingEn);
  const style = scenarioEnField(scenario, scenario.defaultStyle, scenario.defaultStyleEn);
  const parts = [
    'Use the attached reference photo as the exact identity reference for the man. Maintain his real facial identity with maximum accuracy. Do not change his facial structure, hairstyle, skin tone, eyes, nose or lips.',
    '',
    'Create a completely realistic iPhone 16 Pro Max photograph in São Paulo, Brazil.',
    '',
    `SCENE: ${description} ${environment}`,
    '',
    `POSE: ${pose} ${outfit}`,
    '',
    `PHOTOGRAPHIC REALISM: ${lighting} ${style} Shot by a friend using an iPhone 16 Pro Max, natural handheld composition, real exposure, realistic shadows, authentic smartphone HDR, natural skin pores, subtle grain, realistic reflections and ambient light. No commercial photography aesthetic.`,
    '',
    `NEGATIVE PROMPT: ${NEGATIVE_PROMPT_EN}`,
  ];
  return parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();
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
    // Semente do embaralhamento 'random': mesma semente = mesma ordem
    // (estável durante a visita); semente nova a cada visita = ordem nova.
    randomSeed?: number;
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

  if (sortBy === 'random') {
    // Embaralha de forma determinística pela semente: a ordem fica estável
    // enquanto a pessoa navega/filtra e muda a cada nova visita.
    const seed = (options.randomSeed ?? 0) | 0;
    const rank = new Map<string, number>();
    for (const item of filtered) {
      let h = seed;
      for (let i = 0; i < item.id.length; i++) {
        h = (Math.imul(h, 31) + item.id.charCodeAt(i)) | 0;
      }
      h ^= h >>> 16;
      h = Math.imul(h, 2246822519);
      h ^= h >>> 13;
      rank.set(item.id, h >>> 0);
    }
    return [...filtered].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  }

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

// Chatbot de edição — a edição por IA vive na Edge Function prompt-chatbot
// (Gemini + cota mensal no servidor, migração 29). applyPromptChatbotEdit
// abaixo continua como fallback local quando a função não responde.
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

export class ChatbotQuotaExceededError extends Error {
  used: number;
  quota: number;
  constructor(used: number, quota: number) {
    super('Limite mensal de edições do chatbot atingido.');
    this.name = 'ChatbotQuotaExceededError';
    this.used = used;
    this.quota = quota;
  }
}

export interface ChatbotEditResult {
  prompt: string;
  /** Número da versão gravada no servidor (null quando só salvou local). */
  version: number | null;
  used: number;
  quota: number | 'unlimited';
  remaining: number | 'unlimited';
  /** false = a Edge Function não respondeu e o fallback local foi usado. */
  usedServer: boolean;
}

/**
 * Edita um prompt pelo chatbot usando a Edge Function prompt-chatbot
 * (Gemini; a cota mensal é aplicada no servidor e a versão é gravada no
 * histórico). Se a função estiver fora do ar ou a migração 29 ainda não
 * tiver sido aplicada, cai para o applyPromptChatbotEdit local — exceto
 * quando a cota estourou (ChatbotQuotaExceededError), que nunca usa o
 * fallback local para não furar a cota.
 */
export async function requestPromptChatbotEdit(args: {
  scenarioId: string;
  basePrompt: string;
  instruction: string;
  label?: string;
}): Promise<ChatbotEditResult> {
  const fallbackPrompt = applyPromptChatbotEdit(args.basePrompt, args.instruction);
  const fallbackResult = (used: number): ChatbotEditResult => ({
    prompt: fallbackPrompt,
    version: null,
    used,
    quota: 'unlimited',
    remaining: 'unlimited',
    usedServer: false,
  });
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.functions.invoke('prompt-chatbot', {
      body: {
        scenarioId: args.scenarioId,
        basePrompt: args.basePrompt,
        instruction: args.instruction,
        label: args.label,
      },
    });
    if (error || !data || typeof (data as { prompt?: unknown }).prompt !== 'string') {
      // Sem a resposta da função, confere a cota no servidor: se estourou,
      // não pode cair no fallback local. Outro erro qualquer usa o fallback.
      try {
        const { data: quotaData } = await supabase.rpc('check_prompt_chatbot_quota');
        const quota = quotaData as { allowed?: boolean; used?: number; quota?: number | null } | null;
        if (quota && quota.allowed === false) {
          throw new ChatbotQuotaExceededError(
            Number(quota.used ?? 0),
            Number(quota.quota ?? 0),
          );
        }
      } catch (quotaErr) {
        if (quotaErr instanceof ChatbotQuotaExceededError) throw quotaErr;
        // A checagem de cota também falhou (ex.: migração ainda não aplicada):
        // segue com o fallback local.
      }
      return fallbackResult(0);
    }
    const payload = data as {
      prompt: string;
      version?: number | null;
      used?: number;
      quota?: number | null;
      remaining?: number | null;
      usedServer?: boolean;
    };
    if (!payload.prompt.trim()) return fallbackResult(0);
    return {
      prompt: payload.prompt.trim(),
      version: typeof payload.version === 'number' ? payload.version : null,
      used: Number(payload.used ?? 0),
      quota: payload.quota == null ? 'unlimited' : Number(payload.quota),
      remaining: payload.remaining == null ? 'unlimited' : Number(payload.remaining),
      usedServer: payload.usedServer !== false,
    };
  } catch (err) {
    if (err instanceof ChatbotQuotaExceededError) throw err;
    return fallbackResult(0);
  }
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

// Persistência: o localStorage continua sendo o cache de trabalho (leitura
// síncrona no primeiro paint) e o Supabase é a fonte durável — a camada de
// sincronização está logo abaixo (loadPromptLibraryStateFromSupabase +
// syncPromptLibraryStateToSupabase, tabelas da migração 29). Enquanto a
// migração não for aplicada, a sincronização falha em silêncio e só o
// localStorage vale.
export function loadPromptLibraryState(userIdOverride?: string | null): PromptLibraryStoreState {
  const fallback = createDefaultPromptLibraryState();
  if (typeof window === 'undefined') return fallback;
  const key = getPromptLibraryStorageKey(
    userIdOverride !== undefined ? userIdOverride : getActivePromptLibraryUser()
  );
  try {
    const raw = window.localStorage.getItem(key);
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

export function savePromptLibraryState(
  state: PromptLibraryStoreState,
  userIdOverride?: string | null
): void {
  if (typeof window === 'undefined') return;
  const key = getPromptLibraryStorageKey(
    userIdOverride !== undefined ? userIdOverride : getActivePromptLibraryUser()
  );
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
  schedulePromptLibrarySync(state);
}

// ---------------------------------------------------------------------------
// Sincronização com o Supabase (migração 29)
// ---------------------------------------------------------------------------
// Best-effort e sem nunca quebrar a tela: qualquer erro (tabelas ainda não
// aplicadas, sessão expirada, rede) só faz a sincronização ser ignorada e
// o localStorage segue valendo. A junção (hydrate) é por união — o servidor
// nunca apaga um favorito, uma versão ou um voto que só existe no local.

export interface ServerLibrarySnapshot {
  favoriteIds: string[];
  folders: string[];
  folderByPromptId: Record<string, string>;
  versionsByPromptId: Record<string, ChatbotVersionEntry[]>;
  votedNextScenariosByMonth: Record<string, string[]>;
  customPromptRequests: CustomPromptRequestItem[];
}

interface ServerRow {
  [key: string]: unknown;
}

function asRowArray(value: unknown): ServerRow[] {
  return Array.isArray(value) ? (value as ServerRow[]) : [];
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

/** id da linha de public.users do usuário logado (não é o id do Auth). */
async function getServerProfileId(): Promise<string | null> {
  try {
    const supabase = getSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .eq('auth_user_id', user.id)
      .maybeSingle();
    if (error || !data) return null;
    return asString((data as ServerRow).id) || null;
  } catch {
    return null;
  }
}

export async function loadPromptLibraryStateFromSupabase(): Promise<ServerLibrarySnapshot | null> {
  try {
    const profileId = await getServerProfileId();
    if (!profileId) return null;
    const supabase = getSupabase();
    const [foldersRes, favoritesRes, versionsRes, votesRes, requestsRes] = await Promise.all([
      supabase.from('prompt_folders').select('id, name').eq('user_id', profileId),
      supabase.from('prompt_favorites').select('scenario_id, folder_id').eq('user_id', profileId),
      supabase
        .from('prompt_chatbot_versions')
        .select('scenario_id, version, label, instruction, prompt, created_at')
        .eq('user_id', profileId)
        .order('version', { ascending: true }),
      supabase
        .from('scenario_votes')
        .select('option_id, month_key')
        .eq('user_id', profileId),
      supabase
        .from('custom_prompt_requests')
        .select('id, title, details, reference_style, status, delivered_prompt, month_key, created_at')
        .eq('user_id', profileId)
        .order('created_at', { ascending: false }),
    ]);
    if (foldersRes.error || favoritesRes.error || versionsRes.error || votesRes.error || requestsRes.error) {
      return null;
    }
    const folderNameById = new Map<string, string>();
    const folders: string[] = [];
    for (const row of asRowArray(foldersRes.data)) {
      const name = asString(row.name);
      if (!name) continue;
      folderNameById.set(asString(row.id), name);
      folders.push(name);
    }
    const favoriteIds: string[] = [];
    const folderByPromptId: Record<string, string> = {};
    for (const row of asRowArray(favoritesRes.data)) {
      const scenarioId = asString(row.scenario_id);
      if (!scenarioId) continue;
      favoriteIds.push(scenarioId);
      const folderName = folderNameById.get(asString(row.folder_id));
      if (folderName) folderByPromptId[scenarioId] = folderName;
    }
    const versionsByPromptId: Record<string, ChatbotVersionEntry[]> = {};
    for (const row of asRowArray(versionsRes.data)) {
      const scenarioId = asString(row.scenario_id);
      if (!scenarioId) continue;
      const entry: ChatbotVersionEntry = {
        id: `${scenarioId}-v${Number(row.version ?? 0)}`,
        version: Number(row.version ?? 0),
        label: asString(row.label) || `Ajuste v${Number(row.version ?? 0)}`,
        instruction: asString(row.instruction) || undefined,
        prompt: asString(row.prompt),
        createdAt: asString(row.created_at, new Date().toISOString()),
      };
      (versionsByPromptId[scenarioId] ??= []).push(entry);
    }
    const votedNextScenariosByMonth: Record<string, string[]> = {};
    for (const row of asRowArray(votesRes.data)) {
      const month = asString(row.month_key);
      const optionId = asString(row.option_id);
      if (!month || !optionId) continue;
      (votedNextScenariosByMonth[month] ??= []).push(optionId);
    }
    const customPromptRequests: CustomPromptRequestItem[] = asRowArray(requestsRes.data).map(
      (row) => ({
        id: asString(row.id),
        title: asString(row.title),
        details: asString(row.details),
        referenceStyle: asString(row.reference_style) || undefined,
        status: (row.status === 'em_producao' || row.status === 'entregue'
          ? row.status
          : 'pendente') as CustomPromptRequestItem['status'],
        createdAt: asString(row.created_at, new Date().toISOString()),
        monthKey: asString(row.month_key),
        deliveredPrompt: asString(row.delivered_prompt) || undefined,
      }),
    );
    return {
      favoriteIds,
      folders,
      folderByPromptId,
      versionsByPromptId,
      votedNextScenariosByMonth,
      customPromptRequests,
    };
  } catch {
    return null;
  }
}

/**
 * Junta o snapshot do servidor com o estado local (união: nada do local
 * se perde). Função pura — pode ser usada dentro de setState funcional.
 */
export function mergeServerLibrarySnapshot(
  local: PromptLibraryStoreState,
  server: ServerLibrarySnapshot,
): PromptLibraryStoreState {
  const favoriteIds = Array.from(new Set([...local.favoriteIds, ...server.favoriteIds]));
  const folders = Array.from(new Set([...local.folders, ...server.folders]));
  const folderByPromptId = { ...local.folderByPromptId, ...server.folderByPromptId };
  const versionsByPromptId: Record<string, ChatbotVersionEntry[]> = {
    ...local.versionsByPromptId,
  };
  for (const [scenarioId, serverVersions] of Object.entries(server.versionsByPromptId)) {
    const byVersion = new Map<number, ChatbotVersionEntry>();
    for (const entry of local.versionsByPromptId[scenarioId] ?? []) {
      byVersion.set(entry.version, entry);
    }
    for (const entry of serverVersions) {
      byVersion.set(entry.version, entry);
    }
    versionsByPromptId[scenarioId] = [...byVersion.values()].sort(
      (a, b) => a.version - b.version,
    );
  }
  const votedNextScenariosByMonth: Record<string, string[]> = {
    ...local.votedNextScenariosByMonth,
  };
  for (const [month, serverVotes] of Object.entries(server.votedNextScenariosByMonth)) {
    votedNextScenariosByMonth[month] = Array.from(
      new Set([...(local.votedNextScenariosByMonth[month] ?? []), ...serverVotes]),
    );
  }
  // Pedidos: o servidor vence por id; pedidos locais (req-*) de um mês que
  // já tem pedido no servidor são o mesmo pedido antes da sincronização.
  const serverMonths = new Set(server.customPromptRequests.map((r) => r.monthKey));
  const customPromptRequests = [
    ...server.customPromptRequests,
    ...local.customPromptRequests.filter(
      (item) => !server.customPromptRequests.some((s) => s.id === item.id) &&
        !(item.id.startsWith('req-') && serverMonths.has(item.monthKey)),
    ),
  ];
  return {
    ...local,
    favoriteIds,
    folders,
    folderByPromptId,
    versionsByPromptId,
    votedNextScenariosByMonth,
    customPromptRequests,
  };
}

/**
 * Junta o estado do servidor com o local (união: nada do local se perde).
 * Devolve o estado mesclado ou null quando não há nada para mesclar.
 */
export async function hydratePromptLibraryStateFromSupabase(
  local: PromptLibraryStoreState,
): Promise<PromptLibraryStoreState | null> {
  const server = await loadPromptLibraryStateFromSupabase();
  if (!server) return null;
  return mergeServerLibrarySnapshot(local, server);
}

let promptLibrarySyncTimer: number | null = null;

/** Escreve o estado no servidor com debounce (best-effort, nunca estoura). */
export function schedulePromptLibrarySync(state: PromptLibraryStoreState): void {
  if (typeof window === 'undefined') return;
  if (promptLibrarySyncTimer) window.clearTimeout(promptLibrarySyncTimer);
  promptLibrarySyncTimer = window.setTimeout(() => {
    void syncPromptLibraryStateToSupabase(state);
  }, 1000);
}

export async function syncPromptLibraryStateToSupabase(
  state: PromptLibraryStoreState,
): Promise<void> {
  try {
    const profileId = await getServerProfileId();
    if (!profileId) return;
    const supabase = getSupabase();

    // Pastas: upsert por (usuário, nome) e monta o mapa nome -> id.
    const folderIdByName = new Map<string, string>();
    if (state.folders.length > 0) {
      const { data: folderRows, error: folderError } = await supabase
        .from('prompt_folders')
        .upsert(
          state.folders.map((name) => ({ user_id: profileId, name })),
          { onConflict: 'user_id,name' },
        )
        .select('id, name');
      if (folderError) return;
      for (const row of asRowArray(folderRows)) {
        folderIdByName.set(asString(row.name), asString(row.id));
      }
    }

    // Favoritos: reescreve a lista do usuário (volume pequeno).
    const { error: deleteFavError } = await supabase
      .from('prompt_favorites')
      .delete()
      .eq('user_id', profileId);
    if (deleteFavError) return;
    if (state.favoriteIds.length > 0) {
      const { error: insertFavError } = await supabase.from('prompt_favorites').insert(
        state.favoriteIds.map((scenarioId) => ({
          user_id: profileId,
          scenario_id: scenarioId,
          folder_id: folderIdByName.get(state.folderByPromptId[scenarioId] ?? '') ?? null,
        })),
      );
      if (insertFavError) return;
    }

    // Versões do chatbot: reescreve o histórico do usuário.
    const { error: deleteVerError } = await supabase
      .from('prompt_chatbot_versions')
      .delete()
      .eq('user_id', profileId);
    if (deleteVerError) return;
    const versionRows = Object.entries(state.versionsByPromptId).flatMap(
      ([scenarioId, versions]) =>
        versions
          .filter((v) => v.version > 1 || (v.prompt ?? '').trim() !== '')
          .map((v) => ({
            user_id: profileId,
            scenario_id: scenarioId,
            version: v.version,
            label: v.label ?? '',
            instruction: v.instruction ?? '',
            prompt: v.prompt,
          })),
    );
    if (versionRows.length > 0) {
      const { error: insertVerError } = await supabase
        .from('prompt_chatbot_versions')
        .upsert(versionRows, { onConflict: 'user_id,scenario_id,version' });
      if (insertVerError) return;
    }

    // Votos do mês: reescreve os votos do usuário.
    const { error: deleteVoteError } = await supabase
      .from('scenario_votes')
      .delete()
      .eq('user_id', profileId);
    if (deleteVoteError) return;
    const voteRows = Object.entries(state.votedNextScenariosByMonth).flatMap(
      ([monthKey, optionIds]) =>
        optionIds.map((optionId) => ({
          user_id: profileId,
          option_id: optionId,
          month_key: monthKey,
        })),
    );
    if (voteRows.length > 0) {
      const { error: insertVoteError } = await supabase
        .from('scenario_votes')
        .upsert(voteRows, { onConflict: 'user_id,option_id,month_key' });
      if (insertVoteError) return;
    }
    // Pedidos personalizados e contadores de cópia não entram aqui: os
    // pedidos têm fluxo próprio (MySpace/Admin, com id do servidor) e as
    // cópias contam pela RPC register_prompt_copy no ato de copiar.
  } catch {
    // best-effort: o localStorage continua valendo.
  }
}

/**
 * Conta a cópia do prompt no servidor (RPC register_prompt_copy).
 * 1 cópia por conta por prompt: clicar várias vezes não infla o contador.
 * Devolve a contagem atual do servidor para o front sincronizar o número
 * exibido, ou null quando não deu para contar (RPC fora do ar, migração
 * ainda não aplicada, cenário só no seed). Best-effort: nunca lança —
 * copiar para a área de transferência não depende disto.
 */
export async function registerPromptCopyOnServer(
  scenarioId: string
): Promise<number | null> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('register_prompt_copy', {
      p_scenario_id: scenarioId,
    });
    if (error || typeof data !== 'number') return null;
    return data;
  } catch {
    return null;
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

export function isScenarioNew(
  iso?: string,
  referenceDate = new Date(),
  maxDays = 14
): boolean {
  if (!iso) return false;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return false;
  const diffDays = (referenceDate.getTime() - parsed.getTime()) / (1000 * 60 * 60 * 24);
  return diffDays >= 0 && diffDays <= maxDays;
}
