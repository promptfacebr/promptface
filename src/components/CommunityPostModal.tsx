import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Heart,
  Lock,
  MessageCircle,
  Send,
  Share2,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import {
  formatRelativeTimePtBr,
  getAuthorInitials,
  type CommunityPost,
} from '../shared/communityFeed';
import { ImageWithFallback } from './ImageWithFallback';

interface CommunityPostModalProps {
  post: CommunityPost;
  currentUserId: string | null;
  canExtractPrompt: boolean;
  isLoggedIn: boolean;
  copiedPostId: string | null;
  whatsappShareUrl: string;
  onToggleLike: (post: CommunityPost) => void;
  onToggleSave: (post: CommunityPost) => void;
  onShareLink: (post: CommunityPost) => void;
  onAddComment: (postId: string, text: string) => void;
  onToggleCommentLike: (commentId: string) => void;
  onDeleteComment: (postId: string, commentId: string) => void;
  onUsePhotoForPrompt: (post: CommunityPost) => void;
  onClose: () => void;
}

export function CommunityPostModal({
  post,
  currentUserId,
  canExtractPrompt,
  isLoggedIn,
  copiedPostId,
  whatsappShareUrl,
  onToggleLike,
  onToggleSave,
  onShareLink,
  onAddComment,
  onToggleCommentLike,
  onDeleteComment,
  onUsePhotoForPrompt,
  onClose,
}: CommunityPostModalProps) {
  const [commentText, setCommentText] = useState('');
  const modalCommentInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = commentText.trim();
    if (!clean) return;
    onAddComment(post.id, clean);
    setCommentText('');
  };

  const handleReplyToAuthor = (authorName: string) => {
    const first = authorName.trim().split(/\s+/)[0] || authorName;
    setCommentText((prev) =>
      prev.startsWith(`@${first}`) ? prev : `@${first} ${prev}`.trimStart()
    );
    modalCommentInputRef.current?.focus();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Publicação "${post.title}"`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-6"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative flex w-full max-w-5xl max-h-[92vh] flex-col lg:flex-row overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-white/15 dark:bg-[#13121A] shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar visualização da publicação"
          className="absolute right-3 top-3 z-20 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#1B1A26]/95 dark:text-white dark:hover:bg-white/15 dark:hover:text-white transition-colors"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        {/* Foto em destaque */}
        <div className="lg:w-[58%] bg-slate-950 flex items-center justify-center overflow-hidden max-h-[45vh] lg:max-h-none">
          <ImageWithFallback
            src={post.imageUrl}
            alt={`Foto "${post.title}" por ${post.authorName}`}
            referrerPolicy="no-referrer"
            className="w-full h-full max-h-[45vh] lg:max-h-[92vh] object-contain"
          />
        </div>

        {/* Coluna lateral com detalhes, ações e comentários */}
        <div className="lg:w-[42%] flex flex-col min-h-0 flex-1">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-white/[0.06] space-y-3">
            <div className="flex items-center gap-3 pr-10">
              <div
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] text-xs font-bold text-white"
              >
                {getAuthorInitials(post.authorName)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="font-semibold text-slate-950 dark:text-white truncate">
                    {post.authorName}
                  </span>
                  {post.authorPlanBadge && (
                    <span className="text-[11px] font-semibold text-violet-700 dark:text-[#C4B5FD]">
                      · {post.authorPlanBadge}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] truncate">
                  {formatRelativeTimePtBr(post.createdAt)} · {post.categoryName}
                  {post.aiTool ? ` · ${post.aiTool}` : ''}
                </p>
              </div>
            </div>

            <div>
              <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                {post.title}
              </h2>
              {post.caption && (
                <p className="mt-1 text-sm text-slate-700 dark:text-[#D4D4D8] leading-relaxed">
                  {post.caption}
                </p>
              )}
            </div>

            {/* Ação principal: Usar esta foto para gerar o prompt */}
            <button
              type="button"
              onClick={() => onUsePhotoForPrompt(post)}
              className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                canExtractPrompt
                  ? 'bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white shadow-md shadow-[#7C3AED]/20 hover:brightness-110'
                  : 'border border-slate-300 bg-slate-50 text-slate-800 hover:border-violet-600 hover:bg-violet-50 hover:text-violet-950 dark:border-white/15 dark:bg-[#1B1A26] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-[#7C3AED]/20 dark:hover:text-white'
              }`}
            >
              {canExtractPrompt ? (
                <Wand2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Lock className="h-4 w-4 text-violet-700 dark:text-[#C4B5FD]" aria-hidden="true" />
              )}
              <span>
                {canExtractPrompt
                  ? 'Usar esta foto para gerar o prompt'
                  : isLoggedIn
                    ? 'Liberar geração de prompt por foto (PRO)'
                    : 'Entrar para gerar prompt desta foto'}
              </span>
            </button>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                aria-pressed={post.likedByMe}
                onClick={() => onToggleLike(post)}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  post.likedByMe
                    ? 'border-pink-600 bg-pink-50 text-pink-800 dark:border-[#EC4899] dark:bg-[#EC4899]/15 dark:text-[#F472B6]'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white'
                }`}
              >
                <Heart
                  className={`h-3.5 w-3.5 ${post.likedByMe ? 'fill-current' : ''}`}
                  aria-hidden="true"
                />
                <span className="font-mono-num">{post.likesCount}</span>
              </button>

              <button
                type="button"
                aria-pressed={Boolean(post.savedByMe)}
                onClick={() => onToggleSave(post)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
              >
                <Bookmark
                  className={`h-3.5 w-3.5 ${post.savedByMe ? 'fill-current text-violet-700 dark:text-[#C4B5FD]' : ''}`}
                  aria-hidden="true"
                />
                <span>{post.savedByMe ? 'Salvo' : 'Salvar'}</span>
              </button>

              <button
                type="button"
                onClick={() => onShareLink(post)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-[#1B1A26] dark:text-[#D4D4D8] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
              >
                {copiedPostId === post.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedPostId === post.id ? 'Copiado' : 'Link'}</span>
              </button>

              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-600/35 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 hover:text-emerald-950 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/50 dark:hover:text-white transition-colors"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>

          {/* Lista completa de comentários */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
            {post.comments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA] text-center py-6">
                Nenhum comentário ainda. Seja o primeiro a comentar!
              </p>
            ) : (
              post.comments.map((comment) => {
                const isOwn = Boolean(
                  currentUserId && comment.authorId === currentUserId
                );
                return (
                  <div key={comment.id} className="flex items-start gap-2.5">
                    <div
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700 dark:bg-white/10 dark:text-[#D4D4D8]"
                    >
                      {getAuthorInitials(comment.authorName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="rounded-2xl bg-slate-100 px-3 py-2 dark:bg-[#1B1A26]">
                        <p className="text-xs font-semibold text-slate-950 dark:text-white">
                          {comment.authorName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-800 dark:text-[#E4E4E7] break-words">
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
                        {isOwn && (
                          <button
                            type="button"
                            onClick={() => onDeleteComment(post.id, comment.id)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-rose-700 dark:text-[#A1A1AA] dark:hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>Excluir</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="p-3 sm:p-4 border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-2"
          >
            <label htmlFor={`modal-comment-${post.id}`} className="sr-only">
              Comentar nesta publicação
            </label>
            <input
              ref={modalCommentInputRef}
              id={`modal-comment-${post.id}`}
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
              aria-label="Enviar comentário"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 dark:bg-[#7C3AED] dark:hover:bg-[#8B5CF6] transition-colors"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
