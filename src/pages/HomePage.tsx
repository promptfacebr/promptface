import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Bot,
  Camera,
  Check,
  ChevronDown,
  Compass,
  Copy,
  FileDown,
  FolderHeart,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import {
  FAQ_ITEMS,
  FREE_PLAN_DEFINITION,
  HERO_SHOWCASE_POOL,
  INITIAL_PLANS,
  type BillingInterval,
  type PlanDefinition,
  type ScenarioItem,
} from '../shared/catalog';
import { useCatalog } from '../shared/useCatalog';
import { useRotatingHeroImages } from '../shared/heroRotation';
import { formatPlanFeature, getPlanCyclePricing } from '../shared/plansCalculator';
import { formatPromptCounterText } from '../shared/promptCounter';
import {
  applyScenarioOverrides,
  buildScenarioFullPrompt,
  buildScenarioSummaryPrompt,
  canAccessScenarioPrompt,
  getMonthlySavingsHeadlineForInterval,
  getPromptOfTheDay,
  loadPromptLibraryState,
  loadPromptLibraryStateFromSupabase,
  mergeServerLibrarySnapshot,
  savePromptLibraryState,
  setActivePromptLibraryUser,
} from '../shared/promptLibrary';
import { saveInviteCode } from '../shared/invites';
import { BeforeAfterShowcase } from '../components/BeforeAfterSlider';
import { BlurredContainImage } from '../components/BlurredContainImage';
import { MediaCardSkeletonGrid } from '../components/CardSkeleton';
import { PlanSavingsBadge } from '../components/PlanSavingsBadge';
import { HomeInvitePromoBanner } from '../components/HomeInvitePromoBanner';
import { InviteFaqAccordion } from '../components/InviteFaqAccordion';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const FLOATING_PROMPT_PREVIEWS = [
  {
    id: 'fp-dubai',
    category: 'Luxo e riqueza',
    title: 'Pôr do sol em Dubai',
    snippet: 'Terno grafite sob medida, golden hour dourada, Leica 50mm f/1.4...',
  },
  {
    id: 'fp-ceo',
    category: 'Carreira',
    title: 'CEO em escritório panorâmico',
    snippet: 'Blazer azul-marinho, crepúsculo urbano, retrato corporativo nítido...',
  },
];

