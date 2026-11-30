import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { HERO_SHOWCASE_POOL } from '../shared/catalog';
import { pickNextHeroImage } from '../shared/heroRotation';
import { useCatalog } from '../shared/useCatalog';
import { saveInviteCode } from '../shared/invites';
import { useTheme } from '../context/ThemeContext';
import { getThemeToggleLabel } from '../shared/theme';
import { BrandLogo } from '../components/BrandLogo';
import { BeforeAfterShowcase } from '../components/BeforeAfterSlider';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { PriorityWaitlistCard } from '../components/PriorityWaitlistCard';
import { TypewriterText } from '../components/TypewriterText';
import {
  LEADPAGE_STYLE_FILTERS,
  filterLeadpageScenarios,
  getHeroFilmstripItems,
  type LeadpageStyleFilterId,
} from './leadpageScenarios';

const HERO_TYPING_PHRASES = [
  'Qualquer cenário.',
  'Qualquer destino.',
  'Ensaio de estúdio.',
  'Cena de cinema.',
] as const;

const LIVE_PROMPT_EXAMPLES = [
  'Retrato editorial ao pôr do sol em Milão com luz dourada natural...',
  'Executivo em escritório panorâmico com vista da cidade ao entardecer...',
  'Ao lado de um superesportivo à noite em Dubai com reflexos reais...',
  'Na neve dos Alpes suíços com jaqueta de inverno e céu azul limpo...',
] as const;

const REVEAL_VIEWPORT = { once: true, amount: 0.08 } as const;
const REVEAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

type LegalModalTopic = 'termos' | 'privacidade' | 'lgpd' | null;

const WAITLIST_FAQ_ITEMS = [
  {
    q: 'Quanto custa entrar na lista de espera?',
    a: 'Entrar na lista é 100% gratuito. Quando sua onda for liberada e você ativar sua conta dentro do prazo de 48h, já começa com 10 créditos grátis iniciais (1 foto completa), além de todos os créditos bônus conquistados por indicações.',
  },
  {
    q: 'Como funciona o fura-fila e os créditos extras?',
    a: 'Assim que informa seu e-mail, você recebe um link exclusivo da fila. Completando seu objetivo e WhatsApp opcional você ganha +5 pontos de prioridade. Cada amigo que entrar pelo seu link soma +10 pontos: com 1 amigo você garante a 1ª onda; com 3 amigos ganha +10 créditos extras; com 5 amigos ganha +20 créditos (suficiente para gerar no modo PromptFace Ultra HD).',
  },
  {
    q: 'Por que a liberação acontecerá em ondas semanais?',
    a: 'Para manter velocidade alta e realismo fotográfico consistente para todos os usuários desde o primeiro dia, os acessos começarão a ser liberados em lotes semanais ordenados pela prioridade da fila — com aviso por e-mail e WhatsApp (se informado).',
  },
  {
    q: 'Minhas fotos de referência ficam privadas e seguras?',
    a: 'Sim. Seguimos integralmente a LGPD (Lei nº 13.709/2018): suas fotos de referência são privadas por padrão, usadas apenas quando você solicita uma geração, jamais são publicadas sem autorização e nunca são usadas para treinar modelos públicos.',
  },
];

const LEGAL_MODAL_CONTENT: Record<
  Exclude<LegalModalTopic, null>,
  { title: string; paragraphs: string[] }
> = {
  termos: {
    title: 'Termos de Uso — PromptFace',
    paragraphs: [
      'Ao usar o PromptFace (promptface.com.br), você concorda em enviar exclusivamente fotografias do seu próprio rosto ou de pessoas que deram autorização expressa e documentada.',
      'É estritamente proibido gerar conteúdo sexual ou nudez, violência, falsificação de identidade ou documentos, deepfakes prejudiciais e material enganoso. Violações resultam em bloqueio automático.',
      'Novos cadastros liberados pela fila recebem 10 créditos iniciais (equivalente a 1 foto grátis). Em caso de falha técnica na geração, créditos reservados são estornados automaticamente.',
    ],
  },
  privacidade: {
    title: 'Política de Privacidade',
    paragraphs: [
      'Suas referências faciais e dados cadastrais são tratados com sigilo absoluto e visíveis apenas para você na sua área autenticada.',
      'Nunca treinamos modelos públicos com seu rosto: as fotos do Perfil Visual são processadas apenas para atender à geração solicitada por você e nunca são comercializadas.',
      'Ao excluir uma referência ou foto gerada na plataforma, tanto o arquivo quanto o registro associado são removidos.',
    ],
  },
  lgpd: {
    title: 'LGPD — Proteção de Dados Pessoais',
    paragraphs: [
      'Em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018), o tratamento de imagens faciais ocorre mediante consentimento explícito e específico (art. 7º, I e art. 11, I).',
      'Você pode confirmar, acessar, corrigir ou excluir permanentemente suas informações e fotos a qualquer momento.',
      'Canal do Encarregado pelo Tratamento de Dados (DPO): dpo@promptface.com.br ou suporte geral em contato@promptface.com.br.',
    ],
  },
};

