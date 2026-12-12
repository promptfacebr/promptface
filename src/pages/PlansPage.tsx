import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, Crown, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  FAQ_ITEMS,
  FREE_PLAN_DEFINITION,
  INITIAL_PLANS,
  type BillingInterval,
  type PlanDefinition,
} from '../shared/catalog';
import { useCatalog } from '../shared/useCatalog';
import { formatPromptCounterText } from '../shared/promptCounter';
import {
  formatBrlCurrency,
  formatPlanFeature,
  getPlanCyclePricing,
} from '../shared/plansCalculator';
import {
  applyScenarioOverrides,
  getEffectivePlanDefinition,
  getMonthlySavingsHeadlineForInterval,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  normalizePromptPlanTier,
  setActivePromptLibraryUser,
} from '../shared/promptLibrary';
import { useAuth } from '../context/AuthContext';
import { buildCaktoCheckoutUrl } from '../shared/caktoCheckout';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { PlanSavingsBadge } from '../components/PlanSavingsBadge';
import { PlansComparisonTable } from '../components/PlansComparisonTable';
import { PlansUsageSimulator } from '../components/PlansUsageSimulator';

function parseInitialInterval(param: string | null): BillingInterval {
  if (param === 'mensal') return 'monthly';
  if (param === 'anual') return 'yearly';
  if (param === 'trimestral') return 'quarterly';
  return 'quarterly';
}

