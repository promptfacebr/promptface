import { useRef, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Heart,
  Lock,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  formatRelativeTimePtBr,
  getAuthorInitials,
  type CommunityPost,
} from '../shared/communityFeed';
import { ButtonSpinner } from './ButtonSpinner';
import { ImageWithFallback } from './ImageWithFallback';

interface CommunityFeedCardProps {
  post: CommunityPost;
  currentUserId: string | null;
  canExtractPrompt: boolean;
  isLoggedIn: boolean;
  liking: boolean;
  copiedPostId: string | null;
  whatsappShareUrl: string;
  onToggleLike: (post: CommunityPost) => void;
  onToggleSave: (post: CommunityPost) => void;
  onShareLink: (post: CommunityPost) => void;
  onAddComment: (postId: string, text: string) => void;
  onToggleCommentLike: (commentId: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onDeletePost: (postId: string) => void;
  onUsePhotoForPrompt: (post: CommunityPost) => void;
  onOpenDetail: (post: CommunityPost) => void;
}

export function CommunityFeedCard({
  post,
  currentUserId,
  canExtractPrompt,
  isLoggedIn,
  liking,
  copiedPostId,
  whatsappShareUrl,
  onToggleLike,
  onToggleSave,
  onShareLink,
  onAddComment,
  onToggleCommentLike,
  onDeleteComment,
  onDeletePost,
  onUsePhotoForPrompt,
  onOpenDetail,
}: CommunityFeedCardProps) {
  const [commentsExpanded, setCommentsExpanded] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  const isOwnPost = Boolean(currentUserId && post.authorId === currentUserId);
  const initials = getAuthorInitials(post.authorName);
  const relativeTime = formatRelativeTimePtBr(post.createdAt);
  const visibleComments = commentsExpanded
    ? post.comments
    : post.comments.slice(-2);
  const hiddenCommentsCount = Math.max(0, post.comments.length - visibleComments.length);
  const isLongCaption = post.caption.length > 180;

  const handleCommentSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean) return;
    onAddComment(post.id, clean);
    setCommentText('');
    setCommentsExpanded(true);
  };

  const handleReplyToAuthor = (authorName: string) => {
    const first = authorName.trim().split(/\s+/)[0] || authorName;
    setCommentText((prev) =>
      prev.startsWith(`@${first}`) ? prev : `@${first} ${prev}`.trimStart()
    );
    commentInputRef.current?.focus();
  };

  return (
    <article
      data-testid={`community-post-${post.id}`}
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none overflow-hidden"
    >
      {/* Cabeçalho do autor */}
      <header className="flex items-start justify-between gap-3 px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
        <div className="flex items-center gap-3 min-w-0">
          <div
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-xs font-bold text-white"
          >
            {initials}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
              <span className="font-semibold text-slate-950 dark:text-white truncate">
                {post.authorName}
              </span>
              {post.authorPlanBadge && (
                <>
                  <span aria-hidden="true" className="text-slate-400 dark:text-[#71717A]">
                    ·
                  </span>
                  <span className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD]">
                    {post.authorPlanBadge}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA] truncate">
              <span>{relativeTime}</span>
              <span aria-hidden="true"> · </span>
              <span>{post.categoryName}</span>
              {post.aiTool && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span>{post.aiTool}</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-pressed={Boolean(post.savedByMe)}
            aria-label={
              post.savedByMe
                ? `Remover "${post.title}" dos salvos`
                : `Salvar "${post.title}"`
            }
            onClick={() => onToggleSave(post)}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
              post.savedByMe
                ? 'text-violet-700 bg-violet-50 hover:bg-violet-100 hover:text-violet-900 dark:text-[#C4B5FD] dark:bg-[#7C3AED]/20 dark:hover:bg-[#7C3AED]/30 dark:hover:text-white'
                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white'
            }`}
          >
            <Bookmark
              className={`h-4 w-4 ${post.savedByMe ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>
          {isOwnPost && (
            <button
              type="button"
              aria-label={`Excluir publicação "${post.title}"`}
              onClick={() => onDeletePost(post.id)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-[#A1A1AA] dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition-colors"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {/* Título e texto do post */}
      <div className="px-4 pb-3 sm:px-5 space-y-1">
        <h2 className="font-display text-base sm:text-lg font-bold text-slate-950 dark:text-white leading-snug">
          {post.title}
        </h2>
        {post.caption && (
          <p className="text-sm text-slate-700 dark:text-[#D4D4D8] leading-relaxed">
            {isLongCaption && !captionExpanded
              ? `${post.caption.slice(0, 180)}... `
              : post.caption}
            {isLongCaption && (
              <button
                type="button"
                onClick={() => setCaptionExpanded((v) => !v)}
                className="font-semibold text-violet-700 hover:underline dark:text-[#C4B5FD] dark:hover:text-white"
              >
                {captionExpanded ? 'Ver menos' : 'Ver mais'}
              </button>
            )}
          </p>
        )}
      </div>

      {/* Mídia principal (clicável para abrir detalhe/comentários em tela cheia) */}
      <button
        type="button"
        onClick={() => onOpenDetail(post)}
        aria-label={`Ampliar publicação "${post.title}"`}
        className="block w-full bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B5CF6] group overflow-hidden"
      >
        <ImageWithFallback
          src={post.imageUrl}
          alt={`Criação "${post.title}" publicada por ${post.authorName}`}
          referrerPolicy="no-referrer"
          showSkeleton
          className="w-full max-h-[540px] object-cover object-top transition-transform duration-300 group-hover:scale-[1.015]"
        />
      </button>

      {/* Resumo de engajamento */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 text-xs text-slate-600 dark:text-[#A1A1AA] border-b border-slate-100 dark:border-white/[0.06]">
        <div className="flex items-center gap-3">
          <span className="font-mono-num">
            {post.likesCount} {post.likesCount === 1 ? 'curtida' : 'curtidas'}
          </span>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={() => {
              setCommentsExpanded((v) => !v);
              commentInputRef.current?.focus();
            }}
            className="font-mono-num hover:underline hover:text-slate-950 dark:hover:text-white"
          >
            {post.comments.length}{' '}
            {post.comments.length === 1 ? 'comentário' : 'comentários'}
          </button>
        </div>
        <span className="font-mono-num">
          {post.sharesCount}{' '}
          {post.sharesCount === 1 ? 'compartilhamento' : 'compartilhamentos'}
        </span>
      </div>

      {/* Barra de ações (Curtir, Comentar, Compartilhar, Gerar prompt) */}
      <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 px-3 py-2 sm:px-4 border-b border-slate-100 dark:border-white/[0.06]">
        <button
          type="button"
          disabled={liking}
          aria-pressed={post.likedByMe}
          aria-label={
            post.likedByMe
              ? `Remover curtida de "${post.title}"`
              : `Curtir "${post.title}"`
          }
          onClick={() => onToggleLike(post)}
          className={`inline-flex min-h-[42px] sm:flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            post.likedByMe
              ? 'bg-pink-50 text-pink-700 hover:bg-pink-100 hover:text-pink-900 dark:bg-[#EC4899]/15 dark:text-[#F472B6] dark:hover:bg-[#EC4899]/25 dark:hover:text-white'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#D4D4D8] dark:hover:bg-white/[0.06] dark:hover:text-white'
          }`}
        >
          {liking ? (
            <ButtonSpinner size="xs" />
          ) : (
            <Heart
              className={`h-4 w-4 ${post.likedByMe ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          )}
          <span>{post.likedByMe ? 'Curtiu' : 'Curtir'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setCommentsExpanded(true);
            commentInputRef.current?.focus();
          }}
          className="inline-flex min-h-[42px] sm:flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#D4D4D8] dark:hover:bg-white/[0.06] dark:hover:text-white transition-colors whitespace-nowrap"
        >
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          <span>Comentar</span>
        </button>

        <button
          type="button"
          aria-expanded={shareMenuOpen}
          onClick={() => setShareMenuOpen((v) => !v)}
          className="inline-flex min-h-[42px] sm:flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-[#D4D4D8] dark:hover:bg-white/[0.06] dark:hover:text-white transition-colors whitespace-nowrap"
        >
          {copiedPostId === post.id ? (
            <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Share2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{copiedPostId === post.id ? 'Copiado' : 'Compartilhar'}</span>
        </button>

        <button
          type="button"
          data-testid={`use-photo-prompt-${post.id}`}
          onClick={() => onUsePhotoForPrompt(post)}
          className={`inline-flex min-h-[42px] sm:flex-[1.25] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
            canExtractPrompt
              ? 'bg-violet-600 text-white hover:bg-violet-700 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6] shadow-sm'
              : 'border border-slate-200 bg-slate-50 text-slate-700 hover:border-violet-500 hover:text-violet-900 hover:bg-violet-50 dark:border-white/10 dark:bg-[#191824] dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6] dark:hover:text-white dark:hover:bg-[#7C3AED]/15'
          }`}
        >
          {canExtractPrompt ? (
            <Wand2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <Lock className="h-3.5 w-3.5 shrink-0 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
          )}
          <span>
            {canExtractPrompt
              ? 'Gerar prompt'
              : isLoggedIn
                ? 'Gerar prompt · PRO'
                : 'Gerar prompt'}
          </span>
        </button>
      </div>

      {/* Opções rápidas de compartilhamento */}
      {shareMenuOpen && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 sm:px-5 bg-slate-50 dark:bg-[#0D0D14] border-b border-slate-100 dark:border-white/[0.06]">
          <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">
            Compartilhar esta publicação:
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onShareLink(post);
                setShareMenuOpen(false);
              }}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copiar link</span>
            </button>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setShareMenuOpen(false)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-600/35 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 hover:text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/50 dark:hover:text-white transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>WhatsApp</span>
            </a>
          </div>
        </div>
      )}

      {/* Comentários inline estilo Facebook */}
      <div className="px-4 py-3 sm:px-5 space-y-3">
        {hiddenCommentsCount > 0 && !commentsExpanded && (
          <button
            type="button"
            onClick={() => setCommentsExpanded(true)}
            className="text-xs font-semibold text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white"
          >
            Ver todos os {post.comments.length} comentários
          </button>
        )}

        {visibleComments.length > 0 && (
          <ul className="space-y-2.5" aria-label="Comentários">
            {visibleComments.map((comment) => {
              const isOwnComment = Boolean(
                currentUserId && comment.authorId === currentUserId
              );
              return (
                <li key={comment.id} className="flex items-start gap-2.5">
                  <div
                    aria-hidden="true"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-[#D4D4D8] mt-0.5"
                  >
                    {getAuthorInitials(comment.authorName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="rounded-2xl bg-slate-100 px-3 py-2 dark:bg-[#1B1A26]">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="font-semibold text-slate-950 dark:text-white">
                          {comment.authorName}
                        </span>
                        {comment.authorPlanBadge && (
                          <span className="text-[10px] font-semibold text-violet-700 dark:text-[#C4B5FD]">
                            · {comment.authorPlanBadge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs sm:text-sm text-slate-800 dark:text-[#E4E4E7] break-words">
                        {comment.text}
                      </p>
                    </div>
                    <div className="mt-1 flex items-center gap-3 px-2 text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                      <span>{formatRelativeTimePtBr(comment.createdAt)}</span>
                      <button
                        type="button"
                        onClick={() => onToggleCommentLike(comment.id)}
                        className={`font-semibold hover:underline ${
                          comment.likedByMe
                            ? 'text-pink-700 dark:text-[#F472B6]'
                            : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                        }`}
                      >
                        Curtir
                        {comment.likesCount > 0 ? ` (${comment.likesCount})` : ''}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReplyToAuthor(comment.authorName)}
                        className="font-semibold text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white hover:underline"
                      >
                        Responder
                      </button>
                      {isOwnComment && (
                        <button
                          type="button"
                          onClick={() => onDeleteComment(post.id, comment.id)}
                          className="font-semibold text-slate-500 hover:text-rose-700 dark:text-[#A1A1AA] dark:hover:text-rose-300 hover:underline"
                        >
                          Excluir
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
          <label htmlFor={`comment-input-${post.id}`} className="sr-only">
            Escreva um comentário em {post.title}
          </label>
          <input
            ref={commentInputRef}
            id={`comment-input-${post.id}`}
            type="text"
            maxLength={350}
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder={
              isLoggedIn
                ? 'Escreva um comentário...'
                : 'Entre na conta para comentar...'
            }
            className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white dark:placeholder:text-[#71717A]"
          />
          <button
            type="submit"
            aria-label={`Enviar comentário em "${post.title}"`}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6] transition-colors"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </article>
  );
}
