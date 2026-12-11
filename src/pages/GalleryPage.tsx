import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Bookmark,
  Clock,
  Flame,
  Gift,
  Heart,
  Lock,
  MessageCircle,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  addCommunityComment,
  createCommunityPost,
  deleteCommunityComment,
  deleteCommunityPost,
  incrementCommunityPostShare,
  listCommunityFeedPosts,
  toggleCommunityCommentLike,
  toggleCommunityPostLike,
  toggleCommunityPostSave,
  uploadCommunityPostPhoto,
} from '../lib/db';
import { CATEGORIES } from '../shared/catalog';
import { saveInviteCode } from '../shared/invites';
import { buildWhatsAppShareUrl } from '../shared/socialShare';
import {
  imageUrlToFile,
  savePendingPhotoForPromptExtraction,
} from '../shared/communityPhotoHandoff';
import {
  buildCommunityPostShareUrl,
  canExtractPromptFromGalleryPhoto,
  filterAndSortCommunityPosts,
  loadCommunityFeedState,
  mergeCommunityPosts,
  resolveCategoryByIdOrName,
  saveCommunityFeedState,
  type CommunityComment,
  type CommunityFeedLocalState,
  type CommunityFeedSort,
  type CommunityPost,
} from '../shared/communityFeed';
import {
  CommunityPostComposer,
  type NewCommunityPostInput,
} from '../components/CommunityPostComposer';
import { CommunityFeedCard } from '../components/CommunityFeedCard';
import { CommunityPostModal } from '../components/CommunityPostModal';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
import { ImageWithFallback } from '../components/ImageWithFallback';

const INITIAL_VISIBLE_COUNT = 8;
const LOAD_MORE_STEP = 6;

