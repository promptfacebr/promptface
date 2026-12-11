// ---------------------------------------------------------------------------
// Camada de dados — acesso DIRETO ao Supabase (sem servidor Express).
// ---------------------------------------------------------------------------
// O site em produção é só o frontend (Vercel). Não existe servidor em
// produção e não há Render: cada função abaixo fala com o Supabase pelo
// cliente do navegador (anon key + RLS). Geração de imagem, edição no Studio,
// melhoria de descrição e checkout Stripe NÃO estão aqui — eles precisam de
// chaves secretas e chegam na Fase 2 via Edge Functions do Supabase.
// ---------------------------------------------------------------------------
import { getSupabase } from './supabase';
import { notifyCreditsChanged } from '../shared/creditsEvents';
import type { AuthUser } from '../context/AuthContext';
import {
  CATEGORIES,
  INITIAL_PLANS,
  INITIAL_SCENARIOS,
  type BillingInterval,
  type CategoryItem,
  type PaidPlanId,
  type PlanDefinition,
  type PlanId,
  type ScenarioItem,
} from '../shared/catalog';
import { getPlanCyclePricing } from '../shared/plansCalculator';
import {
  getAllowedPreferredModels,
  normalizePreferredAiModel,
  type PreferredAiModelId,
} from '../shared/aiModels';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  buildAdminDailyStats,
  normalizeMaintenanceConfig,
  type MaintenanceConfig,
} from '../shared/adminStats';
import {
  DEFAULT_FAL_FREE_LIMIT,
  getFalQuotaSummary,
  normalizeFalQuotaState,
  type FalQuotaSummary,
} from '../shared/providerQuota';
import { validateNewFolderName, validateRenameFolder, type FolderItem } from '../shared/photoFolders';
import { MAX_TAGS_PER_PHOTO, normalizeTagList, normalizeTagName } from '../shared/photoTags';
import { slugify } from '../shared/slugs';
import { isValidWhatsappGroupUrl } from '../components/waitlistUtils';
import type { VisualProfileData } from '../shared/rules';
import type {
  CommunityAiTool,
  CommunityComment,
  CommunityPost,
} from '../shared/communityFeed';

export const FACE_REFERENCES_BUCKET = 'face-references';
export const GENERATED_IMAGES_BUCKET = 'generated-images';
export const SITE_IMAGES_BUCKET = 'site-images';
export const COMMUNITY_POSTS_BUCKET = 'community-posts';

/** Validade das URLs assinadas de mídia (7 dias). A lista é recarregada a cada visita. */
const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

const MAX_FACE_FILE_BYTES = 6 * 1024 * 1024;

type Row = Record<string, unknown>;

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function toError(error: unknown, fallback: string): Error {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message?: unknown }).message)
      : '';
  return new Error(message ? `${fallback} (${message})` : fallback);
}

// ------------------------------- tipos -------------------------------------

export interface FaceItem {
  id: string;
  userId: string;
  filename: string;
  mimeType: string;
  consentAccepted: boolean;
  consentTimestamp: string;
  faceVerified: boolean;
  createdAt: string;
  /** URL assinada do Storage (válida por 7 dias). */
  url: string;
}

export interface GenerationVersionItem {
  id: string;
  instruction: string;
  filename: string;
  mimeType: string;
  createdAt: string;
  /** URL assinada do Storage (válida por 7 dias). */
  url: string;
}

export interface GenerationItem {
  id: string;
  userId: string;
  mode: 'preset' | 'free' | 'variation';
  scenarioId?: string;
  scenarioTitle: string;
  categoryId: string;
  categoryName: string;
  promptUsed: string;
  aspectRatio: string;
  filename: string;
  mimeType: string;
  costCredits: number;
  estimatedCostUsd: number;
  status: 'pending' | 'completed' | 'failed';
  provider: string;
  model: string;
  favorite: boolean;
  /** Foto publicada na Galeria da Comunidade (opt-in do dono). */
  isPublic: boolean;
  folderId?: string;
  tags: string[];
  synthIdMarked: boolean;
  versions: GenerationVersionItem[];
  createdAt: string;
  /** Posição manual na galeria (arrastar e soltar no /criar); null = nunca ordenada. */
  sortOrder: number | null;
  /** URL assinada do Storage (válida por 7 dias). */
  url: string;
}

export interface CreditEntryItem {
  id: string;
  userId: string;
  type: string;
  operation: string;
  amount: number;
  balanceAfter: number;
  description: string;
  createdAt: string;
}

export interface PaymentItem {
  id: string;
  userId: string;
  planId: PaidPlanId;
  billingInterval?: BillingInterval;
  amountBrl: number;
  status: 'paid' | 'canceled' | 'refunded' | 'pending';
  stripeSessionId?: string;
  method: string;
  createdAt: string;
}

export interface NoticeItem {
  id: string;
  title: string;
  message: string;
  active: boolean;
  createdAt: string;
}

export interface ModerationLogItem {
  id: string;
  userId?: string;
  userEmail?: string;
  inputSnippet: string;
  reason: string;
  action: 'blocked_prompt' | 'blocked_upload';
  createdAt: string;
}

export interface AdminMetrics {
  totalUsers: number;
  activeSubscriptions: number;
  canceledSubscriptions: number;
  mrrBrl: number;
  totalRevenueBrl: number;
  totalGenerations: number;
  generationsToday: number;
  avgCostUsd: number;
  estimatedMarginPct: number;
}

export interface WaitlistTopSource {
  source: string;
  count: number;
}

export interface WaitlistFeatureSummary {
  feature: string;
  waiting: number;
  invited: number;
  activated: number;
}

export interface WaitlistOriginSummary {
  origin: string;
  waiting: number;
  invited: number;
  activated: number;
  expired: number;
}

export interface WaitlistEmailStats {
  joinedSent: number;
  invitedSent: number;
  joinedPending: number;
  invitedPending: number;
}

export interface WaitlistSummary {
  waiting: number;
  invited: number;
  activated: number;
  expired: number;
  topSources: WaitlistTopSource[];
  byFeature: WaitlistFeatureSummary[];
  /** Funil por origem (migração 21): whatsapp / utm / invite / direct. */
  byOrigin: WaitlistOriginSummary[];
  /** E-mails da fila enviados x pendentes (migração 21). */
  emailStats: WaitlistEmailStats;
}

/** Uma linha da fila no painel admin (migração 21: admin_list_waitlist). */
export interface AdminWaitlistRow {
  email: string;
  feature: string;
  status: string;
  priorityScore: number;
  referralsCount: number;
  queuePosition: number | null;
  referralCode: string;
  referredByCode: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  goal: string | null;
  whatsapp: string | null;
  /** Autorizou o aviso da liberação também no WhatsApp (migração 19). */
  notifyWhatsapp: boolean;
  joinedEmailSentAt: string | null;
  invitedEmailSentAt: string | null;
  createdAt: string;
  invitedAt: string | null;
  inviteExpiresAt: string | null;
}

export interface AdminWaitlistListFilters {
  status?: string | null;
  feature?: string | null;
  /** whatsapp | utm | invite | direct (regra do deriveWaitlistOrigin). */
  source?: string | null;
  search?: string | null;
  limit?: number;
  offset?: number;
}

export interface PriorityWaitlistResult {
  email: string;
  referralCode: string;
  referralsCount: number;
  queuePosition: number | null;
  status: string;
  goal: string | null;
  whatsapp: string | null;
  /** Opt-in de aviso por WhatsApp (migração 19, default false). */
  notifyWhatsapp: boolean;
  /** Token do painel pessoal — só vem na criação (ou na reentrada de expirado). */
  accessToken: string | null;
}

export interface WaitlistPanelData {
  email: string;
  feature: string;
  referralCode: string;
  referralsCount: number;
  queuePosition: number | null;
  queueTotal: number | null;
  status: string;
  goal: string | null;
  whatsapp: string | null;
  /** Opt-in de aviso por WhatsApp (migração 19, default false). */
  notifyWhatsapp: boolean;
  priorityScore: number;
  invitedAt: string | null;
  inviteExpiresAt: string | null;
  createdAt: string;
}

export interface ReleasedWaitlistInvite {
  email: string;
  feature: string;
  referralCode: string;
  referralsCount: number;
  goal: string | null;
  whatsapp: string | null;
  /** Autorizou o aviso da liberação também no WhatsApp (migração 19). */
  notifyWhatsapp: boolean;
  priorityScore: number;
  invitedAt: string | null;
  inviteExpiresAt: string | null;
  /**
   * Token NOVO do painel, rotacionado na liberação (migração 19): o
   * link antigo deixa de valer e é este link que vai no e-mail 2.
   */
  accessToken: string | null;
}

export interface AdminOverview {
  metrics: AdminMetrics;
  users: AuthUser[];
  generations: GenerationItem[];
  categories: typeof CATEGORIES;
  scenarios: typeof INITIAL_SCENARIOS;
  plans: PlanDefinition[];
  notices: NoticeItem[];
  moderationLogs: ModerationLogItem[];
  waitlistCount: number;
  waitlistSummary: WaitlistSummary;
  maintenance: MaintenanceConfig;
  falQuota: FalQuotaSummary;
  dailyStats30d: ReturnType<typeof buildAdminDailyStats>;
}

// --------------------------- mapeamento linhas ------------------------------

function userFromRow(r: Row): AuthUser {
  return {
    id: String(r.id),
    name: asString(r.name),
    email: asString(r.email),
    role: r.role === 'admin' ? 'admin' : 'user',
    emailVerified: Boolean(r.email_verified),
    credits: asNumber(r.credits, 0),
    planId: (r.plan_id as PlanId) ?? 'free_trial',
    billingInterval: (r.billing_interval as BillingInterval | null) ?? undefined,
    subscriptionStatus:
      (r.subscription_status as AuthUser['subscriptionStatus']) ?? 'inactive',
    currentPeriodEnd: (r.current_period_end as string | null) ?? undefined,
    planExpiresAt: (r.plan_expires_at as string | null) ?? undefined,
    welcomeEmailSentAt: (r.welcome_email_sent_at as string | null) ?? null,
    nextMonthlyCreditGrantAt:
      (r.next_monthly_credit_grant_at as string | null) ?? undefined,
    preferredModel: normalizePreferredAiModel(r.preferred_model),
    createdAt: asString(r.created_at, new Date().toISOString()),
  };
}

function faceFromRow(r: Row, url: string): FaceItem {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    filename: String(r.filename ?? ''),
    mimeType: String(r.mime_type ?? 'image/jpeg'),
    consentAccepted: Boolean(r.consent_accepted),
    consentTimestamp: String(r.consent_timestamp ?? ''),
    faceVerified: Boolean(r.face_verified),
    createdAt: String(r.created_at ?? ''),
    url,
  };
}

function generationFromRow(r: Row, url: string, versions: GenerationVersionItem[]): GenerationItem {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    mode: (r.mode as GenerationItem['mode']) ?? 'preset',
    scenarioId: (r.scenario_id as string | null) ?? undefined,
    scenarioTitle: asString(r.scenario_title),
    categoryId: asString(r.category_id),
    categoryName: asString(r.category_name),
    promptUsed: asString(r.prompt_used),
    aspectRatio: asString(r.aspect_ratio, '3:4'),
    filename: String(r.filename ?? ''),
    mimeType: String(r.mime_type ?? 'image/jpeg'),
    costCredits: asNumber(r.cost_credits, 0),
    estimatedCostUsd: asNumber(r.estimated_cost_usd, 0),
    status: (r.status as GenerationItem['status']) ?? 'completed',
    provider: asString(r.provider),
    model: asString(r.model),
    favorite: Boolean(r.favorite),
    isPublic: Boolean(r.is_public),
    folderId: (r.folder_id as string | null) ?? undefined,
    sortOrder: (r.sort_order as number | null) ?? null,
    tags: normalizeTagList(r.tags),
    synthIdMarked: Boolean(r.synth_id_marked),
    versions,
    createdAt: String(r.created_at ?? ''),
    url,
  };
}

function ledgerFromRow(r: Row): CreditEntryItem {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    type: String(r.type ?? ''),
    operation: asString(r.operation),
    amount: asNumber(r.amount, 0),
    balanceAfter: asNumber(r.balance_after, 0),
    description: asString(r.description),
    createdAt: String(r.created_at ?? ''),
  };
}

function paymentFromRow(r: Row): PaymentItem {
  return {
    id: String(r.id),
    userId: String(r.user_id),
    planId: (r.plan_id as PaidPlanId) ?? 'pro',
    billingInterval: (r.billing_interval as BillingInterval | null) ?? undefined,
    amountBrl: asNumber(r.amount_brl, 0),
    status: (r.status as PaymentItem['status']) ?? 'pending',
    stripeSessionId: (r.stripe_session_id as string | null) ?? undefined,
    method: asString(r.method),
    createdAt: String(r.created_at ?? ''),
  };
}

function noticeFromRow(r: Row): NoticeItem {
  return {
    id: String(r.id),
    title: asString(r.title),
    message: asString(r.message),
    active: Boolean(r.active),
    createdAt: String(r.created_at ?? ''),
  };
}

function moderationFromRow(r: Row): ModerationLogItem {
  return {
    id: String(r.id),
    userId: (r.user_id as string | null) ?? undefined,
    userEmail: (r.user_email as string | null) ?? undefined,
    inputSnippet: asString(r.input_snippet),
    reason: asString(r.reason),
    action: (r.action as ModerationLogItem['action']) ?? 'blocked_prompt',
    createdAt: String(r.created_at ?? ''),
  };
}

// --------------------- sessão / id do perfil -------------------------------

let cachedProfileId: { authUid: string; profileId: string } | null = null;

export function clearProfileCache(): void {
  cachedProfileId = null;
}

async function getAuthUid(): Promise<string> {
  const supabase = getSupabase();
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();
  if (error) throw toError(error, 'Não foi possível verificar sua sessão.');
  if (!session) throw new Error('Faça login para acessar esta área.');
  return session.user.id;
}

