import { CATEGORIES, type PlanId } from './catalog';

export type CommunityAiTool = 'Gemini' | 'ChatGPT' | 'Midjourney' | 'Flux' | 'Outra IA';
export type CommunityFeedSort = 'recent' | 'trending' | 'likes';

export interface CommunityComment {
  id: string;
  postId: string;
  authorId: string | null;
  authorName: string;
  authorPlanBadge?: 'Básico' | 'PRO' | 'PREMIUM' | 'Essencial';
  text: string;
  createdAt: string;
  likesCount: number;
  likedByMe?: boolean;
}

export interface CommunityPost {
  id: string;
  authorId: string | null;
  authorName: string;
  authorPlanBadge?: 'Básico' | 'PRO' | 'PREMIUM' | 'Essencial';
  title: string;
  caption: string;
  categoryId: string;
  categoryName: string;
  aiTool?: CommunityAiTool;
  imageUrl: string;
  likesCount: number;
  likedByMe: boolean;
  savedByMe?: boolean;
  sharesCount: number;
  comments: CommunityComment[];
  createdAt: string;
  source: 'server' | 'local' | 'seed';
}

export interface CommunityServerGalleryItem {
  id: string;
  scenarioTitle: string;
  categoryName: string;
  authorName: string;
  imageUrl: string;
  likesCount: number;
  likedByMe: boolean;
  createdAt: string;
}

export interface CommunityFeedLocalState {
  customPosts: CommunityPost[];
  likedOverrides: Record<string, boolean>;
  likeDeltaByPostId: Record<string, number>;
  savedPostIds: string[];
  shareDeltaByPostId: Record<string, number>;
  commentsByPostId: Record<string, CommunityComment[]>;
  likedCommentIds: string[];
  deletedCommentIds: string[];
  deletedPostIds: string[];
}

const STORAGE_PREFIX = 'pf_community_feed_v1';

export const COMMUNITY_AI_TOOLS: CommunityAiTool[] = [
  'Gemini',
  'ChatGPT',
  'Midjourney',
  'Flux',
  'Outra IA',
];

