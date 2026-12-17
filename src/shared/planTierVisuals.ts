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
    subtitle: 'Biblioteca completa liberada',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--essencial',
    innerSurfaceClass:
      'bg-gradient-to-br from-violet-50 via-white to-indigo-50/90 text-slate-950 dark:from-[#17122B] dark:via-[#121020] dark:to-[#131426] dark:text-white',
    iconWrapClass:
      'border border-violet-400/50 bg-violet-100 text-violet-700 shadow-[0_0_12px_rgba(124,58,237,0.22)] dark:border-[#8B5CF6]/55 dark:bg-[#7C3AED]/25 dark:text-[#DDD6FE] dark:shadow-[0_0_16px_rgba(139,92,246,0.45)]',
    labelClass: 'text-violet-900 dark:text-[#DDD6FE]',
    subtitleClass: 'text-violet-700/85 dark:text-[#A78BFA]/95',
    ctaClass:
      'text-violet-800 group-hover:text-violet-950 dark:text-[#C4B5FD] dark:group-hover:text-white',
    showSheen: false,
    hasNeonHalo: true,
  },
  pro: {
    tierId: 'pro',
    label: 'Plano Básico',
    shortLabel: 'Básico',
    subtitle: 'Chatbot + prompt por foto',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--pro',
    innerSurfaceClass:
      'bg-gradient-to-br from-fuchsia-50 via-white to-violet-50 text-slate-950 dark:from-[#1B1028] dark:via-[#120F1D] dark:to-[#1F1024] dark:text-white',
    iconWrapClass:
      'bg-gradient-to-br from-[#8B5CF6] to-[#EC4899] text-white shadow-[0_0_16px_rgba(236,72,153,0.45)]',
    labelClass:
      'text-fuchsia-900 dark:bg-gradient-to-r dark:from-[#E9D5FF] dark:via-[#F9A8D4] dark:to-[#C4B5FD] dark:bg-clip-text dark:text-transparent',
    subtitleClass: 'text-fuchsia-800/85 dark:text-[#E9D5FF]/85',
    ctaClass:
      'text-fuchsia-800 group-hover:text-fuchsia-950 dark:text-[#F9A8D4] dark:group-hover:text-white',
    showSheen: true,
    hasNeonHalo: true,
  },
  premium: {
    tierId: 'premium',
    label: 'Plano Básico',
    shortLabel: 'Básico',
    subtitle: 'Todos os prompts + Comunidade',
    ctaLabel: 'Planos →',
    wrapperTierClass: 'pf-plan-tier pf-plan-tier--premium',
    innerSurfaceClass:
      'bg-gradient-to-br from-amber-50 via-white to-violet-50/75 text-slate-950 dark:from-[#1B140C] dark:via-[#131018] dark:to-[#191124] dark:text-white',
    iconWrapClass:
      'bg-gradient-to-br from-[#F59E0B] via-[#FBBF24] to-[#EC4899] text-slate-950 shadow-[0_0_18px_rgba(245,158,11,0.55)]',
    labelClass:
      'text-amber-900 dark:bg-gradient-to-r dark:from-[#FEF08A] dark:via-[#FBBF24] dark:to-[#F9A8D4] dark:bg-clip-text dark:text-transparent',
    subtitleClass: 'text-amber-900/80 dark:text-[#FDE68A]/85',
    ctaClass:
      'text-amber-900 group-hover:text-amber-950 dark:text-[#FDE68A] dark:group-hover:text-white',
    showSheen: true,
    hasNeonHalo: true,
  },
};

export function getPlanTierVisualConfig(
  planId: string | null | undefined
): PlanTierVisualConfig {
  const tier = normalizePlanVisualTier(planId);
  return PLAN_TIER_VISUALS[tier];
}