export function HomePage() {
  const heroImages = useRotatingHeroImages(HERO_SHOWCASE_POOL);
  const { user, config, effectivePlanId } = useAuth();
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { categories, scenarios, catalogLoading } = useCatalog();
  const [libraryState, setLibraryState] = useState(() => loadPromptLibraryState(user?.id ?? null));
  const [plans] = useState<PlanDefinition[]>(INITIAL_PLANS);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>('quarterly');
  const [faqTab, setFaqTab] = useState<'geral' | 'convites'>('geral');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  const mergedScenarios = useMemo(
    () => applyScenarioOverrides(scenarios, libraryState.scenarioOverrides),
    [scenarios, libraryState.scenarioOverrides]
  );

  const activeScenarios = useMemo(
    () => mergedScenarios.filter((s) => s.active !== false && s.status !== 'rascunho'),
    [mergedScenarios]
  );

  const promptOfTheDay = useMemo(
    () => getPromptOfTheDay(activeScenarios),
    [activeScenarios]
  );

  const showcasePrompts = useMemo(() => {
    const picked: ScenarioItem[] = [];
    const seen = new Set<string>();
    if (promptOfTheDay) {
      picked.push(promptOfTheDay);
      seen.add(promptOfTheDay.id);
    }
    for (const sc of activeScenarios) {
      if (picked.length >= 6) break;
      if (seen.has(sc.id)) continue;
      if (sc.isFree || sc.popular) {
        picked.push(sc);
        seen.add(sc.id);
      }
    }
    for (const sc of activeScenarios) {
      if (picked.length >= 6) break;
      if (!seen.has(sc.id)) {
        picked.push(sc);
        seen.add(sc.id);
      }
    }
    return picked;
  }, [activeScenarios, promptOfTheDay]);

  const handleCopyPrompt = async (scenario: ScenarioItem) => {
    if (!user) {
      navigate('/login?modo=cadastro', { state: { from: '/' } });
      return;
    }
    const unlocked = canAccessScenarioPrompt(effectivePlanId, scenario);
    if (!unlocked) return;
    const text = buildScenarioFullPrompt(scenario);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored in headless environments without clipboard permission
    }
    setCopiedId(scenario.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === scenario.id ? null : prev));
    }, 2200);

    const next = {
      ...libraryState,
      copyDeltaByPromptId: {
        ...libraryState.copyDeltaByPromptId,
        [scenario.id]: (libraryState.copyDeltaByPromptId[scenario.id] ?? 0) + 1,
      },
    };
    setLibraryState(next);
    savePromptLibraryState(next);
    addToast({
      variant: 'success',
      title: 'Prompt copiado! Cole no Gemini, ChatGPT ou Midjourney.',
    });
  };

  // Capa de cada categoria: foto real de um prompt da própria categoria
  // (popular primeiro, depois mais copiado) — nada de imagem genérica.
  const categoryCoverImages = useMemo(() => {
    const covers: Record<string, string> = {};
    const ranked = [...activeScenarios]
      .filter((s) => s.image)
      .sort(
        (a, b) =>
          Number(b.popular ?? false) - Number(a.popular ?? false) ||
          (b.copyCount ?? 0) - (a.copyCount ?? 0)
      );
    for (const sc of ranked) {
      if (!covers[sc.categoryId]) covers[sc.categoryId] = sc.image;
    }
    return covers;
  }, [activeScenarios]);

  const categoryScenarioCounts = activeScenarios.reduce<Record<string, number>>((acc, s) => {
    acc[s.categoryId] = (acc[s.categoryId] || 0) + 1;
    return acc;
  }, {});

  // Só categorias com prompts (as vazias voltam sozinhas quando ganharem).
  const visibleCategories = categories.filter(
    (cat) => catalogLoading || (categoryScenarioCounts[cat.id] || 0) > 0
  );

  const cycleSummary = getMonthlySavingsHeadlineForInterval(plans, billingInterval);
  const promptCounterText = catalogLoading
    ? 'Biblioteca atualizada de prompts'
    : formatPromptCounterText(activeScenarios.length);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 w-[900px] h-[520px] rounded-full bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.12)_0%,rgba(168,85,247,0.05)_45%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.24)_0%,rgba(168,85,247,0.09)_45%,transparent_72%)] blur-3xl pf-hero-glow"
        />

        {/* HERO SECTION */}
        <section className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-6 pb-12 lg:pt-11 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 space-y-5 sm:space-y-6"
            >
              <div className="inline-flex items-center gap-2 rounded-xl border border-violet-500/35 bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-800 dark:border-[#8B5CF6]/40 dark:bg-[#8B5CF6]/15 dark:text-[#C4B5FD]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{promptCounterText}</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.15rem] font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white text-balance">
                Sua imaginação. Seu rosto. Infinitas possibilidades.
              </h1>

              <p className="text-base sm:text-lg text-slate-700 dark:text-[#A1A1AA] leading-relaxed max-w-xl">
                A biblioteca definitiva de prompts profissionais para criar fotos realistas com o seu rosto em qualquer IA. Escolha um cenário, personalize pelo chatbot e copie em segundos.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/prompts"
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl text-xs sm:text-sm font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/30 hover:brightness-110 hover:-translate-y-0.5 transition-all min-h-[48px]"
                >
                  Ver prompts
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <Link
                  to={user ? '/criar?modo=copiar' : '/login?modo=cadastro'}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-slate-300 bg-white text-slate-950 hover:border-violet-700 hover:bg-violet-50 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:border-[#8B5CF6] dark:hover:bg-white/10 text-xs sm:text-sm font-semibold uppercase tracking-wider transition-all min-h-[48px]"
                >
                  {user ? 'Criar prompt por foto' : 'Criar conta grátis'}
                </Link>
              </div>

              <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                10 prompts grátis toda semana + Prompt do dia renovado diariamente · Sem cartão para começar
              </p>
            </motion.div>

            {/* Right 2x2 showcase with full uncropped photos & compact floating prompt previews */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-6 relative"
            >
              <div className="grid grid-cols-2 gap-3 sm:gap-3.5">
                {heroImages.map((item) => (
                  <figure
                    key={item.id}
                    className="group relative aspect-[4/5] sm:aspect-[10/11] rounded-2xl overflow-hidden border border-slate-300 dark:border-white/12 bg-slate-950 shadow-lg shadow-black/15"
                  >
                    <BlurredContainImage
                      key={item.image}
                      src={item.image}
                      alt={`${item.caption} — Resultado gerado usando prompt do PromptFace`}
                      fill
                      className="transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#08080C]/90 via-[#08080C]/45 to-transparent" />
                    <figcaption className="absolute inset-x-0 bottom-0 px-3 py-2.5 sm:px-3.5 sm:py-3">
                      <p className="text-xs sm:text-[13px] font-semibold text-white truncate drop-shadow-sm">
                        {item.label}
                      </p>
                    </figcaption>
                  </figure>
                ))}
              </div>

              <div className="hidden sm:grid grid-cols-2 gap-3 mt-3">
                {FLOATING_PROMPT_PREVIEWS.map((preview, idx) => (
                  <motion.div
                    key={preview.id}
                    animate={{ y: idx % 2 === 0 ? [0, -2, 0] : [0, 2, 0] }}
                    transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="rounded-xl border border-slate-300 dark:border-white/12 bg-white/95 dark:bg-[#13121C]/95 backdrop-blur-md px-3.5 py-2.5 shadow-lg shadow-black/10"
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                      {preview.category}
                    </p>
                    <p className="text-xs font-semibold text-slate-950 dark:text-white truncate">
                      {preview.title}
                    </p>
                    <p className="mt-0.5 text-[11px] font-mono text-slate-600 dark:text-[#A1A1AA] line-clamp-1">
                      {preview.snippet}
                    </p>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        {/* COMO FUNCIONA (3 STEPS) */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              Como funciona
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Do cenário pronto à foto perfeita em três passos
            </h2>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {[
              {
                num: '01',
                icon: Compass,
                step: 'Escolha um cenário',
                desc: catalogLoading
                  ? `Navegue por ${visibleCategories.length} categorias de cenários organizados por estilo, luz e dificuldade.`
                  : `Navegue por ${visibleCategories.length} categorias com ${activeScenarios.length} cenários organizados por estilo, luz e dificuldade.`,
              },
              {
                num: '02',
                icon: Bot,
                step: 'Copie ou personalize no chatbot',
                desc: 'Use o prompt pronto com 1 clique ou peça ao chatbot para adaptar roupa, horário, pose e clima mantendo o original salvo.',
              },
              {
                num: '03',
                icon: Send,
                step: 'Use onde quiser',
                desc: 'Cole o prompt no Gemini, ChatGPT, Midjourney ou Flux junto com sua selfie — e em breve gere também direto aqui no site.',
              },
            ].map((item) => (
              <div
                key={item.num}
                className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 sm:p-6 space-y-3 hover:border-violet-600/50 hover:shadow-lg hover:shadow-[#7C3AED]/10 dark:hover:border-[#8B5CF6]/45 transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
                    <item.icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono-num text-xs font-bold tracking-wider text-violet-700/80 dark:text-[#A78BFA]">
                    {item.num}
                  </span>
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-950 dark:text-white">
                  {item.step}
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ANTES E DEPOIS INTERATIVO */}
        <section
          aria-labelledby="home-before-after-heading"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10"
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8 sm:mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                Resultado com a sua selfie
              </p>
              <h2
                id="home-before-after-heading"
                className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance"
              >
                Da selfie comum à foto editorial sem perder os seus traços
              </h2>
            </div>
            <Link
              to="/prompts"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-slate-950 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <span>Testar prompts grátis</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <BeforeAfterShowcase />
        </section>

        {/* VITRINE DE PROMPTS */}
        <section id="vitrine-prompts" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                Vitrine de prompts
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Veja na prática como cada prompt é estruturado
              </h2>
            </div>
            <Link
              to="/prompts"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-slate-950 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap"
            >
              <span>
                {catalogLoading
                  ? 'Explorar todos os prompts'
                  : `Explorar todos os ${activeScenarios.length} prompts`}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          {catalogLoading ? (
            <div className="mt-8 sm:mt-10">
              <MediaCardSkeletonGrid
                count={6}
                aspectClassName="aspect-[4/5]"
                columnsClassName="grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
                showFooterLines
                showActionBar
                testId="home-showcase-skeleton"
              />
            </div>
          ) : (
            <div className="mt-8 sm:mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
              {showcasePrompts.map((scenario) => {
                const unlocked = canAccessScenarioPrompt(effectivePlanId, scenario);
                const isCopied = copiedId === scenario.id;
                const summaryPrompt = buildScenarioSummaryPrompt(scenario);
                return (
                  <article
                    key={scenario.id}
                    className="group rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface overflow-hidden flex flex-col shadow-sm transition-all duration-200 ease-out hover:shadow-xl hover:shadow-[#7C3AED]/15 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/45"
                  >
                    <div className="relative aspect-[4/5] overflow-hidden bg-slate-950">
                      <BlurredContainImage
                        src={scenario.image}
                        alt={scenario.title}
                        fill
                        className="transition-transform duration-300 group-hover:scale-[1.02]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#08080C]/85 via-[#08080C]/25 to-transparent" />
                      <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                        {scenario.isPromptOfTheDay ? (
                          <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white shadow-sm">
                            Prompt do dia
                          </span>
                        ) : scenario.isFree ? (
                          <span className="rounded-md border border-emerald-400/40 bg-emerald-600/95 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-white shadow-sm">
                            Grátis
                          </span>
                        ) : !unlocked ? (
                          <span className="inline-flex items-center gap-1 rounded-md border border-white/20 bg-black/75 backdrop-blur-sm px-2.5 py-0.5 text-[10px] font-semibold text-white">
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            Assinante
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2.5">
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                            {scenario.categoryName}
                          </p>
                          <h3 className="mt-0.5 font-display text-base sm:text-[17px] font-semibold text-slate-950 dark:text-white leading-snug">
                            {scenario.title}
                          </h3>
                        </div>
                        <p className="border-l-2 border-violet-500/45 pl-3 text-xs font-mono text-slate-700 dark:text-[#C4C4CC] line-clamp-2 leading-relaxed">
                          {unlocked
                            ? summaryPrompt
                            : 'Prompt completo exclusivo para assinantes — clique para conhecer os planos.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {!user ? (
                          <Link
                            to="/login?modo=cadastro"
                            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all"
                          >
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Entrar para copiar</span>
                          </Link>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyPrompt(scenario)}
                            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white shadow-sm hover:brightness-110 transition-all"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copiado!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copiar prompt</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <Link
                            to="/planos"
                            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                          >
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Assine para liberar</span>
                          </Link>
                        )}

                        <Link
                          to={`/prompts?prompt=${scenario.id}`}
                          className="min-h-[42px] inline-flex items-center justify-center px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10 transition-colors"
                        >
                          Abrir
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* POR QUE O PROMPTFACE */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              Por que o PromptFace
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Prompts criados para preservar seu rosto sem resultado artificial
            </h2>
          </div>

          <div className="mt-8 sm:mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {[
              {
                icon: Bot,
                title: 'Chatbot editor com histórico',
                desc: 'Peça ajustes de roupa, ambiente ou iluminação mantendo o prompt original intacto (v1, v2, v3).',
              },
              {
                icon: Camera,
                title: 'Criar prompt por foto',
                desc: 'Envie qualquer referência e extraia roupa, pose, luz e lente sem copiar o rosto da imagem original.',
              },
              {
                icon: FolderHeart,
                title: 'Pastas e coleções',
                desc: 'Organize favoritos por objetivo (LinkedIn, Instagram, viagens) e exporte em PDF no plano PRO.',
              },
              {
                icon: FileDown,
                title: 'Pronto para qualquer IA',
                desc: 'Instruções testadas para Gemini, ChatGPT, Midjourney e Flux com textura real de pele.',
              },
            ].map((pillar) => (
              <div
                key={pillar.title}
                className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 sm:p-6 space-y-3 hover:border-violet-500/40 dark:hover:border-[#8B5CF6]/40 transition-colors"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-[#7C3AED]/20 dark:text-[#C4B5FD]">
                  <pillar.icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                  {pillar.title}
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* EXPLORE CATEGORIES */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                Explore por categoria
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                {visibleCategories.length}{' '}
                categorias de cenários prontos
              </h2>
            </div>
            <Link
              to="/prompts"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-slate-950 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap"
            >
              Ver biblioteca completa
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {visibleCategories.map((cat) => {
              const catCount = categoryScenarioCounts[cat.id] || 0;
              return (
                <Link
                  key={cat.id}
                  to={`/prompts?categoria=${cat.id}`}
                  className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] transition-all hover:border-violet-500/50 hover:shadow-lg hover:shadow-[#7C3AED]/15"
                >
                  <BlurredContainImage
                    src={categoryCoverImages[cat.id] || cat.image}
                    alt={cat.name}
                    fill
                    className="transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080C]/95 via-[#08080C]/45 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-3">
                    <p className="font-mono-num text-[10px] font-medium text-[#DDD6FE]">
                      {catalogLoading
                        ? 'Categoria'
                        : `${catCount} prompt${catCount === 1 ? '' : 's'}`}
                    </p>
                    <h3 className="mt-0.5 font-display text-xs sm:text-sm font-semibold text-white leading-tight line-clamp-2">
                      {cat.name}
                    </h3>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* PLANS SUMMARY */}
        <section id="planos" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
                Planos PromptFace
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Comece grátis e desbloqueie a biblioteca completa quando quiser
              </h2>
            </div>
            <Link
              to="/planos"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-700 hover:text-slate-950 dark:text-[#C4B5FD] dark:hover:text-white whitespace-nowrap"
            >
              Comparar planos da biblioteca
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-8 flex flex-col items-center gap-3">
            <div
              role="group"
              aria-label="Ciclo de cobrança"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1.5 rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] w-full sm:w-fit"
            >
              {[
                { id: 'monthly' as const, label: 'Mensal' },
                { id: 'quarterly' as const, label: 'Trimestral', badge: '-10%' },
                { id: 'yearly' as const, label: 'Anual', badge: '-20%' },
              ].map((opt) => {
                const active = billingInterval === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBillingInterval(opt.id)}
                    className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                      active
                        ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white shadow-sm'
                        : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono-num font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-violet-100 text-violet-800 dark:bg-[#7C3AED]/25 dark:text-[#C4B5FD]'
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {cycleSummary.discountPercent > 0 && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                Economia de {cycleSummary.discountPercent}% no ciclo {billingInterval === 'yearly' ? 'anual' : 'trimestral'}
              </p>
            )}
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {/* Gratuito card */}
            <div className="rounded-2xl p-5 sm:p-6 flex flex-col justify-between border border-slate-300 dark:border-white/10 pf-card-surface">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    {FREE_PLAN_DEFINITION.name}
                  </h3>
                  <span className="text-[11px] font-medium text-slate-600 dark:text-[#A1A1AA]">
                    Sem cartão
                  </span>
                </div>
                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="font-display text-3xl font-bold text-slate-950 dark:text-white font-mono-num">
                    {FREE_PLAN_DEFINITION.priceFormatted}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-[#A1A1AA]">para sempre</span>
                </div>
                <p className="mt-3 text-xs sm:text-sm text-slate-700 dark:text-[#A1A1AA]">
                  {FREE_PLAN_DEFINITION.description}
                </p>
                <ul className="mt-5 space-y-2.5">
                  {FREE_PLAN_DEFINITION.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800 dark:text-white/90">
                      <Check className="w-4 h-4 text-violet-700 dark:text-[#8B5CF6] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-6">
                <Link
                  to={user ? '/prompts' : '/login?modo=cadastro'}
                  className="block w-full text-center px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider border border-slate-300 text-slate-950 hover:bg-slate-100 dark:border-white/15 dark:text-white dark:hover:bg-white/10 transition-colors"
                >
                  {user ? 'Explorar grátis' : 'Começar grátis'}
                </Link>
              </div>
            </div>

            {/* Paid Plans */}
            {plans.map((plan) => {
              const cyclePricing = getPlanCyclePricing(plan, billingInterval);
              const isPro = plan.id === 'pro' || Boolean(plan.highlighted);
              const isPremium = plan.id === 'premium';
              const tierCardClass = isPro
                ? 'border-violet-600 dark:border-[#A855F7] bg-gradient-to-b from-violet-50/90 via-white to-white dark:from-[#1E1433] dark:via-[#14131E] dark:to-[#12121A] shadow-xl shadow-[#7C3AED]/15 ring-1 ring-violet-500/25 dark:ring-[#A855F7]/30'
                : isPremium
                  ? 'border-amber-500/50 dark:border-amber-400/40 bg-gradient-to-b from-amber-50/60 via-white to-white dark:from-[#1D1624] dark:via-[#13121B] dark:to-[#12121A] shadow-lg shadow-amber-500/10'
                  : 'border-violet-400/40 dark:border-[#8B5CF6]/30 pf-card-surface';

              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-5 sm:p-6 flex flex-col justify-between border transition-all hover:shadow-lg hover:shadow-[#7C3AED]/10 ${tierCardClass}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                        {plan.name}
                      </h3>
                      {plan.badge && (
                        <span className="rounded-md bg-gradient-to-r from-[#A855F7] to-[#EC4899] px-2 py-0.5 text-[10px] font-semibold text-white">
                          {plan.badge}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 flex items-baseline gap-1.5 flex-wrap">
                      <span className="font-display text-3xl font-bold text-slate-950 dark:text-white font-mono-num">
                        {cyclePricing.monthlyEquivalentFormatted}
                      </span>
                      <span className="text-xs text-slate-700 dark:text-[#A1A1AA]">/mês</span>
                      {billingInterval !== 'monthly' && (
                        <span className="text-xs text-slate-500 dark:text-[#71717A] line-through font-mono-num">
                          {plan.priceFormatted}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600 dark:text-[#A1A1AA] font-mono-num">
                      {cyclePricing.billingCycleDescription}
                    </p>
                    <PlanSavingsBadge
                      cyclePricing={cyclePricing}
                      testId={`home-plan-savings-badge-${plan.id}`}
                      className="mt-2"
                    />

                    <ul className="mt-5 space-y-2.5">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800 dark:text-white/90">
                          <Check
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isPremium
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-violet-700 dark:text-[#A855F7]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>{formatPlanFeature(feat, activeScenarios.length)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6">
                    <Link
                      to={`/planos?selecionar=${plan.id}&ciclo=${billingInterval === 'quarterly' ? 'trimestral' : billingInterval === 'yearly' ? 'anual' : 'mensal'}`}
                      className={`block w-full text-center px-4 py-3 rounded-xl text-xs font-semibold uppercase tracking-wider transition-all ${
                        isPro
                          ? 'text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110'
                          : isPremium
                            ? 'text-amber-950 border border-amber-500/60 bg-amber-500/15 hover:bg-amber-500/25 dark:text-amber-200 dark:border-amber-400/50 dark:bg-amber-500/15 dark:hover:bg-amber-500/25'
                            : 'text-violet-950 border border-violet-700 hover:bg-violet-100 dark:text-white dark:border-[#7C3AED] dark:hover:bg-[#7C3AED]/15'
                      }`}
                    >
                      Escolher {plan.name}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* INVITE PROMO BANNER */}
        <div className="border-t border-slate-300 dark:border-white/10">
          <HomeInvitePromoBanner />
        </div>

        {/* UNIFIED FAQ ACCORDION (Geral + Convites) */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 py-14 sm:py-16 border-t border-slate-300 dark:border-white/10">
          <div className="text-center space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              Dúvidas frequentes
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Perguntas e respostas sobre o PromptFace
            </h2>
          </div>

          <div className="mt-6 flex justify-center">
            <div
              role="tablist"
              aria-label="Categoria das perguntas frequentes"
              className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto gap-1 rounded-2xl border border-slate-300 bg-white p-1.5 dark:border-white/10 dark:bg-[#17171F]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={faqTab === 'geral'}
                onClick={() => setFaqTab('geral')}
                className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  faqTab === 'geral'
                    ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                Sobre a biblioteca
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={faqTab === 'convites'}
                onClick={() => setFaqTab('convites')}
                className={`min-h-[38px] px-4 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  faqTab === 'convites'
                    ? 'bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white shadow-sm'
                    : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                Convites e créditos
              </button>
            </div>
          </div>

          <div className="mt-8">
            {faqTab === 'geral' ? (
              <div className="space-y-3">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div
                      key={item.q}
                      className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface overflow-hidden"
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-100/70 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <span className="font-display text-sm sm:text-base font-medium text-slate-950 dark:text-white">
                          {item.q}
                        </span>
                        <ChevronDown
                          className={`w-5 h-5 text-slate-600 dark:text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-violet-700 dark:text-[#8B5CF6]' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 sm:px-6 pb-5 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed border-t border-slate-200 dark:border-white/5 pt-4">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <InviteFaqAccordion embedded />
            )}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 pb-14 pt-4 sm:py-12">
          <div className="rounded-3xl border border-violet-600/35 bg-gradient-to-br from-violet-100/80 via-white to-fuchsia-50/70 dark:border-[#8B5CF6]/40 dark:from-[#1A1330] dark:via-[#12121A] dark:to-[#1F1028] p-7 sm:p-12 text-center space-y-5 shadow-lg shadow-[#7C3AED]/10">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Acesso imediato à biblioteca</span>
            </div>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-slate-950 dark:text-white text-balance">
              Comece grátis com 10 prompts por semana
            </h2>
            <p className="mx-auto max-w-xl text-sm sm:text-base text-slate-700 dark:text-[#A1A1AA]">
              Entre agora, teste os cenários liberados e o Prompt do dia, e personalize o estilo pelo chatbot quando quiser evoluir.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to={user ? '/prompts' : '/login?modo=cadastro'}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs sm:text-sm font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
              >
                <span>{user ? 'Explorar prompts agora' : 'Criar conta grátis'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              {config.whatsappGroupUrl && (
                <a
                  href={config.whatsappGroupUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-emerald-600/40 bg-emerald-500/10 text-xs sm:text-sm font-semibold text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300 dark:hover:bg-emerald-500/20 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>Entrar no grupo VIP</span>
                </a>
              )}
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
