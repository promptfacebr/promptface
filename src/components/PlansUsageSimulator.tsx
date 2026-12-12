import { useState } from 'react';
import { ArrowRight, Check, SlidersHorizontal } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BillingInterval, PaidPlanId, PlanDefinition } from '../shared/catalog';
import { getPlanCyclePricing } from '../shared/plansCalculator';

interface PlansUsageSimulatorProps {
  plans: PlanDefinition[];
  billingInterval: BillingInterval;
  isLoggedIn: boolean;
  onSelectPlan: (plan: PlanDefinition) => void;
}

type LibraryGoalId = 'explore' | 'chatbot_folder' | 'photo_to_prompt' | 'unlimited_custom';

const GOAL_OPTIONS: Array<{
  id: LibraryGoalId;
  title: string;
  subtitle: string;
  recommendedTier: 'free' | PaidPlanId;
}> = [
  {
    id: 'explore',
    title: 'Só conhecer a biblioteca',
    subtitle: 'Copiar os 10 prompts grátis da semana e o Prompt do dia.',
    recommendedTier: 'free',
  },
  {
    id: 'chatbot_folder',
    title: 'Acessar todos os prompts e pastas',
    subtitle: 'Organizar coleções e fazer até 5 ajustes/mês no chatbot.',
    recommendedTier: 'essencial',
  },
  {
    id: 'photo_to_prompt',
    title: 'Personalizar sem limites + criar por foto',
    subtitle: 'Chatbot ilimitado, 3 variações em 1 clique, PDF e 10 fotos/mês.',
    recommendedTier: 'pro',
  },
  {
    id: 'unlimited_custom',
    title: 'Uso intenso + prompt sob medida',
    subtitle: 'Criar prompt por foto ilimitado, 1 pedido mensal e 10% em créditos.',
    recommendedTier: 'premium',
  },
];

export function PlansUsageSimulator({
  plans,
  billingInterval,
  isLoggedIn,
  onSelectPlan,
}: PlansUsageSimulatorProps) {
  const [selectedGoal, setSelectedGoal] = useState<LibraryGoalId>('photo_to_prompt');

  const goal = GOAL_OPTIONS.find((g) => g.id === selectedGoal) ?? GOAL_OPTIONS[2];
  const targetPlan =
    goal.recommendedTier === 'free'
      ? null
      : plans.find((p) => p.id === goal.recommendedTier) ?? plans[1];
  const cyclePricing = targetPlan ? getPlanCyclePricing(targetPlan, billingInterval) : null;

  return (
    <section
      aria-labelledby="recomendador-planos-titulo"
      className="rounded-2xl border border-slate-200 bg-white dark:border-white/[0.09] dark:bg-[#0B0B11] p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-700 dark:text-[#C084FC]">
              <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Descubra o plano certo</span>
            </div>
            <h2
              id="recomendador-planos-titulo"
              className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
            >
              Qual o seu objetivo com a biblioteca?
            </h2>
            <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
              Escolha como você pretende usar os prompts para ver a recomendação ideal.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {GOAL_OPTIONS.map((opt) => {
              const active = selectedGoal === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedGoal(opt.id)}
                  className={`text-left rounded-xl border p-4 min-h-[84px] transition-colors space-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                    active
                      ? 'border-violet-600 bg-violet-50/80 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15 shadow-sm'
                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-white/10 dark:bg-[#08080D]/80 dark:hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-950 dark:text-white">
                      {opt.title}
                    </span>
                    {active && (
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-700 text-white">
                        <Check className="w-3 h-3" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
                    {opt.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 relative overflow-hidden rounded-2xl border border-violet-300/80 bg-gradient-to-b from-violet-50/80 to-white dark:bg-none dark:border-[#8B5CF6]/45 dark:bg-[#0B0B13] p-6 shadow-sm dark:shadow-none">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 hidden dark:block bg-[radial-gradient(130%_90%_at_50%_100%,rgba(124,58,237,0.34)_0%,rgba(99,102,241,0.12)_48%,transparent_78%)]"
          />

          <div className="relative space-y-4">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-[#A1A1AA]">Plano recomendado</p>
              <p
                data-testid="calculator-recommended-plan"
                className="mt-1 font-display text-2xl sm:text-3xl font-bold text-violet-800 dark:text-[#C4B5FD]"
              >
                {targetPlan ? `Plano ${targetPlan.name}` : 'Plano Gratuito'}
              </p>
              <p className="mt-1 text-sm font-mono-num font-semibold text-slate-950 dark:text-white">
                {cyclePricing
                  ? `${cyclePricing.monthlyEquivalentFormatted}/mês (${cyclePricing.intervalLabel})`
                  : 'R$ 0 · Sem cartão'}
              </p>
            </div>

            <p className="text-xs text-slate-600 dark:text-[#A1A1AA] leading-relaxed">
              {targetPlan
                ? targetPlan.description
                : 'Ideal para testar os 10 prompts grátis da semana e o Prompt do dia gratuitamente antes de assinar.'}
            </p>

            {targetPlan ? (
              <button
                type="button"
                onClick={() => onSelectPlan(targetPlan)}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-5 py-3 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] text-white shadow-lg shadow-[#7C3AED]/20 hover:brightness-110 text-sm font-semibold transition-all whitespace-nowrap"
              >
                <span>Assinar {targetPlan.name}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <Link
                to={isLoggedIn ? '/prompts' : '/login?modo=cadastro'}
                className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-5 py-3 rounded-xl bg-slate-950 text-white hover:bg-slate-800 dark:bg-white dark:text-[#09090F] dark:hover:bg-white/90 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                <span>{isLoggedIn ? 'Explorar biblioteca grátis' : 'Criar conta grátis'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
