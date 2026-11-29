import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Aperture, ArrowLeft, ArrowRight, Camera, Check, HelpCircle, SlidersHorizontal, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  clearActiveTourIf,
  getActiveTour,
  isDesktopTourViewport,
  setActiveTour,
  shouldSuppressWelcomeTour,
  subscribeActiveTour,
  type TourId,
} from '../shared/spotlightTour';
import { SpotlightTourOverlay } from './SpotlightTourOverlay';

export const WELCOME_TOUR_SEEN_KEY = 'promptface_welcome_tour_seen';

interface WelcomeStep {
  id: 'perfil' | 'geracao' | 'estudio';
  route: string;
  routeLabel: string;
  selector: string;
  icon: typeof Camera;
  title: string;
  description: string;
}

const WELCOME_STEPS: WelcomeStep[] = [
  {
    id: 'perfil',
    route: '/perfil-visual',
    routeLabel: 'Abrir Perfil Visual',
    selector: '[data-welcome-tour="perfil"]',
    icon: Camera,
    title: '1. Configure seu Perfil Visual',
    description:
      'Envie 1 foto nítida do seu rosto e informe suas características para que a IA preserve sua identidade em qualquer foto.',
  },
  {
    id: 'geracao',
    route: '/criar',
    routeLabel: 'Ir para Geração',
    selector: '[data-welcome-tour="geracao"]',
    icon: Aperture,
    title: '2. Gere suas fotografias',
    description:
      'Acesse Criar para escolher entre 84 cenários prontos ou descrever sua cena livre em segundos.',
  },
  {
    id: 'estudio',
    route: '/studio',
    routeLabel: 'Conhecer o Studio',
    selector: '[data-welcome-tour="estudio"]',
    icon: SlidersHorizontal,
    title: '3. Refine no PromptFace Studio',
    description:
      'Troque roupa, fundo, luz ou aplique ajustes finos nas suas fotos geradas sem perder o seu rosto.',
  },
];

/**
 * Tour de boas-vindas com spotlight focado no botão correspondente da barra superior.
 * Nunca abre junto com guias próprios de página (/criar, /meu-espaco) nem abre
 * automaticamente no celular (< 768px).
 */
export function WelcomeTour() {
  const { user } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [activeTour, setActiveTourState] = useState<TourId | null>(() => getActiveTour());

  useEffect(() => subscribeActiveTour(setActiveTourState), []);

  useEffect(() => {
    if (!user || typeof window === 'undefined') {
      setOpen(false);
      clearActiveTourIf('welcome');
      return;
    }

    if (
      !isDesktopTourViewport(window.innerWidth) ||
      shouldSuppressWelcomeTour(location.pathname, getActiveTour())
    ) {
      setOpen(false);
      clearActiveTourIf('welcome');
      return;
    }

    try {
      if (!window.localStorage.getItem(WELCOME_TOUR_SEEN_KEY)) {
        setActiveTour('welcome');
        setOpen(true);
      }
    } catch {
      // Sem localStorage disponível, mantém fechado.
    }
  }, [user, location.pathname]);

  // Fecha imediatamente se outro guia da página assumir o foco
  useEffect(() => {
    if (activeTour && activeTour !== 'welcome' && open) {
      setOpen(false);
    }
  }, [activeTour, open]);

  // Sincroniza automaticamente o passo quando o usuário navega pelo fluxo principal
  useEffect(() => {
    if (!open) return;
    if (location.pathname === '/perfil-visual') {
      setStep(0);
    } else if (location.pathname === '/studio') {
      setStep(2);
    }
  }, [open, location.pathname]);

  useEffect(() => {
    return () => clearActiveTourIf('welcome');
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(WELCOME_TOUR_SEEN_KEY, '1');
    } catch {
      // Ignora indisponibilidade de storage.
    }
    setOpen(false);
    clearActiveTourIf('welcome');
  }, []);

  const suppressed = shouldSuppressWelcomeTour(location.pathname, activeTour);
  const isVisible = Boolean(user && open && !suppressed);
  const current = WELCOME_STEPS[step];
  const Icon = current.icon;
  const isFirst = step === 0;
  const isLast = step === WELCOME_STEPS.length - 1;

  return (
    <SpotlightTourOverlay
      open={isVisible}
      targetSelector={current.selector}
      ariaLabel={`Tour de boas-vindas: passo ${step + 1} de ${WELCOME_STEPS.length}`}
      testId="welcome-flow-tour"
      padding={6}
      popoverWidth={370}
      onDismiss={dismiss}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white">
            <Icon className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-violet-700 dark:text-[#A855F7] font-mono-num">
              <HelpCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                Boas-vindas · {step + 1} de {WELCOME_STEPS.length}
              </span>
            </p>
            <h2 className="font-display text-sm font-bold text-slate-950 dark:text-white leading-snug">
              {current.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar tour de boas-vindas"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs text-slate-700 dark:text-white/90 leading-relaxed">
        {current.description}
      </p>

      {/* Indicador interativo do fluxo principal */}
      <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Etapas do fluxo principal">
        {WELCOME_STEPS.map((item, index) => {
          const active = index === step;
          const label =
            item.id === 'perfil' ? 'Perfil' : item.id === 'geracao' ? 'Geração' : 'Estúdio';
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStep(index)}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap truncate ${
                active
                  ? 'bg-violet-100 text-violet-900 dark:bg-[#7C3AED]/30 dark:text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-950 dark:bg-white/5 dark:text-[#A1A1AA] dark:hover:text-white'
              }`}
            >
              {index + 1}. {label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <Link
          to={current.route}
          onClick={dismiss}
          className="text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#A855F7] dark:hover:text-white underline underline-offset-2 whitespace-nowrap"
        >
          {current.routeLabel}
        </Link>

        <div className="flex items-center gap-1.5">
          {!isFirst && (
            <button
              type="button"
              onClick={() => setStep((prev) => prev - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-900 hover:border-violet-600 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white whitespace-nowrap"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              <span>Anterior</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => (isLast ? dismiss() : setStep((prev) => prev + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold text-white hover:brightness-110 transition-all whitespace-nowrap"
          >
            {isLast ? (
              <>
                <Check className="w-3 h-3" aria-hidden="true" />
                <span>Concluir</span>
              </>
            ) : (
              <>
                <span>Próximo</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </SpotlightTourOverlay>
  );
}