/** id da linha em public.users do usuário logado (a chave das demais tabelas). */
export async function getMyProfileId(): Promise<string> {
  const authUid = await getAuthUid();
  if (cachedProfileId?.authUid === authUid) return cachedProfileId.profileId;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .eq('auth_user_id', authUid)
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível carregar sua conta.');
  if (!data) {
    throw new Error(
      'Conta não encontrada no banco. Saia e entre novamente; se o erro persistir, fale com o suporte.'
    );
  }
  const profileId = String((data as Row).id);
  cachedProfileId = { authUid, profileId };
  return profileId;
}

// ------------------------- URLs assinadas ----------------------------------

const signedUrlCache = new Map<string, { url: string; expiresAt: number }>();

/**
 * URL assinada do Storage para um arquivo privado. O navegador não pode
 * abrir os buckets privados sem assinatura — por isso as URLs são resolvidas
 * no carregamento das listas (e não na renderização).
 */
export async function getSignedMediaUrl(bucket: string, path: string): Promise<string> {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const key = `${bucket}/${path}`;
  const cached = signedUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.url;
  const supabase = getSupabase();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data?.signedUrl) {
    throw toError(error, 'Não foi possível abrir a imagem.');
  }
  signedUrlCache.set(key, {
    url: data.signedUrl,
    expiresAt: Date.now() + SIGNED_URL_TTL_SECONDS * 1000,
  });
  return data.signedUrl;
}

async function resolveGenerationUrls(row: Row): Promise<GenerationItem> {
  const versionsRaw = Array.isArray(row.versions) ? (row.versions as Row[]) : [];
  const versions: GenerationVersionItem[] = await Promise.all(
    versionsRaw.map(async (v) => ({
      id: String(v.id ?? ''),
      instruction: asString(v.instruction),
      filename: String(v.filename ?? ''),
      mimeType: String(v.mime_type ?? 'image/jpeg'),
      createdAt: String(v.created_at ?? ''),
      url: await getSignedMediaUrl(GENERATED_IMAGES_BUCKET, String(v.filename ?? '')),
    }))
  );
  const url = await getSignedMediaUrl(GENERATED_IMAGES_BUCKET, String(row.filename ?? ''));
  return generationFromRow(row, url, versions);
}

// --------------------------- perfil / conta --------------------------------

/**
 * Linha de public.users do usuário logado. Se a assinatura trimestral/anual
 * tiver liberação mensal vencida, tenta resgatar (mesma regra que o servidor
 * aplicava em /api/auth/session, /api/credits e /api/subscription).
 */
export async function getMyProfile(): Promise<AuthUser | null> {
  const supabase = getSupabase();
  const {
    data: { user: authUser },
  } = await supabase.auth.getUser();
  if (!authUser) return null;
  const { data, error } = await supabase
    .from('users')
    .select('*')
    .eq('auth_user_id', authUser.id)
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível carregar sua conta.');
  if (!data) return null;
  let profile = userFromRow(data as Row);
  cachedProfileId = { authUid: authUser.id, profileId: profile.id };

  // Ativação da Lista de Espera (migração 14): convidado que entra vira
  // 'activated' e resgata o bônus das indicações (+10 com 3+, +20 com 5+).
  // Nunca bloqueia o login; a RPC usa o e-mail do próprio login.
  try {
    const { data: activated } = await supabase.rpc('activate_waitlist_signup');
    const bonus = (activated as { bonus_credits?: number } | null)?.bonus_credits ?? 0;
    if (bonus > 0) {
      const { data: refreshed } = await supabase
        .from('users')
        .select('*')
        .eq('id', profile.id)
        .maybeSingle();
      if (refreshed) profile = userFromRow(refreshed as Row);
      notifyCreditsChanged();
    }
  } catch {
    // Falha na ativação não bloqueia o login.
  }

  const interval = profile.billingInterval ?? 'monthly';
  if (
    profile.subscriptionStatus === 'active' &&
    profile.planId !== 'free_trial' &&
    interval !== 'monthly' &&
    profile.nextMonthlyCreditGrantAt &&
    new Date(profile.nextMonthlyCreditGrantAt).getTime() <= Date.now()
  ) {
    try {
      const { error: rpcError } = await supabase.rpc('claim_monthly_credits');
      if (!rpcError) {
        const { data: refreshed, error: refetchError } = await supabase
          .from('users')
          .select('*')
          .eq('id', profile.id)
          .maybeSingle();
        if (!refetchError && refreshed) profile = userFromRow(refreshed as Row);
      }
    } catch {
      // Falha no resgate não bloqueia o login; os créditos caem no próximo acesso.
    }
  }
  return profile;
}

export async function updateMyPreferredModel(
  preferredModel: PreferredAiModelId
): Promise<void> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  // Trava também na hora de salvar: modelo fora do plano vira 'auto'
  // (o modelo efetivo do plano). A geração reforça isso no servidor.
  const { data: me } = await supabase
    .from('users')
    .select('plan_id')
    .eq('id', profileId)
    .maybeSingle();
  const planId = (me?.plan_id as PlanId) ?? 'free_trial';
  const allowed = getAllowedPreferredModels(planId);
  const normalized = normalizePreferredAiModel(preferredModel);
  const safe = allowed.includes(normalized) ? normalized : 'auto';
  const { error } = await supabase
    .from('users')
    .update({ preferred_model: safe })
    .eq('id', profileId);
  if (error) throw toError(error, 'Não foi possível salvar sua preferência de modelo.');
}

export interface VisualProfileResult {
  profile: VisualProfileData | null;
  preferredModel: PreferredAiModelId;
}

export async function getVisualProfile(): Promise<VisualProfileResult> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('visual_profiles')
    .select('*')
    .eq('user_id', profileId)
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível carregar seu Perfil Visual.');
  if (!data) {
    const me = await getMyProfile();
    return {
      profile: null,
      preferredModel: normalizePreferredAiModel(me?.preferredModel),
    };
  }
  const row = data as Row;
  const profile: VisualProfileData = {
    eyeColor: (row.eye_color as string | null) ?? undefined,
    hairColorStyle: (row.hair_color_style as string | null) ?? undefined,
    hairType: (row.hair_type as string | null) ?? undefined,
    beardMustache: (row.beard_mustache as string | null) ?? undefined,
    skinTone: (row.skin_tone as string | null) ?? undefined,
    facialFeatures: (row.facial_features as string | null) ?? undefined,
    heightBodyType: (row.height_body_type as string | null) ?? undefined,
    otherCharacteristics: (row.other_characteristics as string | null) ?? undefined,
    preferredModel: normalizePreferredAiModel(row.preferred_model),
  };
  return { profile, preferredModel: profile.preferredModel ?? 'auto' };
}

export async function saveVisualProfile(
  data: VisualProfileData
): Promise<VisualProfileResult> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const preferredModel = normalizePreferredAiModel(data.preferredModel);
  const clean = (v: unknown) =>
    typeof v === 'string' ? v.trim().slice(0, 120) : null;
  const { error } = await supabase.from('visual_profiles').upsert(
    {
      user_id: profileId,
      eye_color: clean(data.eyeColor),
      hair_color_style: clean(data.hairColorStyle),
      hair_type: clean(data.hairType),
      beard_mustache: clean(data.beardMustache),
      skin_tone: clean(data.skinTone),
      facial_features: clean(data.facialFeatures),
      height_body_type: clean(data.heightBodyType),
      other_characteristics: clean(data.otherCharacteristics),
      preferred_model: preferredModel,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );
  if (error) throw toError(error, 'Não foi possível salvar seu Perfil Visual.');
  await updateMyPreferredModel(preferredModel);
  return { profile: { ...data, preferredModel }, preferredModel };
}

// ------------------------ referências faciais ------------------------------

/** Extensão permitida a partir do mime type (o servidor aceitava os mesmos 3). */
function extensionForMime(mimeType: string): string {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}

export async function listFaces(): Promise<FaceItem[]> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('face_references')
    .select('*')
    .eq('user_id', profileId)
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar suas fotos de referência.');
  return Promise.all(
    ((data ?? []) as Row[]).map(async (row) =>
      faceFromRow(
        row,
        await getSignedMediaUrl(FACE_REFERENCES_BUCKET, String(row.filename ?? ''))
      )
    )
  );
}

/**
 * Prepara uma imagem para subir ao Storage sem pesar e sem perder qualidade
 * visível: reduz para no máximo 1024 px no lado maior e converte para WebP
 * (qualidade 0.85). Uma foto de celular (4032x3024, 3–6 MB) vira ~100–200 KB
 * — 90–95% menor — e continua idêntica na tela e como referência para a IA,
 * que não usa mais que ~1024 px de referência facial. Arquivos já pequenos
 * (JPEG/WebP até 1024 px e até 400 KB) sobem como estão, sem re-encodar.
 * Se qualquer passo falhar, devolve o arquivo original: nunca bloqueia o
 * envio. Exportada para reutilizar no mesmo tratamento das imagens geradas
 * na Fase 2 (lá, a Edge Function deve guardar a imagem como WebP q85 em vez
 * de PNG).
 */
const MAX_UPLOAD_IMAGE_SIDE_PX = 1024;
const UPLOAD_IMAGE_WEBP_QUALITY = 0.85;
const UPLOAD_IMAGE_SMALL_BYTES = 400 * 1024;

async function decodeImageFile(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      // cai para o <img> abaixo
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function prepareImageForUpload(
  file: File
): Promise<{ blob: Blob; mimeType: string }> {
  const fallback = { blob: file as Blob, mimeType: file.type || 'image/jpeg' };
  try {
    const source = await decodeImageFile(file);
    const width = source.width;
    const height = source.height;
    const longestSide = Math.max(width, height);
    const alreadySmall = longestSide <= MAX_UPLOAD_IMAGE_SIDE_PX;
    const alreadyEfficient =
      (file.type === 'image/jpeg' || file.type === 'image/webp') &&
      file.size <= UPLOAD_IMAGE_SMALL_BYTES;
    if (alreadySmall && alreadyEfficient) {
      if (source instanceof ImageBitmap) source.close();
      return fallback;
    }
    const scale = alreadySmall ? 1 : MAX_UPLOAD_IMAGE_SIDE_PX / longestSide;
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      if (source instanceof ImageBitmap) source.close();
      return fallback;
    }
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
    if (source instanceof ImageBitmap) source.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', UPLOAD_IMAGE_WEBP_QUALITY)
    );
    if (!blob) return fallback;
    return { blob, mimeType: 'image/webp' };
  } catch {
    return fallback;
  }
}

/**
 * Envia uma foto de referência facial para o bucket privado e cria a linha
 * na tabela. A verificação por IA do rosto (que o servidor fazia) NÃO existe
 * nesta fase — volta na Fase 2, via Edge Function; até lá a foto entra com
 * faceVerified=false e a geração continua bloqueada até lá.
 */
export async function uploadFace(file: File, consentAccepted: boolean): Promise<FaceItem> {
  if (!consentAccepted) {
    throw new Error(
      'O consentimento explícito é obrigatório antes do envio da foto facial (LGPD).'
    );
  }
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma foto válida (máximo 6 MB).');
  }
  // Reduz + converte para WebP antes de subir: a foto pesa 90–95% menos no
  // Storage e continua igual no visual e como referência para a IA.
  const prepared = await prepareImageForUpload(file);
  const mimeType = prepared.mimeType;
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const storagePath = `${profileId}/${crypto.randomUUID()}.${extensionForMime(mimeType)}`;
  const { error: uploadError } = await supabase.storage
    .from(FACE_REFERENCES_BUCKET)
    .upload(storagePath, prepared.blob, { contentType: mimeType, upsert: false });
  if (uploadError) throw toError(uploadError, 'Não foi possível enviar sua foto.');
  const { data, error } = await supabase
    .from('face_references')
    .insert({
      user_id: profileId,
      filename: storagePath,
      mime_type: mimeType,
      consent_accepted: true,
      consent_timestamp: new Date().toISOString(),
      face_verified: false,
      created_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) {
    // Evita arquivo órfão no bucket se a linha não foi criada.
    await supabase.storage.from(FACE_REFERENCES_BUCKET).remove([storagePath]);
    throw toError(error, 'Não foi possível salvar sua foto de referência.');
  }
  // Marco de convite: a 1ª foto de referência paga +5 para quem indicou e +5
  // para quem foi indicado. Nunca quebra o envio (a função devolve false).
  const milestonePaid = await checkInviteMilestone('first_photo');
  if (milestonePaid) notifyCreditsChanged();
  const url = await getSignedMediaUrl(FACE_REFERENCES_BUCKET, storagePath);
  return faceFromRow(data as Row, url);
}

export async function deleteFace(id: string): Promise<void> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('face_references')
    .select('filename')
    .eq('id', id)
    .eq('user_id', profileId)
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível excluir a foto.');
  if (!data) throw new Error('Referência facial não encontrada.');
  const filename = String((data as Row).filename ?? '');
  const { error: deleteError } = await supabase
    .from('face_references')
    .delete()
    .eq('id', id)
    .eq('user_id', profileId);
  if (deleteError) throw toError(deleteError, 'Não foi possível excluir a foto.');
  if (filename) {
    await supabase.storage.from(FACE_REFERENCES_BUCKET).remove([filename]);
  }
}

// --------------------------- gerações --------------------------------------

export async function listGenerations(): Promise<GenerationItem[]> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('generations')
    .select('*')
    .eq('user_id', profileId)
    // Ordem manual primeiro (NULL = nunca ordenada, fica no topo com as
    // fotos novas) e, dentro dela, as mais recentes primeiro.
    .order('sort_order', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar suas fotos.');
  return Promise.all(((data ?? []) as Row[]).map((row) => resolveGenerationUrls(row)));
}

/**
 * Salva a ordem manual da galeria (arrastar e soltar no /criar).
 * A policy generations_update_own já permite ao navegador atualizar as
 * próprias linhas; cada foto recebe sua posição (1..N).
 */
export async function saveGenerationOrder(ids: string[]): Promise<void> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const results = await Promise.all(
    ids.map((id, index) =>
      supabase
        .from('generations')
        .update({ sort_order: index + 1 })
        .eq('id', id)
        .eq('user_id', profileId)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    throw toError(failed.error, 'Não foi possível salvar a nova ordem das fotos.');
  }
}

