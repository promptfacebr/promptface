import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { HERO_SHOWCASE_POOL, LOGO_P_LINE_URL } from '../shared/catalog';
import { useRotatingHeroImage } from '../shared/heroRotation';
import { useCatalog } from '../shared/useCatalog';
import { saveInviteCode } from '../shared/invites';
import { useTheme } from '../context/ThemeContext';
import { getThemeShortLabel, getThemeToggleLabel } from '../shared/theme';
import { BrandLogo } from '../components/BrandLogo';
import { BeforeAfterShowcase } from '../components/BeforeAfterSlider';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { PriorityWaitlistCard } from '../components/PriorityWaitlistCard';

const WAITLIST_FAQ_ITEMS = [
  {
    q: 'Quanto custa entrar na lista de espera?',
    a: 'Entrar na lista é 100% gratuito. Quando sua onda for liberada e você criar ou acessar sua conta dentro do prazo de 48h, já recebe os 10 créditos grátis iniciais (1 foto completa) além dos créditos extras das suas indicações.',
  },
  {
    q: 'Como funciona o fura-fila e os bônus de indicação?',
    a: 'Assim que você informa seu e-mail, recebe um link exclusivo da fila. Cada amigo que se inscreve pelo seu link sobe sua prioridade (+10 pontos). Com 1 amigo você entra na 1ª onda; com 3 amigos ganha +10 créditos extras; com 5 amigos ganha +20 créditos (suficiente para 1 foto no Nano Banana Pro).',
  },
  {
    q: 'Por que a liberação acontece em ondas?',
    a: 'Para garantir velocidade máxima e qualidade fotográfica realista para cada usuário, liberamos o acesso em lotes semanais por ordem de prioridade na fila, com aviso por e-mail e WhatsApp (caso você informe).',
  },
  {
    q: 'Minhas fotos enviadas ficam seguras e privadas?',
    a: 'Sim. Seguimos a LGPD: suas fotos de referência são privadas por padrão, nunca são exibidas sem sua permissão e jamais são usadas para treinar modelos públicos de inteligência artificial.',
  },
];

