import { Check, Clapperboard, Coins, Image as ImageIcon, Sparkles, User } from 'lucide-react';
import { Link } from 'react-router-dom';

export type PromptBarMode = 'foto' | 'video';

export interface PromptBarAspectOption {
  id: string;
  label: string;
}

interface PromptBarProps {
  mode: PromptBarMode;
  onModeChange: (mode: PromptBarMode) => void;
  prompt: string;
  onPromptChange: (value: string) => void;
  /** Rótulo do modelo efetivo da foto (ex.: "PromptFace Padrão"). */
  modelLabel: string;
  /** Custo em créditos da foto; null = vídeo em breve (sem custo). */
  costCredits: number | null;
  aspectRatio: string;
  onAspectRatioChange: (id: string) => void;
  aspectOptions: PromptBarAspectOption[];
  /** O usuário já tem uma foto de referência facial salva. */
  hasFace: boolean;
  onGenerate: () => void;
  generateDisabled?: boolean;
  generateLabel: string;
}

/**
 * Barra de prompt fixa embaixo (estilo estúdio): alternância Foto/Vídeo,
 * modelo, custo, formato e chip "Seu rosto". Ela NÃO gera nada sozinha —
 * o botão Gerar aciona o fluxo que já existe na página (ou navega para
 * o /criar); onde a geração ainda não existe, o botão mostra o estado
 * honesto "em breve" da página. Nada aqui simula fila ou progresso.
 */
export function PromptBar({
  mode,
  onModeChange,
  prompt,
  onPromptChange,
  modelLabel,
  costCredits,
  aspectRatio,
  onAspectRatioChange,
  aspectOptions,
  hasFace,
  onGenerate,
  generateDisabled = false,
  generateLabel,
}: PromptBarProps) {
  const isVideo = mode === 'video';

  return (
    <div className="sticky bottom-4 z-30 mx-auto max-w-3xl">
      <div className="rounded-2xl border border-slate-300 bg-white/95 p-2.5 shadow-2xl shadow-black/20 backdrop-blur-md dark:border-white/15 dark:bg-[#17171F]/95 dark:shadow-black/60">
        {/* Linha de controles: modo, modelo, custo, formato, rosto */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Tipo de criação"
            className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-white/5"
          >
            <button
              type="button"
              aria-pressed={!isVideo}
              onClick={() => onModeChange('foto')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                !isVideo
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#7C3AED] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Foto
            </button>
            <button
              type="button"
              aria-pressed={isVideo}
              onClick={() => onModeChange('video')}
              title="Criação de vídeos com o seu rosto — em breve"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                isVideo
                  ? 'bg-white text-slate-950 shadow-sm dark:bg-[#7C3AED] dark:text-white'
                  : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
              Vídeo
              <span className="rounded-full bg-[#7C3AED] px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-white">
                Em breve
              </span>
            </button>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-white/15 dark:bg-transparent dark:text-[#A1A1AA]">
            <Sparkles className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            <span className="max-w-28 truncate">{modelLabel}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-white/15 dark:bg-transparent dark:text-[#A1A1AA]">
            <Coins className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
            {costCredits === null ? 'Em breve' : `${costCredits} créditos`}
          </span>

          <select
            value={aspectRatio}
            onChange={(e) => onAspectRatioChange(e.target.value)}
            aria-label="Formato da imagem"
            title="Formato da imagem"
            className="rounded-full border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-white/15 dark:bg-transparent dark:text-[#A1A1AA]"
          >
            {aspectOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {hasFace ? (
            <span
              title="Sua foto de referência está ativa — a IA preserva o seu rosto"
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-600/40 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Seu rosto
            </span>
          ) : (
            <Link
              to="/perfil-visual"
              title="Adicione sua foto de referência para a IA preservar o seu rosto"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/50 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              Seu rosto — adicionar
            </Link>
          )}
        </div>

        {/* Linha do prompt + Gerar */}
        <form
          className="mt-2 flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onGenerate();
          }}
        >
          <label htmlFor="promptbar-input" className="sr-only">
            Descreva o que você quer criar
          </label>
          <input
            id="promptbar-input"
            type="text"
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            placeholder={
              isVideo
                ? 'Descreva o vídeo com o seu rosto…'
                : 'Descreva a foto que você quer criar…'
            }
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-950 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-white/15 dark:bg-[#0B0B10] dark:text-white dark:placeholder:text-[#71717A]"
          />
          <button
            type="submit"
            disabled={generateDisabled}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {generateLabel}
          </button>
        </form>
      </div>
    </div>
  );
}