export async function toggleFavorite(id: string): Promise<boolean> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('generations')
    .select('favorite')
    .eq('id', id)
    .eq('user_id', profileId)
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível atualizar a foto.');
  if (!data) throw new Error('Fotografia não encontrada.');
  const next = !Boolean((data as Row).favorite);
  const { error: updateError } = await supabase
    .from('generations')
    .update({ favorite: next })
    .eq('id', id)
    .eq('user_id', profileId);
  if (updateError) throw toError(updateError, 'Não foi possível atualizar a foto.');
  return next;
}

// ------------------------- galeria da comunidade ---------------------------

export interface CommunityGalleryItem {
  id: string;
  scenarioTitle: string;
  categoryName: string;
  /** Só o primeiro nome do autor (privacidade). */
  authorName: string;
  /** URL assinada do Storage. */
  imageUrl: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
}

/**
 * Fotos públicas da Galeria da Comunidade (só is_public + completed, 30
 * mais recentes). A leitura passa pela função get_community_gallery(), que
 * devolve só o primeiro nome do autor — a tabela users nunca é exposta.
 */
export async function listCommunityGallery(): Promise<CommunityGalleryItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_community_gallery');
  if (error) throw toError(error, 'Não foi possível carregar a galeria.');
  const resolved = await Promise.all(
    ((data ?? []) as Row[]).map(async (row) => {
      try {
        return {
          id: String(row.id),
          scenarioTitle: asString(row.scenario_title),
          categoryName: asString(row.category_name),
          authorName: asString(row.author_first_name, 'PromptFace'),
          imageUrl: await getSignedMediaUrl(
            GENERATED_IMAGES_BUCKET,
            String(row.filename ?? '')
          ),
          likesCount: asNumber(row.likes_count, 0),
          likedByMe: row.liked_by_me === true,
          createdAt: String(row.created_at ?? ''),
        } satisfies CommunityGalleryItem;
      } catch {
        // Arquivo sem acesso (ex.: removido): a foto some da galeria.
        return null;
      }
    })
  );
  return resolved.filter((item): item is CommunityGalleryItem => item !== null);
}

/**
 * Curte (ou descurte) uma foto pública. Retorna o novo estado. Exige login.
 */
export async function toggleCommunityLike(generationId: string): Promise<boolean> {
  let profileId: string;
  try {
    profileId = await getMyProfileId();
  } catch {
    throw new Error('Você precisa estar logado para curtir.');
  }
  const supabase = getSupabase();
  const { data: existing, error: lookupError } = await supabase
    .from('community_likes')
    .select('id')
    .eq('generation_id', generationId)
    .eq('user_id', profileId)
    .maybeSingle();
  if (lookupError) throw toError(lookupError, 'Não foi possível curtir a foto.');
  if (existing) {
    const { error } = await supabase
      .from('community_likes')
      .delete()
      .eq('id', String((existing as Row).id));
    if (error) throw toError(error, 'Não foi possível remover a curtida.');
    return false;
  }
  const { error } = await supabase
    .from('community_likes')
    .insert({ generation_id: generationId, user_id: profileId });
  if (error) throw toError(error, 'Não foi possível curtir a foto.');
  return true;
}

/**
 * Publica (ou tira) a própria geração da Galeria da Comunidade.
 * Retorna a geração atualizada, ou false se ela não for sua.
 */
export async function setGenerationPublic(
  generationId: string,
  isPublic: boolean
): Promise<GenerationItem | false> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('generations')
    .update({ is_public: isPublic })
    .eq('id', generationId)
    .eq('user_id', profileId)
    .select()
    .maybeSingle();
  if (error) throw toError(error, 'Não foi possível atualizar a foto.');
  if (!data) return false;
  return resolveGenerationUrls(data as Row);
}

// --------------------- feed social da comunidade ---------------------------
// Back-end da migração 32: bucket público community-posts + tabelas
// community_posts/likes/comments/saves + RPCs. Autor público é só o
// primeiro nome + selo do plano (a RPC nunca expõe e-mail).

function communityPostPublicUrl(imagePath: string): string {
  if (/^https?:\/\//i.test(imagePath)) return imagePath;
  const supabase = getSupabase();
  const { data } = supabase.storage
    .from(COMMUNITY_POSTS_BUCKET)
    .getPublicUrl(imagePath);
  return data.publicUrl;
}

function communityBadgeFromRow(value: unknown): CommunityPost['authorPlanBadge'] {
  return value === 'PRO' || value === 'PREMIUM' || value === 'Essencial'
    ? value
    : undefined;
}

function communityCommentFromRow(row: Row): CommunityComment {
  return {
    id: String(row.id),
    postId: String(row.post_id),
    authorId: row.author_id ? String(row.author_id) : null,
    authorName: asString(row.author_first_name, 'Membro'),
    authorPlanBadge: communityBadgeFromRow(row.author_plan_badge),
    text: asString(row.text),
    createdAt: String(row.created_at ?? ''),
    likesCount: asNumber(row.likes_count, 0),
    likedByMe: row.liked_by_me === true,
  };
}

function communityPostFromRow(row: Row): CommunityPost {
  const comments = Array.isArray(row.comments)
    ? (row.comments as Row[]).map(communityCommentFromRow)
    : [];
  const aiTool = asString(row.ai_tool);
  return {
    id: String(row.id),
    authorId: row.author_id ? String(row.author_id) : null,
    authorName: asString(row.author_first_name, 'Membro'),
    authorPlanBadge: communityBadgeFromRow(row.author_plan_badge),
    title: asString(row.title),
    caption: asString(row.caption),
    categoryId: asString(row.category_id, 'custom'),
    categoryName: asString(row.category_name, 'Comunidade'),
    aiTool: (
      ['Gemini', 'ChatGPT', 'Midjourney', 'Flux', 'Outra IA'].includes(aiTool)
        ? aiTool
        : undefined
    ) as CommunityAiTool | undefined,
    imageUrl: communityPostPublicUrl(asString(row.image_path)),
    likesCount: asNumber(row.likes_count, 0),
    likedByMe: row.liked_by_me === true,
    savedByMe: row.saved_by_me === true,
    sharesCount: asNumber(row.shares_count, 0),
    comments,
    createdAt: String(row.created_at ?? ''),
    source: 'server',
  };
}

/**
 * Sobe a foto de um post para o bucket público community-posts, na pasta
 * do próprio usuário ({auth.uid()}/... — exigência da policy). Mesmo
 * tratamento leve das capas: máx. 1024px, WebP q0.85. Devolve o
 * image_path gravado no post.
 */
export async function uploadCommunityPostPhoto(file: File): Promise<string> {
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma imagem válida (máximo 6 MB).');
  }
  const authUid = await getAuthUid();
  const prepared = await prepareImageForUpload(file);
  const supabase = getSupabase();
  const storagePath = `${authUid}/${crypto.randomUUID()}.${extensionForMime(prepared.mimeType)}`;
  const { error: uploadError } = await supabase.storage
    .from(COMMUNITY_POSTS_BUCKET)
    .upload(storagePath, prepared.blob, {
      contentType: prepared.mimeType,
      upsert: false,
    });
  if (uploadError) throw toError(uploadError, 'Não foi possível enviar a foto.');
  return storagePath;
}

/** Feed real da comunidade (RPC get_community_feed_posts, migração 32). */
export async function listCommunityFeedPosts(
  limit = 30,
  offset = 0
): Promise<CommunityPost[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_community_feed_posts', {
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw toError(error, 'Não foi possível carregar o feed da comunidade.');
  const rows = Array.isArray(data) ? (data as Row[]) : [];
  return rows.map(communityPostFromRow);
}

export interface CreateCommunityPostInput {
  title: string;
  caption: string;
  categoryId: string;
  categoryName: string;
  aiTool?: CommunityAiTool;
  /** Caminho no bucket community-posts (de uploadCommunityPostPhoto). */
  imagePath: string;
}

/** Publica um post no feed. Devolve o post criado já no formato do front. */
export async function createCommunityPost(
  input: CreateCommunityPostInput
): Promise<CommunityPost> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('community_posts')
    .insert({
      author_id: profileId,
      title: input.title.trim(),
      caption: input.caption.trim(),
      category_id: input.categoryId,
      category_name: input.categoryName,
      ai_tool: input.aiTool ?? null,
      image_path: input.imagePath,
    })
    .select('id')
    .single();
  if (error) throw toError(error, 'Não foi possível publicar no feed.');
  // Relê pela RPC para vir com autor/selo/contagens no formato do feed.
  const feed = await listCommunityFeedPosts(1, 0).catch(() => [] as CommunityPost[]);
  const created = feed.find((post) => post.id === String((data as Row).id));
  if (created) return created;
  return {
    id: String((data as Row).id),
    authorId: profileId,
    authorName: 'Você',
    title: input.title.trim(),
    caption: input.caption.trim(),
    categoryId: input.categoryId,
    categoryName: input.categoryName,
    aiTool: input.aiTool,
    imageUrl: communityPostPublicUrl(input.imagePath),
    likesCount: 0,
    likedByMe: false,
    savedByMe: false,
    sharesCount: 0,
    comments: [],
    createdAt: new Date().toISOString(),
    source: 'server',
  };
}

/**
 * Exclui um post próprio (ou qualquer um, se admin — RLS decide) e apaga
 * a foto do bucket em melhor esforço.
 */
export async function deleteCommunityPost(postId: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data: existing } = await supabase
    .from('community_posts')
    .select('image_path')
    .eq('id', postId)
    .maybeSingle();
  const { data, error } = await supabase
    .from('community_posts')
    .delete()
    .eq('id', postId)
    .select('id');
  if (error) throw toError(error, 'Não foi possível excluir a publicação.');
  const deleted = Array.isArray(data) && data.length > 0;
  const imagePath = existing ? asString((existing as Row).image_path) : '';
  if (deleted && imagePath && !/^https?:\/\//i.test(imagePath)) {
    try {
      await supabase.storage.from(COMMUNITY_POSTS_BUCKET).remove([imagePath]);
    } catch {
      // melhor esforço: a foto órfã não quebra o feed
    }
  }
  return deleted;
}

/** Curte/descurte um post do feed. Retorna o novo estado. Exige login. */
export async function toggleCommunityPostLike(postId: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('toggle_community_post_like', {
    p_post_id: postId,
  });
  if (error) throw toError(error, 'Não foi possível curtir a publicação.');
  return data === true;
}

/** Salva/remove dos salvos um post do feed. Retorna o novo estado. */
export async function toggleCommunityPostSave(postId: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('toggle_community_post_save', {
    p_post_id: postId,
  });
  if (error) throw toError(error, 'Não foi possível salvar a publicação.');
  return data === true;
}

/** Comenta num post do feed (máx. 350 caracteres). Devolve o comentário. */
export async function addCommunityComment(
  postId: string,
  text: string
): Promise<CommunityComment> {
  const cleanText = text.trim().slice(0, 350);
  if (!cleanText) throw new Error('Escreva um comentário antes de enviar.');
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('community_comments')
    .insert({ post_id: postId, author_id: profileId, text: cleanText })
    .select('id, post_id, author_id, text, created_at')
    .single();
  if (error) throw toError(error, 'Não foi possível publicar o comentário.');
  const row = data as Row;
  return {
    id: String(row.id),
    postId: String(row.post_id),
    authorId: profileId,
    authorName: 'Você',
    text: asString(row.text),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    likesCount: 0,
    likedByMe: false,
  };
}

/** Exclui um comentário próprio (ou qualquer um, se admin). */
export async function deleteCommunityComment(commentId: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('community_comments')
    .delete()
    .eq('id', commentId)
    .select('id');
  if (error) throw toError(error, 'Não foi possível excluir o comentário.');
  return Array.isArray(data) && data.length > 0;
}

/** Curte/descurte um comentário do feed. Retorna o novo estado. */
export async function toggleCommunityCommentLike(
  commentId: string
): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('toggle_community_comment_like', {
    p_comment_id: commentId,
  });
  if (error) throw toError(error, 'Não foi possível curtir o comentário.');
  return data === true;
}

/** Conta um compartilhamento do post. Devolve o novo total. */
export async function incrementCommunityPostShare(
  postId: string
): Promise<number> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('increment_community_post_share', {
    p_post_id: postId,
  });
  if (error) throw toError(error, 'Não foi possível registrar o compartilhamento.');
  return asNumber(data, 0);
}

export async function moveGenerationToFolder(
  id: string,
  folderId: string | null
): Promise<string | null> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  if (folderId) {
    const { data: folder, error: folderError } = await supabase
      .from('folders')
      .select('id')
      .eq('id', folderId)
      .eq('user_id', profileId)
      .maybeSingle();
    if (folderError) throw toError(folderError, 'Não foi possível mover a foto.');
    if (!folder) throw new Error('Pasta não encontrada.');
  }
  const { error } = await supabase
    .from('generations')
    .update({ folder_id: folderId })
    .eq('id', id)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível mover a foto.');
  return folderId;
}

export async function batchMoveToFolder(
  generationIds: string[],
  folderId: string | null
): Promise<string[]> {
  if (generationIds.length === 0) {
    throw new Error('Selecione pelo menos uma fotografia.');
  }
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  if (folderId) {
    const { data: folder, error: folderError } = await supabase
      .from('folders')
      .select('id')
      .eq('id', folderId)
      .eq('user_id', profileId)
      .maybeSingle();
    if (folderError) throw toError(folderError, 'Não foi possível mover as fotos.');
    if (!folder) throw new Error('Pasta de destino não encontrada.');
  }
  const { error } = await supabase
    .from('generations')
    .update({ folder_id: folderId })
    .in('id', generationIds)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível mover as fotos.');
  return generationIds;
}

export async function setGenerationTags(id: string, tags: string[]): Promise<string[]> {
  const normalized = normalizeTagList(tags);
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { error } = await supabase
    .from('generations')
    .update({ tags: normalized })
    .eq('id', id)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível salvar as tags.');
  return normalized;
}