export const SEED_COMMUNITY_POSTS: CommunityPost[] = [
  {
    id: 'seed-dubai-sunset',
    authorId: 'seed-lucas',
    authorName: 'Lucas Mendes',
    authorPlanBadge: 'Básico',
    title: 'Pôr do sol em Dubai com Lamborghini',
    caption:
      'Usei o cenário da biblioteca e pedi no chatbot para puxar um dourado mais quente de fim de tarde. Fiz a geração usando minha selfie frontal no Gemini e preservou super bem o formato do rosto.',
    categoryId: 'luxo',
    categoryName: 'Luxo e riqueza',
    aiTool: 'Gemini',
    imageUrl: '/src/assets/images/hero_dubai_lambo_1795644049769.jpg',
    likesCount: 42,
    likedByMe: false,
    sharesCount: 7,
    createdAt: '2026-12-10T18:30:00.000Z',
    source: 'seed',
    comments: [
      {
        id: 'seed-c1',
        postId: 'seed-dubai-sunset',
        authorId: 'seed-camila',
        authorName: 'Camila Rocha',
        authorPlanBadge: 'Básico',
        text: 'Ficou muito natural a iluminação no terno e no vidro atrás!',
        createdAt: '2026-12-10T19:15:00.000Z',
        likesCount: 5,
      },
      {
        id: 'seed-c2',
        postId: 'seed-dubai-sunset',
        authorId: 'seed-rafael',
        authorName: 'Rafael Tavares',
        text: 'Vou extrair o prompt dessa foto para testar com um carro branco aqui.',
        createdAt: '2026-12-10T20:02:00.000Z',
        likesCount: 2,
      },
    ],
  },
  {
    id: 'seed-paris-editorial',
    authorId: 'seed-camila',
    authorName: 'Camila Rocha',
    authorPlanBadge: 'Básico',
    title: 'Editorial na hora azul em Paris',
    caption:
      'Testei o estilo Leica 35mm em rua parisiense. O segredo para não ficar com cara de plástico foi manter o prompt negativo completo na hora de colar no Flux.',
    categoryId: 'viagens',
    categoryName: 'Viagens pelo mundo',
    aiTool: 'Flux',
    imageUrl: '/src/assets/images/hero_paris_editorial_1795644049860.jpg',
    likesCount: 68,
    likedByMe: false,
    sharesCount: 14,
    createdAt: '2026-12-09T21:10:00.000Z',
    source: 'seed',
    comments: [
      {
        id: 'seed-c3',
        postId: 'seed-paris-editorial',
        authorId: 'seed-beatriz',
        authorName: 'Beatriz Lima',
        authorPlanBadge: 'Básico',
        text: 'Essa textura de pele e luz de poste ficou igual ensaio de revista.',
        createdAt: '2026-12-09T22:05:00.000Z',
        likesCount: 9,
      },
    ],
  },
  {
    id: 'seed-ceo-office',
    authorId: 'seed-felipe',
    authorName: 'Felipe Nogueira',
    authorPlanBadge: 'Básico',
    title: 'Retrato executivo para o LinkedIn',
    caption:
      'Precisava atualizar minha foto profissional sem pagar estúdio. Adaptei a cor do blazer para azul-marinho e gerei no ChatGPT com minha foto de referência.',
    categoryId: 'profissoes',
    categoryName: 'Profissões e carreira',
    aiTool: 'ChatGPT',
    imageUrl: '/src/assets/images/hero_luxury_office_1795644050857.jpg',
    likesCount: 31,
    likedByMe: false,
    sharesCount: 9,
    createdAt: '2026-12-08T15:40:00.000Z',
    source: 'seed',
    comments: [],
  },
  {
    id: 'seed-tropical-beach',
    authorId: 'seed-beatriz',
    authorName: 'Beatriz Lima',
    authorPlanBadge: 'Básico',
    title: 'Golden hour em praia tropical',
    caption:
      'Resultado super limpo sem filtro exagerado. Mantive a câmera natural de celular e troquei só a camisa para linho branco.',
    categoryId: 'praia',
    categoryName: 'Praia e natureza',
    aiTool: 'Gemini',
    imageUrl: '/src/assets/images/hero_tropical_beach_1795644051938.jpg',
    likesCount: 27,
    likedByMe: false,
    sharesCount: 4,
    createdAt: '2026-12-07T14:20:00.000Z',
    source: 'seed',
    comments: [
      {
        id: 'seed-c4',
        postId: 'seed-tropical-beach',
        authorId: 'seed-lucas',
        authorName: 'Lucas Mendes',
        authorPlanBadge: 'Básico',
        text: 'As sombras naturais no rosto deram muito realismo.',
        createdAt: '2026-12-07T16:00:00.000Z',
        likesCount: 3,
      },
    ],
  },
];

export function createEmptyCommunityFeedState(): CommunityFeedLocalState {
  return {
    customPosts: [],
    likedOverrides: {},
    likeDeltaByPostId: {},
    savedPostIds: [],
    shareDeltaByPostId: {},
    commentsByPostId: {},
    likedCommentIds: [],
    deletedCommentIds: [],
    deletedPostIds: [],
  };
}

export function getCommunityFeedStorageKey(userId: string | null | undefined): string {
  const clean = (userId ?? '').trim();
  return clean ? `${STORAGE_PREFIX}:${clean}` : `${STORAGE_PREFIX}:guest`;
}