export function WaitlistLeadPage() {
  const { theme, isDark, toggleTheme } = useTheme();
  const { scenarios, categories } = useCatalog();
  const [searchParams] = useSearchParams();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [selectedStyle, setSelectedStyle] =
    useState<LeadpageStyleFilterId>('destaques');
  const [heroIndex, setHeroIndex] = useState(0);
  const [rotationPausedUntil, setRotationPausedUntil] = useState(0);
  const [legalTopic, setLegalTopic] = useState<LegalModalTopic>(null);

  const heroEmailInputRef = useRef<HTMLInputElement>(null);
  const waitlistAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeHeroImage = HERO_SHOWCASE_POOL[heroIndex] ?? HERO_SHOWCASE_POOL[0];
  const [settledHeroImage, setSettledHeroImage] = useState(activeHeroImage);

  useEffect(() => {
    if (HERO_SHOWCASE_POOL.length <= 1) return;
    const preloaded: HTMLImageElement[] = [];
    const timer = window.setTimeout(() => {
      for (const item of HERO_SHOWCASE_POOL.slice(1)) {
        const img = new window.Image();
        img.referrerPolicy = 'no-referrer';
        img.decoding = 'async';
        img.src = item.image;
        preloaded.push(img);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      preloaded.length = 0;
    };
  }, []);

  useEffect(() => {
    if (HERO_SHOWCASE_POOL.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const id = window.setInterval(() => {
      if (document.hidden || Date.now() < rotationPausedUntil) return;
      setHeroIndex((prevIdx) => {
        const current = HERO_SHOWCASE_POOL[prevIdx] ?? HERO_SHOWCASE_POOL[0];
        const next = pickNextHeroImage(HERO_SHOWCASE_POOL, [current]);
        if (!next) return prevIdx;
        const foundIdx = HERO_SHOWCASE_POOL.findIndex((item) => item.id === next.id);
        return foundIdx >= 0 ? foundIdx : (prevIdx + 1) % HERO_SHOWCASE_POOL.length;
      });
    }, 4200);

    return () => window.clearInterval(id);
  }, [rotationPausedUntil]);

  useEffect(() => {
    if (!legalTopic) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegalTopic(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [legalTopic]);

  const activeScenarios = useMemo(
    () => scenarios.filter((s) => s.active !== false),
    [scenarios]
  );

  const visibleScenarios = useMemo(
    () => filterLeadpageScenarios(activeScenarios, selectedStyle, 6),
    [activeScenarios, selectedStyle]
  );

  const heroFilmstrip = useMemo(
    () => getHeroFilmstripItems(HERO_SHOWCASE_POOL, activeHeroImage.id, 6),
    [activeHeroImage.id]
  );

  const categoryCount = categories.length || 14;
  const toggleLabel = getThemeToggleLabel(theme);

  const selectHeroById = (id: string) => {
    const idx = HERO_SHOWCASE_POOL.findIndex((item) => item.id === id);
    if (idx >= 0) {
      setHeroIndex(idx);
      setRotationPausedUntil(Date.now() + 9000);
    }
  };

  const stepHero = (delta: number) => {
    setHeroIndex((prev) => {
      const len = HERO_SHOWCASE_POOL.length;
      return (prev + delta + len) % len;
    });
    setRotationPausedUntil(Date.now() + 9000);
  };

  const scrollToWaitlistForm = () => {
    waitlistAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      heroEmailInputRef.current?.focus();
    }, 320);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col">
      {/* Zone 1: Brand — Zone 2: Concise Anchor Nav — Zone 3: Theme + Primary CTA */}
      <motion.header
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: REVEAL_EASE }}
        className="sticky top-0 z-40 border-b border-slate-300/90 bg-white/95 dark:border-white/10 dark:bg-[#08080C]/90 backdrop-blur-md transition-colors duration-200"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 md:gap-8">
          <Link
            to="/"
            aria-label="PromptFace — Lista de espera"
            className="inline-flex items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
          >
            <BrandLogo size="md" animateEntrance />
          </Link>

          <nav
            aria-label="Navegação da página"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-700 dark:text-[#B4B4BE]"
          >
            <a
              href="#prova-real"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Antes e depois
            </a>
            <a
              href="#diferencial"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Diferencial
            </a>
            <a
              href="#como-funciona"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Como funciona
            </a>
            <a
              href="#cenarios"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Cenários
            </a>
            <a
              href="#fila-vip"
              className="hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Fila VIP
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="leadpage-theme-toggle"
              onClick={toggleTheme}
              aria-pressed={!isDark}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-300 bg-slate-100 text-slate-950 hover:bg-slate-200 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:border-[#8B5CF6] transition-colors shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-violet-800" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={scrollToWaitlistForm}
              className="inline-flex items-center justify-center px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold tracking-wide text-white shadow-sm shadow-[#7C3AED]/25 hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              Entrar na fila
            </button>
          </div>
        </div>
      </motion.header>

      <main className="flex-1">
        {/* SECTION 1: HERO STAGE + PRIORITY CAPTURE (Desktop Split / Mobile Portrait-First Rhythm) */}
        <section
          id="entrar-fila"
          className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-5 pb-12 lg:pt-8 lg:pb-16"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[900px] h-[520px] rounded-full bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.12)_0%,rgba(168,85,247,0.05)_45%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.24)_0%,rgba(168,85,247,0.09)_45%,transparent_72%)] blur-3xl pf-hero-glow"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-x-10 lg:gap-y-5 items-start">
            {/* Editorial Headline & Value Prop */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: REVEAL_EASE }}
              className="lg:col-span-6 lg:row-start-1 space-y-3.5 sm:space-y-4"
            >
              <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2.5 text-[11px] sm:text-xs font-medium text-violet-800 dark:text-[#C4B5FD] whitespace-nowrap">
                <svg
                  viewBox="0 0 100 112"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-hidden="true"
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 text-violet-800 dark:text-[#C4B5FD]"
                >
                  <path
                    d="M40 89 C58 80 78 69 90 59 C96 54 97 45 94 37 L74 32 C64 42 54 47 47 51 C41 55 40 60 40 68 Z"
                    fill="currentColor"
                    fillOpacity="0.82"
                  />
                  <path
                    d="M3 108 L3 58 C11 42 21 34 32 32 L32 82 C32 89 27 94 19 99 Z"
                    fill="currentColor"
                    fillOpacity="0.72"
                  />
                  <path
                    d="M3 62 C3 44 13 33 32 32 C53 31 71 33 83 38 C90 41 94 49 92 57 C96 50 97 42 96 34 C94 14 72 5 37 5 C12 5 3 19 3 43 Z"
                    fill="currentColor"
                  />
                </svg>
                <span>Beta fechado</span>
                <span aria-hidden="true" className="opacity-50">·</span>
                <span>Ondas semanais começam em breve</span>
                <span aria-hidden="true" className="hidden sm:inline opacity-50">·</span>
                <span className="hidden sm:inline">10 créditos no convite</span>
              </div>

              <h1 className="font-display text-[1.9rem] sm:text-[2.55rem] lg:text-[2.85rem] font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white text-balance">
                Sua selfie comum.
                <span className="block min-h-[1.12em]">
                  <TypewriterText
                    phrases={HERO_TYPING_PHRASES}
                    typeSpeedMs={44}
                    deleteSpeedMs={24}
                    holdMs={2100}
                    textClassName="bg-gradient-to-r from-[#A855F7] via-[#C084FC] to-[#EC4899] bg-clip-text text-transparent"
                    cursorClassName="bg-[#EC4899]"
                  />
                </span>
                O mesmo rosto real.
              </h1>

              <p className="text-[15px] sm:text-base text-slate-700 dark:text-[#B4B4BE] leading-relaxed max-w-xl">
                Envie uma foto simples do celular e gere ensaios de estúdio, destinos
                internacionais e cenas de cinema preservando seus traços e expressão
                natural. Entre na 1ª onda e comece com{' '}
                <strong className="font-semibold text-slate-950 dark:text-white">
                  10 créditos grátis
                </strong>{' '}
                quando seu convite abrir.
              </p>
            </motion.div>

            {/* Interactive Portrait Stage — Between headline and form on mobile; right column on desktop */}
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.55, delay: 0.1, ease: REVEAL_EASE }}
              className="lg:col-span-6 lg:row-span-2 lg:col-start-7 lg:row-start-1 space-y-2.5"
            >
              <div className="relative w-full aspect-square sm:aspect-[4/5] lg:aspect-auto lg:h-[500px] rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-[#0E0E15]">
                {/* Persistent settled frame underneath so uncached image switches never flash blank */}
                <ImageWithFallback
                  src={settledHeroImage.image}
                  alt=""
                  aria-hidden="true"
                  className="absolute inset-0 w-full h-full object-cover object-top"
                />
                <AnimatePresence initial={false}>
                  <motion.div
                    key={activeHeroImage.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="absolute inset-0"
                  >
                    <ImageWithFallback
                      src={activeHeroImage.image}
                      alt={`${activeHeroImage.caption} — Demonstração com o mesmo modelo`}
                      decoding="async"
                      onLoad={() => setSettledHeroImage(activeHeroImage)}
                      className="w-full h-full object-cover object-top"
                    />
                  </motion.div>
                </AnimatePresence>

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080C]/90 via-[#08080C]/20 to-transparent z-[1]" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 pr-24 z-[2] pointer-events-none">
                  <p className="text-xs text-[#D4D4D8]">
                    Demonstração com o mesmo modelo · Foto gerada por IA
                  </p>
                  <p className="mt-0.5 font-display text-sm sm:text-base font-semibold text-white truncate">
                    {activeHeroImage.label}
                  </p>
                </div>

                <div className="absolute bottom-3.5 right-3.5 flex items-center gap-1.5 z-10">
                  <button
                    type="button"
                    onClick={() => stepHero(-1)}
                    aria-label="Cenário anterior da vitrine"
                    className="w-9 h-9 rounded-lg bg-[#08080C]/80 hover:bg-[#08080C] text-white border border-white/15 inline-flex items-center justify-center backdrop-blur-sm transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => stepHero(1)}
                    aria-label="Próximo cenário da vitrine"
                    className="w-9 h-9 rounded-lg bg-[#08080C]/80 hover:bg-[#08080C] text-white border border-white/15 inline-flex items-center justify-center backdrop-blur-sm transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Quick Thumbnails Selector */}
              <div className="space-y-2">
                <div
                  role="group"
                  aria-label="Escolher cenário da demonstração"
                  className="grid grid-cols-6 gap-2"
                >
                  {heroFilmstrip.map((item) => {
                    const isActive = item.id === activeHeroImage.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectHeroById(item.id)}
                        aria-label={`Ver ${item.label}`}
                        aria-pressed={isActive}
                        className={`relative aspect-[3/4] rounded-xl overflow-hidden border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                          isActive
                            ? 'border-[#A855F7] ring-2 ring-[#A855F7]/35'
                            : 'border-slate-300 dark:border-white/10 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <ImageWithFallback
                          src={item.image}
                          alt={item.label}
                          decoding="async"
                          className="w-full h-full object-cover object-top"
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600 dark:text-[#A1A1AA] text-center lg:text-right">
                  Mesmo rosto preservado em {HERO_SHOWCASE_POOL.length} cenários reais · Clique acima para comparar
                </p>
              </div>
            </motion.div>

            {/* Primary Conversion Form Card */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16, ease: REVEAL_EASE }}
              className="lg:col-span-6 lg:row-start-2 space-y-4"
            >
              <div ref={waitlistAnchorRef}>
                <PriorityWaitlistCard
                  idPrefix="leadpage-waitlist"
                  source="generation"
                  variant="hero"
                  inputRef={heroEmailInputRef}
                  badgeText="Garanta seu lugar na 1ª onda"
                  title="Entre na fila prioritária e receba bônus de abertura"
                  description="Informe seu e-mail em 10 segundos. Na etapa seguinte você personaliza seu estilo, cadastra seu WhatsApp opcional e libera seu link para ganhar até +20 créditos."
                  ctaLabel="Reservar minha vaga"
                />
              </div>

              <div className="rounded-xl border border-slate-300/90 bg-slate-50/90 dark:border-white/10 dark:bg-[#101018] divide-y sm:divide-y-0 divide-slate-200 dark:divide-white/10 flex flex-col sm:flex-row sm:flex-wrap xl:flex-nowrap sm:items-center sm:justify-between sm:gap-x-2.5 sm:gap-y-1.5 sm:px-3 sm:py-2 text-xs sm:text-[11px] xl:text-[10.5px] text-slate-700 dark:text-[#C4C4CE]">
                <span className="flex items-center gap-2 sm:gap-1.5 px-3.5 py-2.5 sm:p-0 sm:whitespace-nowrap min-w-0">
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>10 créditos grátis no convite</span>
                </span>
                <span className="flex items-center gap-2 sm:gap-1.5 px-3.5 py-2.5 sm:p-0 sm:whitespace-nowrap min-w-0">
                  <Lock className="w-3.5 h-3.5 text-violet-700 dark:text-[#A855F7] shrink-0" aria-hidden="true" />
                  <span>Referências privadas (LGPD)</span>
                </span>
                <span className="flex items-center gap-2 sm:gap-1.5 px-3.5 py-2.5 sm:p-0 sm:whitespace-nowrap min-w-0">
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Até +20 créditos por convite</span>
                </span>
              </div>
            </motion.div>
          </div>
        </section>

        {/* SECTION 2: INTERACTIVE BEFORE / AFTER PROOF */}
        <section
          id="prova-real"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-t border-slate-300 dark:border-white/10"
        >
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
                Prova visual de identidade
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                De selfie espontânea no celular para fotografia com direção de arte
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-slate-700 dark:text-[#A1A1AA]">
                Arraste a linha em qualquer direção e compare fidelidade de expressão, luz natural e textura real de pele — sem aparência plástica de filtro.
              </p>
            </div>
            <button
              type="button"
              onClick={scrollToWaitlistForm}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <span>Testar com minha selfie na abertura</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 26, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.55, delay: 0.08, ease: REVEAL_EASE }}
            className="mt-10"
          >
            <BeforeAfterShowcase />
          </motion.div>
        </section>

        {/* SECTION 2B: WHY WE ARE DIFFERENT — IDENTICAL FACE & UNLIMITED LOCATIONS */}
        <section
          id="diferencial"
          aria-labelledby="diferencial-heading"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-t border-slate-300 dark:border-white/10"
        >
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="max-w-3xl"
          >
            <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
              Por que somos diferentes
            </p>
            <h2
              id="diferencial-heading"
              className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance"
            >
              Rosto idêntico ao seu, sem pagar R$ 800 a R$ 3.000+ por um único ensaio
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              Outras ferramentas criam apenas alguém “parecido” com aparência artificial. O PromptFace preserva seus traços reais para gerar fotografias dignas de ensaio profissional — com ideias, looks e lugares verdadeiramente ilimitados.
            </p>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Value & Cost Contrast Card */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.5, ease: REVEAL_EASE }}
              className="lg:col-span-5 rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 sm:p-7 flex flex-col justify-between gap-6 min-w-0"
            >
              <div className="space-y-5 min-w-0">
                <div className="rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-[#0B0B11] p-4 space-y-2.5 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="text-xs font-semibold text-slate-600 dark:text-[#A1A1AA]">
                      Ensaio fotográfico tradicional
                    </span>
                    <span className="font-mono-num text-xs font-bold text-slate-700 dark:text-[#A1A1AA]">
                      R$ 800 – R$ 3.000+
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
                    <li className="flex items-start gap-2">
                      <X className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>Preso a um único estúdio ou locação e poucas trocas de roupa</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <X className="w-3.5 h-3.5 text-slate-500 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>Agenda de fotógrafo, deslocamento e dias esperando entrega</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl border border-violet-600/45 bg-violet-50/75 dark:border-[#8B5CF6]/50 dark:bg-[#7C3AED]/15 p-4 space-y-2.5 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-950 dark:text-white">
                      <Camera className="w-3.5 h-3.5 text-violet-700 dark:text-[#C4B5FD] shrink-0" aria-hidden="true" />
                      <span>No PromptFace</span>
                    </span>
                    <span className="text-xs font-semibold text-violet-800 dark:text-[#C4B5FD]">
                      Grátis na entrada · planos acessíveis
                    </span>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-800 dark:text-[#E4E4E7]">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>Seu rosto preservado com luz, pele e textura naturais em segundos</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" aria-hidden="true" />
                      <span>Ideias e destinos ilimitados: estúdio, viagens, carros, luxo ou livre</span>
                    </li>
                  </ul>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToWaitlistForm}
                className="w-full inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-3 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white text-center shadow-sm shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
              >
                <span>Garantir minha vaga com créditos grátis</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </motion.div>

            {/* 3 Identical-Face Differentiators */}
            <div className="lg:col-span-7 grid grid-cols-1 gap-4">
              {[
                {
                  index: '01 · Fidelidade facial',
                  title: 'Seu rosto idêntico em qualquer ângulo — não um filtro genérico',
                  desc: 'Construímos a geração sobre o seu Perfil Visual privado para preservar formato dos olhos, nariz, sorriso, tom de pele e expressão natural sem parecer montagem.',
                },
                {
                  index: '02 · Sem limites de lugar',
                  title: 'Aqui a ideia e o lugar são ilimitados',
                  desc: 'Hoje você gera um retrato executivo; amanhã aparece em Milão, Dubai, nos Alpes, com um superesportivo ou escreve qualquer cenário inédito do zero na Criação Livre.',
                },
                {
                  index: '03 · Economia real',
                  title: 'Resultados de ensaio premium por uma fração do custo tradicional',
                  desc: 'Em vez de gastar centenas ou milhares de reais para fotografar em um único lugar, você começa grátis com os créditos do convite e renova suas fotos sempre que precisar.',
                },
              ].map((item, idx) => (
                <motion.div
                  key={item.index}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={REVEAL_VIEWPORT}
                  transition={{ duration: 0.45, delay: idx * 0.08, ease: REVEAL_EASE }}
                  className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-5 sm:p-6 space-y-1.5 transition-all hover:border-violet-600/45 hover:shadow-lg hover:shadow-[#7C3AED]/10 dark:hover:border-[#8B5CF6]/45"
                >
                  <p className="font-mono-num text-xs font-semibold text-violet-700 dark:text-[#A855F7]">
                    {item.index}
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                    {item.desc}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: ASYMMETRIC CAPABILITIES BENTO */}
        <section
          id="como-funciona"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-t border-slate-300 dark:border-white/10"
        >
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="max-w-2xl"
          >
            <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
              Como o PromptFace funciona
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Preserva quem você é. Recria tudo ao redor.
            </h2>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Marquee Capabilities Panel */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.5, ease: REVEAL_EASE }}
              className="lg:col-span-7 rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-[#C4B5FD]">
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Fluxo em 3 passos simples</span>
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                  Sem prompts complicados nem ensaios caros de estúdio
                </h3>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-white/10">
                {[
                  {
                    num: '01',
                    title: 'Envie referências simples do seu rosto',
                    body: 'Algumas selfies nítidas bastam para montar seu Perfil Visual privado e manter seus traços reconhecíveis em qualquer ângulo.',
                  },
                  {
                    num: '02',
                    title: 'Escolha um cenário pronto ou crie do zero',
                    body: `Navegue por ${activeScenarios.length} cenários em ${categoryCount} estilos ou descreva roupa, iluminação e ambiente livremente.`,
                  },
                  {
                    num: '03',
                    title: 'Baixe suas fotos com luz e textura reais',
                    body: 'Gere ensaios corporativos, viagens, carros esportivos ou editoriais cinematográficos em segundos — com privacidade total.',
                  },
                ].map((step, idx) => (
                  <motion.div
                    key={step.num}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={REVEAL_VIEWPORT}
                    transition={{ duration: 0.4, delay: idx * 0.08, ease: REVEAL_EASE }}
                    className="py-4 first:pt-2 last:pb-0 flex items-start gap-4"
                  >
                    <span className="font-mono-num text-xs font-bold text-violet-700 dark:text-[#A855F7] pt-1 shrink-0">
                      {step.num}
                    </span>
                    <div className="space-y-1">
                      <h4 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                        {step.title}
                      </h4>
                      <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                        {step.body}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Strategic Live Prompt Typing Preview */}
              <div className="rounded-xl border border-violet-500/30 bg-slate-50/90 dark:border-[#8B5CF6]/30 dark:bg-[#0B0B12] px-4 py-3 space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-700 dark:text-[#C4B5FD]">
                  Exemplo na Criação Livre
                </p>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-[#E4E4E7] min-h-[2.6em] leading-snug">
                  <TypewriterText
                    phrases={LIVE_PROMPT_EXAMPLES}
                    typeSpeedMs={30}
                    deleteSpeedMs={15}
                    holdMs={2200}
                    cursorClassName="bg-violet-600 dark:bg-[#A855F7]"
                  />
                </p>
              </div>
            </motion.div>

            {/* Companion Differentiation & Privacy Panel */}
            <motion.div
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={REVEAL_VIEWPORT}
              transition={{ duration: 0.5, delay: 0.1, ease: REVEAL_EASE }}
              className="lg:col-span-5 rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-6 sm:p-8 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-[#C4B5FD]">
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  <span>Controle criativo + LGPD</span>
                </span>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
                  Feito para uso pessoal, criadores e posicionamento profissional
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  De um retrato executivo impecável para LinkedIn e palestras até
                  produções de viagem, luxo e estética cinematográfica — tudo
                  partindo das suas fotos privadas.
                </p>

                <ul className="space-y-3 pt-2 text-sm text-slate-800 dark:text-[#E4E4E7]">
                  {[
                    'Nunca usamos seu rosto para treinar modelos públicos',
                    'Fotos geradas e referências privadas por padrão',
                    'Estorno automático de créditos em qualquer erro técnico',
                  ].map((point) => (
                    <li key={point} className="flex items-start gap-2.5">
                      <ShieldCheck
                        className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={scrollToWaitlistForm}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-violet-700 text-xs font-semibold text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
              >
                <span>Garantir acesso antecipado</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </motion.div>
          </div>
        </section>

        {/* SECTION 4: INTERACTIVE STYLE & SCENARIO EXPLORER */}
        <section
          id="cenarios"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-t border-slate-300 dark:border-white/10"
        >
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-6"
          >
            <div>
              <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
                Catálogo pronto para explorar
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
                {activeScenarios.length} cenários prontos em {categoryCount} categorias
              </h2>
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-violet-700 dark:text-[#C4B5FD]">
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                Cenários novos todos os dias
              </p>
            </div>

            {/* Interactive Style Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filtrar cenários por estilo"
              className="flex flex-nowrap overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full items-center gap-1 p-1 rounded-xl border border-slate-300 bg-slate-100 dark:border-white/10 dark:bg-[#121219]"
            >
              {LEADPAGE_STYLE_FILTERS.map((filter) => {
                const active = selectedStyle === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedStyle(filter.id)}
                    className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-slate-950 shadow-sm dark:bg-[#7C3AED] dark:text-white'
                        : 'text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white'
                    }`}
                  >
                    {filter.label}
                  </button>
                );
              })}
            </div>
          </motion.div>

          <div className="mt-8 sm:mt-10 grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
            {visibleScenarios.map((scenario, idx) => (
              <motion.article
                key={scenario.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                whileHover={{ y: -3 }}
                viewport={REVEAL_VIEWPORT}
                transition={{ duration: 0.42, delay: Math.min(idx, 5) * 0.06, ease: REVEAL_EASE }}
                className={`group rounded-xl sm:rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface overflow-hidden flex-col transition-all hover:border-violet-600/50 hover:shadow-lg hover:shadow-[#7C3AED]/10 dark:hover:border-[#8B5CF6]/50 ${
                  idx >= 4 ? 'hidden sm:flex' : 'flex'
                }`}
              >
                <div className="relative aspect-[5/6] overflow-hidden bg-slate-900">
                  <ImageWithFallback
                    src={scenario.image}
                    alt={scenario.title}
                    showSkeleton
                    decoding="async"
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080C]/80 via-transparent to-transparent" />
                </div>
                <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
                  <div className="space-y-1 sm:space-y-1.5">
                    <p className="text-[10px] sm:text-xs font-medium text-violet-700 dark:text-[#C4B5FD] truncate">
                      {scenario.categoryName}
                    </p>
                    <h3 className="font-display text-xs sm:text-base font-semibold text-slate-950 dark:text-white leading-snug line-clamp-2">
                      {scenario.title}
                    </h3>
                    <p className="hidden sm:block text-sm text-slate-700 dark:text-[#A1A1AA] line-clamp-2 leading-relaxed">
                      {scenario.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={scrollToWaitlistForm}
                    className="inline-flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-semibold text-violet-800 hover:text-violet-950 dark:text-[#C4B5FD] dark:hover:text-white transition-colors self-start"
                  >
                    <span className="sm:hidden">Testar estilo</span>
                    <span className="hidden sm:inline">Testar este estilo no lançamento</span>
                    <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </motion.article>
            ))}
          </div>
        </section>

        {/* SECTION 5: VIP QUEUE & REFERRAL LADDER */}
        <section
          id="fila-vip"
          className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-20 border-t border-slate-300 dark:border-white/10"
        >
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
                Programa de acesso antecipado
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
                Entre hoje, suba na fila e acumule créditos para o lançamento
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-700 dark:text-[#A1A1AA]">
                Na abertura, as vagas começarão a ser liberadas por ordem de prioridade. Quem confirma preferências e convida amigos entra na frente com mais saldo.
              </p>
            </div>
            <button
              type="button"
              onClick={scrollToWaitlistForm}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#C4B5FD] dark:hover:text-white transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <span>Pegar meu link exclusivo</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                index: '01 · Entrada',
                title: '10 créditos grátis',
                desc: 'Reservados para você testar sua primeira foto completa ao ativar seu convite dentro de 48h.',
              },
              {
                index: '02 · Perfil + WhatsApp',
                title: '+5 pontos na fila',
                desc: 'Escolha seu objetivo principal e opcionalmente cadastre seu WhatsApp para receber o aviso antes.',
              },
              {
                index: '03 · 1 amigo indicado',
                title: 'Prioridade na 1ª onda',
                desc: 'Cada amigo soma +10 pontos no seu lugar e já garante prioridade nos primeiros lotes semanais.',
              },
              {
                index: '04 · 3 a 5 amigos',
                title: '+10 a +20 créditos',
                desc: 'Com 3 amigos você ganha +10 créditos; com 5 amigos, +20 créditos extras para gerar em PromptFace Ultra HD (máxima definição).',
              },
            ].map((tier, idx) => (
              <motion.div
                key={tier.index}
                initial={{ opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={REVEAL_VIEWPORT}
                transition={{ duration: 0.45, delay: idx * 0.08, ease: REVEAL_EASE }}
                className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-6 space-y-2.5 transition-all hover:border-violet-600/45 hover:shadow-lg hover:shadow-[#7C3AED]/10 dark:hover:border-[#8B5CF6]/45"
              >
                <p className="font-mono-num text-xs font-semibold text-violet-700 dark:text-[#A855F7]">
                  {tier.index}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white">
                  {tier.title}
                </h3>
                <p className="text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                  {tier.desc}
                </p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* SECTION 6: FAQ */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 py-16 border-t border-slate-300 dark:border-white/10">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.5, ease: REVEAL_EASE }}
            className="text-center space-y-2"
          >
            <p className="text-xs font-medium text-violet-700 dark:text-[#A855F7]">
              Dúvidas frequentes
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
              Tudo sobre a lista de espera e privacidade
            </h2>
          </motion.div>

          <div className="mt-10 space-y-3">
            {WAITLIST_FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <motion.div
                  key={item.q}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={REVEAL_VIEWPORT}
                  transition={{ duration: 0.4, delay: idx * 0.06, ease: REVEAL_EASE }}
                  className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left hover:bg-slate-100/70 dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <span className="font-display text-base font-medium text-slate-950 dark:text-white">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 text-slate-600 dark:text-[#A1A1AA] shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-violet-700 dark:text-[#8B5CF6]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.24, ease: REVEAL_EASE }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed border-t border-slate-200 dark:border-white/5 pt-4">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-16">
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={REVEAL_VIEWPORT}
            transition={{ duration: 0.55, ease: REVEAL_EASE }}
            className="rounded-2xl border border-violet-600/40 bg-white dark:border-[#7C3AED]/45 dark:bg-[#17171F] p-8 sm:p-10 text-center space-y-4 shadow-sm dark:shadow-none"
          >
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-700 dark:text-[#C4B5FD]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>LGPD · Sem compromisso · 100% grátis entrar</span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-white text-balance">
              Garanta sua posição antes que a 1ª onda feche
            </h2>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-xl mx-auto">
              Quem entra agora garante prioridade no beta fechado, começa com 10 créditos grátis e pode acumular até +20 créditos extras convidando amigos.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={scrollToWaitlistForm}
                className="pf-snake-btn inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
              >
                <span>Garantir minha vaga agora</span>
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </section>
      </main>

      {/* Quiet Legal Footer */}
      <footer className="border-t border-slate-300 bg-white dark:border-white/10 dark:bg-[#08080C] py-8 transition-colors duration-200">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
          <div className="flex flex-wrap items-center gap-4">
            <BrandLogo size="sm" />
            <span>© {new Date().getFullYear()} PromptFace · promptface.com.br</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setLegalTopic('termos')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Termos de Uso
            </button>
            <button
              type="button"
              onClick={() => setLegalTopic('privacidade')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              Privacidade
            </button>
            <button
              type="button"
              onClick={() => setLegalTopic('lgpd')}
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              LGPD
            </button>
            <a
              href="mailto:contato@promptface.com.br"
              className="hover:text-slate-950 dark:hover:text-white transition-colors"
            >
              contato@promptface.com.br
            </a>
          </div>
        </div>
      </footer>

      {/* In-Page Accessible Legal & LGPD Summary Modal */}
      {legalTopic && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="leadpage-legal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          onClick={() => setLegalTopic(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-300 bg-white dark:border-white/15 dark:bg-[#17171F] p-6 sm:p-7 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h3
                id="leadpage-legal-title"
                className="font-display text-lg font-bold text-slate-950 dark:text-white"
              >
                {LEGAL_MODAL_CONTENT[legalTopic].title}
              </h3>
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                aria-label="Fechar aviso"
                className="w-8 h-8 rounded-lg border border-slate-300 dark:border-white/15 inline-flex items-center justify-center text-slate-700 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
              {LEGAL_MODAL_CONTENT[legalTopic].paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setLegalTopic(null)}
                className="px-4 py-2 rounded-xl bg-violet-700 text-white text-xs font-semibold hover:bg-violet-800 transition-colors"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </MotionConfig>
  );
}
