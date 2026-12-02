import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, ShieldCheck } from 'lucide-react';
import {
  FAQ_ITEMS,
  INITIAL_PLANS,
  type BillingInterval,
  type PlanDefinition,
} from '../shared/catalog';
import { useCatalog } from '../shared/useCatalog';
import { CREDIT_COSTS, INITIAL_SIGNUP_CREDITS } from '../shared/rules';
import {
  formatBrlCurrency,
  formatPlanFeature,
  getPlanCyclePricing,
  getPlanUnitMetrics,
} from '../shared/plansCalculator';
import { useAuth } from '../context/AuthContext';
import { ButtonSpinner } from '../components/ButtonSpinner';
import { PlanSavingsBadge } from '../components/PlanSavingsBadge';
import { PlansComparisonTable } from '../components/PlansComparisonTable';
import { PlansUsageSimulator } from '../components/PlansUsageSimulator';
import { PriorityWaitlistCard } from '../components/PriorityWaitlistCard';

const BILLING_CYCLE_OPTIONS: Array<{
  id: BillingInterval;
  label: string;
  badge?: string;
}> = [
  { id: 'monthly', label: 'Mensal' },
  { id: 'quarterly', label: 'Trimestral', badge: '-20%' },
  { id: 'yearly', label: 'Anual', badge: '-33%' },
];

function parseInitialInterval(param: string | null): BillingInterval {
  if (param === 'mensal') return 'monthly';
  if (param === 'anual') return 'yearly';
  if (param === 'trimestral') return 'quarterly';
  return 'quarterly';
}

