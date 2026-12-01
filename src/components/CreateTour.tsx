import { useCallback, useEffect, useState } from 'react';
import { Aperture, ArrowLeft, ArrowRight, Camera, Check, HelpCircle, LayoutGrid, X } from 'lucide-react';
import {
  clearActiveTourIf,
  isDesktopTourViewport,
  setActiveTour,
  subscribeActiveTour,
} from '../shared/spotlightTour';
import { SpotlightTourOverlay } from './SpotlightTourOverlay';

export const CREATE_TOUR_SEEN_KEY = 'promptface_create_tour_seen';

interface TourStep {
  icon: typeof Camera;
  shortLabel: string;
  title: string;
  text: string;
  tip: string;
  target: string;
}

const STEPS: TourStep[] = [
  {
    icon: Camera,
    shortLabel: 'Rosto',
    title: '1. Envie seu rosto no Perfil Visual',
    text: 'Tudo começa enviando 1 foto nítida e bem iluminada do seu rosto. É ela que a IA usa como referência para manter sua identidade.',
    tip: 'Você também pode escolher a qualidade PromptFace preferida clicando neste botão.',
    target: '[data-tour="upload"]',
  },
  {
    icon: LayoutGrid,
    shortLabel: 'Cenário',
    title: '2. Escolha o cenário ou crie livre na barra',
    text: 'Troque entre Cenário pronto ou Criação Livre direto na barra fixa inferior, e abra Ajustes para personalizar roupa, ambiente, pose e luz.',
    tip: 'Todas as configurações ficam concentradas na barra inferior sem atrapalhar a visualização das suas fotos.',
    target: '[data-tour="scenario"]',
  },
  {
    icon: Aperture,
    shortLabel: 'Gerar',
    title: '3. Gere e acompanhe na biblioteca',
    text: 'Confira o formato e os créditos na barra inferior e clique no botão destacado para gerar. Cada foto criada fica salva na sua biblioteca.',
    tip: 'Se a foto não sair por qualquer erro técnico, você não paga nada — os créditos voltam na hora.',
    target: '[data-tour="generate"], [data-tour="generate-mobile"]',
  },
];

interface CreateTourProps {
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
}

/**
 * Guia interativo com foco em spotlight:
 * escurece o restante da tela e ilumina apenas o botão/controle do passo atual.
 * Só abre automaticamente em desktop (>= 768px); no celular abre apenas pelo botão "Como usar".
 */
export function CreateTour({ open: controlledOpen, onOpenChange }: CreateTourProps = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [step, setStep] = useState(0);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  useEffect(() => {
    if (isControlled || typeof window === 'undefined') return;
    if (!isDesktopTourViewport(window.innerWidth)) return;
    try {
      if (!window.localStorage.getItem(CREATE_TOUR_SEEN_KEY)) {
        setInternalOpen(true);
      }
    } catch {
      // Sem localStorage, o tour simplesmente não abre automático.
    }
  }, [isControlled]);

  useEffect(() => {
    if (open) {
      setStep(0);
      setActiveTour('create');
    } else {
      clearActiveTourIf('create');
    }
  }, [open]);

  useEffect(() => {
    return subscribeActiveTour((nextId) => {
      if (nextId && nextId !== 'create' && open) {
        if (isControlled) {
          onOpenChange?.(false);
        } else {
          setInternalOpen(false);
        }
      }
    });
  }, [isControlled, onOpenChange, open]);

  useEffect(() => {
    return () => clearActiveTourIf('create');
  }, []);

  const dismiss = useCallback(() => {
    try {
      window.localStorage.setItem(CREATE_TOUR_SEEN_KEY, '1');
    } catch {
      // Sem localStorage, apenas fecha na sessão atual.
    }
    clearActiveTourIf('create');
    if (isControlled) {
      onOpenChange?.(false);
    } else {
      setInternalOpen(false);
    }
  }, [isControlled, onOpenChange]);

  const current = STEPS[step];
  const Icon = current.icon;
  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  return (
    <SpotlightTourOverlay
      open={open}
      targetSelector={current.target}
      ariaLabel={`Guia rápido de criação: passo ${step + 1} de ${STEPS.length}`}
      testId="create-onboarding-tour"
      padding={8}
      popoverWidth={380}
      onDismiss={dismiss}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-white">
            <Icon className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-[#A855F7] font-mono-num">
              <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Passo {step + 1} de {STEPS.length}
              </span>
            </p>
            <h2 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-snug">
              {current.title}
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={dismiss}
          aria-label="Fechar guia"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs sm:text-sm text-slate-700 dark:text-white/90 leading-relaxed">
        {current.text}
      </p>

      <p className="hidden sm:block text-xs text-slate-700 bg-slate-50 border border-slate-200 dark:text-[#A1A1AA] dark:bg-[#0D0D14] dark:border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
        <strong className="font-semibold text-slate-900 dark:text-white">Dica:</strong>{' '}
        {current.tip}
      </p>

      <div className="pt-0.5 space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Etapas do guia">
          {STEPS.map((item, index) => {
            const active = index === step;
            return (
              <button
                key={item.title}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStep(index)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-violet-100 text-violet-900 font-semibold dark:bg-[#7C3AED]/25 dark:text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-950 dark:bg-white/5 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                {index + 1}. {item.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={dismiss}
            className="px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            Pular
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 hover:border-violet-600 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white dark:hover:border-[#8B5CF6] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anterior</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? dismiss() : setStep(step + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold uppercase tracking-wider text-white bg-gradient-to-r from-[#A855F7] to-[#EC4899] shadow-lg shadow-[#7C3AED]/25 hover:brightness-110 transition-all whitespace-nowrap"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Entendi</span>
                </>
              ) : (
                <>
                  <span>Próximo</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </SpotlightTourOverlay>
  );
}