export function PlansPage() {
  const { user, config } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { scenarios, catalogLoading } = useCatalog();
  const [libraryState, setLibraryState] = useState(() =>
    loadPromptLibraryState(user?.id ?? null)
  );

  useEffect(() => {
    setActivePromptLibraryUser(user?.id ?? null);
    setLibraryState(loadPromptLibraryState(user?.id ?? null));
    if (!user?.id) return;
    let alive = true;
    void loadPromptLibraryStateFromSupabase().then((server) => {
      if (!alive || !server) return;
      setLibraryState((prev) => mergeServerLibrarySnapshot(prev, server));
    });
    return () => {
      alive = false;
    };
  }, [user?.id]);

  const activeScenarioCount = useMemo(() => {
    const merged = applyScenarioOverrides(scenarios, libraryState.scenarioOverrides);
    return merged.filter((s) => s.active !== false && s.status !== 'rascunho').length;
  }, [scenarios, libraryState.scenarioOverrides]);

  const effectivePlans = useMemo<PlanDefinition[]>(
    () =>
      INITIAL_PLANS.map((plan) =>
        getEffectivePlanDefinition(plan, libraryState.planOverrides[plan.id])
      ),
    [libraryState.planOverrides]
  );

  const [billingInterval, setBillingInterval] = useState<BillingInterval>(() =>
    parseInitialInterval(searchParams.get('ciclo'))
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const essencialPlan = effectivePlans.find((p) => p.id === 'essencial') ?? effectivePlans[0];
  const proPlan = effectivePlans.find((p) => p.id === 'pro') ?? effectivePlans[1];
  const premiumPlan = effectivePlans.find((p) => p.id === 'premium') ?? effectivePlans[2];

  const proCycle = getPlanCyclePricing(proPlan, billingInterval);
  const quarterlyHeadline = getMonthlySavingsHeadlineForInterval(effectivePlans, 'quarterly');
  const yearlyHeadline = getMonthlySavingsHeadlineForInterval(effectivePlans, 'yearly');
  const minMonthlyBrl = getPlanCyclePricing(essencialPlan, 'yearly').monthlyEquivalentBrl;
  const userTier = normalizePromptPlanTier(user?.planId);

  const billingCycleOptions: Array<{
    id: BillingInterval;
    label: string;
    badge?: string;
  }> = [
    { id: 'monthly', label: 'Mensal' },
    { id: 'quarterly', label: 'Trimestral', badge: `-${quarterlyHeadline.discountPercent || 10}%` },
    { id: 'yearly', label: 'Anual', badge: `-${yearlyHeadline.discountPercent || 20}%` },
  ];

  // Assinatura via Cakto (Cartão, Pix Automático e PIX): o botão leva ao
  // checkout do plano/ciclo escolhido com e-mail e nome pré-preenchidos
  // e o sck com o id da conta; o webhook cakto-webhook ativa o plano
  // quando o pagamento aprova.
  const handleSubscribe = async (plan: PlanDefinition) => {
    setStatusMsg(null);
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/planos' } });
      return;
    }
    setLoadingPlan(plan.id);
    const checkoutUrl = buildCaktoCheckoutUrl(plan.id, billingInterval, user);
    setStatusMsg('Abrindo o checkout seguro da Cakto…');
    window.location.href = checkoutUrl;
  };

  const currentPlanLabel =
    userTier === 'premium'
      ? 'PREMIUM'
      : userTier === 'pro'
      ? 'PRO'
      : userTier === 'essencial'
      ? 'Essencial'
      : 'Gratuito';

  return (
    <div className="relative overflow-x-clip">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[920px] max-w-[95vw] h-[420px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.12)_0%,rgba(168,85,247,0.04)_48%,transparent_74%)] dark:bg-[radial-gradient(ellipse_at_center,rgba(124,58,237,0.24)_0%,rgba(99,102,241,0.08)_46%,transparent_74%)] blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-12">
        {/* Cabeçalho centralizado */}
        <header className="text-center max-w-3xl mx-auto space-y-5">
          {user ? (
            <div className="inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-slate-200 bg-white/90 dark:border-white/[0.09] dark:bg-[#0C0C13]/90 px-4 py-2 text-xs">
              <span className="text-slate-600 dark:text-[#A1A1AA]">
                Sua conta agora:{' '}
                <strong className="font-semibold text-slate-950 dark:text-white">
                  {currentPlanLabel}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-white/15">
                ·
              </span>
              <span className="font-mono-num font-semibold text-violet-700 dark:text-[#C084FC]">
                {catalogLoading
                  ? 'Biblioteca de prompts ativa'
                  : `${activeScenarioCount} prompts ativos no catálogo`}
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-white/15">
                ·
              </span>
              <Link
                to="/meu-espaco?tab=assinatura"
                className="inline-flex items-center gap-1 font-medium text-slate-900 hover:text-violet-700 dark:text-white dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap"
              >
                <span>Gerenciar plano</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <p className="text-xs font-medium tracking-wide text-violet-700 dark:text-[#C084FC]">
              Biblioteca de prompts em reais (BRL) · A partir de {formatBrlCurrency(minMonthlyBrl)}/mês no Anual
            </p>
          )}

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.09] text-slate-950 dark:text-white text-balance">
              Planos para liberar toda a biblioteca de prompts
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#A1A1AA] leading-relaxed max-w-2xl mx-auto text-balance">
              {catalogLoading
                ? 'Catálogo atualizado de prompts profissionais.'
                : `${formatPromptCounterText(activeScenarioCount)}.`}{' '}
              Comece no plano Gratuito com 10 prompts novos toda semana e o Prompt do dia — ou assine no Trimestral (-10%) e Anual (-20%) para desbloquear tudo, editar no chatbot e criar prompts a partir de fotos.
            </p>
          </div>

          {/* Seletor de ciclo centralizado */}
          <div className="pt-1 flex flex-col items-center gap-3.5">
            <div
              role="group"
              aria-label="Selecione o ciclo de pagamento"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0D0D14] shadow-sm dark:shadow-none w-full max-w-md sm:w-auto"
            >
              {billingCycleOptions.map((opt) => {
                const active = billingInterval === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBillingInterval(opt.id)}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-950 text-white dark:bg-white dark:text-[#09090F] shadow-sm'
                        : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100/80 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] sm:text-[11px] font-mono-num font-bold ${
                          active
                            ? 'bg-violet-500/25 text-violet-200 dark:bg-violet-600/15 dark:text-violet-700'
                            : 'bg-violet-100 text-violet-800 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
              <PlanSavingsBadge
                cyclePricing={proCycle}
                variant="cycle"
                testId="plans-cycle-savings-badge"
              />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA]">
                {billingInterval === 'yearly'
                  ? `Ciclo anual com ${yearlyHeadline.discountPercent || 20}% de desconto em todos os planos.`
                  : billingInterval === 'quarterly'
                  ? `Ciclo trimestral com ${quarterlyHeadline.discountPercent || 10}% de desconto em todos os planos.`
                  : 'Ciclo mensal sem fidelidade — mude ou cancele quando quiser.'}
              </p>
            </div>

            <p className="inline-flex items-start sm:items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-[#71717A] text-left sm:text-center">
              <ShieldCheck className="w-3.5 h-3.5 mt-0.5 sm:mt-0 shrink-0 text-violet-600 dark:text-[#A855F7]" aria-hidden="true" />
              <span>Prompts compatíveis com Gemini, ChatGPT, Midjourney e Flux · Uso privado</span>
            </p>
          </div>
        </header>

        {statusMsg && (
          <div
            role="status"
            className="rounded-xl border border-violet-500/40 bg-violet-50 text-slate-950 dark:border-[#8B5CF6]/45 dark:bg-[#12121C] px-5 py-3.5 text-sm dark:text-white flex items-center justify-between gap-4"
          >
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-xs font-medium text-slate-600 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white whitespace-nowrap shrink-0"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Grade de 4 planos: Gratuito + Essencial + PRO (Mais popular) + PREMIUM */}
        <section
          aria-label="Planos disponíveis"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch"
        >
          {/* Card 1: Gratuito */}
          <article
            data-testid="plan-card-free"
            className="relative overflow-hidden rounded-2xl p-6 flex flex-col justify-between border border-slate-200/95 bg-white dark:border-white/[0.1] dark:bg-[#0A0A10] hover:border-slate-300 dark:hover:border-white/[0.2] shadow-sm dark:shadow-none transition-[border-color,transform] duration-200 hover:-translate-y-0.5"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-slate-300/80 to-transparent dark:via-white/20"
            />
            <div className="relative flex flex-col flex-1">
              <div className="xl:min-h-[256px] flex flex-col">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {FREE_PLAN_DEFINITION.name}
                  </h2>
                  <span className="shrink-0 whitespace-nowrap text-xs font-medium text-slate-500 dark:text-[#8E8E99]">
                    Sem cartão
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#8E8E99]">
                  {FREE_PLAN_DEFINITION.audience}
                </p>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tracking-tight text-slate-950 dark:text-white font-mono-num">
                    {FREE_PLAN_DEFINITION.priceFormatted}
                  </span>
                  <span className="text-sm text-slate-600 dark:text-[#A1A1AA]">para sempre</span>
                </div>

                <p className="mt-auto pt-4 text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                  {FREE_PLAN_DEFINITION.description}
                </p>
              </div>

              <ul className="mt-5 pt-5 border-t border-slate-200/85 dark:border-white/[0.08] space-y-2.5">
                {FREE_PLAN_DEFINITION.features.map((f) => (
                  <li
                    key={f}
                    className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-white/90"
                  >
                    <span
                      aria-hidden="true"
                      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 dark:bg-white/[0.08] dark:text-[#D4D4D8]"
                    >
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mt-7">
              {user && userTier === 'free' ? (
                <Link
                  to="/prompts"
                  className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-3 rounded-xl text-sm font-semibold border border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/45 transition-colors whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Seu plano atual</span>
                </Link>
              ) : (
                <Link
                  to={user ? '/prompts' : '/login?modo=cadastro'}
                  className="flex items-center justify-center w-full min-h-[46px] px-4 py-3 rounded-xl text-sm font-semibold border border-slate-300 bg-slate-50 text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28] transition-colors whitespace-nowrap"
                >
                  {user ? 'Ver prompts gratuitos' : 'Começar grátis'}
                </Link>
              )}
            </div>
          </article>

          {/* Cards 2, 3, 4: Essencial + PRO (highlighted) + PREMIUM */}
          {effectivePlans.map((plan) => {
            const cyclePricing = getPlanCyclePricing(plan, billingInterval);
            const isCurrentPlan =
              user?.planId === plan.id &&
              user?.subscriptionStatus === 'active' &&
              (user?.billingInterval || 'monthly') === billingInterval;
            const isHighlighted = Boolean(plan.highlighted);
            const isEssencial = plan.id === 'essencial';
            const isPremium = plan.id === 'premium';

            const cardBorderSurface = isHighlighted
              ? 'border-violet-500/90 bg-gradient-to-b from-white via-violet-50/50 to-violet-100/80 dark:bg-none dark:border-[#8B5CF6]/75 dark:bg-[#0B0914] shadow-[0_22px_55px_-16px_rgba(124,58,237,0.24)] dark:shadow-[0_28px_80px_-18px_rgba(139,92,246,0.45)]'
              : isPremium
              ? 'border-amber-500/60 bg-gradient-to-b from-white via-amber-50/25 to-violet-50/45 dark:bg-none dark:border-amber-400/45 dark:bg-[#0D0A14] shadow-[0_18px_46px_-18px_rgba(245,158,11,0.18)] dark:shadow-[0_24px_65px_-20px_rgba(245,158,11,0.22)] hover:border-amber-500/85 dark:hover:border-amber-300/70'
              : isEssencial
              ? 'border-violet-300/85 bg-white dark:border-[#7C3AED]/40 dark:bg-[#0A0A12] hover:border-violet-400 dark:hover:border-[#8B5CF6]/65 shadow-sm dark:shadow-[0_20px_50px_-24px_rgba(124,58,237,0.3)]'
              : 'border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0A0A10] hover:border-slate-300 dark:hover:border-white/[0.2] shadow-sm dark:shadow-none';

            const ambientRadial = isHighlighted
              ? 'bg-[radial-gradient(135%_85%_at_50%_106%,rgba(124,58,237,0.18)_0%,rgba(236,72,153,0.08)_46%,transparent_78%)] dark:bg-[radial-gradient(135%_90%_at_50%_104%,rgba(168,85,247,0.42)_0%,rgba(236,72,153,0.18)_38%,rgba(124,58,237,0.14)_60%,transparent_82%)]'
              : isPremium
              ? 'bg-[radial-gradient(130%_85%_at_50%_106%,rgba(245,158,11,0.12)_0%,rgba(139,92,246,0.08)_46%,transparent_78%)] dark:bg-[radial-gradient(130%_85%_at_50%_104%,rgba(251,191,36,0.2)_0%,rgba(168,85,247,0.16)_46%,transparent_80%)]'
              : 'bg-[radial-gradient(120%_70%_at_50%_110%,rgba(124,58,237,0.07),transparent_68%)] dark:bg-[radial-gradient(120%_70%_at_50%_108%,rgba(124,58,237,0.2),transparent_68%)]';

            const topHairline = isHighlighted
              ? 'via-violet-500 dark:via-[#D8B4FE]'
              : isPremium
              ? 'via-amber-400 dark:via-amber-300/90'
              : 'via-violet-400/75 dark:via-[#8B5CF6]/70';

            const checkBadgeClass = isHighlighted
              ? 'bg-violet-100 text-violet-700 dark:bg-[#A855F7]/20 dark:text-[#D8B4FE]'
              : isPremium
              ? 'bg-amber-100/90 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300'
              : 'bg-violet-50 text-violet-700 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]';

            const ctaClass = isHighlighted
              ? 'bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110'
              : isPremium
              ? 'border border-amber-500/60 bg-slate-950 text-white hover:bg-slate-800 dark:border-amber-400/50 dark:bg-gradient-to-r dark:from-amber-400/20 dark:via-[#7C3AED]/25 dark:to-amber-400/20 dark:text-amber-100 dark:hover:border-amber-300/75'
              : 'border border-violet-300 bg-violet-50/70 text-violet-950 hover:border-violet-600 hover:bg-violet-100/80 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-white dark:hover:bg-[#7C3AED]/25 dark:hover:border-[#8B5CF6]/70';

            return (
              <article
                key={plan.id}
                data-testid={`plan-card-${plan.id}`}
                className={`relative overflow-hidden rounded-2xl p-6 flex flex-col justify-between border transition-[border-color,transform] duration-200 hover:-translate-y-0.5 ${cardBorderSurface}`}
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${ambientRadial}`}
                />

                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent to-transparent ${topHairline}`}
                />

                <div className="relative flex flex-col flex-1">
                  <div className="xl:min-h-[256px] flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="inline-flex items-center gap-1.5 font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                        {isPremium && (
                          <Crown className="w-4 h-4 text-amber-500 dark:text-amber-300 shrink-0" aria-hidden="true" />
                        )}
                        <span>{plan.name}</span>
                      </h2>
                      {(plan.badge || isPremium) && (
                        <span
                          className={`shrink-0 whitespace-nowrap text-xs font-semibold ${
                            isHighlighted
                              ? 'rounded-md bg-gradient-to-r from-[#8B5CF6] to-[#EC4899] px-2.5 py-0.5 text-white shadow-sm'
                              : 'rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-amber-800 dark:text-amber-200'
                          }`}
                        >
                          {plan.badge || 'Acesso total'}
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-1 text-xs ${
                        isPremium
                          ? 'text-amber-700/90 dark:text-amber-200/80'
                          : isHighlighted
                          ? 'text-violet-700 dark:text-[#C4B5FD]'
                          : 'text-slate-500 dark:text-[#9CA3AF]'
                      }`}
                    >
                      {plan.audience}
                    </p>

                    <div className="mt-4 flex items-baseline gap-2 flex-wrap">
                      <span
                        data-testid={`plan-price-${plan.id}`}
                        className="font-display text-4xl font-bold tracking-tight text-slate-950 dark:text-white font-mono-num"
                      >
                        {cyclePricing.monthlyEquivalentFormatted}
                      </span>
                      <span className="text-sm text-slate-600 dark:text-[#A1A1AA]">/ mês</span>
                      {billingInterval !== 'monthly' && (
                        <span className="text-xs text-slate-400 dark:text-[#71717A] line-through font-mono-num">
                          {plan.priceFormatted}
                        </span>
                      )}
                    </div>

                    <p className="mt-1.5 text-xs text-slate-600 dark:text-[#A1A1AA] font-mono-num">
                      {cyclePricing.billingCycleDescription}
                    </p>

                    <div className="mt-3">
                      <PlanSavingsBadge
                        cyclePricing={cyclePricing}
                        testId={`plan-savings-badge-${plan.id}`}
                      />
                    </div>

                    <p className="mt-auto pt-4 text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                      {plan.description}
                    </p>
                  </div>

                  <ul className="mt-5 pt-5 border-t border-slate-200/85 dark:border-white/[0.08] space-y-2.5">
                    {plan.features.map((f) => {
                      const featureText = formatPlanFeature(f, activeScenarioCount);
                      return (
                        <li
                          key={f}
                          className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-white/90"
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${checkBadgeClass}`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                          <span>{featureText}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="relative mt-7">
                  {!user ? (
                    <Link
                      to="/login?modo=cadastro"
                      className={`flex items-center justify-center w-full min-h-[46px] px-4 py-3 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${ctaClass}`}
                    >
                      Assinar {plan.name}
                    </Link>
                  ) : isCurrentPlan ? (
                    <Link
                      to="/meu-espaco?tab=assinatura"
                      className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-3 rounded-xl text-sm font-semibold border border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/45 transition-colors whitespace-nowrap"
                    >
                      <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Plano atual · Gerenciar</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingPlan === plan.id}
                      onClick={() => void handleSubscribe(plan)}
                      className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all disabled:opacity-50 whitespace-nowrap ${ctaClass}`}
                    >
                      {loadingPlan === plan.id && <ButtonSpinner size="sm" />}
                      <span>
                        {loadingPlan === plan.id
                          ? 'Abrindo checkout...'
                          : config.stripeConfigured
                          ? `Assinar ${plan.name} ${cyclePricing.intervalLabel}`
                          : `Assinar ${plan.name}`}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        {/* Barra de confiança */}
        <section
          aria-label="Garantias da assinatura"
          className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white/85 dark:border-white/[0.08] dark:bg-[#0B0B11]/90 p-4 sm:px-6"
        >
          <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-700 dark:text-[#D4D4D8]">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <Lock className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Pagamento seguro</p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">Checkout Cakto via Cartão ou PIX</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-700 dark:text-[#D4D4D8]">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">Cancele quando quiser</p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">Sem multa e sem burocracia</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs sm:text-sm text-slate-700 dark:text-[#D4D4D8]">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-slate-950 dark:text-white">7 dias de garantia</p>
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">Teste toda a biblioteca sem risco</p>
            </div>
          </div>
        </section>

        {/* Recomendador de plano da biblioteca */}
        <PlansUsageSimulator
          plans={effectivePlans}
          billingInterval={billingInterval}
          isLoggedIn={Boolean(user)}
          onSelectPlan={(plan) => void handleSubscribe(plan)}
        />

        {/* Tabela comparativa completa (4 planos) */}
        <PlansComparisonTable
          billingInterval={billingInterval}
          activeScenarioCount={activeScenarioCount}
          essencialPlan={essencialPlan}
          proPlan={proPlan}
          premiumPlan={premiumPlan}
        />

        {/* Perguntas frequentes sobre planos e biblioteca */}
        <section aria-labelledby="faq-planos-titulo" className="max-w-4xl mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <h2
              id="faq-planos-titulo"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Dúvidas sobre planos e biblioteca
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
              Respostas diretas sobre cobrança em reais, chatbot de edição e uso dos prompts.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-white/[0.08] rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0B0B11] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full min-h-[52px] px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="font-display text-sm sm:text-base font-semibold text-slate-950 dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 dark:text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-violet-700 dark:text-[#C084FC]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
