import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, Coins, ShieldCheck, Tag } from 'lucide-react';
import {
  CREDIT_PACKS,
  FAQ_ITEMS,
  FREE_PLAN_DEFINITION,
  INITIAL_PLANS,
  type BillingInterval,
  type CreditPackDefinition,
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
  getCreditPackPriceForPlan,
  getEffectiveCreditPack,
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
import { useToast } from '../context/ToastContext';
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
  const { addToast } = useToast();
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

  const effectiveCreditPacks = useMemo<CreditPackDefinition[]>(
    () =>
      CREDIT_PACKS.map((pack) =>
        getEffectiveCreditPack(pack, libraryState.creditPackOverrides[pack.id])
      ),
    [libraryState.creditPackOverrides]
  );

  const [billingInterval, setBillingInterval] = useState<BillingInterval>(() =>
    parseInitialInterval(searchParams.get('ciclo'))
  );
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [showCreditPacks, setShowCreditPacks] = useState(false);

  const essencialPlan = effectivePlans.find((p) => p.id === 'essencial') ?? effectivePlans[0];
  const proPlan = effectivePlans.find((p) => p.id === 'pro') ?? effectivePlans[1];
  const premiumPlan = effectivePlans.find((p) => p.id === 'premium') ?? effectivePlans[2];

  const proCycle = getPlanCyclePricing(proPlan, billingInterval);
  const quarterlyHeadline = getMonthlySavingsHeadlineForInterval(effectivePlans, 'quarterly');
  const yearlyHeadline = getMonthlySavingsHeadlineForInterval(effectivePlans, 'yearly');
  const minMonthlyBrl = getPlanCyclePricing(essencialPlan, 'yearly').monthlyEquivalentBrl;
  const userTier = normalizePromptPlanTier(user?.planId);
  const isUserPremium = userTier === 'premium';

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
  // quando o pagamento aprova. Pacotes de créditos seguem "em breve".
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

  const handleBuyCreditPack = (pack: CreditPackDefinition) => {
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/planos' } });
      return;
    }
    const pricing = getCreditPackPriceForPlan(pack, user?.planId);
    const msg = `Pacote de ${pack.credits} créditos (${formatBrlCurrency(pricing.finalPriceBrl)}) — compra em breve junto com a abertura da geração no site.`;
    setStatusMsg(msg);
    addToast({ variant: 'info', title: 'Pagamentos de pacotes em breve!' });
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

            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#71717A]">
              <ShieldCheck className="w-3.5 h-3.5 text-violet-600 dark:text-[#A855F7]" aria-hidden="true" />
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
            className="relative overflow-hidden rounded-2xl p-6 flex flex-col justify-between border border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0A0A10] hover:border-slate-300 dark:hover:border-white/[0.2] shadow-sm dark:shadow-none transition-[border-color]"
          >
            <div className="relative flex flex-col flex-1">
              <div className="xl:min-h-[248px] flex flex-col">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                    {FREE_PLAN_DEFINITION.name}
                  </h2>
                  <span className="text-xs font-medium text-slate-500 dark:text-[#8E8E99]">
                    Sem cartão
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tracking-tight text-slate-950 dark:text-white font-mono-num">
                    {FREE_PLAN_DEFINITION.priceFormatted}
                  </span>
                  <span className="text-sm text-slate-600 dark:text-[#A1A1AA]">para sempre</span>
                </div>

                <p className="mt-1.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                  {FREE_PLAN_DEFINITION.audience}
                </p>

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
                      className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-violet-700 dark:bg-white/[0.07] dark:text-[#A855F7]"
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
                  className="flex items-center justify-center w-full min-h-[46px] px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider border border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/45 transition-colors whitespace-nowrap"
                >
                  Seu plano atual · Ver prompts
                </Link>
              ) : (
                <Link
                  to={user ? '/prompts' : '/login?modo=cadastro'}
                  className="flex items-center justify-center w-full min-h-[46px] px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider border border-slate-300 bg-slate-50 text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28] transition-colors whitespace-nowrap"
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

            return (
              <article
                key={plan.id}
                data-testid={`plan-card-${plan.id}`}
                className={`relative overflow-hidden rounded-2xl p-6 flex flex-col justify-between border transition-[border-color] ${
                  isHighlighted
                    ? 'border-violet-500/80 bg-gradient-to-b from-white via-violet-50/45 to-violet-100/85 dark:bg-none dark:border-[#8B5CF6]/70 dark:bg-[#0A0A12] shadow-[0_22px_55px_-16px_rgba(124,58,237,0.22)] dark:shadow-[0_28px_90px_-18px_rgba(139,92,246,0.5)]'
                    : 'border-slate-200 bg-white dark:border-white/[0.1] dark:bg-[#0A0A10] hover:border-slate-300 dark:hover:border-white/[0.2] shadow-sm dark:shadow-none'
                }`}
              >
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 ${
                    isHighlighted
                      ? 'bg-[radial-gradient(135%_85%_at_50%_106%,rgba(124,58,237,0.16)_0%,rgba(168,85,247,0.07)_46%,transparent_78%)] dark:bg-[radial-gradient(135%_90%_at_50%_104%,rgba(168,85,247,0.48)_0%,rgba(124,58,237,0.32)_36%,rgba(79,70,229,0.12)_60%,transparent_82%)]'
                      : 'bg-[radial-gradient(120%_70%_at_50%_110%,rgba(124,58,237,0.03),transparent_68%)] dark:bg-[radial-gradient(120%_70%_at_50%_108%,rgba(124,58,237,0.13),transparent_68%)]'
                  }`}
                />

                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent to-transparent ${
                    isHighlighted
                      ? 'via-violet-500/80 dark:via-[#D8B4FE]'
                      : 'via-slate-300/60 dark:via-white/15'
                  }`}
                />

                <div className="relative flex flex-col flex-1">
                  <div className="xl:min-h-[248px] flex flex-col">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-xl font-bold tracking-tight text-slate-950 dark:text-white">
                        {plan.name}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          isHighlighted
                            ? 'rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-white'
                            : 'text-slate-500 dark:text-[#8E8E99]'
                        }`}
                      >
                        {plan.badge || plan.audience}
                      </span>
                    </div>

                    <div className="mt-5 flex items-baseline gap-2 flex-wrap">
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

                <div className="relative mt-7">
                  {!user ? (
                    <Link
                      to="/login?modo=cadastro"
                      className={`flex items-center justify-center w-full min-h-[46px] px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors whitespace-nowrap ${
                        isHighlighted
                          ? 'bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 shadow-md dark:shadow-[0_10px_28px_rgba(255,255,255,0.18)]'
                          : 'border border-slate-300 bg-slate-50 text-slate-950 hover:border-violet-600 hover:bg-violet-50/80 dark:border-white/[0.15] dark:bg-white/[0.06] dark:text-white dark:hover:bg-white/[0.12] dark:hover:border-white/[0.28]'
                      }`}
                    >
                      Assinar {plan.name}
                    </Link>
                  ) : isCurrentPlan ? (
                    <Link
                      to="/meu-espaco?tab=assinatura"
                      className="flex items-center justify-center gap-2 w-full min-h-[46px] px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider border border-emerald-600/45 bg-emerald-50 text-emerald-950 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200 dark:hover:bg-emerald-900/45 transition-colors whitespace-nowrap"
                    >
                      <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                      <span>Plano atual · Gerenciar</span>
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={loadingPlan === plan.id}
                      onClick={() => void handleSubscribe(plan)}
                      className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-colors disabled:opacity-50 whitespace-nowrap ${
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
                          : `Assinar ${plan.name}`}
                      </span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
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

        {/* Pacotes avulsos de créditos (secundário / recolhido por padrão — em breve) */}
        <section
          aria-labelledby="pacotes-creditos-titulo"
          className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0B0B11] overflow-hidden"
        >
          <button
            type="button"
            aria-expanded={showCreditPacks}
            onClick={() => setShowCreditPacks((prev) => !prev)}
            className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-[#C084FC]">
                <Coins className="w-4 h-4" aria-hidden="true" />
                <span>Pacotes de créditos avulsos · Em breve</span>
              </div>
              <h2
                id="pacotes-creditos-titulo"
                className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-950 dark:text-white"
              >
                Prévia dos pacotes avulsos para quando a geração de fotos abrir
              </h2>
            </div>
            <ChevronDown
              className={`w-5 h-5 text-slate-500 dark:text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                showCreditPacks ? 'rotate-180 text-violet-700 dark:text-[#C084FC]' : ''
              }`}
              aria-hidden="true"
            />
          </button>

          {showCreditPacks && (
            <div className="px-6 pb-6 pt-2 border-t border-slate-200/80 dark:border-white/[0.08] space-y-5">
              <p className="text-sm text-slate-600 dark:text-[#A1A1AA] max-w-2xl">
                Os planos da biblioteca não incluem créditos de geração. Quando a geração direta no site abrir, pacotes avulsos estarão disponíveis à parte — assinantes <strong>PREMIUM</strong> terão <strong>10% de desconto</strong> automático.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {effectiveCreditPacks.map((pack) => {
                  const pricing = getCreditPackPriceForPlan(pack, user?.planId);
                  const premiumPreviewPrice = getCreditPackPriceForPlan(pack, 'premium').finalPriceBrl;
                  return (
                    <article
                      key={pack.id}
                      data-testid={`credit-pack-${pack.id}`}
                      className="rounded-2xl border border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-[#08080D] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-bold text-slate-950 dark:text-white font-mono-num">
                            {pack.credits} créditos
                          </span>
                          {pack.badge && (
                            <span className="rounded-md bg-violet-100 text-violet-800 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD] px-2 py-0.5 text-[11px] font-semibold">
                              {pack.badge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
                            {formatBrlCurrency(pricing.finalPriceBrl)}
                          </span>
                          {pricing.hasPremiumDiscount ? (
                            <>
                              <span className="text-xs text-slate-400 dark:text-[#71717A] line-through font-mono-num">
                                {pack.priceFormatted}
                              </span>
                              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                -10% PREMIUM
                              </span>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-700 dark:text-[#C4B5FD]">
                              <Tag className="w-3 h-3" aria-hidden="true" />
                              <span>{formatBrlCurrency(premiumPreviewPrice)} no PREMIUM</span>
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                          {pack.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleBuyCreditPack(pack)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-900 hover:border-violet-600 hover:text-violet-800 hover:bg-slate-50 dark:border-white/15 dark:bg-[#13121C] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:text-[#C4B5FD] dark:hover:bg-white/[0.06] transition-colors"
                      >
                        {isUserPremium
                          ? `Em breve · ${formatBrlCurrency(pricing.finalPriceBrl)}`
                          : `Em breve · ${pack.priceFormatted}`}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Perguntas frequentes sobre planos e biblioteca */}
        <section aria-labelledby="faq-planos-titulo" className="max-w-4xl mx-auto space-y-5">
          <div className="text-center space-y-1.5">
            <h2
              id="faq-planos-titulo"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Dúvidas sobre planos, biblioteca e pacotes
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