export function loadCommunityFeedState(userId?: string | null): CommunityFeedLocalState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createEmptyCommunityFeedState();
  }
  try {
    const raw = window.localStorage.getItem(getCommunityFeedStorageKey(userId));
    if (!raw) return createEmptyCommunityFeedState();
    const parsed = JSON.parse(raw) as Partial<CommunityFeedLocalState>;
    return {
      customPosts: Array.isArray(parsed.customPosts) ? parsed.customPosts : [],
      likedOverrides:
        parsed.likedOverrides && typeof parsed.likedOverrides === 'object'
          ? parsed.likedOverrides
          : {},
      likeDeltaByPostId:
        parsed.likeDeltaByPostId && typeof parsed.likeDeltaByPostId === 'object'
          ? parsed.likeDeltaByPostId
          : {},
      savedPostIds: Array.isArray(parsed.savedPostIds) ? parsed.savedPostIds : [],
      shareDeltaByPostId:
        parsed.shareDeltaByPostId && typeof parsed.shareDeltaByPostId === 'object'
          ? parsed.shareDeltaByPostId
          : {},
      commentsByPostId:
        parsed.commentsByPostId && typeof parsed.commentsByPostId === 'object'
          ? parsed.commentsByPostId
          : {},
      likedCommentIds: Array.isArray(parsed.likedCommentIds) ? parsed.likedCommentIds : [],
      deletedCommentIds: Array.isArray(parsed.deletedCommentIds) ? parsed.deletedCommentIds : [],
      deletedPostIds: Array.isArray(parsed.deletedPostIds) ? parsed.deletedPostIds : [],
    };
  } catch {
    return createEmptyCommunityFeedState();
  }
}

export function saveCommunityFeedState(
  state: CommunityFeedLocalState,
  userId?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getCommunityFeedStorageKey(userId), JSON.stringify(state));
  } catch {
    // Armazenamento cheio: ignora sem quebrar a interface.
  }
}

/**
 * Regra de plano para o botão "Usar esta foto para gerar o prompt" (/criar?modo=copiar).
 * O recurso "Criar prompt por foto" é liberado nos planos PRO (10/mês) e
 * PREMIUM (ilimitado), além do admin sem override ativo no /admin.
 */
export function canExtractPromptFromGalleryPhoto(
  effectivePlanId: PlanId | string | null | undefined,
  user?: { role?: string | null } | null,
  isPlanOverrideActive = false
): boolean {
  if (!user) return false;
  if (user.role === 'admin' && !isPlanOverrideActive) return true;
  return effectivePlanId === 'essencial' || effectivePlanId === 'pro' || effectivePlanId === 'premium';
}

export function resolveCategoryByIdOrName(categoryId?: string, categoryName?: string): {
  categoryId: string;
  categoryName: string;
} {
  if (categoryId) {
    const byId = CATEGORIES.find((c) => c.id === categoryId);
    if (byId) return { categoryId: byId.id, categoryName: byId.name };
  }
  if (categoryName) {
    const clean = categoryName.trim().toLowerCase();
    const byName = CATEGORIES.find((c) => c.name.toLowerCase() === clean);
    if (byName) return { categoryId: byName.id, categoryName: byName.name };
  }
  return {
    categoryId: categoryId || 'custom',
    categoryName: categoryName?.trim() || 'Comunidade',
  };
}

export function mapServerGalleryItemsToPosts(
  serverItems: CommunityServerGalleryItem[]
): CommunityPost[] {
  return serverItems.map((item) => {
    const cat = resolveCategoryByIdOrName(undefined, item.categoryName);
    return {
      id: item.id,
      authorId: null,
      authorName: item.authorName,
      title: item.scenarioTitle,
      caption: '',
      categoryId: cat.categoryId,
      categoryName: cat.categoryName,
      imageUrl: item.imageUrl,
      likesCount: Math.max(0, item.likesCount),
      likedByMe: item.likedByMe,
      sharesCount: 0,
      comments: [],
      createdAt: item.createdAt || new Date().toISOString(),
      source: 'server',
    };
  });
}

