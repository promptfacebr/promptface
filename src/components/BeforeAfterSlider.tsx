import React, { useId, useRef, useState } from 'react';
import { MoveHorizontal, RefreshCw } from 'lucide-react';
import { BEFORE_AFTER_PAIRS } from '../shared/catalog';
import { ImageWithFallback } from './ImageWithFallback';

export interface ImageCompareSliderProps {
  title: string;
  beforeImage: string;
  afterImage: string;
  beforeLabel?: string;
  afterLabel?: string;
  beforeClassName?: string;
  afterClassName?: string;
  afterStyle?: React.CSSProperties;
  aspectClassName?: string;
  objectPositionClass?: string;
}

export function ImageCompareSlider({
  title,
  beforeImage,
  afterImage,
  beforeLabel = 'Antes',
  afterLabel = 'Depois',
  beforeClassName = '',
  afterClassName = '',
  afterStyle,
  aspectClassName = 'aspect-[3/4]',
  objectPositionClass = 'object-cover object-top',
}: ImageCompareSliderProps) {
  const [position, setPosition] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputId = useId();
  // Estado do gesto: no touch o arraste só começa quando o movimento é
  // claramente horizontal — um gesto vertical é rolagem da página e o
  // navegador assume (touch-action: pan-y). Sem isso o comparador
  // travava a rolagem no celular.
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    active: boolean;
    decided: boolean;
  } | null>(null);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(95, Math.max(5, Math.round(pct))));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') {
      // Mouse não tem rolagem por arraste: arraste imediato.
      dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: true, decided: true };
      e.currentTarget.setPointerCapture(e.pointerId);
      updateFromClientX(e.clientX);
      return;
    }
    dragRef.current = { pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: false, decided: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    if (e.pointerType === 'mouse') {
      if (e.buttons !== 1) return;
      updateFromClientX(e.clientX);
      return;
    }
    if (!st.decided) {
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        st.decided = true;
        st.active = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      } else if (Math.abs(dy) > 10) {
        // Gesto vertical: é rolagem, não arraste — deixa o navegador rolar.
        st.decided = true;
        st.active = false;
      }
      return;
    }
    if (st.active) updateFromClientX(e.clientX);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) dragRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className={`relative ${aspectClassName} w-full overflow-hidden select-none touch-pan-y cursor-ew-resize bg-[#08080C]`}
    >
      {/* After image (full) */}
      <ImageWithFallback
        src={afterImage}
        alt={`${title} — ${afterLabel}`}
        draggable={false}
        style={afterStyle}
        className={`absolute inset-0 w-full h-full ${objectPositionClass} ${afterClassName}`}
      />

      {/* Before image (clipped) */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
      >
        <ImageWithFallback
          src={beforeImage}
          alt={`${title} — ${beforeLabel}`}
          draggable={false}
          className={`absolute inset-0 w-full h-full ${objectPositionClass} ${beforeClassName}`}
        />
      </div>

      {/* Scrims and clear labels */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#08080C]/70 to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#08080C]/85 via-[#08080C]/35 to-transparent" />
      <div className="pointer-events-none absolute top-3 left-3 text-[11px] font-semibold tracking-wide text-white bg-[#08080C]/80 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/15 shadow-sm">
        {beforeLabel}
      </div>
      <div className="pointer-events-none absolute top-3 right-3 text-[11px] font-semibold tracking-wide text-white bg-gradient-to-r from-[#7C3AED]/90 to-[#EC4899]/90 backdrop-blur-md px-2.5 py-1 rounded-lg border border-white/20 shadow-sm">
        {afterLabel}
      </div>

      <div className="pointer-events-none absolute bottom-3 inset-x-3 flex justify-center">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#08080C]/75 backdrop-blur-md border border-white/10 px-2.5 py-1 text-[11px] font-medium text-white/90">
          <MoveHorizontal className="w-3 h-3 text-[#C4B5FD]" aria-hidden="true" />
          <span>Arraste para comparar</span>
        </span>
      </div>

      {/* Divider line & handle */}
      <div
        className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/95 shadow-[0_0_12px_rgba(255,255,255,0.65)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] border-2 border-white flex items-center justify-center shadow-[0_6px_20px_rgba(124,58,237,0.55)]">
          <MoveHorizontal className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
      </div>

      {/* Accessible range control */}
      <label className="sr-only" htmlFor={inputId}>
        Comparar antes e depois: {title}
      </label>
      <input
        id={inputId}
        type="range"
        min={5}
        max={95}
        value={position}
        onChange={(e) => setPosition(Number(e.target.value))}
        className="sr-only"
      />
    </div>
  );
}

