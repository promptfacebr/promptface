import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, ChevronDown, Coins } from 'lucide-react';
import { InviteCard } from './InviteCard';
import { WaitlistAchievementsCard } from './WaitlistAchievementsCard';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeMySpaceDashboardSummary,
  type GenerationAnalyticsInput,
  type LedgerAnalyticsInput,
} from '../shared/mySpaceAnalytics';
import { useTheme } from '../context/ThemeContext';

/** Formato mínimo que a faixa de recentes usa (MySpacePage tem seu próprio GenerationItem local). */
export interface RecentGenerationItem {
  id: string;
  scenarioTitle: string;
  createdAt: string;
  costCredits: number;
  url: string;
}

interface MySpaceDashboardProps {
  generations: GenerationAnalyticsInput[];
  remainingCredits: number;
  planId?: string;
  ledger?: LedgerAnalyticsInput[];
  /** Define se os gráficos detalhados iniciam expandidos (ex.: na aba Meus créditos). */
  defaultExpandedCharts?: boolean;
  /** Mantido por compatibilidade de assinatura; o grid duplicado de recentes foi removido. */
  recentGenerations?: RecentGenerationItem[];
  onOpenGeneration?: (item: RecentGenerationItem) => void;
}

interface MonthlyTooltipPayloadItem {
  value?: number;
  payload?: {
    fullLabel: string;
    generations: number;
    creditsSpent: number;
  };
}

function MonthlyTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: MonthlyTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const item = payload[0].payload;
  return (
    <div className="rounded-xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#0E0E14] px-3 py-2 text-xs shadow-xl">
      <p className="font-medium text-slate-950 dark:text-white">{item.fullLabel}</p>
      <p className="mt-1 text-slate-700 dark:text-[#A1A1AA] font-mono-num">
        {item.generations} {item.generations === 1 ? 'fotografia' : 'fotografias'}
      </p>
      <p className="text-violet-700 dark:text-[#A855F7] font-mono-num">{item.creditsSpent} créditos</p>
    </div>
  );
}

interface CreditsTooltipPayloadItem {
  name?: string;
  value?: number;
}

function CreditsTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CreditsTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  return (
    <div className="rounded-xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#0E0E14] px-3 py-2 text-xs shadow-xl">
      <p className="text-slate-950 dark:text-white font-medium">{entry.name}</p>
      <p className="mt-0.5 text-violet-700 dark:text-[#A855F7] font-mono-num">
        {entry.name === 'Sem saldo disponível' ? '0 créditos' : `${entry.value ?? 0} créditos`}
      </p>
    </div>
  );
}

