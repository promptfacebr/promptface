import type { FocusEvent, MouseEvent } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Crown, Flame, Zap } from 'lucide-react';
import {
  getPlanTierVisualConfig,
  type PlanVisualTierId,
} from '../shared/planTierVisuals';

interface PlanTierCardProps {
  planId: string | null | undefined;
  variant?: 'sidebar' | 'collapsed-icon' | 'banner';
  subtitleOverride?: string;
  onClick?: () => void;
  onMouseEnter?: (e: MouseEvent<HTMLAnchorElement>) => void;
  onMouseLeave?: () => void;
  onFocus?: (e: FocusEvent<HTMLAnchorElement>) => void;
  onBlur?: () => void;
}

function renderTierIcon(tierId: PlanVisualTierId, className: string) {
  if (tierId === 'premium') {
    return <Crown className={className} aria-hidden="true" />;
  }
  if (tierId === 'pro') {
    return <Flame className={className} aria-hidden="true" />;
  }
  if (tierId === 'essencial') {
    return <Zap className={className} aria-hidden="true" />;
  }
  return <Compass className={className} aria-hidden="true" />;
}

function TierAmbientOverlay({ tierId }: { tierId: PlanVisualTierId }) {
  if (tierId === 'premium') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_90%_at_0%_0%,rgba(245,158,11,0.18)_0%,transparent_55%),radial-gradient(90%_80%_at_100%_100%,rgba(168,85,247,0.16)_0%,transparent_58%)] dark:bg-[radial-gradient(110%_90%_at_0%_0%,rgba(245,158,11,0.24)_0%,transparent_55%),radial-gradient(90%_80%_at_100%_100%,rgba(168,85,247,0.22)_0%,transparent_58%)]"
      />
    );
  }
  if (tierId === 'pro') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(110%_90%_at_0%_0%,rgba(168,85,247,0.16)_0%,transparent_55%),radial-gradient(90%_80%_at_100%_100%,rgba(236,72,153,0.16)_0%,transparent_58%)] dark:bg-[radial-gradient(110%_90%_at_0%_0%,rgba(139,92,246,0.24)_0%,transparent_55%),radial-gradient(90%_80%_at_100%_100%,rgba(236,72,153,0.24)_0%,transparent_58%)]"
      />
    );
  }
  if (tierId === 'essencial') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(115%_85%_at_10%_0%,rgba(124,58,237,0.12)_0%,transparent_60%)] dark:bg-[radial-gradient(115%_85%_at_10%_0%,rgba(139,92,246,0.22)_0%,transparent_60%)]"
      />
    );
  }
  return null;
}

export function PlanTierCard({
  planId,
  variant = 'sidebar',
  subtitleOverride,
  onClick,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  onBlur,
}: PlanTierCardProps) {
  const visual = getPlanTierVisualConfig(planId);

  if (variant === 'collapsed-icon') {
    return (
      <Link
        to="/planos"
        aria-label={`${visual.label} — ver planos`}
        data-testid="sidebar-plan-card-collapsed"
        data-plan-tier={visual.tierId}
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`group mx-auto block h-9 w-9 !rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${visual.wrapperTierClass}`}
      >
        <div
          className={`pf-plan-tier-inner flex h-full w-full items-center justify-center !rounded-[10.5px] ${visual.innerSurfaceClass}`}
        >
          <TierAmbientOverlay tierId={visual.tierId} />
          <span
            className={`relative z-10 inline-flex h-6 w-6 items-center justify-center rounded-lg ${visual.iconWrapClass}`}
          >
            {renderTierIcon(visual.tierId, 'h-3.5 w-3.5')}
          </span>
        </div>
      </Link>
    );
  }

  if (variant === 'banner') {
    return (
      <div
        data-testid="myspace-plan-tier-card"
        data-plan-tier={visual.tierId}
        className={`h-full ${visual.wrapperTierClass}`}
      >
        <div
          className={`pf-plan-tier-inner flex items-center px-4 py-3.5 sm:px-5 sm:py-4 ${visual.innerSurfaceClass}`}
        >
          <TierAmbientOverlay tierId={visual.tierId} />
          {visual.showSheen && (
            <div aria-hidden="true" className="pf-plan-sheen" />
          )}
          <div className="relative z-10 flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${visual.iconWrapClass}`}
              >
                {renderTierIcon(visual.tierId, 'h-5 w-5')}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`font-display text-sm sm:text-base font-bold uppercase tracking-wide truncate ${visual.labelClass}`}
                >
                  {visual.label}
                </p>
                <p className={`text-xs truncate ${visual.subtitleClass}`}>
                  {subtitleOverride || visual.subtitle}
                </p>
              </div>
            </div>
            <Link
              to="/planos"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-white shadow-sm hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              <span>Alterar plano</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Link
      to="/planos"
      onClick={onClick}
      data-testid="sidebar-plan-card"
      data-plan-tier={visual.tierId}
      className={`group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${visual.wrapperTierClass}`}
    >
      <div className={`pf-plan-tier-inner px-2.5 py-2.5 ${visual.innerSurfaceClass}`}>
        <TierAmbientOverlay tierId={visual.tierId} />
        {visual.showSheen && (
          <div aria-hidden="true" className="pf-plan-sheen" />
        )}
        <div className="relative z-10 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${visual.iconWrapClass}`}
              >
                {renderTierIcon(visual.tierId, 'h-3.5 w-3.5')}
              </span>
              <span
                className={`text-[10.5px] font-bold uppercase tracking-[0.04em] leading-none whitespace-nowrap ${visual.labelClass}`}
              >
                {visual.label}
              </span>
            </div>
            <span
              className={`shrink-0 text-[10.5px] font-semibold whitespace-nowrap transition-colors ${visual.ctaClass}`}
            >
              {visual.ctaLabel}
            </span>
          </div>
          <p
            className={`pl-8 text-[10.5px] font-medium leading-tight truncate ${visual.subtitleClass}`}
          >
            {subtitleOverride || visual.subtitle}
          </p>
        </div>
      </div>
    </Link>
  );
}