export async function batchSetTags(
  generationIds: string[],
  tag: string,
  action: 'add' | 'remove'
): Promise<Array<{ id: string; tags: string[] }>> {
  if (generationIds.length === 0) {
    throw new Error('Selecione pelo menos uma fotografia.');
  }
  const normalizedTag = normalizeTagName(tag);
  if (!normalizedTag) {
    throw new Error('Informe uma tag válida (2 a 24 caracteres).');
  }
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('generations')
    .select('id, tags')
    .in('id', generationIds)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível atualizar as tags.');
  const tagKey = normalizedTag.toLowerCase();
  const updated: Array<{ id: string; tags: string[] }> = [];
  for (const row of (data ?? []) as Row[]) {
    const current = normalizeTagList(row.tags);
    let next = current;
    if (action === 'remove') {
      next = current.filter((t) => t.toLowerCase() !== tagKey);
    } else if (!current.some((t) => t.toLowerCase() === tagKey)) {
      if (current.length < MAX_TAGS_PER_PHOTO) next = [...current, normalizedTag];
    }
    if (next !== current) {
      const { error: updateError } = await supabase
        .from('generations')
        .update({ tags: next })
        .eq('id', String(row.id))
        .eq('user_id', profileId);
      if (updateError) throw toError(updateError, 'Não foi possível atualizar as tags.');
    }
    updated.push({ id: String(row.id), tags: next });
  }
  return updated;
}

async function removeGenerationFiles(rows: Row[]): Promise<void> {
  const supabase = getSupabase();
  const paths = rows.flatMap((row) => {
    const out: string[] = [];
    if (typeof row.filename === 'string' && row.filename) out.push(row.filename);
    const versions = Array.isArray(row.versions) ? (row.versions as Row[]) : [];
    for (const v of versions) {
      if (typeof v.filename === 'string' && v.filename) out.push(v.filename);
    }
    return out;
  });
  if (paths.length > 0) {
    await supabase.storage.from(GENERATED_IMAGES_BUCKET).remove(paths);
  }
}

export async function batchDeleteGenerations(generationIds: string[]): Promise<string[]> {
  if (generationIds.length === 0) {
    throw new Error('Selecione pelo menos uma fotografia para excluir.');
  }
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('generations')
    .select('id, filename, versions')
    .in('id', generationIds)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível excluir as fotos.');
  const rows = (data ?? []) as Row[];
  await removeGenerationFiles(rows);
  const { error: deleteError } = await supabase
    .from('generations')
    .delete()
    .in('id', generationIds)
    .eq('user_id', profileId);
  if (deleteError) throw toError(deleteError, 'Não foi possível excluir as fotos.');
  return rows.map((row) => String(row.id));
}

export async function deleteGeneration(id: string): Promise<void> {
  await batchDeleteGenerations([id]);
}

// --------------------------- pastas ----------------------------------------

export async function listFolders(): Promise<FolderItem[]> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('folders')
    .select('id, name, created_at, cover_filename, sort_order')
    .eq('user_id', profileId)
    .order('sort_order', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true });
  if (error) throw toError(error, 'Não foi possível carregar suas pastas.');
  return Promise.all(
    ((data ?? []) as Row[]).map(async (row) => {
      const coverFilename = row.cover_filename
        ? String(row.cover_filename)
        : null;
      let coverUrl: string | null = null;
      if (coverFilename) {
        try {
          coverUrl = await getSignedMediaUrl(
            GENERATED_IMAGES_BUCKET,
            coverFilename
          );
        } catch {
          coverUrl = null;
        }
      }
      return {
        id: String(row.id),
        name: String(row.name ?? ''),
        createdAt: String(row.created_at ?? ''),
        coverUrl,
        sortOrder:
          row.sort_order === null || row.sort_order === undefined
            ? null
            : Number(row.sort_order),
      };
    })
  );
}

export async function createFolder(rawName: unknown): Promise<FolderItem> {
  const existing = await listFolders();
  const validation = validateNewFolderName(existing, rawName);
  if (!validation.ok) throw new Error(validation.error);
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('folders')
    .insert({
      user_id: profileId,
      name: validation.name,
      created_at: new Date().toISOString(),
    })
    .select('id, name, created_at, cover_filename, sort_order')
    .single();
  if (error) throw toError(error, 'Não foi possível criar a pasta.');
  const row = data as Row;
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    createdAt: String(row.created_at ?? ''),
    coverUrl: null,
    sortOrder: null,
  };
}

export async function renameFolder(id: string, rawName: unknown): Promise<FolderItem> {
  const existing = await listFolders();
  const validation = validateRenameFolder(existing, id, rawName);
  if (!validation.ok) throw new Error(validation.error);
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('folders')
    .update({ name: validation.name })
    .eq('id', id)
    .eq('user_id', profileId)
    .select('id, name, created_at, cover_filename, sort_order')
    .single();
  if (error) throw toError(error, 'Não foi possível renomear a pasta.');
  const row = data as Row;
  const coverFilename =
    row.cover_filename != null ? String(row.cover_filename) : null;
  let coverUrl: string | null = null;
  if (coverFilename) {
    try {
      coverUrl = await getSignedMediaUrl(
        GENERATED_IMAGES_BUCKET,
        coverFilename
      );
    } catch {
      coverUrl = null;
    }
  }
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    createdAt: String(row.created_at ?? ''),
    coverUrl,
    sortOrder:
      row.sort_order === null || row.sort_order === undefined
        ? null
        : Number(row.sort_order),
  };
}

export async function deleteFolder(id: string): Promise<string> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data: current } = await supabase
    .from('folders')
    .select('cover_filename')
    .eq('id', id)
    .eq('user_id', profileId)
    .single();
  const { error } = await supabase
    .from('folders')
    .delete()
    .eq('id', id)
    .eq('user_id', profileId);
  if (error) throw toError(error, 'Não foi possível excluir a pasta.');
  const coverPath =
    current?.cover_filename != null ? String(current.cover_filename) : null;
  if (coverPath) {
    try {
      await supabase.storage
        .from(GENERATED_IMAGES_BUCKET)
        .remove([coverPath]);
    } catch {
      // Melhor esforço: a pasta já foi excluída; a capa órfã não bloqueia nada.
    }
  }
  return id;
}

export async function saveFolderOrder(ids: string[]): Promise<void> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const results = await Promise.all(
    ids.map((id, index) =>
      supabase
        .from('folders')
        .update({ sort_order: index + 1 })
        .eq('id', id)
        .eq('user_id', profileId)
    )
  );
  const failed = results.find((r) => r.error);
  if (failed?.error) {
    throw toError(failed.error, 'Não foi possível salvar a nova ordem das pastas.');
  }
}

/**
 * Define a foto de capa de uma pasta. A imagem passa pelo mesmo tratamento
 * das fotos de referência (máx. 1024 px, WebP q0.85) para não pesar no
 * Storage — e no site ela aparece no card da pasta (~200 px), então a
 * qualidade percebida se mantém.
 */
export async function setFolderCover(
  folderId: string,
  file: File
): Promise<FolderItem> {
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma foto válida (máximo 6 MB).');
  }
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data: current, error: currentError } = await supabase
    .from('folders')
    .select('id, name, created_at, cover_filename, sort_order')
    .eq('id', folderId)
    .eq('user_id', profileId)
    .single();
  if (currentError || !current) {
    throw toError(currentError, 'Pasta não encontrada.');
  }
  const prepared = await prepareImageForUpload(file);
  const storagePath = `${profileId}/folder-covers/${folderId}-${crypto
    .randomUUID()
    .slice(0, 8)}.${extensionForMime(prepared.mimeType)}`;
  const { error: uploadError } = await supabase.storage
    .from(GENERATED_IMAGES_BUCKET)
    .upload(storagePath, prepared.blob, {
      contentType: prepared.mimeType,
      upsert: false,
    });
  if (uploadError) {
    throw toError(uploadError, 'Não foi possível enviar a foto de capa.');
  }
  const { data, error } = await supabase
    .from('folders')
    .update({ cover_filename: storagePath })
    .eq('id', folderId)
    .eq('user_id', profileId)
    .select('id, name, created_at, cover_filename, sort_order')
    .single();
  if (error) {
    await supabase.storage
      .from(GENERATED_IMAGES_BUCKET)
      .remove([storagePath]);
    throw toError(error, 'Não foi possível salvar a foto de capa.');
  }
  const oldPath =
    current.cover_filename != null ? String(current.cover_filename) : null;
  if (oldPath && oldPath !== storagePath) {
    try {
      await supabase.storage
        .from(GENERATED_IMAGES_BUCKET)
        .remove([oldPath]);
    } catch {
      // Melhor esforço: a capa nova já está salva.
    }
  }
  const row = data as Row;
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    createdAt: String(row.created_at ?? ''),
    coverUrl: await getSignedMediaUrl(GENERATED_IMAGES_BUCKET, storagePath),
    sortOrder:
      row.sort_order === null || row.sort_order === undefined
        ? null
        : Number(row.sort_order),
  };
}

export async function removeFolderCover(folderId: string): Promise<FolderItem> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data: current } = await supabase
    .from('folders')
    .select('cover_filename')
    .eq('id', folderId)
    .eq('user_id', profileId)
    .single();
  const { data, error } = await supabase
    .from('folders')
    .update({ cover_filename: null })
    .eq('id', folderId)
    .eq('user_id', profileId)
    .select('id, name, created_at, cover_filename, sort_order')
    .single();
  if (error) throw toError(error, 'Não foi possível remover a foto de capa.');
  const oldPath =
    current?.cover_filename != null ? String(current.cover_filename) : null;
  if (oldPath) {
    try {
      await supabase.storage
        .from(GENERATED_IMAGES_BUCKET)
        .remove([oldPath]);
    } catch {
      // Melhor esforço: a capa já saiu da pasta.
    }
  }
  const row = data as Row;
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    createdAt: String(row.created_at ?? ''),
    coverUrl: null,
    sortOrder:
      row.sort_order === null || row.sort_order === undefined
        ? null
        : Number(row.sort_order),
  };
}

// --------------------- créditos e assinatura -------------------------------

export async function getCredits(): Promise<{ credits: number; ledger: CreditEntryItem[] }> {
  const me = await getMyProfile();
  if (!me) throw new Error('Faça login para acessar esta área.');
  const profileId = me.id;
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('credit_ledger')
    .select('*')
    .eq('user_id', profileId)
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar seu extrato.');
  return { credits: me.credits, ledger: ((data ?? []) as Row[]).map(ledgerFromRow) };
}

export interface SubscriptionInfo {
  planId: PlanId;
  billingInterval: BillingInterval;
  subscriptionStatus: AuthUser['subscriptionStatus'];
  currentPeriodEnd?: string;
  nextMonthlyCreditGrantAt?: string;
  plan: PlanDefinition | null;
  payments: PaymentItem[];
}

export async function getSubscription(): Promise<SubscriptionInfo> {
  const me = await getMyProfile();
  if (!me) throw new Error('Faça login para acessar esta área.');
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('user_id', me.id)
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar sua assinatura.');
  const plan = INITIAL_PLANS.find((p) => p.id === me.planId) ?? null;
  return {
    planId: me.planId,
    billingInterval: me.billingInterval ?? 'monthly',
    subscriptionStatus: me.subscriptionStatus,
    currentPeriodEnd: me.currentPeriodEnd,
    nextMonthlyCreditGrantAt: me.nextMonthlyCreditGrantAt,
    plan,
    payments: ((data ?? []) as Row[]).map(paymentFromRow),
  };
}

// --------------------------- lista de espera -------------------------------

export async function joinWaitlist(
  email: string,
  feature: 'generation' | 'payments' | 'general'
): Promise<{ ok: true }> {
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw new Error('Informe um e-mail válido.');
  }
  const supabase = getSupabase();
  const { error } = await supabase.from('waitlist').upsert(
    {
      email: normalized,
      feature,
      created_at: new Date().toISOString(),
    },
    { onConflict: 'email,feature', ignoreDuplicates: true }
  );
  if (error) throw toError(error, 'Não foi possível entrar na lista de espera.');
  return { ok: true };
}

function priorityWaitlistFromRow(row: Row): PriorityWaitlistResult {
  return {
    email: asString(row.email),
    referralCode: asString(row.referral_code),
    referralsCount: asNumber(row.referrals_count),
    queuePosition: row.queue_position == null ? null : asNumber(row.queue_position),
    status: asString(row.status, 'waiting'),
    goal: asString(row.goal) || null,
    whatsapp: asString(row.whatsapp) || null,
    notifyWhatsapp: row.notify_whatsapp === true,
    accessToken: asString(row.access_token) || null,
  };
}

/**
 * Ler o painel pessoal da fila pelo token (migração 18): a RPC
 * get_waitlist_panel valida o hash do token e devolve os dados da
 * linha. Token inválido devolve null (o painel mostra "link inválido").
 */
export async function getWaitlistPanel(token: string): Promise<WaitlistPanelData | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_waitlist_panel', {
    p_token: token,
  });
  if (error) throw toError(error, 'Não foi possível abrir seu painel.');
  if (!data) return null;
  const row = data as Row;
  return {
    email: asString(row.email),
    feature: asString(row.feature, 'generation'),
    referralCode: asString(row.referral_code),
    referralsCount: asNumber(row.referrals_count),
    queuePosition: row.queue_position == null ? null : asNumber(row.queue_position),
    queueTotal: row.queue_total == null ? null : asNumber(row.queue_total),
    status: asString(row.status, 'waiting'),
    goal: asString(row.goal) || null,
    whatsapp: asString(row.whatsapp) || null,
    notifyWhatsapp: row.notify_whatsapp === true,
    priorityScore: asNumber(row.priority_score),
    invitedAt: asString(row.invited_at) || null,
    inviteExpiresAt: asString(row.invite_expires_at) || null,
    createdAt: asString(row.created_at),
  };
}