export function BeforeAfterShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const activePair = BEFORE_AFTER_PAIRS[activeIndex] ?? BEFORE_AFTER_PAIRS[0];

  const handleCycleNext = () => {
    setActiveIndex((prev) => (prev + 1) % BEFORE_AFTER_PAIRS.length);
  };

  return (
    <article
      data-testid="before-after-showcase"
      className="mx-auto max-w-5xl rounded-3xl border border-slate-300 dark:border-white/12 pf-card-surface overflow-hidden grid grid-cols-1 lg:grid-cols-12 shadow-xl shadow-slate-900/5 dark:shadow-[#7C3AED]/10"
    >
      <div className="lg:col-span-6 bg-[#08080C]">
        <ImageCompareSlider
          key={activePair.id}
          title={activePair.title}
          beforeImage={activePair.beforeImage}
          afterImage={activePair.afterImage}
          beforeLabel="Antes · Selfie"
          afterLabel="Depois · Resultado IA"
          aspectClassName="aspect-[3/4]"
        />
      </div>

      <div className="lg:col-span-6 p-5 sm:p-8 flex flex-col justify-between gap-5">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 rounded-lg border border-violet-500/25 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-violet-800 dark:border-[#8B5CF6]/35 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
            Comparativo real · Antes e depois
          </div>
          <h3 className="font-display text-xl sm:text-2xl lg:text-[1.65rem] font-bold text-slate-950 dark:text-white leading-snug text-balance">
            {activePair.title}
          </h3>
          <p className="text-xs sm:text-sm font-semibold text-violet-700 dark:text-[#C4B5FD]">
            {activePair.scenarioLabel}
          </p>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed pt-1">
            Arraste a barra sobre a foto para comparar fidelidade de traços, olhar, sorriso e textura real de pele entre a selfie comum e o resultado feito com o prompt.
          </p>

          {/* Mini seletores de modelo para acesso direto no desktop */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            {BEFORE_AFTER_PAIRS.map((pair, idx) => {
              const selected = idx === activeIndex;
              return (
                <button
                  key={pair.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-label={`Ver exemplo ${idx + 1}: ${pair.title}`}
                  aria-pressed={selected}
                  className={`h-8 px-2.5 rounded-lg text-xs font-mono-num font-semibold transition-all ${
                    selected
                      ? 'bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] text-white shadow-sm'
                      : 'border border-slate-300 bg-white text-slate-700 hover:border-violet-600 dark:border-white/10 dark:bg-[#0D0D14] dark:text-[#A1A1AA] dark:hover:text-white'
                  }`}
                >
                  0{idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
          <span className="font-mono-num text-xs text-slate-600 dark:text-[#A1A1AA]">
            Modelo {activeIndex + 1} de {BEFORE_AFTER_PAIRS.length}
          </span>
          <button
            type="button"
            data-testid="before-after-switch-btn"
            onClick={handleCycleNext}
            className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 rounded-xl border border-violet-600/45 bg-violet-50 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#8B5CF6]/55 dark:bg-[#7C3AED]/20 dark:text-white dark:hover:bg-[#7C3AED]/30 transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Mudar modelo</span>
          </button>
        </div>
      </div>
    </article>
  );
}
