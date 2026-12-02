import { Check, Minus } from 'lucide-react';
import type { BillingInterval, PlanDefinition } from '../shared/catalog';
import { getPlanCyclePricing } from '../shared/plansCalculator';
import { INITIAL_SIGNUP_CREDITS } from '../shared/rules';

type ComparisonCellValue = boolean | string;

interface ComparisonRow {
  label: string;
  freeTrial: ComparisonCellValue;
  essencial: ComparisonCellValue;
  pro: ComparisonCellValue;
  premium: ComparisonCellValue;
}

interface PlansComparisonTableProps {
  billingInterval: BillingInterval;
  activeScenarioCount: number;
  essencialPlan: PlanDefinition;
  proPlan: PlanDefinition;
  premiumPlan: PlanDefinition;
}

function renderCellValue(value: ComparisonCellValue, highlighted = false) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center">
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-full ${
            highlighted
              ? 'bg-violet-600/15 text-violet-700 dark:bg-[#A855F7]/20 dark:text-[#C084FC]'
              : 'bg-slate-200/80 text-slate-800 dark:bg-white/[0.08] dark:text-white/90'
          }`}
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <span className="sr-only">Incluído</span>
      </span>
    );
  }

  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center text-slate-400 dark:text-white/25">
        <Minus className="h-4 w-4" aria-hidden="true" />
        <span className="sr-only">Não incluído</span>
      </span>
    );
  }

  return <span>{value}</span>;
}

export function PlansComparisonTable({
  billingInterval,
  activeScenarioCount,
  essencialPlan,
  proPlan,
  premiumPlan,
}: PlansComparisonTableProps) {
  const essencialCycle = getPlanCyclePricing(essencialPlan, billingInterval);
  const proCycle = getPlanCyclePricing(proPlan, billingInterval);
  const premiumCycle = getPlanCyclePricing(premiumPlan, billingInterval);

  const comparisonRows: ComparisonRow[] = [
    {
      label: 'Valor mensal equivalente',
      freeTrial: 'Grátis',
      essencial: `${essencialCycle.monthlyEquivalentFormatted}/mês`,
      pro: `${proCycle.monthlyEquivalentFormatted}/mês`,
      premium: `${premiumCycle.monthlyEquivalentFormatted}/mês`,
    },
    {
      label: 'Créditos mensais incluídos',
      freeTrial: `${INITIAL_SIGNUP_CREDITS} créditos (único)`,
      essencial: `${essencialPlan.creditsMonthly} créditos / mês`,
      pro: `${proPlan.creditsMonthly} créditos / mês`,
      premium: `${premiumPlan.creditsMonthly} créditos / mês`,
    },
    {
      label: 'Volume máximo de fotos',
      freeTrial: '1 foto grátis',
      essencial: `Até ${essencialPlan.maxPhotosMonthly} fotos / mês`,
      pro: `Até ${proPlan.maxPhotosMonthly} fotos / mês`,
      premium: `Até ${premiumPlan.maxPhotosMonthly} fotos / mês`,
    },
    {
      label: 'Bônus no 1º mês (Trimestral / Anual)',
      freeTrial: false,
      essencial:
        essencialCycle.bonusCreditsFirstMonth > 0
          ? `+${essencialCycle.bonusCreditsFirstMonth} créditos extras`
          : 'Disponível no Trimestral/Anual',
      pro:
        proCycle.bonusCreditsFirstMonth > 0
          ? `+${proCycle.bonusCreditsFirstMonth} créditos extras`
          : 'Disponível no Trimestral/Anual',
      premium:
        premiumCycle.bonusCreditsFirstMonth > 0
          ? `+${premiumCycle.bonusCreditsFirstMonth} créditos extras`
          : 'Disponível no Trimestral/Anual',
    },
    {
      label: `Biblioteca com ${activeScenarioCount} cenários`,
      freeTrial: true,
      essencial: true,
      pro: true,
      premium: true,
    },
    {
      label: 'Criação livre por descrição',
      freeTrial: true,
      essencial: true,
      pro: true,
      premium: true,
    },
    {
      label: 'Variações a partir de fotos',
      freeTrial: '10 créditos cada',
      essencial: '10 créditos cada',
      pro: '10 créditos cada',
      premium: 'Incluído no volume mensal',
    },
    {
      label: 'PromptFace Studio (edições)',
      freeTrial: '10 créditos cada',
      essencial: '10 créditos cada',
      pro: '10 créditos cada',
      premium: 'Ferramentas avançadas',
    },
    {
      label: 'Perfil Visual privado (LGPD)',
      freeTrial: true,
      essencial: true,
      pro: true,
      premium: true,
    },
    {
      label: 'Acúmulo para o mês seguinte',
      freeTrial: false,
      essencial: 'Renova todo mês (não acumula)',
      pro: 'Renova todo mês (não acumula)',
      premium: 'Renova todo mês (não acumula)',
    },
  ];

  return (
    <section aria-labelledby="comparativo-planos-titulo" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-1">
          <h2
            id="comparativo-planos-titulo"
            className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-white"
          >
            Comparativo entre planos
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
            Recursos e limites incluídos no ciclo {essencialCycle.intervalLabel.toLowerCase()}.
          </p>
        </div>
        <p className="sm:hidden text-[11px] font-medium text-violet-700 dark:text-[#C084FC]">
          Deslize a tabela para comparar todos os planos →
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#0B0B11]">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/[0.08]">
              <th
                scope="col"
                className="py-4 pl-5 pr-4 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-[#71717A] w-[32%]"
              >
                Recursos
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[15%]">
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Teste Inicial
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-[#71717A]">
                  R$ 0,00
                </div>
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[17%]">
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Essencial
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                  {essencialCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[17%]">
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  PRO
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                  {proCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
              <th
                scope="col"
                className="py-4 px-4 text-center w-[19%] bg-violet-50/70 dark:bg-[#7C3AED]/[0.09]"
              >
                <div className="font-display text-sm font-bold text-violet-800 dark:text-[#C4B5FD]">
                  PREMIUM
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-violet-700 dark:text-[#A855F7]">
                  {premiumCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06] text-xs sm:text-sm">
            {comparisonRows.map((row) => (
              <tr
                key={row.label}
                className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
              >
                <td className="py-3.5 pl-5 pr-4 font-medium text-slate-800 dark:text-white/90">
                  {row.label}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-600 dark:text-[#A1A1AA] font-mono-num">
                  {renderCellValue(row.freeTrial)}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-800 dark:text-white/85 font-mono-num">
                  {renderCellValue(row.essencial)}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-800 dark:text-white/85 font-mono-num">
                  {renderCellValue(row.pro)}
                </td>
                <td className="py-3.5 px-4 text-center font-medium text-slate-950 dark:text-white font-mono-num bg-violet-50/40 dark:bg-[#7C3AED]/[0.06]">
                  {renderCellValue(row.premium, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