/**
 * Entrar na Lista de Espera prioritária (migração 14): chama a RPC
 * join_priority_waitlist, que normaliza o e-mail, gera o referral_code,
 * credita a indicação (só na 1ª inscrição) e devolve a posição na fila.
 * `source` vira feature ('generation' | 'payments' | 'general').
 */
export async function joinPriorityWaitlist(
  email: string,
  source: string,
  referredByCode?: string | null,
  utm?: { source?: string | null; medium?: string | null; campaign?: string | null }
): Promise<PriorityWaitlistResult> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('join_priority_waitlist', {
    p_email: email,
    p_source: source,
    p_referred_by_code: referredByCode ?? null,
    p_utm_source: utm?.source ?? null,
    p_utm_medium: utm?.medium ?? null,
    p_utm_campaign: utm?.campaign ?? null,
  });
  if (error) throw toError(error, 'Não foi possível entrar na lista de espera.');
  return priorityWaitlistFromRow(data as Row);
}

export interface SignupAllowedResult {
  allowed: boolean;
  gated: boolean;
  status: string | null;
  queueStatus: string | null;
  reason: string | null;
}

/**
 * Pré-checagem pública de cadastro (migração 16): diz se este e-mail pode
 * criar conta enquanto a trava da fila estiver ligada. Não cria nada.
 */
export async function checkSignupAllowed(email: string): Promise<SignupAllowedResult> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('check_signup_allowed', {
    p_email: email,
  });
  if (error) throw toError(error, 'Não foi possível verificar o cadastro.');
  const row = (data ?? {}) as Row;
  return {
    allowed: row.allowed === true,
    gated: row.gated === true,
    status: asString(row.status) || null,
    queueStatus: asString(row.queue_status) || null,
    reason: asString(row.reason) || null,
  };
}

/**
 * Salvar objetivo + WhatsApp da fila (migração 14): valida o par
 * (email, referral_code) no servidor e dá +5 de prioridade na 1ª vez
 * que preencher objetivo OU WhatsApp. A migração 19 aceita também o
 * opt-in de aviso por WhatsApp (prefs.notifyWhatsapp): null = não muda.
 */
export async function updateWaitlistPreferences(
  email: string,
  referralCode: string,
  prefs: { goal?: string | null; whatsapp?: string | null; notifyWhatsapp?: boolean | null }
): Promise<PriorityWaitlistResult> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('update_waitlist_preferences', {
    p_email: email,
    p_referral_code: referralCode,
    p_goal: prefs.goal ?? null,
    p_whatsapp: prefs.whatsapp ?? null,
    p_notify_whatsapp: prefs.notifyWhatsapp ?? null,
  });
  if (error) throw toError(error, 'Não foi possível salvar suas preferências.');
  return priorityWaitlistFromRow(data as Row);
}

function releasedWaitlistInviteFromRow(row: Row): ReleasedWaitlistInvite {
  return {
    email: asString(row.email),
    feature: asString(row.feature, 'general'),
    referralCode: asString(row.referral_code),
    referralsCount: asNumber(row.referrals_count),
    goal: asString(row.goal) || null,
    whatsapp: asString(row.whatsapp) || null,
    notifyWhatsapp: row.notify_whatsapp === true,
    priorityScore: asNumber(row.priority_score),
    invitedAt: asString(row.invited_at) || null,
    inviteExpiresAt: asString(row.invite_expires_at) || null,
    accessToken: asString(row.access_token) || null,
  };
}

/**
 * Liberar o próximo lote da fila (só admin, migração 14): os próximos
 * `limit` registros 'waiting' por prioridade viram 'invited' (48h).
 * Migração 19: cada liberação ROTACIONA o token do painel e devolve o
 * token novo em `accessToken` — é ele que vai no e-mail de "vaga abriu";
 * o link antigo deixa de valer.
 */
export async function adminReleaseWaitlistBatch(
  limit: number,
  goalFilter?: string | null,
  featureFilter?: string | null
): Promise<ReleasedWaitlistInvite[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_release_waitlist_batch', {
    p_limit: limit,
    p_goal_filter: goalFilter ?? null,
    p_feature_filter: featureFilter ?? null,
  });
  if (error) throw toError(error, 'Não foi possível liberar o lote.');
  return ((data ?? []) as Row[]).map(releasedWaitlistInviteFromRow);
}

function adminWaitlistRowFromRow(row: Row): AdminWaitlistRow {
  return {
    email: asString(row.email),
    feature: asString(row.feature, 'general'),
    status: asString(row.status, 'waiting'),
    priorityScore: asNumber(row.priority_score),
    referralsCount: asNumber(row.referrals_count),
    queuePosition: row.queue_position == null ? null : asNumber(row.queue_position),
    referralCode: asString(row.referral_code),
    referredByCode: asString(row.referred_by_code) || null,
    utmSource: asString(row.utm_source) || null,
    utmMedium: asString(row.utm_medium) || null,
    utmCampaign: asString(row.utm_campaign) || null,
    goal: asString(row.goal) || null,
    whatsapp: asString(row.whatsapp) || null,
    notifyWhatsapp: row.notify_whatsapp === true,
    joinedEmailSentAt: asString(row.joined_email_sent_at) || null,
    invitedEmailSentAt: asString(row.invited_email_sent_at) || null,
    createdAt: asString(row.created_at),
    invitedAt: asString(row.invited_at) || null,
    inviteExpiresAt: asString(row.invite_expires_at) || null,
  };
}

/**
 * Listar TODAS as pessoas da fila (só admin, migração 21): paginação de
 * 25 por vez, com filtros por status, fila, origem e busca por e-mail.
 * Quando a migração 21 ainda não foi aplicada, a RPC não existe e o
 * erro é lançado — a tabela do admin mostra o erro em vez de zeros.
 */
export async function adminListWaitlist(
  filters: AdminWaitlistListFilters = {}
): Promise<{ rows: AdminWaitlistRow[]; total: number }> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_list_waitlist', {
    p_status: filters.status ?? null,
    p_feature: filters.feature ?? null,
    p_source: filters.source ?? null,
    p_search: filters.search ?? null,
    p_limit: filters.limit ?? 25,
    p_offset: filters.offset ?? 0,
  });
  if (error) throw toError(error, 'Não foi possível listar a fila.');
  const rows = ((data ?? []) as Row[]).map(adminWaitlistRowFromRow);
  // total_count vem em cada linha; sem linhas, o total é 0 (ou a página
  // passou do fim — o admin volta para a 1ª página nesse caso).
  const total = rows.length > 0 ? asNumber((data as Row[])[0].total_count) : 0;
  return { rows, total };
}

/**
 * Liberar UMA pessoa da fila (só admin, migração 21): mesma lógica do
 * lote (status invited, 48h, token do painel rotacionado) e devolve o
 * token novo em `accessToken` para o e-mail de "vaga abriu".
 */
export async function adminReleaseWaitlistOne(
  email: string,
  feature: string
): Promise<ReleasedWaitlistInvite> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_release_waitlist_one', {
    p_email: email,
    p_feature: feature,
  });
  if (error) throw toError(error, 'Não foi possível liberar este convidado.');
  const row = (Array.isArray(data) ? data[0] : data) as Row | undefined;
  if (!row) throw new Error('Cadastro não encontrado na lista de espera.');
  return releasedWaitlistInviteFromRow(row);
}

/**
 * Prorrogar o prazo do convite (só admin, migração 21): o prazo passa a
 * ser agora + `hours` (padrão 48h). Só vale para quem está convidado.
 * Devolve o novo prazo em ISO.
 */
export async function adminExtendWaitlistInvite(
  email: string,
  feature: string,
  hours = 48
): Promise<string | null> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_extend_waitlist_invite', {
    p_email: email,
    p_feature: feature,
    p_hours: hours,
  });
  if (error) throw toError(error, 'Não foi possível prorrogar o convite.');
  return asString(data as string) || null;
}

/**
 * Remover uma pessoa da fila (só admin, migração 21). Se ela entrou por
 * indicação, quem indicou perde 1 indicação e os 10 pontos. Devolve
 * false quando o cadastro já não existia.
 */
export async function adminRemoveWaitlist(email: string, feature: string): Promise<boolean> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_remove_waitlist', {
    p_email: email,
    p_feature: feature,
  });
  if (error) throw toError(error, 'Não foi possível remover da fila.');
  return data === true;
}

export interface WaitlistEmailResendPrep {
  email: string;
  feature: string;
  /** Token NOVO do painel, rotacionado na preparação (migração 21). */
  accessToken: string;
  queuePosition: number | null;
  referralCode: string;
  referralsCount: number;
  inviteExpiresAt: string | null;
}

/**
 * Preparar o reenvio de um dos 2 e-mails da fila (só admin, migração
 * 21): limpa o carimbo do tipo pedido e rotaciona o token do painel,
 * devolvendo o token novo — o frontend então chama sendWaitlistEmail,
 * que envia e carimba de novo. E-mail de liberação só para convidados.
 */
export async function adminPrepareWaitlistEmailResend(
  email: string,
  feature: string,
  kind: WaitlistEmailKind
): Promise<WaitlistEmailResendPrep> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_prepare_waitlist_email_resend', {
    p_email: email,
    p_feature: feature,
    p_kind: kind,
  });
  if (error) throw toError(error, 'Não foi possível preparar o reenvio do e-mail.');
  const row = (Array.isArray(data) ? data[0] : data) as Row | undefined;
  if (!row) throw new Error('Cadastro não encontrado na lista de espera.');
  return {
    email: asString(row.email),
    feature: asString(row.feature, 'general'),
    accessToken: asString(row.access_token),
    queuePosition: row.queue_position == null ? null : asNumber(row.queue_position),
    referralCode: asString(row.referral_code),
    referralsCount: asNumber(row.referrals_count),
    inviteExpiresAt: asString(row.invite_expires_at) || null,
  };
}

export type WaitlistEmailKind = 'joined' | 'invited';

export interface SendWaitlistEmailInput {
  kind: WaitlistEmailKind;
  email: string;
  feature: string;
  token: string;
  queuePosition?: number | null;
  referralCode?: string;
  referralsCount?: number;
  inviteExpiresAt?: string | null;
}

/**
 * Disparar um dos 2 e-mails da fila via Edge Function
 * send-waitlist-email (Resend). NUNCA lança exceção: se o envio falhar,
 * devolve { sent: false } — a entrada na fila e a liberação já estão
 * garantidas no banco e não podem ser desfeitas por falha de e-mail.
 * A função no servidor é idempotente (não reenvia o mesmo tipo para a
 * mesma linha) e valida o token antes de enviar.
 */
export async function sendWaitlistEmail(
  input: SendWaitlistEmailInput
): Promise<{ sent: boolean; alreadySent?: boolean }> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.functions.invoke('send-waitlist-email', {
      body: {
        kind: input.kind,
        email: input.email,
        feature: input.feature,
        token: input.token,
        queuePosition: input.queuePosition ?? null,
        referralCode: input.referralCode ?? '',
        referralsCount: input.referralsCount ?? 0,
        inviteExpiresAt: input.inviteExpiresAt ?? null,
      },
    });
    if (error) return { sent: false };
    const result = (data ?? {}) as { sent?: boolean; alreadySent?: boolean };
    return { sent: result.sent === true, alreadySent: result.alreadySent === true };
  } catch (err) {
    console.error('sendWaitlistEmail falhou (fila garantida, e-mail pendente):', err);
    return { sent: false };
  }
}

// --------------------- config pública (manutenção) -------------------------

export interface PublicSettings {
  maintenance: MaintenanceConfig;
  falQuota: FalQuotaSummary;
  /** Leadpage na raiz (/) para visitantes deslogados; ligada por padrão. */
  waitlistLeadpageEnabled: boolean;
  /** Cadastro só para convidados da fila; ligada por padrão no pré-lançamento. */
  signupWaitlistOnly: boolean;
  /** Link de convite do grupo de WhatsApp da fila; null quando não configurado. */
  whatsappGroupUrl: string | null;
}

/** Manutenção e cota Fal lidas da tabela settings (leitura pública liberada). */
export async function fetchPublicSettings(): Promise<PublicSettings> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('settings')
    .select('key, value')
    .in('key', ['maintenance', 'fal_quota', 'waitlist_leadpage', 'signup_waitlist_only', 'whatsapp_group']);
  if (error) {
    return {
      maintenance: DEFAULT_MAINTENANCE_CONFIG,
      falQuota: getFalQuotaSummary(
        { falImagesUsed: 0, falFreeLimit: DEFAULT_FAL_FREE_LIMIT },
        { active: false, inFlight: 0 }
      ),
      waitlistLeadpageEnabled: true,
      signupWaitlistOnly: false,
      whatsappGroupUrl: null,
    };
  }
  const byKey = new Map(
    ((data ?? []) as Row[]).map((row) => [String(row.key), row.value as never])
  );
  const leadpageRaw = byKey.get('waitlist_leadpage') as
    | { enabled?: unknown }
    | undefined;
  const signupGateRaw = byKey.get('signup_waitlist_only') as
    | { enabled?: unknown }
    | undefined;
  const groupRaw = byKey.get('whatsapp_group') as { url?: unknown } | undefined;
  const groupUrl = typeof groupRaw?.url === 'string' ? groupRaw.url.trim() : '';
  return {
    maintenance: normalizeMaintenanceConfig(
      (byKey.get('maintenance') as Partial<MaintenanceConfig> | undefined) ??
        DEFAULT_MAINTENANCE_CONFIG
    ),
    waitlistLeadpageEnabled: leadpageRaw?.enabled !== false,
    signupWaitlistOnly: signupGateRaw?.enabled === true,
    whatsappGroupUrl: isValidWhatsappGroupUrl(groupUrl) ? groupUrl : null,
    falQuota: getFalQuotaSummary(
      normalizeFalQuotaState(
        (byKey.get('fal_quota') as Partial<{ falImagesUsed: number; falFreeLimit: number }> | undefined) ?? {
          falImagesUsed: 0,
          falFreeLimit: DEFAULT_FAL_FREE_LIMIT,
        }
      ),
      { active: false, inFlight: 0 }
    ),
  };
}

// -------------------------------- admin ------------------------------------

