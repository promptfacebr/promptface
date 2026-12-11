import { buildSkeletonSlots } from '../shared/imageLoaderState';

interface MediaCardSkeletonGridProps {
  count?: number;
  aspectClassName?: string;
  columnsClassName?: string;
  showFooterLines?: boolean;
  showActionBar?: boolean;
  testId?: string;
}

/**
 * Grade de placeholders de cards com efeito shimmer diagonal e pulsação suave
 * que espelha a estrutura real dos cards de fotos e cenários durante o fetch.
 */
export function MediaCardSkeletonGrid({
  count = 4,
  aspectClassName = 'aspect-[3/4]',
  columnsClassName = 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  showFooterLines = false,
  showActionBar = false,
  testId = 'media-card-skeleton-grid',
}: MediaCardSkeletonGridProps) {
  const slots = buildSkeletonSlots(count);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando cartões..."
      data-testid={testId}
      className={`grid ${columnsClassName} gap-3.5 sm:gap-4`}
    >
      {slots.map((slot) => {
        const delayMs = slot * 110;
        return (
          <div
            key={slot}
            className="rounded-2xl border border-slate-300/80 dark:border-white/10 pf-card-surface overflow-hidden flex flex-col"
          >
            <div
              className={`relative ${aspectClassName} w-full skeleton-violet`}
              style={{ animationDelay: `${delayMs}ms` }}
            >
              <span
                aria-hidden="true"
                className="absolute top-2.5 left-2.5 h-5 w-14 rounded-lg bg-white/45 dark:bg-white/10 skeleton-text"
                style={{ animationDelay: `${delayMs + 80}ms` }}
              />
              {!showFooterLines && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-3 bottom-3 space-y-2"
                >
                  <div
                    className="h-3.5 w-3/4 skeleton-text"
                    style={{ animationDelay: `${delayMs + 120}ms` }}
                  />
                  <div
                    className="h-2.5 w-1/2 skeleton-text"
                    style={{ animationDelay: `${delayMs + 180}ms` }}
                  />
                </div>
              )}
            </div>

            {showFooterLines && (
              <div className="p-4 space-y-2.5">
                <div
                  className="h-4 w-3/4 skeleton-text"
                  style={{ animationDelay: `${delayMs + 80}ms` }}
                />
                <div
                  className="h-3 w-1/2 skeleton-text"
                  style={{ animationDelay: `${delayMs + 140}ms` }}
                />
                {showActionBar && (
                  <div className="pt-1.5 flex items-center gap-2">
                    <div
                      className="h-8 w-16 rounded-xl skeleton-violet"
                      style={{ animationDelay: `${delayMs + 180}ms` }}
                    />
                    <div
                      className="h-8 w-24 rounded-xl skeleton-violet"
                      style={{ animationDelay: `${delayMs + 220}ms` }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function MetricCardSkeletonRow({ count = 4 }: { count?: number }) {
  const slots = buildSkeletonSlots(count, 6);
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3" aria-hidden="true">
      {slots.map((slot) => (
        <div
          key={slot}
          className="rounded-2xl border border-slate-300/80 dark:border-white/10 pf-card-surface p-4 space-y-2.5"
        >
          <div
            className="h-3 w-2/3 skeleton-text"
            style={{ animationDelay: `${slot * 90}ms` }}
          />
          <div
            className="h-7 w-1/2 rounded-lg skeleton-violet"
            style={{ animationDelay: `${slot * 90 + 60}ms` }}
          />
          <div
            className="h-2.5 w-3/4 skeleton-text"
            style={{ animationDelay: `${slot * 90 + 120}ms` }}
          />
        </div>
      ))}
    </div>
  );
}

export function PanelCardSkeleton({
  heightClassName = 'h-36',
  lines = 2,
}: {
  heightClassName?: string;
  lines?: number;
}) {
  const lineSlots = buildSkeletonSlots(lines, 5);
  return (
    <div
      className={`rounded-2xl border border-slate-300/80 dark:border-white/10 pf-card-surface p-5 flex flex-col justify-between gap-4 ${heightClassName}`}
    >
      <div className="space-y-2.5">
        {lineSlots.map((idx) => (
          <div
            key={idx}
            className={`skeleton-text ${idx === 0 ? 'h-4 w-2/5' : 'h-3 w-3/4'}`}
            style={{ animationDelay: `${idx * 100}ms` }}
          />
        ))}
      </div>
      <div className="h-10 w-full rounded-xl skeleton-violet" />
    </div>
  );
}

/**
 * Placeholder fiel à biblioteca pessoal de prompts no Meu Espaço:
 * barra de sub-abas + filtro + grade 2x2 de cartões horizontais compactos.
 */
export function PromptLibrarySkeleton({ count = 4 }: { count?: number }) {
  const slots = buildSkeletonSlots(count);
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando seus prompts..."
      data-testid="prompt-library-skeleton"
      className="space-y-4"
    >
      {/* Sub-abas + contador */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="grid grid-cols-3 sm:inline-flex gap-1.5 rounded-xl border border-slate-200 dark:border-white/10 pf-card-surface p-1.5 w-full sm:w-96">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-8 rounded-lg skeleton-violet" />
          ))}
        </div>
        <div className="h-4 w-44 rounded-lg skeleton-text" />
      </div>

      {/* Barra única de busca + ações */}
      <div className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="h-10 flex-1 rounded-xl skeleton-text" />
          <div className="grid grid-cols-2 sm:flex gap-2">
            <div className="h-10 sm:w-32 rounded-xl skeleton-violet" />
            <div className="h-10 sm:w-24 rounded-xl skeleton-violet" />
          </div>
        </div>
        <div className="flex gap-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.06]">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-8 w-24 rounded-lg skeleton-text" />
          ))}
        </div>
      </div>

      {/* Cartões horizontais compactos */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        {slots.map((slot) => {
          const delayMs = slot * 90;
          return (
            <div
              key={slot}
              className="rounded-2xl border border-slate-200 dark:border-white/10 pf-card-surface p-3.5 sm:p-4 space-y-2.5"
            >
              <div className="flex gap-3 items-start">
                <div
                  className="w-14 h-[72px] rounded-xl skeleton-violet shrink-0"
                  style={{ animationDelay: `${delayMs}ms` }}
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div
                    className="h-3 w-36 skeleton-text"
                    style={{ animationDelay: `${delayMs + 60}ms` }}
                  />
                  <div
                    className="h-4 w-3/4 skeleton-text"
                    style={{ animationDelay: `${delayMs + 110}ms` }}
                  />
                  <div
                    className="h-3 w-full skeleton-text"
                    style={{ animationDelay: `${delayMs + 160}ms` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.06]">
                <div className="h-8 w-24 rounded-xl skeleton-violet" />
                <div className="h-8 w-24 rounded-xl skeleton-text" />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
