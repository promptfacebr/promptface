import { ArrowUp, Check, Clapperboard, Image as ImageIcon, SlidersHorizontal, User } from 'lucide-react';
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
 * Barra de prompt estilo estúdio: entrada do prompt em cima e controles
 * compactos embaixo (Foto/Vídeo, modelo, formato, "Seu rosto" e botão Gerar).
 * Fica fixa na base apenas em telas maiores (`md:sticky md:bottom-4`) para
 * nunca bloquear a leitura ou criação no celular.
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
    <div className="md:sticky md:bottom-4 z-30 mx-auto max-w-4xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onGenerate();
        }}
        className="rounded-2xl border border-slate-300/90 bg-white/95 p-3 shadow-xl shadow-slate-900/10 backdrop-blur-md dark:border-white/12 dark:bg-[#13121A]/95 dark:shadow-black/60"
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
              ? 'Criação de vídeo chega na Fase 3 (em breve)…'
              : 'Descreva a foto que você quer criar…'
          }
          className="w-full bg-transparent px-1.5 py-1.5 text-sm text-slate-950 placeholder:text-slate-400 focus-visible:outline-none dark:text-white dark:placeholder:text-[#71717A]"
        />

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5 dark:border-white/10">
          {/* Controles à esquerda */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <div
              role="group"
              aria-label="Tipo de criação"
              className="inline-flex rounded-xl bg-slate-100 p-0.5 dark:bg-white/[0.06]"
            >
              <button
                type="button"
                aria-pressed={!isVideo}
                onClick={() => onModeChange('foto')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                  !isVideo
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                  isVideo
                    ? 'bg-white text-slate-950 shadow-xs dark:bg-[#7C3AED] dark:text-white'
                    : 'text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                <Clapperboard className="h-3.5 w-3.5" aria-hidden="true" />
                Vídeo
                <span className="rounded bg-violet-600/15 px-1 py-px text-[9px] font-bold uppercase tracking-wider text-violet-700 dark:bg-white/15 dark:text-[#E9D5FF]">
                  Em breve
                </span>
              </button>
            </div>

            <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#D4D4D8]">
              <SlidersHorizontal className="h-3.5 w-3.5 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
              <span className="max-w-32 truncate">{modelLabel}</span>
            </span>

            <select
              value={aspectRatio}
              onChange={(e) => onAspectRatioChange(e.target.value)}
              aria-label="Formato da imagem"
              title="Formato da imagem"
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] dark:border-white/10 dark:bg-[#191824] dark:text-[#D4D4D8]"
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
                className="inline-flex items-center gap-1 rounded-xl border border-violet-500/35 bg-violet-500/10 px-2.5 py-1 text-xs font-medium text-violet-800 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#DDD6FE]"
              >
                <User className="h-3 w-3" aria-hidden="true" />
                Seu rosto
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              </span>
            ) : (
              <Link
                to="/perfil-visual"
                title="Adicione sua foto de referência para a IA preservar o seu rosto"
                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/45 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-500/20 dark:text-amber-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                <User className="h-3 w-3" aria-hidden="true" />
                Adicionar rosto
              </Link>
            )}
          </div>

          {/* Custo + botão Gerar à direita */}
          <div className="flex items-center gap-2.5 ml-auto">
            <span className="text-xs font-medium text-slate-500 dark:text-[#A1A1AA] font-mono-num">
              {costCredits === null ? 'Fase 3 (em breve)' : `${costCredits} créditos por foto`}
            </span>
            <button
              type="submit"
              disabled={generateDisabled}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#A855F7] px-4 py-2 text-xs font-semibold text-white shadow-md shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <span>{generateLabel}</span>
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
