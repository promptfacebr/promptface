import { ArrowRight, Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BillingInterval, PlanDefinition } from '../shared/catalog';
import { calculateMonthlyCreditNeeds, getPlanCyclePricing } from '../shared/plansCalculator';
import { CREDIT_COSTS } from '../shared/rules';
import { ButtonSpinner } from './ButtonSpinner';

interface PlansUsageSimulatorProps {
  photosPerMonth: number;
  studioActionsPerMonth: number;
  promptEnhancementsPerMonth: number;
  onPhotosChange: (val: number) => void;
  onStudioActionsChange: (val: number) => void;
  onPromptEnhancementsChange: (val: number) => void;
  plans: PlanDefinition[];
  proPlan: PlanDefinition;
  billingInterval: BillingInterval;
  isLoggedIn: boolean;
  stripeConfigured: boolean;
  loadingPlan: string | null;
  onSubscribe: (plan: PlanDefinition) => void;
  onScrollToWaitlist: (planName?: string) => void;
}

export function PlansUsageSimulator({
  photosPerMonth,
  studioActionsPerMonth,
  promptEnhancementsPerMonth,
  onPhotosChange,
  onStudioActionsChange,
  onPromptEnhancementsChange,
  plans,
  proPlan,
  billingInterval,
  isLoggedIn,
  stripeConfigured,
  loadingPlan,
  onSubscribe,
  onScrollToWaitlist,
}: PlansUsageSimulatorProps) {
  const usageSummary = calculateMonthlyCreditNeeds({
    photosPerMonth,
    studioActionsPerMonth,
    promptEnhancementsPerMonth,
  });

  const recommendedLabel =
    usageSummary.recommendedPlanId === 'free_trial'
      ? 'Teste Inicial Grátis'
      : usageSummary.recommendedPlanId === 'essencial'
      ? 'Plano Essencial'
      : usageSummary.recommendedPlanId === 'pro'
      ? 'Plano PRO'
      : 'Plano PREMIUM';

  const recommendedPlanObj = plans.find((p) => p.id === usageSummary.recommendedPlanId);
  const recommendedCyclePricing = recommendedPlanObj
    ? getPlanCyclePricing(recommendedPlanObj, billingInterval)
    : null;

  return (
    <section
      aria-labelledby="simulador-creditos-titulo"
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0B0B11] p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-[#C084FC]">
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Simulador de consumo mensal</span>
            </div>
            <h2
              id="simulador-creditos-titulo"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Calcule de quantos créditos você precisa por mês
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
              Ajuste o ritmo mensal estimado de fotos e edições para encontrar o plano mais econômico.
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-white/[0.08] rounded-xl border border-slate-200 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#08080D]/80 px-4 sm:px-5">
            <UsageCounterRow
              label="Novas fotografias por mês"
              costHint={`${CREDIT_COSTS.generate} créditos por foto`}
              value={photosPerMonth}
              max={160}
              step={1}
              onChange={onPhotosChange}
            />
            <UsageCounterRow
              label="Variações e edições no Studio"
              costHint={`${CREDIT_COSTS.studio_edit} créditos por operação`}
              value={studioActionsPerMonth}
              max={60}
              step={1}
              onChange={onStudioActionsChange}
            />
            <UsageCounterRow
              label="Melhorias de descrição com IA"
              costHint={`${CREDIT_COSTS.enhance_prompt} crédito por melhoria`}
              value={promptEnhancementsPerMonth}
              max={100}
              step={5}
              onChange={onPromptEnhancementsChange}
            />
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-violet-300/80 bg-gradient-to-b from-violet-50/80 to-white dark:bg-none dark:border-[#8B5CF6]/45 dark:bg-[#0B0B13] p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden dark:block bg-[radial-gradient(130%_90%_at_50%_100%,rgba(124,58,237,0.34)_0%,rgba(99,102,241,0.12)_48%,transparent_78%)]"
          />

          <div className="relative space-y-5">
            <div>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Consumo mensal estimado</p>
              <p
                data-testid="calculator-total-credits"
                className="mt-1 font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white font-mono-num"
              >
                {usageSummary.totalCredits} créditos
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-[#A1A1AA] font-mono-num">
                {usageSummary.generationCredits} fotos · {usageSummary.studioCredits} Studio/variações ·{' '}
                {usageSummary.enhanceCredits} descrições
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-white/[0.1] space-y-2">
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">Plano recomendado para este ritmo</p>
              <p
                data-testid="calculator-recommended-plan"
                className="font-display text-xl font-bold text-violet-800 dark:text-[#C4B5FD]"
              >
                {recommendedLabel}
              </p>
              <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                {usageSummary.exceedsPremiumLimit
                  ? 'Seu volume supera os 1.600 créditos do ciclo Premium mensal. Para uso contínuo acima disso, recomenda-se iniciar pelo Premium e acompanhar o saldo em Meu Espaço.'
                  : usageSummary.recommendedPlanId === 'free_trial'
                  ? 'Os 10 créditos gratuitos do cadastro já cobrem esse teste inicial sem custo.'
                  : recommendedPlanObj && recommendedCyclePricing
                  ? `O plano ${recommendedPlanObj.name} entrega ${recommendedPlanObj.creditsMonthly} créditos mensais por ${recommendedCyclePricing.monthlyEquivalentFormatted}/mês no ciclo ${recommendedCyclePricing.intervalLabel}.`
                  : ''}
              </p>
            </div>

            <div>
              {usageSummary.recommendedPlanId === 'free_trial' ? (
                <Link
                  to={isLoggedIn ? '/criar' : '/login?modo=cadastro'}
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-5 py-3 rounded-xl bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  <span>{isLoggedIn ? 'Ir para criação' : 'Começar teste grátis'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={loadingPlan === usageSummary.recommendedPlanId}
                  onClick={() => {
                    const targetPlan =
                      plans.find((p) => p.id === usageSummary.recommendedPlanId) ?? proPlan;
                    if (isLoggedIn && targetPlan) {
                      onSubscribe(targetPlan);
                    } else if (!isLoggedIn) {
                      onScrollToWaitlist(targetPlan?.name);
                    }
                  }}
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-5 py-3 rounded-xl bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 text-xs sm:text-sm font-semibold disabled:opacity-60 transition-colors whitespace-nowrap"
                >
                  {loadingPlan === usageSummary.recommendedPlanId ? (
                    <>
                      <ButtonSpinner size="sm" />
                      <span>Abrindo checkout...</span>
                    </>
                  ) : (
                    <>
                      <span>
                        {isLoggedIn && stripeConfigured
                          ? `Assinar ${recommendedLabel}`
                          : `Quero o ${recommendedLabel}`}
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function UsageCounterRow({
  label,
  costHint,
  value,
  max,
  step,
  onChange,
}: {
  label: string;
  costHint: string;
  value: number;
  max: number;
  step: number;
  onChange: (nextValue: number) => void;
}) {
  return (
    <div className="py-3.5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium text-slate-900 dark:text-white">{label}</p>
        <p className="text-xs text-slate-600 dark:text-[#A1A1AA] font-mono-num">{costHint}</p>
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          aria-label={`Diminuir ${label}`}
          onClick={() => onChange(Math.max(0, value - step))}
          className="w-11 h-11 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-900 hover:border-violet-600 dark:border-white/[0.12] dark:bg-[#13131C] dark:text-white dark:hover:border-[#8B5CF6] transition-colors"
        >
          <Minus className="w-4 h-4" aria-hidden="true" />
        </button>

        <span className="w-12 text-center font-display text-base font-bold text-slate-950 dark:text-white font-mono-num">
          {value}
        </span>

        <button
          type="button"
          aria-label={`Aumentar ${label}`}
          onClick={() => onChange(Math.min(max, value + step))}
          className="w-11 h-11 rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-900 hover:border-violet-600 dark:border-white/[0.12] dark:bg-[#13131C] dark:text-white dark:hover:border-[#8B5CF6] transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
