import type { PlanId } from './catalog';

export type PlanVisualTierId = PlanId;

export interface PlanTierVisualConfig {
  tierId: PlanVisualTierId;
  label: string;
  shortLabel: string;
  subtitle: string;
  ctaLabel: string;
  wrapperTierClass: string;
  innerSurfaceClass: string;
  iconWrapClass: string;
  labelClass: string;
  subtitleClass: string;
  ctaClass: string;
  showSheen: boolean;
  hasNeonHalo: boolean;
}

export function normalizePlanVisualTier(
  planId: string | null | undefined
): PlanVisualTierId {
  if (planId === 'essencial' || planId === 'pro' || planId === 'premium') {
    return planId;
  }
  return 'free_trial';
}

const PLAN_TIER_VISUALS: Record<PlanVisualTierId, PlanTierVisualConfig> = {
  free_trial: {
    tierId: 'free_trial',
    label: 'Plano Gratuito',
    shortLabel: 'Gratuito',
    subtitle: '10 prompts por semana',
    ctaLabel: 'Upgrade →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--free',
    innerSurfaceClass:
      'bg-slate-50/95 text-slate-900 dark:bg-[#12121A]/98 dark:text-white',
    iconWrapClass:
      'border border-slate-300/80 bg-white text-slate-600 dark:border-white/15 dark:bg-white/[0.06] dark:text-[#A1A1AA]',
    labelClass: 'text-slate-800 dark:text-[#E4E4E7]',
    subtitleClass: 'text-slate-600 dark:text-[#9494A3]',
    ctaClass:
      'text-violet-700 group-hover:text-violet-900 dark:text-[#C4B5FD] dark:group-hover:text-white',
    showSheen: false,
    hasNeonHalo: false,
  },
  essencial: {
    tierId: 'essencial',
    label: 'Plano Básico',
    shortLabel: 'Básico',
    subtitle: 'Todos os prompts + Comunidade',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--essencial',
    innerSurfaceClass:
      'bg-violet-50 text-slate-950 dark:bg-[#17122B] dark:text-white',
    iconWrapClass:
      'border border-violet-300 bg-violet-100 text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]',
    labelClass: 'text-violet-900 dark:text-[#DDD6FE]',
    subtitleClass: 'text-violet-700/85 dark:text-[#A78BFA]',
    ctaClass:
      'text-violet-800 group-hover:text-violet-950 dark:text-[#C4B5FD] dark:group-hover:text-white',
    showSheen: false,
    hasNeonHalo: false,
  },
  pro: {
    tierId: 'pro',
    label: 'Plano Básico',
    shortLabel: 'Básico',
    subtitle: 'Todos os prompts + Comunidade',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--pro',
    innerSurfaceClass:
      'bg-violet-50 text-slate-950 dark:bg-[#17122B] dark:text-white',
    iconWrapClass:
      'border border-violet-300 bg-violet-100 text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]',
    labelClass: 'text-violet-900 dark:text-[#DDD6FE]',
    subtitleClass: 'text-violet-700/85 dark:text-[#A78BFA]',
    ctaClass:
      'text-violet-800 group-hover:text-violet-950 dark:text-[#C4B5FD] dark:group-hover:text-white',
    showSheen: false,
    hasNeonHalo: false,
  },
  premium: {
    tierId: 'premium',
    label: 'Plano Básico',
    shortLabel: 'Básico',
    subtitle: 'Todos os prompts + Comunidade',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--premium',
    innerSurfaceClass:
      'bg-violet-50 text-slate-950 dark:bg-[#17122B] dark:text-white',
    iconWrapClass:
      'border border-violet-300 bg-violet-100 text-violet-700 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/20 dark:text-[#DDD6FE]',
    labelClass: 'text-violet-900 dark:text-[#DDD6FE]',
    subtitleClass: 'text-violet-700/85 dark:text-[#A78BFA]',
    ctaClass:
      'text-violet-800 group-hover:text-violet-950 dark:text-[#C4B5FD] dark:group-hover:text-white',
    showSheen: false,
    hasNeonHalo: false,
  },
};

export function getPlanTierVisualConfig(
  planId: string | null | undefined
): PlanTierVisualConfig {
  const tier = normalizePlanVisualTier(planId);
  return PLAN_TIER_VISUALS[tier];
}