function computeAdminMetrics(
  users: AuthUser[],
  generations: GenerationItem[],
  payments: PaymentItem[]
): AdminMetrics {
  const activeSubs = users.filter((u) => u.subscriptionStatus === 'active');
  const canceledSubs = users.filter((u) => u.subscriptionStatus === 'canceled');
  const mrr = activeSubs.reduce((sum, u) => {
    const plan = INITIAL_PLANS.find((p) => p.id === u.planId);
    if (!plan) return sum;
    const pricing = getPlanCyclePricing(plan, u.billingInterval ?? 'monthly');
    return sum + pricing.monthlyEquivalentBrl;
  }, 0);
  const todayStr = new Date().toISOString().slice(0, 10);
  const generationsToday = generations.filter((g) => g.createdAt.startsWith(todayStr)).length;
  const totalCostUsd = generations.reduce((sum, g) => sum + (g.estimatedCostUsd || 0), 0);
  const avgCostUsd = generations.length > 0 ? totalCostUsd / generations.length : 0;
  const totalRevenueBrl = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + p.amountBrl, 0);
  return {
    totalUsers: users.length,
    activeSubscriptions: activeSubs.length,
    canceledSubscriptions: canceledSubs.length,
    mrrBrl: mrr,
    totalRevenueBrl,
    totalGenerations: generations.length,
    generationsToday,
    avgCostUsd,
    estimatedMarginPct: mrr > 0 ? Math.max(0, ((mrr - totalCostUsd * 5.8) / mrr) * 100) : 0,
  };
}

/**
 * Catálogo (categorias + cenários) — fonte: tabelas public.categories e
 * public.scenarios no Supabase, com fallback para o código
 * (CATEGORIES / INITIAL_SCENARIOS) se a leitura falhar ou vier vazia.
 * O resultado fica em cache no módulo: as páginas leem o catálogo do código
 * no primeiro paint e trocam pelos dados do banco quando chegam, sem loading.
 * A escrita (criar/editar/excluir) é só do admin, via RLS (is_admin()).
 */
export interface LoadedCatalog {
  categories: CategoryItem[];
  scenarios: ScenarioItem[];
}

let catalogCache: LoadedCatalog | null = null;
let catalogPromise: Promise<LoadedCatalog | null> | null = null;

function categoryFromRow(row: Row): CategoryItem {
  return {
    id: asString(row.id),
    name: asString(row.name),
    slug: asString(row.slug),
    description: asString(row.description),
    image: asString(row.image),
  };
}

function scenarioFromRow(row: Row): ScenarioItem {
  return {
    id: asString(row.id),
    categoryId: asString(row.category_id),
    categoryName: asString(row.category_name),
    title: asString(row.title),
    description: asString(row.description),
    image: asString(row.image),
    defaultOutfit: asString(row.default_outfit),
    defaultEnvironment: asString(row.default_environment),
    defaultPose: asString(row.default_pose),
    defaultLighting: asString(row.default_lighting),
    defaultStyle: asString(row.default_style),
    titleEn: asString(row.title_en) || undefined,
    descriptionEn: asString(row.description_en) || undefined,
    defaultOutfitEn: asString(row.default_outfit_en) || undefined,
    defaultEnvironmentEn: asString(row.default_environment_en) || undefined,
    defaultPoseEn: asString(row.default_pose_en) || undefined,
    defaultLightingEn: asString(row.default_lighting_en) || undefined,
    defaultStyleEn: asString(row.default_style_en) || undefined,
    popular: row.popular === true,
    active: row.active !== false,
    // Contador de cópias e data de criação (migração 29): sem mapear aqui,
    // o card da biblioteca mostrava sempre "0 cópias" e nunca o selo Novo.
    copyCount: asNumber(row.copy_count, 0),
    isProExclusive: row.is_pro_exclusive === true,
    isPromptOfTheDay: row.is_prompt_of_the_day === true,
    createdAt: asString(row.created_at) || undefined,
  };
}

export function loadCatalog(): Promise<LoadedCatalog | null> {
  if (catalogCache) return Promise.resolve(catalogCache);
  if (catalogPromise) return catalogPromise;
  catalogPromise = (async () => {
    try {
      const supabase = getSupabase();
      const [categoriesRes, scenariosRes] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('scenarios').select('*').order('sort_order', { ascending: true }),
      ]);
      if (categoriesRes.error || scenariosRes.error) {
        catalogPromise = null;
        return null;
      }
      const categories = ((categoriesRes.data ?? []) as Row[]).map(categoryFromRow);
      const scenarios = ((scenariosRes.data ?? []) as Row[]).map(scenarioFromRow);
      if (categories.length === 0 || scenarios.length === 0) {
        catalogPromise = null;
        return null;
      }
      catalogCache = { categories, scenarios };
      return catalogCache;
    } catch {
      catalogPromise = null;
      return null;
    }
  })();
  return catalogPromise;
}

/**
 * Visão geral do admin — mesma resposta que /api/admin/overview devolvia.
 * O catálogo vem do banco (loadCatalog, com fallback para o código);
 * os planos continuam no código (INITIAL_PLANS).
 */
export async function getAdminOverview(): Promise<AdminOverview> {
  const supabase = getSupabase();
  const catalog = await loadCatalog();
  const [usersRes, generationsRes, paymentsRes, noticesRes, moderationRes, waitlistRes, settingsRes] =
    await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: true }),
      supabase
        .from('generations')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('payments').select('*').order('created_at', { ascending: false }),
      supabase.from('notices').select('*').order('created_at', { ascending: false }),
      supabase
        .from('moderation_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('waitlist').select('id', { count: 'exact', head: true }),
      supabase.from('settings').select('key, value').in('key', ['maintenance', 'fal_quota']),
    ]);
  const firstError = [
    usersRes,
    generationsRes,
    paymentsRes,
    noticesRes,
    moderationRes,
    waitlistRes,
    settingsRes,
  ].find((r) => r.error);
  if (firstError?.error) {
    throw toError(firstError.error, 'Não foi possível carregar o painel de administração.');
  }
  const users = ((usersRes.data ?? []) as Row[]).map(userFromRow);
  const generations = await Promise.all(
    ((generationsRes.data ?? []) as Row[]).map((row) => resolveGenerationUrls(row))
  );
  const payments = ((paymentsRes.data ?? []) as Row[]).map(paymentFromRow);
  const settingsByKey = new Map(
    ((settingsRes.data ?? []) as Row[]).map((row) => [String(row.key), row.value as never])
  );
  let waitlistSummary: WaitlistSummary = {
    waiting: 0,
    invited: 0,
    activated: 0,
    expired: 0,
    topSources: [],
    byFeature: [],
    byOrigin: [],
    emailStats: { joinedSent: 0, invitedSent: 0, joinedPending: 0, invitedPending: 0 },
  };
  try {
    const { data: summaryData } = await supabase.rpc('admin_waitlist_summary');
    if (summaryData) {
      const s = summaryData as {
        waiting?: number;
        invited?: number;
        activated?: number;
        expired?: number;
        topSources?: { source?: string; count?: number }[];
        byFeature?: {
          feature?: string;
          waiting?: number;
          invited?: number;
          activated?: number;
        }[];
        byOrigin?: {
          origin?: string;
          waiting?: number;
          invited?: number;
          activated?: number;
          expired?: number;
        }[];
        emailStats?: {
          joinedSent?: number;
          invitedSent?: number;
          joinedPending?: number;
          invitedPending?: number;
        };
      };
      waitlistSummary = {
        waiting: asNumber(s.waiting),
        invited: asNumber(s.invited),
        activated: asNumber(s.activated),
        expired: asNumber(s.expired),
        topSources: (s.topSources ?? []).map((t) => ({
          source: String(t.source ?? 'direto'),
          count: asNumber(t.count),
        })),
        byFeature: (s.byFeature ?? []).map((t) => ({
          feature: String(t.feature ?? 'general'),
          waiting: asNumber(t.waiting),
          invited: asNumber(t.invited),
          activated: asNumber(t.activated),
        })),
        byOrigin: (s.byOrigin ?? []).map((t) => ({
          origin: String(t.origin ?? 'direct'),
          waiting: asNumber(t.waiting),
          invited: asNumber(t.invited),
          activated: asNumber(t.activated),
          expired: asNumber(t.expired),
        })),
        emailStats: {
          joinedSent: asNumber(s.emailStats?.joinedSent),
          invitedSent: asNumber(s.emailStats?.invitedSent),
          joinedPending: asNumber(s.emailStats?.joinedPending),
          invitedPending: asNumber(s.emailStats?.invitedPending),
        },
      };
    }
  } catch {
    // Resumo indisponível (ex.: migração 14 ainda não aplicada): o painel mostra zeros.
  }
  const maintenance = normalizeMaintenanceConfig(
    (settingsByKey.get('maintenance') as Partial<MaintenanceConfig> | undefined) ??
      DEFAULT_MAINTENANCE_CONFIG
  );
  const falQuota = getFalQuotaSummary(
    normalizeFalQuotaState(
      (settingsByKey.get('fal_quota') as Partial<{ falImagesUsed: number; falFreeLimit: number }> | undefined) ?? {
        falImagesUsed: 0,
        falFreeLimit: DEFAULT_FAL_FREE_LIMIT,
      }
    ),
    { active: false, inFlight: 0 }
  );
  return {
    metrics: computeAdminMetrics(users, generations, payments),
    users,
    generations,
    categories: catalog?.categories ?? CATEGORIES,
    scenarios: catalog?.scenarios ?? INITIAL_SCENARIOS,
    plans: INITIAL_PLANS,
    notices: ((noticesRes.data ?? []) as Row[]).map(noticeFromRow),
    moderationLogs: ((moderationRes.data ?? []) as Row[]).map(moderationFromRow),
    waitlistCount: waitlistRes.count ?? 0,
    waitlistSummary,
    maintenance,
    falQuota,
    dailyStats30d: buildAdminDailyStats({ users, generations, days: 30 }),
  };
}

/**
 * Administração do catálogo — só admin (o RLS exige is_admin() para
 * insert/update/delete em categories e scenarios). Cada escrita limpa o
 * cache do loadCatalog para o site e o painel verem o dado novo na hora.
 */
export function invalidateCatalogCache(): void {
  catalogCache = null;
  catalogPromise = null;
}

export interface AdminCategoryInput {
  name: string;
  description: string;
  image: string;
}

export interface AdminScenarioInput {
  categoryId: string;
  title: string;
  description: string;
  image: string;
  defaultOutfit: string;
  defaultEnvironment: string;
  defaultPose: string;
  defaultLighting: string;
  defaultStyle: string;
  popular: boolean;
  active: boolean;
  /** Campos em inglês (migração 30). Quando ausentes, o site usa o PT. */
  titleEn?: string;
  descriptionEn?: string;
  defaultOutfitEn?: string;
  defaultEnvironmentEn?: string;
  defaultPoseEn?: string;
  defaultLightingEn?: string;
  defaultStyleEn?: string;
}

function requireText(value: string, label: string): string {
  const text = value.trim();
  if (!text) throw new Error(`${label} é obrigatório.`);
  return text;
}

async function nextSortOrder(table: 'categories' | 'scenarios'): Promise<number> {
  const supabase = getSupabase();
  const { data } = await supabase.from(table).select('sort_order').order('sort_order', { ascending: false }).limit(1);
  const rows = (data ?? []) as Row[];
  return asNumber(rows[0]?.sort_order, -1) + 1;
}

