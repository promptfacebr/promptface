import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  ImagePlus,
  Send,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORIES } from '../shared/catalog';
import {
  COMMUNITY_AI_TOOLS,
  getAuthorInitials,
  type CommunityAiTool,
} from '../shared/communityFeed';
import { ButtonSpinner } from './ButtonSpinner';

export interface NewCommunityPostInput {
  title: string;
  caption: string;
  categoryId: string;
  aiTool: CommunityAiTool;
  imageUrl: string;
}

interface CommunityPostComposerProps {
  user: { id: string; name: string; email: string } | null;
  onPublish: (input: NewCommunityPostInput) => Promise<void> | void;
}

const MAX_UPLOAD_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

async function compressFileToDataUrl(file: File): Promise<string> {
  if (!ALLOWED_MIME.has(file.type)) {
    throw new Error('Formato não aceito. Envie uma imagem JPG, PNG ou WebP.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('A imagem passou de 6 MB. Escolha um arquivo menor.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxDim = 1080;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function CommunityPostComposer({
  user,
  onPublish,
}: CommunityPostComposerProps) {
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState('');
  const [caption, setCaption] = useState('');
  const [categoryId, setCategoryId] = useState<string>(CATEGORIES[0]?.id ?? 'luxo');
  const [aiTool, setAiTool] = useState<CommunityAiTool>('Gemini');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImageFile = useCallback(async (file: File) => {
    setError(null);
    setProcessingImage(true);
    try {
      const compressed = await compressFileToDataUrl(file);
      setImageUrl(compressed);
      setExpanded(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível processar esta foto.'
      );
    } finally {
      setProcessingImage(false);
    }
  }, []);

  useEffect(() => {
    if (!user || !expanded) return;
    const onWindowPaste = (event: globalThis.ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            event.preventDefault();
            void handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [user, expanded, handleImageFile]);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (!user) return;
    const file = e.dataTransfer.files?.[0];
    if (file) void handleImageFile(file);
  };

  const handlePasteInside = (e: ClipboardEvent<HTMLDivElement>) => {
    if (!user) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleImageFile(file);
          break;
        }
      }
    }
  };

  const resetForm = () => {
    setTitle('');
    setCaption('');
    setImageUrl(null);
    setError(null);
    setExpanded(false);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || submitting) return;
    if (!imageUrl) {
      setError('Adicione a foto gerada antes de publicar.');
      return;
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length < 3) {
      setError('Dê um título curto para a sua publicação (mínimo 3 caracteres).');
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await onPublish({
        title: cleanTitle,
        caption: caption.trim(),
        categoryId,
        aiTool,
        imageUrl,
      });
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Não foi possível publicar agora.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <section
        aria-label="Publicar na Galeria da Comunidade"
        className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
            <Camera className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-950 dark:text-white">
              Quer postar suas gerações aqui?
            </h2>
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
              Entre na sua conta gratuita para publicar fotos, curtir e comentar no feed.
            </p>
          </div>
        </div>
        <Link
          to="/login?modo=cadastro"
          state={{ from: '/galeria' }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#7C3AED]/20 hover:brightness-110 transition-all whitespace-nowrap shrink-0"
        >
          Entrar para postar
        </Link>
      </section>
    );
  }

  const initials = getAuthorInitials(user.name || user.email);

  return (
    <section
      aria-label="Publicar criação na Galeria"
      onPaste={handlePasteInside}
      className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-white/10 dark:bg-[#13121A] shadow-sm dark:shadow-none space-y-4"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-label="Selecionar foto para publicar"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Barra compacta estilo Facebook */}
      <div className="flex items-center gap-3">
        <div
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-xs font-bold text-white"
        >
          {initials}
        </div>
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex-1 min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-left text-xs sm:text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-[#0D0D14] dark:text-[#A1A1AA] dark:hover:bg-white/[0.05] dark:hover:text-white transition-colors truncate"
        >
          {expanded
            ? `Publicando como ${user.name || user.email}...`
            : 'Compartilhe uma foto que você criou com IA no PromptFace...'}
        </button>
        {!expanded && (
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              fileInputRef.current?.click();
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-violet-600/35 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-900 hover:bg-violet-100 hover:text-violet-950 dark:border-[#8B5CF6]/45 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE] dark:hover:bg-[#7C3AED]/25 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Postar foto</span>
            <span className="sm:hidden">Foto</span>
          </button>
        )}
      </div>

      {expanded && (
        <form onSubmit={handleSubmit} className="space-y-3.5 pt-2 border-t border-slate-100 dark:border-white/[0.06]">
          {/* Upload / Preview */}
          {imageUrl ? (
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-950">
              <img
                src={imageUrl}
                alt="Prévia da criação para publicar"
                className="w-full max-h-[340px] object-contain mx-auto"
              />
              <button
                type="button"
                onClick={() => setImageUrl(null)}
                aria-label="Remover foto selecionada"
                className="absolute right-2.5 top-2.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-black/75 text-white hover:bg-black transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                dragActive
                  ? 'border-[#8B5CF6] bg-violet-50/70 dark:bg-[#7C3AED]/15'
                  : 'border-slate-300 bg-slate-50/70 dark:border-white/15 dark:bg-[#0D0D14]'
              }`}
            >
              {processingImage ? (
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  <ButtonSpinner size="sm" />
                  <span>Preparando imagem...</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <Upload
                    className="mx-auto h-6 w-6 text-violet-700 dark:text-[#A855F7]"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-medium text-slate-800 dark:text-white">
                    Arraste uma foto, cole com Ctrl+V ou escolha do aparelho
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#71717A]">
                    JPG, PNG ou WebP até 6 MB
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 hover:text-slate-950 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:bg-white/10 dark:hover:text-white transition-colors"
                  >
                    <ImagePlus className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                    <span>Escolher foto</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-3">
              <label htmlFor="community-post-title" className="sr-only">
                Título da criação
              </label>
              <input
                id="community-post-title"
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título do resultado (ex.: Retrato editorial em São Paulo)"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white dark:placeholder:text-[#71717A]"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="community-post-caption" className="sr-only">
                Legenda ou dica da criação
              </label>
              <textarea
                id="community-post-caption"
                rows={2}
                maxLength={500}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Conte como você gerou, qual prompt usou ou qual ajuste fez no chatbot..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white dark:placeholder:text-[#71717A] resize-y"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="community-post-category"
                className="block text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA] mb-1"
              >
                Categoria
              </label>
              <select
                id="community-post-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-950 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="community-post-tool"
                className="block text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA] mb-1"
              >
                Onde foi gerada
              </label>
              <select
                id="community-post-tool"
                value={aiTool}
                onChange={(e) => setAiTool(e.target.value as CommunityAiTool)}
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-950 focus:border-[#8B5CF6] focus:outline-none dark:border-white/10 dark:bg-[#0B0B11] dark:text-white"
              >
                {COMMUNITY_AI_TOOLS.map((tool) => (
                  <option key={tool} value={tool}>
                    {tool}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:border-white/10 dark:bg-[#17171F] dark:text-[#A1A1AA] dark:hover:bg-white/10 dark:hover:text-white transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || processingImage}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-5 py-2 text-xs font-semibold text-white shadow-md shadow-[#7C3AED]/20 hover:brightness-110 disabled:opacity-60 transition-all"
            >
              {submitting ? (
                <ButtonSpinner size="xs" />
              ) : (
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{submitting ? 'Publicando...' : 'Publicar no feed'}</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