export function PlansPage() {
  const { user, config } = useAuth();
  const [searchParams] = useSearchParams();
  const { scenarios } = useCatalog();
  const activeScenarioCount = scenarios.filter((s) => s.active !== false).length;

  const plans: PlanDefinition[] = INITIAL_PLANS;
  const [billingInterval, setBillingInterval] = useState<BillingInterval>(() =>
    parseInitialInterval(searchParams.get('ciclo'))
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [photosPerMonth, setPhotosPerMonth] = useState(18);
  const [studioActionsPerMonth, setStudioActionsPerMonth] = useState(6);
  const [promptEnhancementsPerMonth, setPromptEnhancementsPerMonth] = useState(10);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const waitlistInputRef = useRef<HTMLInputElement>(null);
  const waitlistSectionRef = useRef<HTMLElement>(null);

  const baselinePlan = plans.find((p) => p.id === 'essencial') ?? plans[0];
  const essencialPlan = plans.find((p) => p.id === 'essencial') ?? INITIAL_PLANS[0];
  const proPlan = plans.find((p) => p.id === 'pro') ?? INITIAL_PLANS[1];
  const premiumPlan = plans.find((p) => p.id === 'premium') ?? INITIAL_PLANS[2];

  const premiumCycle = getPlanCyclePricing(premiumPlan, billingInterval);
  const minMonthlyBrl = getPlanCyclePricing(essencialPlan, 'yearly').monthlyEquivalentBrl;

  const scrollToWaitlist = (planName?: string) => {
    if (planName) {
      const cycleText =
        billingInterval === 'quarterly'
          ? 'Trimestral'
          : billingInterval === 'yearly'
          ? 'Anual'
          : 'Mensal';
      setStatusMsg(
        `As assinaturas recorrentes do plano ${planName} (${cycleText}) estão sendo finalizadas. Cadastre seu e-mail abaixo para ser avisado em primeira mão.`
      );
    }
    waitlistSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      waitlistInputRef.current?.focus();
    }, 250);
  };

  const handleSubscribe = async (plan: PlanDefinition) => {
    setStatusMsg(null);
    if (!user) {
      setStatusMsg(
        'Você precisa criar uma conta ou entrar para assinar um plano — o cadastro é grátis e já vem com 1 foto.'
      );
      return;
    }
    setLoadingPlan(plan.id);
    setStatusMsg('Pagamentos em breve — estamos finalizando a ativação das assinaturas.');
    setLoadingPlan(null);
  };

  const currentPlanLabel =
    user?.planId === 'premium'
      ? 'PREMIUM'
      : user?.planId === 'pro'
      ? 'PRO'
      : user?.planId === 'essencial'
      ? 'Essencial'
      : 'Teste Inicial';

  const operationCosts = [
    {
      label: 'Gerar foto',
      cost: `${CREDIT_COSTS.generate} créditos`,
      detail: `${activeScenarioCount} cenários ou criação livre`,
    },
    {
      label: 'PromptFace Ultra HD',
      cost: `${CREDIT_COSTS.generate_pro} créditos`,
      detail: 'Máxima qualidade de rosto e detalhes',
    },
    {
      label: 'Criar variação',
      cost: `${CREDIT_COSTS.variation} créditos`,
      detail: 'Nova versão a partir de foto pronta',
    },
    {
      label: 'Editar no Studio',
      cost: `${CREDIT_COSTS.studio_edit} créditos`,
      detail: 'Ajuste roupa, cenário ou luz',
    },
    {
      label: 'Melhorar descrição',
      cost: `${CREDIT_COSTS.enhance_prompt} crédito`,
      detail: 'Refina seu texto antes de gerar',
    },
  ];

  return (
    <div className="relative overflow-x-clip">
      {/* Brilho atmosférico superior */}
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
                {user.credits.toLocaleString('pt-BR')} créditos disponíveis
              </span>
              <span aria-hidden="true" className="hidden sm:inline text-slate-300 dark:text-white/15">
                ·
              </span>
              <Link
                to="/meu-espaco?tab=assinatura"
                className="inline-flex items-center gap-1 font-medium text-slate-900 hover:text-violet-700 dark:text-white dark:hover:text-[#C4B5FD] transition-colors whitespace-nowrap"
              >
                <span>Gerenciar assinatura</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : (
            <p className="text-xs font-medium tracking-wide text-violet-700 dark:text-[#C084FC]">
              Planos em reais (BRL) · A partir de {formatBrlCurrency(minMonthlyBrl)}/mês no Anual
            </p>
          )}

          <div className="space-y-3">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.09] text-slate-950 dark:text-white text-balance">
              Escolha o plano e o ciclo ideal para as suas fotografias
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#A1A1AA] leading-relaxed max-w-2xl mx-auto text-balance">
              Comece com {INITIAL_SIGNUP_CREDITS} créditos grátis (1 foto gratuita) ao criar sua conta. Depois, economize até 33% nos planos Trimestral e Anual com liberação mensal de créditos e bônus no 1º mês.
            </p>
          </div>

          {/* Seletor de ciclo centralizado */}
          <div className="pt-1 flex flex-col items-center gap-3.5">
            <div
              role="group"
              aria-label="Selecione o ciclo de pagamento"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-xl border border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0D0D14] shadow-sm dark:shadow-none w-full max-w-md sm:w-auto"
            >
              {BILLING_CYCLE_OPTIONS.map((opt) => {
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
                cyclePricing={premiumCycle}
                variant="cycle"
                testId="plans-cycle-savings-badge"
              />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#A1A1AA]">
                {billingInterval === 'yearly'
                  ? '+ 50 créditos bônus no 1º mês em todos os planos.'
                  : billingInterval === 'quarterly'
                  ? '+ 20 créditos bônus no 1º mês em todos os planos.'
                  : 'Mensal: cobrança recorrente mês a mês sem fidelidade.'}
              </p>
            </div>

            {!user && (
              <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#71717A]">
                <ShieldCheck className="w-3.5 h-3.5 text-violet-600 dark:text-[#A855F7]" aria-hidden="true" />
                <span>Referências privadas por padrão · Créditos renovados todo mês</span>
              </p>
            )}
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

        {/* Grade de 3 planos pagos: Essencial + PRO + PREMIUM */}
        <section
          aria-label="Planos disponíveis"
          className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch"
        >
          {plans.map((plan) => {
            const cyclePricing = getPlanCyclePricing(plan, billingInterval);
            const metrics = getPlanUnitMetrics(plan, baselinePlan, billingInterval);
            const isCurrentPlan =
              user?.planId === plan.id &&
              user?.subscriptionStatus === 'active' &&
              (user?.billingInterval || 'monthly') === billingInterval;
            const isHighlighted = Boolean(plan.highlighted);
            const isPro = plan.id === 'pro';

            return (
              <article
                key={plan.id}
                data-testid={`plan-card-${plan.id}`}
                className={`relative overflow-hidden rounded-2xl p-6 sm:p-7 flex flex-col justify-between border transition-[border-color] ${
                  isHighlighted
                    ? 'border-violet-500/80 bg-gradient-to-b from-white via-violet-50/45 to-violet-100/85 dark:bg-none dark:border-[#8B5CF6]/70 dark:bg-[#0A0A12] shadow-[0_22px_55px_-16px_rgba(124,58,237,0.22)] dark:shadow-[0_28px_90px_-18px_rgba(139,92,246,0.5)]'
                    : isPro
                    ? 'border-slate-300 bg-white dark:border-white/[0.14] dark:bg-[#0A0A10] hover:border-violet-400 dark:hover:border-[#8B5CF6]/45 shadow-sm dark:shadow-none'
                    : 'border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0A0A10] hover:border-slate-300 dark:hover:border-white/[0.2] shadow-sm dark:shadow-none'
                }`}
              >
                {/* Camada atmosférica inferior inspirada em Krea.ai */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    isHighlighted
                      ? 'bg-[radial-gradient(135%_85%_at_50%_106%,rgba(124,58,237,0.16)_0%,rgba(168,85,247,0.07)_46%,transparent_78%)] dark:bg-[radial-gradient(135%_90%_at_50%_104%,rgba(168,85,247,0.48)_0%,rgba(124,58,237,0.32)_36%,rgba(79,70,229,0.12)_60%,transparent_82%)]'
                      : isPro
                      ? 'bg-[radial-gradient(125%_75%_at_50%_108%,rgba(124,58,237,0.06),transparent_70%)] dark:bg-[radial-gradient(125%_75%_at_50%_106%,rgba(124,58,237,0.24),rgba(99,102,241,0.08)_46%,transparent_74%)]'
                      : 'bg-[radial-gradient(120%_70%_at_50%_110%,rgba(124,58,237,0.03),transparent_68%)] dark:bg-[radial-gradient(120%_70%_at_50%_108%,rgba(124,58,237,0.13),transparent_68%)]'
                  }`}
                />

                {/* Realce luminoso sutil no topo do card */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent to-transparent ${
                    isHighlighted
                      ? 'via-violet-500/80 dark:via-[#D8B4FE]'
                      : isPro
                      ? 'via-violet-400/35 dark:via-violet-400/40'
                      : 'via-slate-300/60 dark:via-white/15'
                  }`}
                />

                {/* Brilho sutil superior direito no destaque PREMIUM */}
                {isHighlighted && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 hidden dark:block bg-[radial-gradient(80%_45%_at_85%_0%,rgba(192,132,252,0.15),transparent_70%)]"
                  />
                )}

                <div className="relative flex flex-col flex-1">
                  <div className="lg:min-h-[272px] flex flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                        {plan.name}
                      </h2>
                      <span
                        className={`text-xs font-medium ${
                          isHighlighted
                            ? 'text-violet-700 dark:text-[#E879F9]'
                            : 'text-slate-500 dark:text-[#8E8E99]'
                        }`}
                      >
                        {isHighlighted ? 'Melhor custo por foto' : plan.audience}
                      </span>
                    </div>

                    <div className="mt-5 flex items-baseline gap-2 flex-wrap">
                      <span
                        data-testid={`plan-price-${plan.id}`}
                        className="font-display text-4xl sm:text-[2.6rem] font-bold tracking-tight text-slate-950 dark:text-white font-mono-num"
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

                    <div className="mt-3.5">
                      <PlanSavingsBadge
                        cyclePricing={cyclePricing}
                        testId={`plan-savings-badge-${plan.id}`}
                      />
                    </div>

                    <p className="mt-3 text-xs font-medium text-violet-700 dark:text-[#C4B5FD] font-mono-num">
                      {plan.creditsMonthly} créditos/mês
                      {cyclePricing.bonusCreditsFirstMonth > 0
                        ? ` (+${cyclePricing.bonusCreditsFirstMonth} bônus no 1º mês)`
                        : ''}
                      {metrics.savingsVsBasePercent > 0
                        ? ` · ${metrics.savingsVsBasePercent}% mais econômico`
                        : ''}
                    </p>

                    <p className="mt-auto pt-3 text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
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
                            className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                              isHighlighted
                                ? 'bg-violet-100 text-violet-700 dark:bg-[#A855F7]/20 dark:text-[#D8B4FE]'
                                : 'bg-slate-100 text-violet-700 dark:bg-white/[0.07] dark:text-[#A855F7]'
                            }`}
                          >
                            <Check className="w-3 h-3" />
                          </span>
                          <span>{featureText}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                <div className="relative mt-8">
                  {!user ? (
                    <Link
                      to="/login?modo=cadastro"
                      className={`flex items-center justify-center w-full min-h-[46px] px-5 py-3.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        isHighlighted
                          ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 shadow-md dark:shadow-[0_10px_28px_rgba(255,255,255,0.18)]'
                          : 'border border-slate-300 bg-slate-50 text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28]'
                      }`}
                    >
                      Começar com 1 foto grátis
                    </Link>
                  ) : isCurrentPlan ? (
                    <Link
                      to="/meu-espaco?tab=assinatura"
                      className={`flex items-center justify-center gap-2 w-full min-h-[46px] px-5 py-3.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        isHighlighted
                          ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 shadow-md dark:shadow-[0_10px_28px_rgba(255,255,255,0.18)]'
                          : 'border border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/45'
                      }`}
                    >
                      {isHighlighted && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-emerald-500 shrink-0"
                        />
                      )}
                      <span>Seu plano atual · Gerenciar</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingPlan === plan.id}
                      onClick={() => void handleSubscribe(plan)}
                      className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 whitespace-nowrap ${
                        isHighlighted
                          ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 shadow-md dark:shadow-[0_10px_28px_rgba(255,255,255,0.18)]'
                          : 'border border-slate-300 bg-slate-50 text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28]'
                      }`}
                    >
                      {loadingPlan === plan.id && <ButtonSpinner size="sm" />}
                      <span>
                        {loadingPlan === plan.id
                          ? 'Abrindo checkout...'
                          : config.stripeConfigured
                          ? `Assinar ${plan.name} ${cyclePricing.intervalLabel}`
                          : `Avisar sobre ${plan.name}`}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>

        {/* Teste Inicial Grátis (10 créditos no cadastro) */}
        <section
          aria-label="Teste Inicial Grátis"
          className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0A0A10] p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_140%_at_0%_50%,rgba(124,58,237,0.04),transparent_60%)] dark:bg-[radial-gradient(75%_140%_at_0%_50%,rgba(124,58,237,0.14),transparent_62%)]"
          />

          <div className="relative space-y-2 max-w-2xl">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
                Teste Inicial Grátis · R$ 0 no cadastro
              </h2>
              <span className="text-xs font-medium text-violet-700 dark:text-[#C084FC] font-mono-num">
                {INITIAL_SIGNUP_CREDITS} créditos grátis · 1 foto completa · Sem cartão
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
              Envie suas fotos de referência com proteção LGPD, monte seu Perfil Visual e teste qualquer um dos {activeScenarioCount} cenários antes de escolher um plano mensal, trimestral ou anual.
            </p>
          </div>

          <div className="relative shrink-0">
            {user ? (
              <Link
                to="/criar"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28] transition-colors whitespace-nowrap"
              >
                <span>Criar fotografia agora</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <Link
                to="/login?modo=cadastro"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-6 py-3 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28] transition-colors whitespace-nowrap"
              >
                <span>Testar grátis agora</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </section>

        {/* Simulador / Calculadora interativa de créditos mensais */}
        <PlansUsageSimulator
          photosPerMonth={photosPerMonth}
          studioActionsPerMonth={studioActionsPerMonth}
          promptEnhancementsPerMonth={promptEnhancementsPerMonth}
          onPhotosChange={setPhotosPerMonth}
          onStudioActionsChange={setStudioActionsPerMonth}
          onPromptEnhancementsChange={setPromptEnhancementsPerMonth}
          plans={plans}
          proPlan={proPlan}
          billingInterval={billingInterval}
          isLoggedIn={Boolean(user)}
          stripeConfigured={Boolean(config.stripeConfigured)}
          loadingPlan={loadingPlan}
          onSubscribe={(plan) => void handleSubscribe(plan)}
          onScrollToWaitlist={scrollToWaitlist}
        />

        {/* Tabela comparativa completa */}
        <PlansComparisonTable
          billingInterval={billingInterval}
          activeScenarioCount={activeScenarioCount}
          essencialPlan={essencialPlan}
          proPlan={proPlan}
          premiumPlan={premiumPlan}
        />

        {/* Custo transparente por operação */}
        <section className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0B0B11] p-6 sm:p-8 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
              Custo transparente por operação
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
              Se uma geração ou edição falhar no processamento, os créditos reservados voltam automaticamente para o seu saldo.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {operationCosts.map((op) => (
              <div
                key={op.label}
                className="rounded-xl border border-slate-200 bg-slate-50/70 dark:border-white/[0.08] dark:bg-[#08080D] p-4 space-y-1"
              >
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">{op.label}</p>
                <p className="font-display text-lg font-bold text-slate-950 dark:text-white font-mono-num">
                  {op.cost}
                </p>
                <p className="text-xs text-slate-500 dark:text-[#71717A]">{op.detail}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Perguntas frequentes sobre planos e créditos */}
        <section aria-labelledby="faq-planos-titulo" className="max-w-4xl mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <h2
              id="faq-planos-titulo"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Dúvidas sobre planos, créditos e cancelamento
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
              Respostas diretas sobre cobrança em reais, renovação mensal e privacidade das suas fotos.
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

        {/* Lista de espera quando pagamentos recorrentes ainda não estão ativos (visitantes) */}
        {!user && !config.stripeConfigured && (
          <section ref={waitlistSectionRef} aria-labelledby="lista-espera-pagamentos">
            <PriorityWaitlistCard
              idPrefix="plans-waitlist"
              source="payments"
              headingId="lista-espera-pagamentos"
              inputRef={waitlistInputRef}
              title="Pagamentos recorrentes em breve (Cartão e Pix Automático)"
              description="Entre na lista de espera prioritária para ser avisado por e-mail assim que as assinaturas em reais (BRL) forem liberadas — e convide amigos para ganhar créditos bônus."
              ctaLabel="Entrar na lista"
            />
          </section>
        )}
      </div>
    </div>
  );
}