export function WaitlistLeadPage() {
  const { theme, isDark, toggleTheme } = useTheme();
  const { scenarios } = useCatalog();
  const [searchParams] = useSearchParams();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const heroEmailInputRef = useRef<HTMLInputElement>(null);
  const waitlistAnchorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    saveInviteCode(searchParams.get('ref'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const heroImage = useRotatingHeroImage(HERO_SHOWCASE_POOL);
  const activeScenarios = scenarios.filter((s) => s.active !== false);
  const popularPreview = activeScenarios.filter((s) => s.popular).slice(0, 6);

  const toggleLabel = getThemeToggleLabel(theme);
  const toggleShort = getThemeShortLabel(theme);

  const scrollToWaitlistForm = () => {
    waitlistAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      heroEmailInputRef.current?.focus();
    }, 300);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Distraction-free Leadpage Header */}
      <header className="sticky top-0 z-40 border-b border-slate-300/90 bg-white/95 dark:border-white/10 dark:bg-[#08080C]/90 backdrop-blur-md transition-colors duration-200">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <Link
            to="/"
            aria-label="PromptFace — Lista de espera"
            className="inline-flex items-center whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 dark:focus-visible:ring-[#8B5CF6]"
          >
            <BrandLogo size="md" animateEntrance />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              data-testid="leadpage-theme-toggle"
              onClick={toggleTheme}
              aria-pressed={!isDark}
              aria-label={toggleLabel}
              title={toggleLabel}
              className="inline-flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-xl border border-slate-300 bg-slate-100 text-slate-950 hover:bg-slate-200 dark:border-white/15 dark:bg-[#17171F] dark:text-white dark:hover:border-[#8B5CF6] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 text-violet-800 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{toggleShort}</span>
            </button>

          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ABOVE-THE-FOLD HERO + CONVERSION FORM */}
        <section
          id="entrar-fila"
          className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-8 pb-14 lg:pt-14 lg:pb-20"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[900px] h-[520px] rounded-full bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.12)_0%,rgba(168,85,247,0.05)_45%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(124,58,237,0.24)_0%,rgba(168,85,247,0.09)_45%,transparent_72%)] blur-3xl pf-hero-glow"
          />

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 lg:row-start-1 space-y-6"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-violet-600/35 bg-violet-50 text-violet-900 dark:border-[#8B5CF6]/40 dark:bg-[#7C3AED]/15 dark:text-[#C4B5FD] text-xs font-semibold uppercase tracking-wider">
                <img
                  src={LOGO_P_LINE_URL}
                  alt=""
                  aria-hidden="true"
                  className="w-3.5 h-3.5 shrink-0 object-contain"
                />
                <span>Acesso antecipado · Liberação por ondas</span>
              </div>

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[3.1rem] font-bold tracking-tight leading-[1.08] text-slate-950 dark:text-white text-balance">
                Sua imaginação. Seu rosto. Fotos hiper-realistas com IA.
              </h1>

              <p className="text-base sm:text-lg text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
                Transforme uma selfie comum em ensaios profissionais, viagens pelo mundo e cenários cinematográficos preservando sua identidade facial. Entre na fila prioritária e garanta{' '}
                <strong className="font-semibold text-slate-950 dark:text-white">
                  10 créditos grátis
                </strong>{' '}
                na abertura.
              </p>
            </motion.div>

            {/* Card único da vitrine: uma foto por vez, deslizando de lado.
                No celular fica entre o texto e o formulário; no desktop é a
                coluna da direita (ocupa as 2 linhas do grid). */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08 }}
              className="lg:col-span-6 lg:row-span-2 lg:col-start-7 lg:row-start-1 lg:h-full"
            >
              <div className="relative aspect-[3/4] lg:aspect-auto lg:h-full lg:min-h-[560px] rounded-2xl overflow-hidden border border-slate-300 dark:border-white/10 bg-slate-900 dark:bg-[#17171F]">
                <AnimatePresence initial={false}>
                  <motion.figure
                    key={heroImage.id}
                    initial={{ opacity: 0, x: 80 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -80 }}
                    transition={{ duration: 0.5, ease: 'easeOut' }}
                    className="absolute inset-0"
                  >
                    <ImageWithFallback
                      src={heroImage.image}
                      alt={`${heroImage.caption} — Demonstração com o mesmo modelo`}
                      decoding="async"
                      className="w-full h-full object-cover object-top"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#08080C]/90 via-[#08080C]/20 to-transparent" />
                    <figcaption className="absolute inset-x-0 bottom-0 p-3 sm:p-3.5">
                      <p className="text-[11px] text-[#D4D4D8]">
                        Demonstração · Foto gerada por IA
                      </p>
                      <p className="text-xs sm:text-sm font-medium text-white truncate">
                        {heroImage.label}
                      </p>
                    </figcaption>
                  </motion.figure>
                </AnimatePresence>
              </div>
              <p className="mt-3 text-xs text-slate-700 dark:text-[#A1A1AA] text-center lg:text-right">
                A mesma pessoa em cenários diferentes · A vitrine troca sozinha · Modelo de demonstração
              </p>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.12 }}
              className="lg:col-span-6 lg:row-start-2 space-y-6"
            >
              <div ref={waitlistAnchorRef}>
                <PriorityWaitlistCard
                  idPrefix="leadpage-waitlist"
                  source="generation"
                  variant="hero"
                  inputRef={heroEmailInputRef}
                  badgeText="Garanta sua vaga na 1ª onda"
                  title="Receba seu acesso prioritário + bônus de lançamento"
                  description="Digite seu e-mail para entrar na fila. Na próxima etapa você escolhe seu objetivo, cadastra seu WhatsApp e ganha até +20 créditos extras."
                  ctaLabel="Quero entrar na fila"
                />
              </div>

              <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 text-xs text-slate-700 dark:text-[#A1A1AA]">
                {[
                  '10 créditos grátis ao ativar',
                  'Referências privadas (LGPD)',
                  'Até +20 créditos por convite',
                ].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>
          </div>
        </section>

        {/* INTERACTIVE BEFORE / AFTER PROOF */}
        <section
          id="prova-real"
          className="mx-auto max-w-6xl px-4 sm:px-6 py-16 border-t border-slate-300 dark:border-white/10"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
                Prova real de identidade
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white text-balance">
                Arraste o controle e compare selfie original vs. foto gerada
              </h2>
              <p className="mt-2 text-sm text-slate-700 dark:text-[#A1A1AA]">
                Sem cara de desenho ou filtro artificial: preservação facial fiel com luz e textura fotográfica natural.
              </p>
            </div>
            <button
              type="button"
              onClick={scrollToWaitlistForm}
              className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-700 hover:text-violet-900 dark:text-[#A855F7] dark:hover:text-white transition-colors whitespace-nowrap self-start md:self-auto"
            >
              <span>Garantir minha vaga</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-10">
            <BeforeAfterShowcase />
          </div>
        </section>

        {/* HOW THE PRIORITY QUEUE & CREDIT LADDER WORK */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 border-t border-slate-300 dark:border-white/10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
              Como funciona a fila VIP
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white text-balance">
              Entre hoje, suba posições e ganhe créditos extras no lançamento
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                step: '01. Reserve seu lugar',
                desc: 'Informe seu e-mail acima em 10 segundos. Você recebe na hora sua posição na fila e seu link exclusivo de indicação.',
              },
              {
                step: '02. Personalize e fure a fila',
                desc: 'Diga para que quer usar o PromptFace e deixe seu WhatsApp opcional para receber o aviso na frente (+5 pontos de prioridade).',
              },
              {
                step: '03. Desbloqueie créditos extras',
                desc: '1 amigo = acesso na 1ª onda · 3 amigos = +10 créditos · 5 amigos = +20 créditos para gerar no Nano Banana Pro.',
              },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface p-6 space-y-3"
              >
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

        {/* POPULAR SCENARIOS PREVIEW */}
        <section className="mx-auto max-w-6xl px-4 sm:px-6 py-16 border-t border-slate-300 dark:border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
                Catálogo pronto para você
              </p>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
                {activeScenarios.length} cenários prontos (ou crie o seu do zero)
              </h2>
            </div>
            <button
              type="button"
              onClick={scrollToWaitlistForm}
              className="text-sm font-semibold text-violet-700 hover:underline dark:text-[#A855F7] text-left"
            >
              Entrar na lista para usar estes cenários →
            </button>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {popularPreview.map((scenario) => (
              <article
                key={scenario.id}
                className="group rounded-2xl border border-slate-300 dark:border-white/10 pf-card-surface overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-slate-900">
                  <ImageWithFallback
                    src={scenario.image}
                    alt={scenario.title}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#08080C]/80 via-transparent to-transparent" />
                  <span className="absolute bottom-3 left-4 text-[11px] text-[#E4E4E7]">
                    {scenario.categoryName}
                  </span>
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-950 dark:text-white">
                      {scenario.title}
                    </h3>
                    <p className="mt-1 text-sm text-slate-700 dark:text-[#A1A1AA] line-clamp-2">
                      {scenario.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={scrollToWaitlistForm}
                    className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-violet-700 text-xs font-semibold uppercase tracking-wider text-violet-950 hover:bg-violet-100 dark:border-[#7C3AED] dark:text-white dark:hover:bg-[#7C3AED]/15 transition-colors"
                  >
                    Reservar vaga para testar
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* WAITLIST & PRIVACY FAQ */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 py-16 border-t border-slate-300 dark:border-white/10">
          <div className="text-center space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-violet-700 dark:text-[#8B5CF6]">
              Dúvidas rápidas
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              Tudo sobre a lista de espera e privacidade
            </h2>
          </div>

          <div className="mt-10 space-y-3">
            {WAITLIST_FAQ_ITEMS.map((item, idx) => {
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
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-700 dark:text-[#A1A1AA] leading-relaxed border-t border-slate-200 dark:border-white/5 pt-4">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="mx-auto max-w-4xl px-4 sm:px-6 pb-16">
          <div className="rounded-2xl border border-violet-600/40 bg-white dark:border-[#7C3AED]/45 dark:bg-[#17171F] p-8 sm:p-10 text-center space-y-4 shadow-sm dark:shadow-none">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-violet-700 dark:text-[#A855F7]">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>LGPD · Sem compromisso · 100% grátis entrar</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950 dark:text-white">
              Garanta sua posição antes que a próxima onda feche
            </h2>
            <p className="text-sm text-slate-700 dark:text-[#A1A1AA] max-w-xl mx-auto">
              Quem entra primeiro e convida amigos recebe o acesso antes do lançamento aberto, além de até +20 créditos bônus.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={scrollToWaitlistForm}
                className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all"
              >
                <span>Garantir minha vaga agora</span>
                <ArrowUp className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Legal Footer */}
      <footer className="border-t border-slate-300 bg-white dark:border-white/10 dark:bg-[#08080C] py-8 transition-colors duration-200">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-700 dark:text-[#A1A1AA]">
          <div className="flex flex-wrap items-center gap-4">
            <BrandLogo size="sm" />
            <span>© {new Date().getFullYear()} PromptFace · promptface.com.br</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={scrollToWaitlistForm} className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Termos de Uso
            </button>
            <button type="button" onClick={scrollToWaitlistForm} className="hover:text-slate-950 dark:hover:text-white transition-colors">
              Privacidade
            </button>
            <button type="button" onClick={scrollToWaitlistForm} className="hover:text-slate-950 dark:hover:text-white transition-colors">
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
    </div>
  );
}
