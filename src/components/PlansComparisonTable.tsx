import { Check, Minus } from 'lucide-react';
import {
  FREE_PLAN_DEFINITION,
  type BillingInterval,
  type PlanDefinition,
} from '../shared/catalog';
import { getPlanCyclePricing } from '../shared/plansCalculator';

type ComparisonCellValue = boolean | string;

interface ComparisonRow {
  label: string;
  free: ComparisonCellValue;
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
      free: 'Grátis',
      essencial: `${essencialCycle.monthlyEquivalentFormatted}/mês`,
      pro: `${proCycle.monthlyEquivalentFormatted}/mês`,
      premium: `${premiumCycle.monthlyEquivalentFormatted}/mês`,
    },
    {
      label: 'Prompts prontos desbloqueados',
      free: '10 prompts/semana + Prompt do dia',
      essencial: `Todos os ${activeScenarioCount} prompts`,
      pro: `Todos os ${activeScenarioCount} + exclusivos PRO`,
      premium: `Todos os ${activeScenarioCount} + exclusivos PRO`,
    },
    {
      label: 'Copiar prompts em qualquer IA',
      free: 'Nos 10 da semana e Prompt do dia',
      essencial: 'Ilimitado',
      pro: 'Ilimitado',
      premium: 'Ilimitado',
    },
    {
      label: 'Chatbot editor de prompts',
      free: false,
      essencial: '5 edições / mês',
      pro: 'Ilimitado (v1, v2, v3)',
      premium: 'Ilimitado (v1, v2, v3)',
    },
    {
      label: '3 variações automáticas em 1 clique',
      free: false,
      essencial: false,
      pro: true,
      premium: true,
    },
    {
      label: 'Criar prompt a partir de foto',
      free: false,
      essencial: false,
      pro: '10 análises / mês',
      premium: 'Ilimitado',
    },
    {
      label: 'Favoritos, pastas e coleções',
      free: 'Favoritos simples',
      essencial: 'Pastas e coleções ilimitadas',
      pro: 'Pastas e coleções ilimitadas',
      premium: 'Pastas e coleções ilimitadas',
    },
    {
      label: 'Exportar prompts em PDF',
      free: false,
      essencial: false,
      pro: true,
      premium: true,
    },
    {
      label: 'Prompt personalizado sob medida',
      free: false,
      essencial: false,
      pro: false,
      premium: '1 pedido / mês',
    },
    {
      label: 'Votar nos próximos cenários',
      free: false,
      essencial: false,
      pro: false,
      premium: true,
    },
    {
      label: 'Desconto nos pacotes de créditos',
      free: false,
      essencial: false,
      pro: false,
      premium: '10% de desconto',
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
            Comparativo completo dos planos
          </h2>
          <p className="text-sm text-slate-600 dark:text-[#A1A1AA]">
            Recursos incluídos no ciclo {essencialCycle.intervalLabel.toLowerCase()}.
          </p>
        </div>
        <p className="sm:hidden text-[11px] font-medium text-violet-700 dark:text-[#C084FC]">
          Deslize a tabela para comparar todos os planos →
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-white/[0.08] dark:bg-[#0B0B11] shadow-sm dark:shadow-none">
        <table className="w-full text-left border-collapse min-w-[760px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-white/[0.08]">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-white dark:bg-[#0B0B11] py-4 pl-5 pr-4 text-xs font-semibold text-slate-500 dark:text-[#8E8E99] w-[30%] shadow-[4px_0_12px_-6px_rgba(15,23,42,0.12)] dark:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.55)]"
              >
                Recursos
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[16%] whitespace-nowrap">
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {FREE_PLAN_DEFINITION.name}
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-500 dark:text-[#71717A]">
                  {FREE_PLAN_DEFINITION.priceFormatted}
                </div>
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[18%] whitespace-nowrap">
                <div className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  {essencialPlan.name}
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                  {essencialCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
              <th
                scope="col"
                className="py-4 px-4 text-center w-[18%] bg-violet-50/75 dark:bg-[#7C3AED]/[0.12] whitespace-nowrap"
              >
                <div className="font-display text-sm font-bold text-violet-800 dark:text-[#C4B5FD]">
                  {proPlan.name}
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-violet-700 dark:text-[#A855F7]">
                  {proCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
              <th scope="col" className="py-4 px-4 text-center w-[18%] whitespace-nowrap">
                <div className="font-display text-sm font-semibold text-amber-800 dark:text-amber-200">
                  {premiumPlan.name}
                </div>
                <div className="mt-0.5 text-xs font-mono-num text-slate-600 dark:text-[#A1A1AA]">
                  {premiumCycle.monthlyEquivalentFormatted}/mês
                </div>
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-200/80 dark:divide-white/[0.06] text-xs sm:text-sm">
            {comparisonRows.map((row) => (
              <tr
                key={row.label}
                className="group hover:bg-slate-50/80 dark:hover:bg-white/[0.02] transition-colors"
              >
                <td className="sticky left-0 z-10 bg-white group-hover:bg-slate-50/95 dark:bg-[#0B0B11] dark:group-hover:bg-[#101018] py-3.5 pl-5 pr-4 font-medium text-slate-800 dark:text-white/90 shadow-[4px_0_12px_-6px_rgba(15,23,42,0.12)] dark:shadow-[4px_0_12px_-6px_rgba(0,0,0,0.55)]">
                  {row.label}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-600 dark:text-[#A1A1AA] font-mono-num">
                  {renderCellValue(row.free)}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-800 dark:text-white/85 font-mono-num">
                  {renderCellValue(row.essencial)}
                </td>
                <td className="py-3.5 px-4 text-center font-medium text-slate-950 dark:text-white font-mono-num bg-violet-50/40 dark:bg-[#7C3AED]/[0.06]">
                  {renderCellValue(row.pro, true)}
                </td>
                <td className="py-3.5 px-4 text-center text-slate-800 dark:text-white/85 font-mono-num">
                  {renderCellValue(row.premium)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
