import type { ReactNode } from 'react';

interface TooltipProps {
  content: string;
  side?: 'top' | 'bottom';
  align?: 'center' | 'start' | 'end';
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Tooltip informativo leve para desktop (hover + focus-within),
 * sem poluir o layout e seguro em contêineres com overflow controlado.
 */
export function Tooltip({
  content,
  side = 'top',
  align = 'center',
  disabled = false,
  className = '',
  children,
}: TooltipProps) {
  if (disabled || !content.trim()) {
    return <>{children}</>;
  }

  const sideClass =
    side === 'bottom'
      ? 'top-full mt-1.5 origin-top'
      : 'bottom-full mb-1.5 origin-bottom';

  const alignClass =
    align === 'start'
      ? 'left-0'
      : align === 'end'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className={`relative inline-flex group/tooltip ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`hidden sm:block pointer-events-none absolute z-50 w-max max-w-[220px] rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] font-medium leading-snug text-white shadow-lg shadow-slate-950/25 opacity-0 scale-95 transition-[opacity,transform] duration-150 group-hover/tooltip:opacity-100 group-hover/tooltip:scale-100 group-focus-within/tooltip:opacity-100 group-focus-within/tooltip:scale-100 dark:border-[#8B5CF6]/40 dark:bg-[#191826] dark:text-white dark:shadow-black/80 ${sideClass} ${alignClass}`}
      >
        {content}
      </span>
    </span>
  );
}