export function MySpaceDashboard({
  generations,
  remainingCredits,
  planId,
  ledger,
  defaultExpandedCharts = false,
}: MySpaceDashboardProps) {
  const { isDark } = useTheme();
  const [chartsOpen, setChartsOpen] = useState(defaultExpandedCharts);

  useEffect(() => {
    if (defaultExpandedCharts) {
      setChartsOpen(true);
    }
  }, [defaultExpandedCharts]);

  const summary = useMemo(
    () =>
      computeMySpaceDashboardSummary({
        generations,
        remainingCredits,
        planId,
        ledger,
        monthsCount: 6,
      }),
    [generations, remainingCredits, planId, ledger]
  );

  const { creditsOverview } = summary;
  const monthDelta = summary.currentMonthGenerations - summary.previousMonthGenerations;
  const isFreeTrial = (planId ?? 'free_trial') === 'free_trial';
  const isPremium = planId === 'premium';

  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.1)';
  const tickColor = isDark ? '#A1A1AA' : '#334155';
  const axisStroke = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.2)';
  const barFill = isDark ? '#8B5CF6' : '#6D28D9';

  return (
    <section
      aria-label="Resumo de gerações e créditos"
      data-testid="myspace-dashboard"
      className="space-y-4"
    >
      {/* Linha compacta de métricas-chave */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3.5">
          <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Gerações neste mês</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {summary.currentMonthGenerations}
          </p>
          <p className="mt-1 text-[11px] text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            {monthDelta === 0
              ? 'Igual ao mês anterior'
              : monthDelta > 0
              ? `+${monthDelta} vs. mês anterior`
              : `${monthDelta} vs. mês anterior`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3.5">
          <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Créditos restantes</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {creditsOverview.remainingCredits}
          </p>
          <p className="mt-1 text-[11px] text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            ~{creditsOverview.remainingPhotosEstimate}{' '}
            {creditsOverview.remainingPhotosEstimate === 1 ? 'foto disponível' : 'fotos disponíveis'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3.5">
          <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Total na galeria</p>
          <p className="mt-1 font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num">
            {summary.totalGenerations}
          </p>
          <p className="mt-1 text-[11px] text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            {summary.favoriteCount}{' '}
            {summary.favoriteCount === 1 ? 'favorita' : 'favoritas'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3.5">
          <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">Plano ativo</p>
          <p className="mt-1 font-display text-lg font-semibold text-slate-950 dark:text-white truncate">
            {creditsOverview.planLabel}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            {creditsOverview.usedCreditsThisMonth} créditos usados no mês
          </p>
        </div>
      </div>

      {/* Barra discreta para expandir/recolher gráficos, consumo e indicações */}
      <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-950 dark:text-white">
              Gráficos de uso, assinatura e convites
            </p>
            <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA] font-mono-num truncate">
              {creditsOverview.usedCreditsThisMonth} de {creditsOverview.monthlyQuotaCredits} créditos usados neste mês
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={chartsOpen}
          onClick={() => setChartsOpen((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:border-violet-700 hover:text-slate-950 dark:border-white/15 dark:bg-[#0D0D14] dark:text-[#A1A1AA] dark:hover:border-[#8B5CF6] dark:hover:text-white transition-colors whitespace-nowrap"
        >
          <span>{chartsOpen ? 'Ocultar gráficos' : 'Ver gráficos e indicações'}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-200 ${chartsOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {chartsOpen && (
        <div className="space-y-4">
          {/* Gráficos Recharts: Gerações mensais + Créditos restantes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Contagem mensal de gerações
              </h2>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Fotografias criadas nos últimos 6 meses
              </p>
            </div>
            <span className="text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
              Total no período:{' '}
              <strong className="text-slate-950 dark:text-white">
                {summary.monthlySeries.reduce((acc, b) => acc + b.generations, 0)}
              </strong>
            </span>
          </div>

          <div className="h-52 w-full" data-testid="monthly-generations-chart">
            {summary.totalGenerations === 0 ? (
              <div className="h-full rounded-xl border border-dashed border-slate-300 bg-slate-100/80 dark:border-white/10 dark:bg-[#08080C]/60 flex flex-col items-center justify-center text-center px-4 gap-3">
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                  Ainda não há gerações registradas nos últimos 6 meses.
                </p>
                <Link
                  to="/criar"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110"
                >
                  Gerar primeira foto
                </Link>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={summary.monthlySeries}
                  margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid
                    stroke={gridStroke}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={{ stroke: axisStroke }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: tickColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(139, 92, 246, 0.1)' }}
                    content={<MonthlyTooltip />}
                  />
                  <Bar
                    dataKey="generations"
                    name="Gerações"
                    fill={barFill}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 flex flex-col justify-between">
          <div className="flex items-baseline justify-between gap-2 mb-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                Saldo de créditos
              </h2>
              <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
                Disponíveis vs. consumidos no mês
              </p>
            </div>
            <Link
              to="/planos"
              className="text-xs font-medium text-violet-700 hover:text-violet-900 dark:text-[#8B5CF6] dark:hover:text-[#A855F7] whitespace-nowrap"
            >
              Ver planos
            </Link>
          </div>

          <div
            className="relative h-44 w-full flex items-center justify-center"
            data-testid="remaining-credits-chart"
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={creditsOverview.chartSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={72}
                  paddingAngle={creditsOverview.chartSlices.length > 1 ? 3 : 0}
                  stroke="none"
                  startAngle={90}
                  endAngle={-270}
                >
                  {creditsOverview.chartSlices.map((slice) => {
                    const fill =
                      !isDark && slice.color === '#2E2E3A'
                        ? '#CBD5E1'
                        : !isDark && slice.color === '#8B5CF6'
                        ? '#6D28D9'
                        : slice.color;
                    return <Cell key={slice.name} fill={fill} />;
                  })}
                </Pie>
                <Tooltip content={<CreditsTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-display text-2xl font-bold text-slate-950 dark:text-white font-mono-num leading-none">
                {creditsOverview.remainingCredits}
              </span>
              <span className="mt-1 text-[11px] text-slate-700 dark:text-[#A1A1AA]">restantes</span>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-300 dark:border-white/10 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-[#A1A1AA]">
              <span
                aria-hidden="true"
                className="inline-block w-2.5 h-2.5 rounded-sm bg-violet-700 dark:bg-[#8B5CF6]"
              />
              <span>Disponível:</span>
              <span className="text-slate-950 dark:text-white font-mono-num">{creditsOverview.remainingCredits}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-700 dark:text-[#A1A1AA]">
              <span
                aria-hidden="true"
                className="inline-block w-2.5 h-2.5 rounded-sm bg-slate-300 dark:bg-[#2E2E3A]"
              />
              <span>Usado:</span>
              <span className="text-slate-950 dark:text-white font-mono-num">{creditsOverview.usedCreditsThisMonth}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Estatísticas de Uso — consumo de créditos por mês (recorrente) */}
      <div className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              Estatísticas de Uso
            </h2>
            <p className="text-xs text-slate-700 dark:text-[#A1A1AA]">
              Créditos consumidos por mês — limite mensal do seu plano
            </p>
          </div>
          <span className="text-xs text-slate-700 dark:text-[#A1A1AA] font-mono-num">
            Neste mês:{' '}
            <strong className="text-slate-950 dark:text-white">
              {creditsOverview.usedCreditsThisMonth} de {creditsOverview.monthlyQuotaCredits} créditos
              {creditsOverview.monthlyQuotaCredits > 0
                ? ` (${Math.round(
                    (creditsOverview.usedCreditsThisMonth /
                      creditsOverview.monthlyQuotaCredits) *
                      100
                  )}%)`
                : ''}
            </strong>
          </span>
        </div>

        <div className="h-52 w-full" data-testid="monthly-credits-chart">
          {summary.totalGenerations === 0 ? (
            <div className="h-full rounded-xl border border-dashed border-slate-300 bg-slate-100/80 dark:border-white/10 dark:bg-[#08080C]/60 flex flex-col items-center justify-center text-center px-4 gap-3">
              <p className="text-sm text-slate-700 dark:text-[#A1A1AA]">
                Ainda não há consumo registrado nos últimos 6 meses.
              </p>
              <Link
                to="/criar"
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110"
              >
                Gerar primeira foto
              </Link>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summary.monthlySeries}
                margin={{ top: 8, right: 8, left: -20, bottom: 0 }}
              >
                <CartesianGrid
                  stroke={gridStroke}
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: axisStroke }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(139, 92, 246, 0.1)' }}
                  content={<MonthlyTooltip />}
                />
                <ReferenceLine
                  y={creditsOverview.monthlyQuotaCredits}
                  stroke={isDark ? '#F59E0B' : '#D97706'}
                  strokeDasharray="6 4"
                  label={{
                    value: `Limite mensal: ${creditsOverview.monthlyQuotaCredits} cr`,
                    position: 'insideTopRight',
                    fill: isDark ? '#FBBF24' : '#B45309',
                    fontSize: 11,
                  }}
                />
                <Bar
                  dataKey="creditsSpent"
                  name="Créditos consumidos"
                  fill={barFill}
                  radius={[6, 6, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-[#A1A1AA]">
          Cada barra é um mês. A linha tracejada é o limite mensal do seu plano (
          {creditsOverview.monthlyQuotaCredits} créditos) — se uma barra passar dela,
          você usou mais do que a cota do mês.
        </p>
      </div>

      {/* Upgrade da assinatura */}
      <div className="rounded-2xl border border-violet-600/40 bg-gradient-to-r from-violet-600/10 via-fuchsia-500/10 to-violet-600/10 dark:border-[#8B5CF6]/40 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white">
            <Coins className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-slate-950 dark:text-white">
              {isFreeTrial
                ? 'Precisa de mais fotos?'
                : isPremium
                  ? 'Você está no maior plano'
                  : `${creditsOverview.planLabel} — quer mais volume?`}
            </h2>
            <p className="mt-0.5 text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              {isFreeTrial
                ? 'Você está no teste grátis. Assine um plano e gere fotos todos os meses, sem ficar sem créditos.'
                : isPremium
                  ? `O modo PromptFace Ultra HD já está liberado para você nas opções de qualidade — custa 20 créditos por foto. Você tem ${creditsOverview.remainingCredits} créditos neste mês.`
                  : 'Faça upgrade para gerar mais fotos por mês. O modo PromptFace Ultra HD já está liberado para você — custa 20 créditos por foto.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {isPremium ? (
            <Link
              to="/criar"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 whitespace-nowrap"
            >
              Gerar foto
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link
                to="/planos"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 whitespace-nowrap"
              >
                Fazer upgrade
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/planos"
                className="text-xs font-medium text-violet-700 hover:text-violet-900 dark:text-[#8B5CF6] dark:hover:text-[#A855F7] whitespace-nowrap"
              >
                Comparar planos
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Indique e ganhe */}
      <InviteCard />
      {/* Conquistas da fila — só aparece para quem veio da fila e ativou. */}
      <WaitlistAchievementsCard />
        </div>
      )}
    </section>
  );
}