export async function adminCreateCategory(input: AdminCategoryInput): Promise<CategoryItem> {
  const name = requireText(input.name, 'O nome da categoria');
  const description = requireText(input.description, 'A descrição da categoria');
  const image = requireText(input.image, 'A imagem de capa da categoria');
  const supabase = getSupabase();
  const baseSlug = slugify(name);
  let slug = baseSlug;
  let suffix = 2;
  for (;;) {
    const { data } = await supabase.from('categories').select('id').eq('id', slug).limit(1);
    if (((data ?? []) as Row[]).length === 0) break;
    slug = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  const row = {
    id: slug,
    name,
    slug,
    description,
    image,
    sort_order: await nextSortOrder('categories'),
  };
  const { data, error } = await supabase.from('categories').insert(row).select('*').single();
  if (error) throw toError(error, 'Não foi possível criar a categoria.');
  invalidateCatalogCache();
  return categoryFromRow(data as Row);
}

export async function adminUpdateCategory(
  id: string,
  patch: Partial<AdminCategoryInput>
): Promise<CategoryItem> {
  const supabase = getSupabase();
  const update: Record<string, unknown> = {};
  if (patch.name !== undefined) update.name = requireText(patch.name, 'O nome da categoria');
  if (patch.description !== undefined) {
    update.description = requireText(patch.description, 'A descrição da categoria');
  }
  if (patch.image !== undefined) update.image = requireText(patch.image, 'A imagem de capa da categoria');
  if (Object.keys(update).length === 0) throw new Error('Nada para atualizar.');
  let oldImage: string | null = null;
  if (update.image !== undefined) {
    try {
      const { data: old } = await supabase
        .from('categories')
        .select('image')
        .eq('id', id)
        .maybeSingle();
      oldImage = old ? asString((old as Row).image) : null;
    } catch {
      // melhor esforço: segue sem remover a capa antiga
    }
  }
  const { data, error } = await supabase
    .from('categories')
    .update(update)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw toError(error, 'Não foi possível atualizar a categoria.');
  if (update.name !== undefined) {
    // O nome da categoria é copiado em scenarios.category_name (sem FK
    // por decisão de projeto): sem isto os cards passariam a exibir o
    // nome antigo depois de um rename.
    const { error: renameError } = await supabase
      .from('scenarios')
      .update({ category_name: update.name })
      .eq('category_id', id);
    if (renameError) {
      throw toError(renameError, 'Não foi possível atualizar o nome da categoria nos cenários.');
    }
  }
  if (oldImage && oldImage !== update.image) await deleteSiteCover(oldImage);
  invalidateCatalogCache();
  return categoryFromRow(data as Row);
}

export async function adminDeleteCategory(id: string): Promise<void> {
  const supabase = getSupabase();
  let oldImage: string | null = null;
  try {
    const { data: old } = await supabase
      .from('categories')
      .select('image')
      .eq('id', id)
      .maybeSingle();
    oldImage = old ? asString((old as Row).image) : null;
  } catch {
    // melhor esforço: segue sem remover a capa
  }
  const { count, error: countError } = await supabase
    .from('scenarios')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', id);
  if (countError) throw toError(countError, 'Não foi possível excluir a categoria.');
  if ((count ?? 0) > 0) {
    throw new Error(
      'Esta categoria ainda tem cenários. Mova ou exclua os cenários dela antes de excluir a categoria.'
    );
  }
  const { error } = await supabase.from('categories').delete().eq('id', id);
  if (error) throw toError(error, 'Não foi possível excluir a categoria.');
  await deleteSiteCover(oldImage);
  invalidateCatalogCache();
}

export async function adminCreateScenario(input: AdminScenarioInput): Promise<ScenarioItem> {
  const title = requireText(input.title, 'O título do cenário');
  const description = requireText(input.description, 'A descrição do cenário');
  const image = requireText(input.image, 'A imagem de capa do cenário');
  const categoryId = requireText(input.categoryId, 'A categoria do cenário');
  const supabase = getSupabase();
  const { data: categoryData, error: categoryError } = await supabase
    .from('categories')
    .select('id, name')
    .eq('id', categoryId)
    .limit(1);
  if (categoryError) throw toError(categoryError, 'Não foi possível criar o cenário.');
  const categoryRows = (categoryData ?? []) as Row[];
  if (categoryRows.length === 0) throw new Error('Categoria não encontrada.');
  const categoryName = asString(categoryRows[0]?.name, categoryId);
  // id no padrão do catálogo: <categoria>-<número sequencial da categoria>.
  const { count } = await supabase
    .from('scenarios')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', categoryId);
  let n = (count ?? 0) + 1;
  let scenarioId = `${categoryId}-${n}`;
  for (;;) {
    const { data } = await supabase.from('scenarios').select('id').eq('id', scenarioId).limit(1);
    if (((data ?? []) as Row[]).length === 0) break;
    n += 1;
    scenarioId = `${categoryId}-${n}`;
  }
  const row: Record<string, unknown> = {
    id: scenarioId,
    category_id: categoryId,
    category_name: categoryName,
    title,
    description,
    image,
    default_outfit: input.defaultOutfit.trim(),
    default_environment: input.defaultEnvironment.trim(),
    default_pose: input.defaultPose.trim(),
    default_lighting: input.defaultLighting.trim(),
    default_style: input.defaultStyle.trim(),
    popular: input.popular === true,
    active: input.active !== false,
    sort_order: await nextSortOrder('scenarios'),
  };
  // Campos em inglês (migração 30): só vão quando informados; senão o
  // site usa o campo em português (fallback em scenarioFromRow/build).
  const enFields: Array<[string, string | undefined]> = [
    ['title_en', input.titleEn],
    ['description_en', input.descriptionEn],
    ['default_outfit_en', input.defaultOutfitEn],
    ['default_environment_en', input.defaultEnvironmentEn],
    ['default_pose_en', input.defaultPoseEn],
    ['default_lighting_en', input.defaultLightingEn],
    ['default_style_en', input.defaultStyleEn],
  ];
  for (const [column, value] of enFields) {
    const text = (value ?? '').trim();
    if (text) row[column] = text;
  }
  const { data, error } = await supabase.from('scenarios').insert(row).select('*').single();
  if (error) throw toError(error, 'Não foi possível criar o cenário.');
  invalidateCatalogCache();
  return scenarioFromRow(data as Row);
}

export async function adminUpdateScenario(
  id: string,
  patch: Partial<AdminScenarioInput>
): Promise<ScenarioItem> {
  const supabase = getSupabase();
  const update: Record<string, unknown> = {};
  if (patch.title !== undefined) update.title = requireText(patch.title, 'O título do cenário');
  if (patch.description !== undefined) {
    update.description = requireText(patch.description, 'A descrição do cenário');
  }
  if (patch.image !== undefined) update.image = requireText(patch.image, 'A imagem de capa do cenário');
  if (patch.categoryId !== undefined) {
    const categoryId = requireText(patch.categoryId, 'A categoria do cenário');
    const { data: categoryData, error: categoryError } = await supabase
      .from('categories')
      .select('id, name')
      .eq('id', categoryId)
      .limit(1);
    if (categoryError) throw toError(categoryError, 'Não foi possível atualizar o cenário.');
    const categoryRows = (categoryData ?? []) as Row[];
    if (categoryRows.length === 0) throw new Error('Categoria não encontrada.');
    update.category_id = categoryId;
    update.category_name = asString(categoryRows[0]?.name, categoryId);
  }
  if (patch.defaultOutfit !== undefined) update.default_outfit = patch.defaultOutfit.trim();
  if (patch.defaultEnvironment !== undefined) {
    update.default_environment = patch.defaultEnvironment.trim();
  }
  if (patch.defaultPose !== undefined) update.default_pose = patch.defaultPose.trim();
  if (patch.defaultLighting !== undefined) update.default_lighting = patch.defaultLighting.trim();
  if (patch.defaultStyle !== undefined) update.default_style = patch.defaultStyle.trim();
  // Campos em inglês (migração 30).
  if (patch.titleEn !== undefined) update.title_en = patch.titleEn.trim();
  if (patch.descriptionEn !== undefined) update.description_en = patch.descriptionEn.trim();
  if (patch.defaultOutfitEn !== undefined) update.default_outfit_en = patch.defaultOutfitEn.trim();
  if (patch.defaultEnvironmentEn !== undefined) {
    update.default_environment_en = patch.defaultEnvironmentEn.trim();
  }
  if (patch.defaultPoseEn !== undefined) update.default_pose_en = patch.defaultPoseEn.trim();
  if (patch.defaultLightingEn !== undefined) update.default_lighting_en = patch.defaultLightingEn.trim();
  if (patch.defaultStyleEn !== undefined) update.default_style_en = patch.defaultStyleEn.trim();
  if (patch.popular !== undefined) update.popular = patch.popular === true;
  if (patch.active !== undefined) update.active = patch.active !== false;
  if (Object.keys(update).length === 0) throw new Error('Nada para atualizar.');
  let oldImage: string | null = null;
  if (update.image !== undefined) {
    try {
      const { data: old } = await supabase
        .from('scenarios')
        .select('image')
        .eq('id', id)
        .maybeSingle();
      oldImage = old ? asString((old as Row).image) : null;
    } catch {
      // melhor esforço: segue sem remover a capa antiga
    }
  }
  const { data, error } = await supabase
    .from('scenarios')
    .update(update)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw toError(error, 'Não foi possível atualizar o cenário.');
  if (oldImage && oldImage !== update.image) await deleteSiteCover(oldImage);
  invalidateCatalogCache();
  return scenarioFromRow(data as Row);
}

export async function adminDeleteScenario(id: string): Promise<void> {
  const supabase = getSupabase();
  let oldImage: string | null = null;
  try {
    const { data: old } = await supabase
      .from('scenarios')
      .select('image')
      .eq('id', id)
      .maybeSingle();
    oldImage = old ? asString((old as Row).image) : null;
  } catch {
    // melhor esforço: segue sem remover a capa
  }
  const { error } = await supabase.from('scenarios').delete().eq('id', id);
  if (error) throw toError(error, 'Não foi possível excluir o cenário.');
  await deleteSiteCover(oldImage);
  invalidateCatalogCache();
}

/**
 * Caminho dentro do bucket site-images a partir de uma URL pública.
 * Só aceita arquivos do prefixo covers/ — nunca o hero nem nada fora
 * dele. Devolve null para URL externa, vazia ou fora do prefixo.
 */
function siteImageStoragePath(publicUrl: string | null | undefined): string | null {
  if (!publicUrl) return null;
  const prefix = `/storage/v1/object/public/${SITE_IMAGES_BUCKET}/`;
  try {
    const parsed = new URL(publicUrl);
    const at = parsed.pathname.indexOf(prefix);
    if (at === -1) return null;
    const path = parsed.pathname.slice(at + prefix.length);
    if (!path.startsWith('covers/') || path.includes('..')) return null;
    return path;
  } catch {
    return null;
  }
}

/**
 * Remove uma capa antiga do bucket site-images. Melhor esforço: nunca
 * trava a exclusão/edição — se a remoção falhar, a capa fica órfã no
 * bucket sem quebrar o fluxo. Precisa da política
 * site_images_delete_admin (migração 13).
 */
export async function deleteSiteCover(publicUrl: string | null | undefined): Promise<void> {
  const path = siteImageStoragePath(publicUrl);
  if (!path) return;
  try {
    const supabase = getSupabase();
    const { error } = await supabase.storage.from(SITE_IMAGES_BUCKET).remove([path]);
    if (error) console.warn('Não foi possível remover a capa antiga:', error.message);
  } catch {
    // melhor esforço: ignora e segue
  }
}

/**
 * Sobe uma imagem de capa (categoria ou cenário) para o bucket público
 * site-images, com o mesmo tratamento leve das fotos do hero: no máximo
 * 1024 px no lado maior e WebP q0.85. Devolve a URL pública da imagem.
 */
export async function uploadSiteImage(file: File, name: string): Promise<string> {
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma imagem válida (máximo 6 MB).');
  }
  const prepared = await prepareImageForUpload(file);
  const supabase = getSupabase();
  const storagePath = `covers/${slugify(name)}-${crypto.randomUUID().slice(0, 8)}.${extensionForMime(prepared.mimeType)}`;
  const { error: uploadError } = await supabase.storage
    .from(SITE_IMAGES_BUCKET)
    .upload(storagePath, prepared.blob, { contentType: prepared.mimeType, upsert: false });
  if (uploadError) throw toError(uploadError, 'Não foi possível enviar a imagem.');
  const { data } = supabase.storage.from(SITE_IMAGES_BUCKET).getPublicUrl(storagePath);
  return data.publicUrl;
}

/**
 * Descreve uma foto de cena via Edge Function describe-scene (Gemini visão,
 * Fase 3): devolve título, descrição e os 5 campos do cenário. A função só
 * aceita admin e a IA descreve só a cena, nunca o rosto da foto. Precisa da
 * GEMINI_API_KEY como segredo do Supabase; sem ela, a função responde 500.
 */
export interface SceneDescription {
  title: string;
  description: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  /** Id da categoria sugerida pela IA (vazio quando nenhuma combina). */
  categoryId: string;
}

export async function describeScene(
  imageUrl: string,
  categories?: Array<{ id: string; name: string }>,
): Promise<SceneDescription> {
  const supabase = getSupabase();
  const { data, error } = await supabase.functions.invoke('describe-scene', {
    body: {
      imageUrl,
      categories: (categories ?? [])
        .filter((c) => c.id.trim() !== '' && c.name.trim() !== '')
        .map((c) => ({ id: c.id.trim(), name: c.name.trim() }))
        .slice(0, 50),
    },
  });
  if (error) {
    // A função devolve o motivo real no corpo ({ error: "..." }) — o
    // supabase-js o guarda em `context`. Sem ele, a mensagem que chega
    // é só o genérico "non-2xx" e ninguém sabe o que falhou.
    const context = (error as { context?: unknown }).context;
    const serverError =
      context && typeof context === 'object' && 'error' in context
        ? String((context as { error?: unknown }).error ?? '')
        : typeof context === 'string'
          ? context
          : '';
    throw new Error(serverError !== '' ? serverError : 'Não foi possível descrever a foto.');
  }
  const result = (data ?? {}) as Partial<SceneDescription>;
  const title = asString(result.title, '');
  const description = asString(result.description, '');
  if (!title || !description) {
    throw new Error('A IA não devolveu título e descrição. Tente de novo.');
  }
  return {
    title,
    description,
    outfit: asString(result.outfit, ''),
    environment: asString(result.environment, ''),
    pose: asString(result.pose, ''),
    lighting: asString(result.lighting, ''),
    style: asString(result.style, ''),
    categoryId: asString(result.categoryId, ''),
  };
}

/**
 * Descrição da foto enviada para copiar o cenário (Copiar foto, qualquer
 * usuário logado). A Edge Function describe-user-scene descreve só a cena
 * (5 campos) e, quando há uma pessoa na foto, diz que há pessoa e descreve
 * roupa/pose/estilo DELA em campos separados — nunca o rosto. Custa
 * 1 crédito, debitado no servidor só quando a descrição sai.
 */
export interface UserSceneDescription {
  title: string;
  description: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  hasPerson: boolean;
  personOutfit: string;
  personPose: string;
  personStyle: string;
  creditsCharged: boolean;
  credits: number | null;
}

export async function describeUserSceneFromFile(file: File): Promise<UserSceneDescription> {
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma imagem válida (máximo 6 MB).');
  }
  // Mesma compressão leve das fotos de referência: a foto pesa ~90% menos
  // e a descrição sai igual — e o base64 fica pequeno para a função.
  const prepared = await prepareImageForUpload(file);
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(prepared.blob);
  });
  const supabase = getSupabase();
  const { data, error } = await supabase.functions.invoke('describe-user-scene', {
    body: { imageBase64: base64, mimeType: prepared.mimeType },
  });
  if (error) {
    const context = (error as { context?: unknown }).context;
    const serverError =
      context && typeof context === 'object' && 'error' in context
        ? String((context as { error?: unknown }).error ?? '')
        : typeof context === 'string'
          ? context
          : '';
    throw new Error(serverError !== '' ? serverError : 'Não foi possível descrever a foto.');
  }
  const result = (data ?? {}) as Partial<UserSceneDescription>;
  const title = asString(result.title, '');
  const description = asString(result.description, '');
  if (!title || !description) {
    throw new Error('A IA não devolveu título e descrição. Tente de novo.');
  }
  if (result.creditsCharged === true) notifyCreditsChanged();
  return {
    title,
    description,
    outfit: asString(result.outfit, ''),
    environment: asString(result.environment, ''),
    pose: asString(result.pose, ''),
    lighting: asString(result.lighting, ''),
    style: asString(result.style, ''),
    hasPerson: result.hasPerson === true,
    personOutfit: asString(result.personOutfit, ''),
    personPose: asString(result.personPose, ''),
    personStyle: asString(result.personStyle, ''),
    creditsCharged: result.creditsCharged === true,
    credits: typeof result.credits === 'number' ? result.credits : null,
  };
}