export function GalleryPage() {
  const { user, config, effectivePlanId, isPlanOverrideActive } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [feedPosts, setFeedPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [likingIds, setLikingIds] = useState<string[]>([]);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);

  const [feedState, setFeedState] = useState<CommunityFeedLocalState>(() =>
    loadCommunityFeedState(user?.id ?? null)
  );

  const [sortBy, setSortBy] = useState<CommunityFeedSort>('recent');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [savedOnly, setSavedOnly] = useState(false);
  const [mineOnly, setMineOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INITIAL_VISIBLE_COUNT);
  const [activePostId, setActivePostId] = useState<string | null>(() =>
    searchParams.get('post')
  );

  // Captura eventual código de indicação compartilhado no link (?ref=...)
  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recarrega o estado salvo do feed ao trocar de conta
  useEffect(() => {
    setFeedState(loadCommunityFeedState(user?.id ?? null));
  }, [user?.id]);

  // Busca o feed real da comunidade (migração 32). Se o banco ainda não
  // tiver posts (ou a migração não estiver aplicada), a vitrine local
  // continua aparecendo como fallback — sem misturar com posts reais.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listCommunityFeedPosts();
        if (!cancelled) setFeedPosts(list);
      } catch {
        // Fallback silencioso para destaques e publicações locais.
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const updateFeedState = (
    updater: (prev: CommunityFeedLocalState) => CommunityFeedLocalState
  ) => {
    setFeedState((prev) => {
      const next = updater(prev);
      saveCommunityFeedState(next, user?.id ?? null);
      return next;
    });
  };

  const canExtractPrompt = canExtractPromptFromGalleryPhoto(
    effectivePlanId,
    user,
    isPlanOverrideActive
  );

  const allPosts = useMemo(() => {
    const deletedSet = new Set(feedState.deletedPostIds);
    const serverPosts = feedPosts.filter((post) => !deletedSet.has(post.id));
    // Posts locais antigos (localStorage) continuam visíveis; a vitrine
    // (seed) só entra quando ainda não há nenhum post real no banco.
    const localMerged = mergeCommunityPosts(
      [],
      feedState,
      serverPosts.length === 0 ? undefined : []
    );
    const serverIds = new Set(serverPosts.map((post) => post.id));
    return [
      ...serverPosts,
      ...localMerged.filter((post) => !serverIds.has(post.id)),
    ];
  }, [feedPosts, feedState]);

  const filteredPosts = useMemo(
    () =>
      filterAndSortCommunityPosts(allPosts, {
        categoryId: selectedCategory,
        searchQuery,
        sortBy,
        savedOnly,
        mineOnly,
        userId: user?.id ?? null,
      }),
    [allPosts, selectedCategory, searchQuery, sortBy, savedOnly, mineOnly, user?.id]
  );

  const visiblePosts = useMemo(
    () => filteredPosts.slice(0, visibleCount),
    [filteredPosts, visibleCount]
  );

  const topTrendingPosts = useMemo(
    () =>
      filterAndSortCommunityPosts(allPosts, {
        sortBy: 'trending',
      }).slice(0, 3),
    [allPosts]
  );

  const communityTotals = useMemo(() => {
    let likes = 0;
    let comments = 0;
    for (const p of allPosts) {
      likes += p.likesCount;
      comments += p.comments.length;
    }
    return {
      posts: allPosts.length,
      likes,
      comments,
    };
  }, [allPosts]);

  const savedCount = useMemo(
    () => allPosts.filter((p) => p.savedByMe).length,
    [allPosts]
  );

  const myPostsCount = useMemo(
    () => (user ? allPosts.filter((p) => p.authorId === user.id).length : 0),
    [allPosts, user]
  );

  const activeModalPost = useMemo(
    () => (activePostId ? allPosts.find((p) => p.id === activePostId) ?? null : null),
    [allPosts, activePostId]
  );

  const openPostModal = (post: CommunityPost) => {
    setActivePostId(post.id);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('post', post.id);
    setSearchParams(nextParams, { replace: true });
  };

  const closePostModal = () => {
    setActivePostId(null);
    if (searchParams.has('post')) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('post');
      setSearchParams(nextParams, { replace: true });
    }
  };

  const getAuthorPlanBadge = (): CommunityPost['authorPlanBadge'] => {
    if (!user) return undefined;
    if (effectivePlanId === 'premium') return 'PREMIUM';
    if (effectivePlanId === 'pro') return 'PRO';
    if (effectivePlanId === 'essencial') return 'Essencial';
    return undefined;
  };

  const handlePublishPost = async (input: NewCommunityPostInput) => {
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
      return;
    }
    const resolvedCat = resolveCategoryByIdOrName(input.categoryId);
    // Publicação real: sobe a foto pro bucket e cria o post no banco.
    // Se falhar, o erro sobe pro composer mostrar (nada fica só local).
    const file = await imageUrlToFile(input.imageUrl, input.title);
    const imagePath = await uploadCommunityPostPhoto(file);
    const created = await createCommunityPost({
      title: input.title,
      caption: input.caption,
      categoryId: resolvedCat.categoryId,
      categoryName: resolvedCat.categoryName,
      aiTool: input.aiTool,
      imagePath,
    });
    setFeedPosts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);

    setSortBy('recent');
    setSelectedCategory('all');
    setSavedOnly(false);
    setMineOnly(false);
    setSearchQuery('');

    addToast({
      variant: 'success',
      title: 'Publicação no ar!',
      description: 'Sua criação já está visível no feed da comunidade.',
    });
  };

  const handleToggleLike = async (post: CommunityPost) => {
    if (!user) {
      addToast({
        variant: 'info',
        title: 'Entre na sua conta para curtir',
        description: 'Faça login gratuito para curtir publicações da comunidade.',
      });
      navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
      return;
    }

    if (post.source === 'server') {
      if (likingIds.includes(post.id)) return;
      setLikingIds((prev) => [...prev, post.id]);
      const nextLiked = !post.likedByMe;
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === post.id
            ? {
                ...entry,
                likedByMe: nextLiked,
                likesCount: Math.max(0, entry.likesCount + (nextLiked ? 1 : -1)),
              }
            : entry
        )
      );
      try {
        const liked = await toggleCommunityPostLike(post.id);
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === post.id && entry.likedByMe !== liked
              ? {
                  ...entry,
                  likedByMe: liked,
                  likesCount: Math.max(0, entry.likesCount + (liked ? 1 : -1)),
                }
              : entry
          )
        );
      } catch (error) {
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === post.id
              ? {
                  ...entry,
                  likedByMe: post.likedByMe,
                  likesCount: post.likesCount,
                }
              : entry
          )
        );
        addToast({
          variant: 'info',
          title: 'Não foi possível curtir agora',
          description:
            error instanceof Error ? error.message : 'Tente novamente em instantes.',
        });
      } finally {
        setLikingIds((prev) => prev.filter((id) => id !== post.id));
      }
      return;
    }

    const nextLiked = !post.likedByMe;
    updateFeedState((prev) => {
      const currentDelta = prev.likeDeltaByPostId[post.id] ?? 0;
      return {
        ...prev,
        likedOverrides: {
          ...prev.likedOverrides,
          [post.id]: nextLiked,
        },
        likeDeltaByPostId: {
          ...prev.likeDeltaByPostId,
          [post.id]: currentDelta + (nextLiked ? 1 : -1),
        },
      };
    });
  };

  const handleToggleSave = async (post: CommunityPost) => {
    const isCurrentlySaved = Boolean(post.savedByMe);
    if (post.source === 'server') {
      if (!user) {
        addToast({
          variant: 'info',
          title: 'Entre na sua conta para salvar',
          description: 'Faça login gratuito para guardar publicações da comunidade.',
        });
        navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
        return;
      }
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === post.id ? { ...entry, savedByMe: !isCurrentlySaved } : entry
        )
      );
      try {
        const saved = await toggleCommunityPostSave(post.id);
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === post.id ? { ...entry, savedByMe: saved } : entry
          )
        );
        addToast({
          variant: 'info',
          title: saved ? 'Publicação salva!' : 'Removida dos salvos.',
        });
      } catch {
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === post.id ? { ...entry, savedByMe: isCurrentlySaved } : entry
          )
        );
        addToast({
          variant: 'info',
          title: 'Não foi possível salvar agora',
          description: 'Tente novamente em instantes.',
        });
      }
      return;
    }
    updateFeedState((prev) => {
      const nextSaved = isCurrentlySaved
        ? prev.savedPostIds.filter((id) => id !== post.id)
        : [...prev.savedPostIds, post.id];
      return {
        ...prev,
        savedPostIds: nextSaved,
      };
    });
    addToast({
      variant: 'info',
      title: isCurrentlySaved ? 'Removida dos salvos.' : 'Publicação salva!',
    });
  };

  const handleAddComment = async (postId: string, text: string) => {
    if (!user) {
      addToast({
        variant: 'info',
        title: 'Entre na sua conta para comentar',
        description: 'Acesse sua conta gratuita para participar das conversas no feed.',
      });
      navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
      return;
    }

    const targetPost = allPosts.find((post) => post.id === postId);
    const optimisticComment: CommunityComment = {
      id: `comment-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      postId,
      authorId: user.id,
      authorName: user.name?.trim() || user.email.split('@')[0] || 'Membro PromptFace',
      authorPlanBadge: getAuthorPlanBadge(),
      text,
      createdAt: new Date().toISOString(),
      likesCount: 0,
      likedByMe: false,
    };

    if (targetPost?.source === 'server') {
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === postId
            ? { ...entry, comments: [...entry.comments, optimisticComment] }
            : entry
        )
      );
      try {
        const saved = await addCommunityComment(postId, text);
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === postId
              ? {
                  ...entry,
                  comments: entry.comments.map((comment) =>
                    comment.id === optimisticComment.id
                      ? {
                          ...saved,
                          authorName: optimisticComment.authorName,
                          authorPlanBadge: optimisticComment.authorPlanBadge,
                        }
                      : comment
                  ),
                }
              : entry
          )
        );
        addToast({ variant: 'success', title: 'Comentário publicado!' });
      } catch (error) {
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === postId
              ? {
                  ...entry,
                  comments: entry.comments.filter(
                    (comment) => comment.id !== optimisticComment.id
                  ),
                }
              : entry
          )
        );
        addToast({
          variant: 'info',
          title: 'Não foi possível comentar agora',
          description:
            error instanceof Error ? error.message : 'Tente novamente em instantes.',
        });
      }
      return;
    }

    updateFeedState((prev) => ({
      ...prev,
      commentsByPostId: {
        ...prev.commentsByPostId,
        [postId]: [...(prev.commentsByPostId[postId] ?? []), optimisticComment],
      },
    }));

    addToast({
      variant: 'success',
      title: 'Comentário publicado!',
    });
  };

  const handleToggleCommentLike = async (commentId: string) => {
    if (!user) {
      addToast({
        variant: 'info',
        title: 'Entre na sua conta para curtir comentários',
      });
      navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
      return;
    }

    const ownerPost = feedPosts.find((post) =>
      post.comments.some((comment) => comment.id === commentId)
    );
    if (ownerPost) {
      const current = ownerPost.comments.find(
        (comment) => comment.id === commentId
      );
      const nextLiked = !current?.likedByMe;
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === ownerPost.id
            ? {
                ...entry,
                comments: entry.comments.map((comment) =>
                  comment.id === commentId
                    ? {
                        ...comment,
                        likedByMe: nextLiked,
                        likesCount: Math.max(
                          0,
                          comment.likesCount + (nextLiked ? 1 : -1)
                        ),
                      }
                    : comment
                ),
              }
            : entry
        )
      );
      try {
        await toggleCommunityCommentLike(commentId);
      } catch {
        setFeedPosts((prev) =>
          prev.map((entry) =>
            entry.id === ownerPost.id
              ? {
                  ...entry,
                  comments: entry.comments.map((comment) =>
                    comment.id === commentId && current
                      ? {
                          ...comment,
                          likedByMe: current.likedByMe,
                          likesCount: current.likesCount,
                        }
                      : comment
                  ),
                }
              : entry
          )
        );
      }
      return;
    }

    updateFeedState((prev) => {
      const exists = prev.likedCommentIds.includes(commentId);
      return {
        ...prev,
        likedCommentIds: exists
          ? prev.likedCommentIds.filter((id) => id !== commentId)
          : [...prev.likedCommentIds, commentId],
      };
    });
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!user) return;
    const ownerPost = feedPosts.find((post) => post.id === postId);
    if (ownerPost) {
      const removed = ownerPost.comments.find(
        (comment) => comment.id === commentId
      );
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === postId
            ? {
                ...entry,
                comments: entry.comments.filter(
                  (comment) => comment.id !== commentId
                ),
              }
            : entry
        )
      );
      try {
        await deleteCommunityComment(commentId);
        addToast({ variant: 'info', title: 'Comentário removido.' });
      } catch {
        if (removed) {
          setFeedPosts((prev) =>
            prev.map((entry) =>
              entry.id === postId
                ? { ...entry, comments: [...entry.comments, removed] }
                : entry
            )
          );
        }
        addToast({
          variant: 'info',
          title: 'Não foi possível excluir o comentário',
        });
      }
      return;
    }
    updateFeedState((prev) => ({
      ...prev,
      deletedCommentIds: prev.deletedCommentIds.includes(commentId)
        ? prev.deletedCommentIds
        : [...prev.deletedCommentIds, commentId],
    }));
    addToast({
      variant: 'info',
      title: 'Comentário removido.',
    });
  };

  const handleDeletePost = async (postId: string) => {
    if (!user) return;
    if (activePostId === postId) closePostModal();
    const serverPost = feedPosts.find((post) => post.id === postId);
    if (serverPost) {
      setFeedPosts((prev) => prev.filter((post) => post.id !== postId));
      try {
        await deleteCommunityPost(postId);
        addToast({ variant: 'info', title: 'Publicação removida.' });
      } catch {
        setFeedPosts((prev) => [serverPost, ...prev]);
        addToast({
          variant: 'info',
          title: 'Não foi possível excluir a publicação',
        });
      }
      return;
    }
    updateFeedState((prev) => ({
      ...prev,
      customPosts: prev.customPosts.filter((p) => p.id !== postId),
      deletedPostIds: prev.deletedPostIds.includes(postId)
        ? prev.deletedPostIds
        : [...prev.deletedPostIds, postId],
    }));
    addToast({
      variant: 'info',
      title: 'Publicação removida do seu feed.',
    });
  };

  const handleShareLink = async (post: CommunityPost) => {
    const shareUrl = buildCommunityPostShareUrl(
      window.location.origin,
      post.id,
      user?.inviteCode
    );
    const shareText = `Veja "${post.title}" na Galeria da Comunidade do PromptFace: ${shareUrl}`;

    if (post.source === 'server') {
      setFeedPosts((prev) =>
        prev.map((entry) =>
          entry.id === post.id
            ? { ...entry, sharesCount: entry.sharesCount + 1 }
            : entry
        )
      );
      void incrementCommunityPostShare(post.id)
        .then((total) => {
          setFeedPosts((prev) =>
            prev.map((entry) =>
              entry.id === post.id ? { ...entry, sharesCount: total } : entry
            )
          );
        })
        .catch(() => {
          // Contagem de compartilhamento é melhor esforço.
        });
    } else {
      updateFeedState((prev) => ({
        ...prev,
        shareDeltaByPostId: {
          ...prev.shareDeltaByPostId,
          [post.id]: (prev.shareDeltaByPostId[post.id] ?? 0) + 1,
        },
      }));
    }

    if (navigator.share) {
      try {
        await navigator.share({
          title: `PromptFace — ${post.title}`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback para copiar link
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedPostId(post.id);
      addToast({
        variant: 'success',
        title: 'Link copiado!',
        description: 'Envie para amigos ou grupos — seu código de convite vai junto.',
      });
      window.setTimeout(
        () => setCopiedPostId((prev) => (prev === post.id ? null : prev)),
        2400
      );
    } catch {
      addToast({
        variant: 'info',
        title: 'Copie o link da publicação',
        description: shareUrl,
      });
    }
  };

  const handleUsePhotoForPrompt = (post: CommunityPost) => {
    if (!user) {
      addToast({
        variant: 'info',
        title: 'Entre na sua conta para continuar',
        description: 'Acesse ou crie sua conta gratuita para usar fotos da galeria.',
      });
      navigate('/login?modo=cadastro', { state: { from: '/galeria' } });
      return;
    }

    if (!canExtractPrompt) {
      addToast({
        variant: 'info',
        title: 'Disponível nos planos PRO e PREMIUM',
        description:
          'Faça upgrade para PRO (10/mês) ou PREMIUM (ilimitado) e transforme qualquer foto do feed em prompt.',
      });
      navigate('/planos?destaque=foto-prompt');
      return;
    }

    savePendingPhotoForPromptExtraction({
      imageUrl: post.imageUrl,
      title: post.title,
      categoryName: post.categoryName,
    });
    navigate('/criar?modo=copiar&origem=galeria');
  };

  const getWhatsAppShareForPost = (post: CommunityPost) =>
    buildWhatsAppShareUrl({
      scenarioTitle: post.title,
      categoryName: post.categoryName,
      appUrl: buildCommunityPostShareUrl(
        window.location.origin,
        post.id,
        user?.inviteCode
      ),
    });

  const hasActiveFilters =
    selectedCategory !== 'all' ||
    searchQuery.trim() !== '' ||
    savedOnly ||
    mineOnly ||
    sortBy !== 'recent';

  const resetFilters = () => {
    setSortBy('recent');
    setSelectedCategory('all');
    setSearchQuery('');
    setSavedOnly(false);
    setMineOnly(false);
    setVisibleCount(INITIAL_VISIBLE_COUNT);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
      {/* Cabeçalho principal */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Feed da Comunidade PromptFace</span>
          </div>
          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white">
            Galeria da Comunidade
          </h1>
          <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed max-w-2xl">
            Publique suas melhores criações, troque dicas nos comentários, curta e
            compartilhe. Assinantes PRO e PREMIUM podem extrair o prompt pronto de
            qualquer foto em 1 clique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/prompts"
            className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
          >
            <span>Explorar prompts</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Layout 2 colunas no desktop / coluna única no mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna principal do Feed */}
        <main className="lg:col-span-8 space-y-5 min-w-0">
          <CommunityPostComposer user={user} onPublish={handlePublishPost} />

          {/* Barra de ordenação, filtro rápido e busca */}
          <section
            aria-label="Filtrar e ordenar publicações"
            className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none space-y-3"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'recent', label: 'Mais recentes', icon: Clock },
                  { id: 'trending', label: 'Em alta', icon: Flame },
                  { id: 'likes', label: 'Mais curtidas', icon: Heart },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = sortBy === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSortBy(tab.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-violet-600 text-white dark:bg-[#7C3AED] dark:text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                aria-pressed={savedOnly}
                onClick={() => {
                  setSavedOnly((v) => !v);
                  setMineOnly(false);
                }}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  savedOnly
                    ? 'bg-violet-600 text-white dark:bg-[#7C3AED] dark:text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  Salvos{savedCount > 0 ? ` (${savedCount})` : ''}
                </span>
              </button>

              {user && (
                <button
                  type="button"
                  aria-pressed={mineOnly}
                  onClick={() => {
                    setMineOnly((v) => !v);
                    setSavedOnly(false);
                  }}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mineOnly
                      ? 'bg-violet-600 text-white dark:bg-[#7C3AED] dark:text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200 hover:text-slate-950 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                  }`}
                >
                  <span>
                    Meus posts{myPostsCount > 0 ? ` (${myPostsCount})` : ''}
                  </span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="relative sm:col-span-7">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-[#71717A]"
                  aria-hidden="true"
                />
                <label htmlFor="gallery-feed-search" className="sr-only">
                  Buscar na galeria
                </label>
                <input
                  id="gallery-feed-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por título, legenda, IA ou autor..."
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-8 py-2 text-xs sm:text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white dark:placeholder:text-[#71717A]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Limpar busca"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="relative sm:col-span-5">
                <SlidersHorizontal
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500 dark:text-[#A1A1AA]"
                  aria-hidden="true"
                />
                <label htmlFor="gallery-feed-category" className="sr-only">
                  Filtrar por categoria
                </label>
                <select
                  id="gallery-feed-category"
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 pl-8 pr-3 py-2 text-xs sm:text-sm text-slate-950 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white"
                >
                  <option value="all">Todas as categorias</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                  <option value="custom">Comunidade / Personalizados</option>
                </select>
              </div>
            </div>
          </section>

          {/* Feed */}
          {loading ? (
            <MediaCardSkeletonGrid
              count={3}
              aspectClassName="aspect-[4/3]"
              columnsClassName="grid-cols-1"
              showFooterLines
              showActionBar
              testId="gallery-skeleton-grid"
            />
          ) : visiblePosts.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#13121A] p-8 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-950 dark:text-white">
                {mineOnly
                  ? 'Você ainda não publicou nenhuma foto no feed'
                  : savedOnly
                    ? 'Nenhuma publicação salva ainda'
                    : 'Nenhuma publicação encontrada com esse filtro'}
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA] max-w-md mx-auto">
                {mineOnly
                  ? 'Use o espaço acima para postar sua primeira criação e receber feedback da comunidade.'
                  : savedOnly
                    ? 'Clique no ícone de salvar no topo de qualquer publicação para guardá-la aqui.'
                    : 'Tente limpar a busca ou escolher outra categoria.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#1B1A26] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                >
                  Limpar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {visiblePosts.map((post) => (
                <CommunityFeedCard
                  key={post.id}
                  post={post}
                  currentUserId={user?.id ?? null}
                  canExtractPrompt={canExtractPrompt}
                  isLoggedIn={Boolean(user)}
                  liking={likingIds.includes(post.id)}
                  copiedPostId={copiedPostId}
                  whatsappShareUrl={getWhatsAppShareForPost(post)}
                  onToggleLike={handleToggleLike}
                  onToggleSave={handleToggleSave}
                  onShareLink={handleShareLink}
                  onAddComment={handleAddComment}
                  onToggleCommentLike={handleToggleCommentLike}
                  onDeleteComment={handleDeleteComment}
                  onDeletePost={handleDeletePost}
                  onUsePhotoForPrompt={handleUsePhotoForPrompt}
                  onOpenDetail={openPostModal}
                />
              ))}

              {filteredPosts.length > visiblePosts.length && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + LOAD_MORE_STEP)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                  >
                    <span>
                      Carregar mais ({filteredPosts.length - visiblePosts.length} restantes)
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        {/* Coluna lateral (Desktop sticky / abaixo do feed no Mobile) */}
        <aside
          aria-label="Resumo e atalhos da comunidade"
          className="lg:col-span-4 space-y-4 lg:sticky lg:top-20"
        >
          {/* Card: Gerar prompt a partir de qualquer foto */}
          <section className="rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-50 via-white to-pink-50/60 p-5 dark:border-[#8B5CF6]/30 dark:from-[#1A1528] dark:via-[#13121A] dark:to-[#191220] space-y-3">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-white">
                {canExtractPrompt ? (
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  Extrair prompt de qualquer foto
                </h2>
                <p className="text-[11px] font-medium text-violet-700 dark:text-[#C4B5FD]">
                  {canExtractPrompt
                    ? 'Liberado no seu plano'
                    : 'Recurso dos planos PRO e PREMIUM'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-[#D4D4D8] leading-relaxed">
              Gostou da luz, roupa ou estilo de uma criação? Clique em{' '}
              <strong>Gerar prompt</strong> no card para abrir a análise da cena pronta
              para usar com o seu rosto.
            </p>

            {canExtractPrompt ? (
              <Link
                to="/criar?modo=copiar"
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-700 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6] transition-colors"
              >
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir Criar prompt</span>
              </Link>
            ) : (
              <Link
                to={user ? '/planos?destaque=foto-prompt' : '/login?modo=cadastro'}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-4 py-2 text-xs font-semibold text-white hover:brightness-110 transition-all"
              >
                <span>{user ? 'Conhecer planos PRO' : 'Criar conta gratuita'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </section>

          {/* Card: Destaques em alta no feed */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none space-y-4">
            <div className="space-y-0.5">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="h-4 w-4 text-violet-700 dark:text-[#A855F7]"
                  aria-hidden="true"
                />
                <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
                  Em alta na semana
                </h2>
              </div>
              <p className="font-mono-num text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                {communityTotals.posts} publicações · {communityTotals.likes} curtidas ·{' '}
                {communityTotals.comments} comentários
              </p>
            </div>

            <div className="space-y-2.5">
              {topTrendingPosts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openPostModal(item)}
                  className="w-full flex items-center gap-3 rounded-xl p-2 text-left hover:bg-slate-50 hover:text-slate-950 dark:hover:bg-white/[0.04] dark:hover:text-white transition-colors"
                >
                  <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                    <ImageWithFallback
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-950 dark:text-white">
                      {item.title}
                    </p>
                    <p className="truncate text-[11px] text-slate-600 dark:text-[#A1A1AA]">
                      {item.authorName} · {item.likesCount} curtidas ·{' '}
                      {item.comments.length} coment.
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Card: Comunidade WhatsApp e Convites */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none space-y-2.5">
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white">
              Conecte-se com criadores
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
              Troque prompts no grupo oficial e indique amigos para ganhar recompensas.
            </p>
            <div className="flex flex-col gap-2 pt-1">
              {config.whatsappGroupUrl && (
                <a
                  href={config.whatsappGroupUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-emerald-600/35 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 hover:text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/50 dark:hover:text-white transition-colors"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Grupo VIP no WhatsApp</span>
                </a>
              )}
              <Link
                to="/convites"
                className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#1B1A26] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
              >
                <Gift className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Programa de convites</span>
              </Link>
            </div>
          </section>
        </aside>
      </div>

      {/* Modal ampliado da publicação */}
      {activeModalPost && (
        <CommunityPostModal
          post={activeModalPost}
          currentUserId={user?.id ?? null}
          canExtractPrompt={canExtractPrompt}
          isLoggedIn={Boolean(user)}
          copiedPostId={copiedPostId}
          whatsappShareUrl={getWhatsAppShareForPost(activeModalPost)}
          onToggleLike={handleToggleLike}
          onToggleSave={handleToggleSave}
          onShareLink={handleShareLink}
          onAddComment={handleAddComment}
          onToggleCommentLike={handleToggleCommentLike}
          onDeleteComment={handleDeleteComment}
          onUsePhotoForPrompt={handleUsePhotoForPrompt}
          onClose={closePostModal}
        />
      )}
    </div>
  );
}
