import { X } from 'lucide-react';

interface AnimatedCheckmarkProps {
  size?: 'sm' | 'md';
  className?: string;
}

export function AnimatedCheckmark({
  size = 'md',
  className = '',
}: AnimatedCheckmarkProps) {
  const boxSize = size === 'sm' ? 'h-5 w-5' : 'h-7 w-7';
  const iconSize = size === 'sm' ? 'h-3 w-3' : 'h-4 w-4';

  return (
    <span
      className={`pf-check-pop inline-flex shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 dark:bg-emerald-500 ${boxSize} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 20 20"
        fill="none"
        className={iconSize}
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M4.5 10.5L8.2 14.2L15.5 6.8" className="pf-check-draw" />
      </svg>
    </span>
  );
}

interface TaskSuccessFeedbackProps {
  title: string;
  description?: string;
  onDismiss?: () => void;
  testId?: string;
}

/**
 * Feedback visual elegante com checkmark animado e aura de brilho suave após
 * concluir envio de foto de referência, salvamento de perfil ou ação chave.
 */
export function TaskSuccessFeedback({
  title,
  description,
  onDismiss,
  testId = 'task-success-feedback',
}: TaskSuccessFeedbackProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={testId}
      className="pf-success-glow pf-card-enter rounded-xl border border-emerald-600/45 bg-gradient-to-r from-emerald-50 via-white to-violet-50/70 px-4 py-3 text-sm text-emerald-950 shadow-md dark:border-emerald-500/45 dark:bg-gradient-to-r dark:from-emerald-950/55 dark:via-[#12161B] dark:to-[#1B122A] dark:text-emerald-100 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <AnimatedCheckmark />
        <div className="min-w-0">
          <p className="font-semibold text-xs sm:text-sm text-emerald-950 dark:text-white">
            {title}
          </p>
          {description && (
            <p className="text-xs text-emerald-900/85 dark:text-emerald-200/85 leading-relaxed">
              {description}
            </p>
          )}
        </div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Fechar confirmação"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-emerald-900/70 hover:bg-emerald-900/10 hover:text-emerald-950 dark:text-emerald-200/70 dark:hover:bg-white/10 dark:hover:text-white transition-colors"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