export function mergeCommunityPosts(
  serverItems: CommunityServerGalleryItem[],
  localState: CommunityFeedLocalState,
  seedPosts: CommunityPost[] = SEED_COMMUNITY_POSTS
): CommunityPost[] {
  const deletedSet = new Set(localState.deletedPostIds);
  const deletedComments = new Set(localState.deletedCommentIds);
  const likedCommentSet = new Set(localState.likedCommentIds);
  const savedSet = new Set(localState.savedPostIds);

  const serverPosts = mapServerGalleryItemsToPosts(serverItems);
  const combinedRaw: CommunityPost[] = [
    ...localState.customPosts,
    ...serverPosts,
    ...seedPosts,
  ];

  const seenIds = new Set<string>();
  const deduped: CommunityPost[] = [];

  for (const raw of combinedRaw) {
    if (deletedSet.has(raw.id) || seenIds.has(raw.id)) continue;
    seenIds.add(raw.id);

    const hasLikeOverride = Object.prototype.hasOwnProperty.call(
      localState.likedOverrides,
      raw.id
    );
    const likedByMe =
      raw.source === 'server'
        ? raw.likedByMe
        : hasLikeOverride
          ? Boolean(localState.likedOverrides[raw.id])
          : raw.likedByMe;

    const likeDelta =
      raw.source === 'server' ? 0 : (localState.likeDeltaByPostId[raw.id] ?? 0);
    const shareDelta = localState.shareDeltaByPostId[raw.id] ?? 0;

    const extraComments = localState.commentsByPostId[raw.id] ?? [];
    const seenCommentIds = new Set<string>();
    const mergedComments: CommunityComment[] = [];

    for (const c of [...raw.comments, ...extraComments]) {
      if (deletedComments.has(c.id) || seenCommentIds.has(c.id)) continue;
      seenCommentIds.add(c.id);
      const isCommentLiked = likedCommentSet.has(c.id);
      mergedComments.push({
        ...c,
        likedByMe: isCommentLiked || Boolean(c.likedByMe),
        likesCount: Math.max(0, c.likesCount + (isCommentLiked && !c.likedByMe ? 1 : 0)),
      });
    }

    mergedComments.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    deduped.push({
      ...raw,
      likedByMe,
      likesCount: Math.max(0, raw.likesCount + likeDelta),
      savedByMe: savedSet.has(raw.id),
      sharesCount: Math.max(0, raw.sharesCount + shareDelta),
      comments: mergedComments,
    });
  }

  return deduped;
}

export function computePostTrendingScore(post: CommunityPost): number {
  return post.likesCount + post.comments.length * 2 + post.sharesCount * 3;
}

export function filterAndSortCommunityPosts(
  posts: CommunityPost[],
  options: {
    categoryId?: string;
    searchQuery?: string;
    sortBy?: CommunityFeedSort;
    savedOnly?: boolean;
    mineOnly?: boolean;
    userId?: string | null;
  }
): CommunityPost[] {
  const categoryId = options.categoryId ?? 'all';
  const query = (options.searchQuery ?? '').trim().toLowerCase();
  const sortBy = options.sortBy ?? 'recent';

  const filtered = posts.filter((post) => {
    if (options.savedOnly && !post.savedByMe) return false;
    if (options.mineOnly && (!options.userId || post.authorId !== options.userId)) {
      return false;
    }
    if (categoryId !== 'all' && post.categoryId !== categoryId) return false;
    if (query) {
      const haystack = [
        post.title,
        post.caption,
        post.authorName,
        post.categoryName,
        post.aiTool ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  if (sortBy === 'likes') {
    sorted.sort((a, b) => b.likesCount - a.likesCount);
  } else if (sortBy === 'trending') {
    sorted.sort(
      (a, b) => computePostTrendingScore(b) - computePostTrendingScore(a)
    );
  } else {
    sorted.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  return sorted;
}

export function formatRelativeTimePtBr(
  isoDate: string,
  nowMs = Date.now()
): string {
  const ts = new Date(isoDate).getTime();
  if (!Number.isFinite(ts)) return 'Recentemente';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'Agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `há ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ontem';
  if (diffDays < 30) return `há ${diffDays} dias`;
  return new Date(ts).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
  });
}

export function buildCommunityPostShareUrl(
  origin: string,
  postId: string,
  inviteCode?: string | null
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const params = new URLSearchParams();
  params.set('post', postId);
  const ref = (inviteCode ?? '').trim();
  if (ref) params.set('ref', ref);
  return `${cleanOrigin}/galeria?${params.toString()}`;
}

export function getAuthorInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'PF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
