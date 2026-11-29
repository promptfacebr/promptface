import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, Check, HelpCircle, X } from 'lucide-react';
import {
  clearActiveTourIf,
  setActiveTour,
  subscribeActiveTour,
} from '../shared/spotlightTour';
import { SpotlightTourOverlay } from './SpotlightTourOverlay';

export interface TourStepDefinition {
  id: 'folders' | 'batch' | 'search' | 'prompts';
  shortLabel: string;
  target: string;
  title: string;
  description: string;
  tip: string;
}

export const MYSPACE_TOUR_STEPS: TourStepDefinition[] = [
  {
    id: 'folders',
    shortLabel: 'Pastas',
    target: '[data-myspace-tour="folders"]',
    title: 'Organize em pastas e exporte em PDF',
    description:
      'Clique aqui para criar pastas por tema ou evento, filtrar criações e exportar álbuns inteiros em PDF ou ZIP.',
    tip: 'Use "Selecionar pasta" no painel de álbuns para marcar todas as fotos de uma pasta de uma vez.',
  },
  {
    id: 'batch',
    shortLabel: 'Lote',
    target: '[data-myspace-tour="batch"], [data-myspace-tour="folders"]',
    title: 'Seleção múltipla e barra flutuante',
    description:
      'Ative a seleção em lote neste botão para aplicar o mesmo filtro artístico, mover para álbuns ou baixar em ZIP.',
    tip: 'Você também pode marcar duas ou mais fotos diretamente pelo canto superior esquerdo de cada card.',
  },
  {
    id: 'search',
    shortLabel: 'Busca',
    target: '[data-myspace-tour="search"]',
    title: 'Busca por título, prompt ou pasta',
    description:
      'Encontre qualquer fotografia digitando o nome do cenário, palavras-chave do prompt original ou o nome da pasta.',
    tip: 'Combine a busca com o filtro de data e favoritas para localizar ensaios específicos.',
  },
  {
    id: 'prompts',
    shortLabel: 'Prompts',
    target: '[data-myspace-tour="prompts"]',
    title: 'Histórico de prompts e tela cheia',
    description:
      'Acesse a aba "Histórico de prompts" para copiar ou reutilizar estilos que você gostou direto no Criador.',
    tip: 'Clicando em qualquer foto você também abre em tela cheia para baixar nos formatos de Stories e Feed.',
  },
];

interface MySpaceOnboardingTourProps {
  open: boolean;
  stepIndex: number;
  onChangeStep: (nextIndex: number) => void;
  onClose: () => void;
}

export function MySpaceOnboardingTour({
  open,
  stepIndex,
  onChangeStep,
  onClose,
}: MySpaceOnboardingTourProps) {
  useEffect(() => {
    if (open) {
      setActiveTour('myspace');
    } else {
      clearActiveTourIf('myspace');
    }
  }, [open]);

  useEffect(() => {
    return subscribeActiveTour((nextId) => {
      if (nextId && nextId !== 'myspace' && open) {
        onClose();
      }
    });
  }, [onClose, open]);

  useEffect(() => {
    return () => clearActiveTourIf('myspace');
  }, []);

  const safeIndex = Math.min(MYSPACE_TOUR_STEPS.length - 1, Math.max(0, stepIndex));
  const current = MYSPACE_TOUR_STEPS[safeIndex];
  const isFirst = safeIndex === 0;
  const isLast = safeIndex === MYSPACE_TOUR_STEPS.length - 1;

  return (
    <SpotlightTourOverlay
      open={open}
      targetSelector={current.target}
      ariaLabel={`Guia rápido do Meu Espaço: passo ${safeIndex + 1} de ${MYSPACE_TOUR_STEPS.length}`}
      testId="myspace-onboarding-tour"
      padding={8}
      popoverWidth={380}
      onDismiss={onClose}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-[#A855F7]">
            <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="font-mono-num">
              Guia rápido · Passo {safeIndex + 1} de {MYSPACE_TOUR_STEPS.length}
            </span>
          </div>
          <h2 className="font-display text-sm sm:text-base font-bold text-slate-950 dark:text-white leading-snug">
            {current.title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar guia rápido"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-950 dark:text-[#A1A1AA] dark:hover:bg-white/5 dark:hover:text-white transition-colors"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <p className="text-xs sm:text-sm text-slate-700 dark:text-white/90 leading-relaxed">
        {current.description}
      </p>
      <p className="hidden sm:block text-xs text-slate-700 bg-slate-50 border border-slate-200 dark:text-[#A1A1AA] dark:bg-[#0D0D14] dark:border-white/10 rounded-xl px-3.5 py-2.5 leading-relaxed">
        <strong className="font-semibold text-slate-900 dark:text-white">Dica:</strong> {current.tip}
      </p>

      <div className="pt-0.5 space-y-2.5">
        <div className="grid grid-cols-4 gap-1.5" role="tablist" aria-label="Etapas do guia">
          {MYSPACE_TOUR_STEPS.map((step, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeStep(idx)}
                className={`px-2 py-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate ${
                  active
                    ? 'bg-violet-100 text-violet-900 font-semibold dark:bg-[#7C3AED]/25 dark:text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-950 dark:bg-white/5 dark:text-[#A1A1AA] dark:hover:text-white'
                }`}
              >
                {idx + 1}. {step.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-xl text-xs font-medium text-slate-600 hover:text-slate-950 hover:bg-slate-100 dark:text-[#A1A1AA] dark:hover:text-white dark:hover:bg-white/5 transition-colors whitespace-nowrap"
          >
            Pular
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => onChangeStep(safeIndex - 1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 hover:border-violet-600 dark:border-white/15 dark:bg-[#0D0D14] dark:text-white dark:hover:border-[#8B5CF6] transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Anterior</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => (isLast ? onClose() : onChangeStep(safeIndex + 1))}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#A855F7] to-[#EC4899] text-xs font-semibold uppercase tracking-wider text-white hover:brightness-110 transition-all whitespace-nowrap"
            >
              {isLast ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Concluir</span>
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