/**
 * Sobe a foto enviada para copiar o cenário no bucket privado
 * generated-images, na pasta do usuário. Devolve o caminho no Storage
 * (para guardar em user_scenarios.image_path); a leitura usa URL assinada.
 */
export async function uploadUserScenePhoto(file: File): Promise<string> {
  if (file.size > MAX_FACE_FILE_BYTES) {
    throw new Error('Envie uma imagem válida (máximo 6 MB).');
  }
  const prepared = await prepareImageForUpload(file);
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const storagePath = `${profileId}/user-scenes/${crypto.randomUUID()}.${extensionForMime(prepared.mimeType)}`;
  const { error: uploadError } = await supabase.storage
    .from(GENERATED_IMAGES_BUCKET)
    .upload(storagePath, prepared.blob, { contentType: prepared.mimeType, upsert: false });
  if (uploadError) throw toError(uploadError, 'Não foi possível enviar a foto.');
  return storagePath;
}

export interface UserScenarioItem {
  id: string;
  title: string;
  description: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  imagePath: string | null;
  coverUrl: string | null;
  hasPerson: boolean;
  personOutfit: string;
  personPose: string;
  personStyle: string;
  createdAt: string;
}

export interface SaveUserScenarioInput {
  title: string;
  description: string;
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
  imagePath: string | null;
  hasPerson: boolean;
  personOutfit: string;
  personPose: string;
  personStyle: string;
}

export async function listUserScenarios(): Promise<UserScenarioItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('user_scenarios')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar seus cenários.');
  const rows = (data ?? []) as Row[];
  return await Promise.all(
    rows.map(async (row) => {
      const imagePath = asString(row.image_path, '') || null;
      let coverUrl: string | null = null;
      if (imagePath) {
        try {
          coverUrl = await getSignedMediaUrl(GENERATED_IMAGES_BUCKET, imagePath);
        } catch {
          coverUrl = null;
        }
      }
      return {
        id: asString(row.id),
        title: asString(row.title),
        description: asString(row.description, ''),
        outfit: asString(row.outfit, ''),
        environment: asString(row.environment, ''),
        pose: asString(row.pose, ''),
        lighting: asString(row.lighting, ''),
        style: asString(row.style, ''),
        imagePath,
        coverUrl,
        hasPerson: row.has_person === true,
        personOutfit: asString(row.person_outfit, ''),
        personPose: asString(row.person_pose, ''),
        personStyle: asString(row.person_style, ''),
        createdAt: asString(row.created_at, ''),
      };
    }),
  );
}

export async function saveUserScenario(input: SaveUserScenarioInput): Promise<UserScenarioItem> {
  const profileId = await getMyProfileId();
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('user_scenarios')
    .insert({
      user_id: profileId,
      title: input.title.trim(),
      description: input.description.trim(),
      outfit: input.outfit.trim(),
      environment: input.environment.trim(),
      pose: input.pose.trim(),
      lighting: input.lighting.trim(),
      style: input.style.trim(),
      image_path: input.imagePath,
      has_person: input.hasPerson,
      person_outfit: input.personOutfit.trim(),
      person_pose: input.personPose.trim(),
      person_style: input.personStyle.trim(),
    })
    .select('*')
    .single();
  if (error) throw toError(error, 'Não foi possível salvar o cenário.');
  const row = data as Row;
  let coverUrl: string | null = null;
  if (input.imagePath) {
    try {
      coverUrl = await getSignedMediaUrl(GENERATED_IMAGES_BUCKET, input.imagePath);
    } catch {
      coverUrl = null;
    }
  }
  return {
    id: asString(row.id),
    title: asString(row.title),
    description: asString(row.description, ''),
    outfit: asString(row.outfit, ''),
    environment: asString(row.environment, ''),
    pose: asString(row.pose, ''),
    lighting: asString(row.lighting, ''),
    style: asString(row.style, ''),
    imagePath: input.imagePath,
    coverUrl,
    hasPerson: row.has_person === true,
    personOutfit: asString(row.person_outfit, ''),
    personPose: asString(row.person_pose, ''),
    personStyle: asString(row.person_style, ''),
    createdAt: asString(row.created_at, ''),
  };
}

export async function deleteUserScenario(id: string): Promise<void> {
  const supabase = getSupabase();
  const { data: row, error: readError } = await supabase
    .from('user_scenarios')
    .select('image_path')
    .eq('id', id)
    .maybeSingle();
  if (readError) throw toError(readError, 'Não foi possível excluir o cenário.');
  const { error } = await supabase.from('user_scenarios').delete().eq('id', id);
  if (error) throw toError(error, 'Não foi possível excluir o cenário.');
  const imagePath = asString((row as Row | null)?.image_path, '');
  if (imagePath) {
    // Melhor esforço: a foto some junto; se falhar, a linha já foi.
    await supabase.storage.from(GENERATED_IMAGES_BUCKET).remove([imagePath]).catch(() => undefined);
  }
}

export async function adminSetFalQuota(
  falFreeLimit: number,
  falImagesUsed: number
): Promise<FalQuotaSummary> {
  const supabase = getSupabase();
  const next = normalizeFalQuotaState({
    falFreeLimit: Math.max(0, Math.floor(falFreeLimit)),
    falImagesUsed: Math.max(0, Math.floor(falImagesUsed)),
    updatedAt: new Date().toISOString(),
  });
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'fal_quota', value: next }, { onConflict: 'key' });
  if (error) throw toError(error, 'Não foi possível salvar a cota Fal.');
  return getFalQuotaSummary(next, { active: false, inFlight: 0 });
}

export async function adminSetMaintenance(
  config: Partial<MaintenanceConfig>
): Promise<MaintenanceConfig> {
  const supabase = getSupabase();
  const { data, error: readError } = await supabase
    .from('settings')
    .select('value')
    .eq('key', 'maintenance')
    .maybeSingle();
  if (readError) throw toError(readError, 'Não foi possível ler a manutenção.');
  const current = normalizeMaintenanceConfig(
    ((data as Row | null)?.value as Partial<MaintenanceConfig> | undefined) ??
      DEFAULT_MAINTENANCE_CONFIG
  );
  const next = normalizeMaintenanceConfig({
    enabled: typeof config.enabled === 'boolean' ? config.enabled : current.enabled,
    title: typeof config.title === 'string' ? config.title : current.title,
    message: typeof config.message === 'string' ? config.message : current.message,
    estimatedReturn:
      typeof config.estimatedReturn === 'string'
        ? config.estimatedReturn
        : current.estimatedReturn,
    updatedAt: new Date().toISOString(),
  });
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'maintenance', value: next }, { onConflict: 'key' });
  if (error) throw toError(error, 'Não foi possível salvar a manutenção.');
  return next;
}

/**
 * Liga/desliga a Leadpage de pré-lançamento na raiz (/) — chave
 * 'waitlist_leadpage' em settings, lida em useAuth().config.
 * O App.tsx passa a respeitar config.waitlistLeadpageEnabled quando o
 * modo Leadpage chegar no código.
 */
export async function adminSetWaitlistLeadpageEnabled(enabled: boolean): Promise<boolean> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'waitlist_leadpage', value: { enabled } }, { onConflict: 'key' });
  if (error) throw toError(error, 'Não foi possível salvar a Leadpage.');
  return enabled;
}

/**
 * Liga/desliga a trava de cadastro (migração 16): enquanto ligada, só
 * e-mails liberados na fila criam conta. Chave 'signup_waitlist_only'.
 */
export async function adminSetSignupWaitlistOnly(enabled: boolean): Promise<boolean> {
  const supabase = getSupabase();
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'signup_waitlist_only', value: { enabled } }, { onConflict: 'key' });
  if (error) throw toError(error, 'Não foi possível salvar a trava de cadastro.');
  return enabled;
}

/**
 * Salva (ou limpa, com string vazia) o link de convite do grupo de
 * WhatsApp da fila — chave 'whatsapp_group'. O link aparece no painel
 * pessoal, no card da fila e no e-mail 1. Só aceita convite de grupo
 * (chat.whatsapp.com/...); qualquer outra URL é rejeitada.
 */
export async function adminSetWhatsappGroupUrl(url: string): Promise<string | null> {
  const supabase = getSupabase();
  const clean = url.trim();
  if (clean && !isValidWhatsappGroupUrl(clean)) {
    throw new Error(
      'Link inválido: cole o link de convite do grupo do WhatsApp (chat.whatsapp.com/...).'
    );
  }
  const { error } = await supabase
    .from('settings')
    .upsert({ key: 'whatsapp_group', value: { url: clean } }, { onConflict: 'key' });
  if (error) throw toError(error, 'Não foi possível salvar o link do grupo.');
  return clean || null;
}

/** Ajuste de créditos por um admin (atômico via RPC no banco). */
export async function adminAdjustCredits(
  userId: string,
  delta: number,
  reason: string
): Promise<AuthUser> {
  if (!Number.isFinite(delta) || delta === 0) {
    throw new Error('Informe uma variação válida de créditos.');
  }
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('admin_adjust_credits', {
    p_user_id: userId,
    p_delta: Math.trunc(delta),
    p_reason: reason.trim() || 'Ajuste administrativo',
  });
  if (error) throw toError(error, 'Não foi possível ajustar os créditos.');
  if (!data) throw new Error('Usuário não encontrado.');
  return userFromRow(data as Row);
}

/** Conversão de convite: quem entrou pelo link de alguém. */
export interface InviteItem {
  id: string;
  inviteCode: string;
  invitedName: string;
  invitedEmail: string;
  status: 'pending' | 'converted';
  rewardCredits: number;
  /** Bônus de marco (+5) já pago para este convite. */
  milestoneRewardPaid: boolean;
  /** Bônus de assinatura (+30) já pago para este convite. */
  subscriptionBonusPaid: boolean;
  createdAt: string;
  convertedAt: string | null;
}

/** Código de convite do usuário logado (cria na primeira vez que abrir /convites). */
export async function getMyInviteCode(): Promise<string> {
  const supabase = getSupabase();
  const { data, error } = await supabase.rpc('get_or_create_invite_code');
  if (error) throw toError(error, 'Não foi possível carregar seu link de convite.');
  if (typeof data !== 'string' || !data) {
    throw new Error('Não foi possível carregar seu link de convite.');
  }
  return data;
}

/** Convites do usuário logado (RLS filtra só as próprias conversões). */
export async function getMyInvites(): Promise<InviteItem[]> {
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('invites')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw toError(error, 'Não foi possível carregar seus convites.');
  return ((data ?? []) as Row[]).map((row) => ({
    id: String(row.id),
    inviteCode: String(row.invite_code ?? ''),
    invitedName: String(row.invited_name ?? row.invited_email ?? 'Convidado'),
    invitedEmail: String(row.invited_email ?? ''),
    status: row.status === 'pending' ? 'pending' : 'converted',
    rewardCredits: Number(row.reward_credits ?? 0),
    milestoneRewardPaid: row.milestone_reward_paid === true,
    subscriptionBonusPaid: row.subscription_bonus_paid === true,
    createdAt: String(row.created_at ?? ''),
    convertedAt: row.converted_at ? String(row.converted_at) : null,
  }));
}

/** Paga o bônus de marco (+5/+5) quando o usuário atinge um marco real. */
export async function checkInviteMilestone(
  milestone: 'first_photo' | 'first_generation'
): Promise<boolean> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('check_invite_milestone', {
      p_milestone: milestone,
    });
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

/**
 * Bônus de assinatura (+30 convidador / +10 amigo). Fase 2: chamar no
 * webhook do Stripe quando o pagamento do 1º mês confirmar.
 */
export async function grantSubscriptionReferralBonus(
  userId: string
): Promise<boolean> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('grant_subscription_referral_bonus', {
      p_user_id: userId,
    });
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

export async function adminCreateNotice(
  title: string,
  message: string
): Promise<NoticeItem> {
  const cleanTitle = title.trim();
  const cleanMessage = message.trim();
  if (!cleanTitle || !cleanMessage) {
    throw new Error('Título e mensagem são obrigatórios.');
  }
  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('notices')
    .insert({
      title: cleanTitle,
      message: cleanMessage,
      active: true,
      created_at: new Date().toISOString(),
    })
    .select()
    .single();
  if (error) throw toError(error, 'Não foi possível criar o aviso.');
  return noticeFromRow(data as Row);
}

export async function adminDeleteNotice(id: string): Promise<void> {
  const supabase = getSupabase();
  const { error } = await supabase.from('notices').delete().eq('id', id);
  if (error) throw toError(error, 'Não foi possível excluir o aviso.');
}


export interface FreeWeekPrompts {
  weekStart: string;
  nextChangeAt: string;
  scenarioIds: string[];
}

/**
 * Os 10 prompts grátis da semana (migração 33): mesmos para todo mundo,
 * trocam toda segunda 00h (Brasília) e nunca repetem. A RPC garante a
 * rotação da semana atual. Retorna null se a RPC ainda não existe/falhar
 * — aí o front mantém o comportamento antigo (isFree dos seeds).
 */
export async function fetchFreeWeekPrompts(): Promise<FreeWeekPrompts | null> {
  try {
    const supabase = getSupabase();
    const { data, error } = await supabase.rpc('get_free_week_prompts');
    if (error || !data || typeof data !== 'object') return null;
    const row = data as Record<string, unknown>;
    const ids = Array.isArray(row.scenario_ids)
      ? row.scenario_ids.filter((v): v is string => typeof v === 'string')
      : [];
    if (ids.length === 0) return null;
    return {
      weekStart: asString(row.week_start),
      nextChangeAt: asString(row.next_change_at),
      scenarioIds: ids,
    };
  } catch {
    return null;
  }
}
