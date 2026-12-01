import { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy as CopyIcon,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { UserScenarioItem, UserSceneDescription } from '../lib/db';
import { CREDIT_COSTS } from '../shared/rules';
import { ButtonSpinner } from './ButtonSpinner';

export interface CopySceneFields {
  outfit: string;
  environment: string;
  pose: string;
  lighting: string;
  style: string;
}

export interface CopyScenePanelProps {
  userCredits: number;
  photo: { file: File | null; previewUrl: string } | null;
  onPhotoSelect: (file: File) => void;
  onPhotoClear: () => void;
  description: UserSceneDescription | null;
  describing: boolean;
  onDescribe: () => void;
  describeError: string | null;
  title: string;
  onTitleChange: (value: string) => void;
  fields: CopySceneFields;
  onFieldsChange: (fields: CopySceneFields) => void;
  withPersonStyle: boolean | null;
  onChoosePersonStyle: (value: boolean | null) => void;
  variation: string | null;
  onVariationChange: (id: string | null) => void;
  promptPreview: string;
  copiedPrompt: boolean;
  onCopyPrompt: () => void;
  onGenerateHere: () => void;
  onSaveScenario: () => void;
  saving: boolean;
  savedNotice: boolean;
  myScenarios: UserScenarioItem[];
  myScenariosLoading: boolean;
  onLoadScenario: (item: UserScenarioItem) => void;
  onDeleteScenario: (id: string) => void;
}

const VARIATIONS = [
  { id: 'dia', label: 'Dia' },
  { id: 'noite', label: 'Noite' },
  { id: 'chuva', label: 'Chuva' },
  { id: 'por-do-sol', label: 'Pôr do sol' },
] as const;

const FIELD_LABELS: Array<{ key: keyof CopySceneFields; label: string; placeholder: string }> = [
  { key: 'outfit', label: 'Roupa', placeholder: 'Roupa da cena' },
  { key: 'environment', label: 'Ambiente', placeholder: 'Ambiente e fundo' },
  { key: 'pose', label: 'Pose', placeholder: 'Pose e expressão' },
  { key: 'lighting', label: 'Iluminação', placeholder: 'Iluminação' },
  { key: 'style', label: 'Estilo', placeholder: 'Estilo fotográfico' },
];

const inputClassName =
  'w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-950 focus:border-violet-700 focus:outline-none dark:border-white/15 dark:bg-[#0B0B10] dark:text-white dark:focus:border-[#8B5CF6]';

export function CopyScenePanel(props: CopyScenePanelProps) {
  const {
    userCredits,
    photo,
    onPhotoSelect,
    onPhotoClear,
    description,
    describing,
    onDescribe,
    describeError,
    title,
    onTitleChange,
    fields,
    onFieldsChange,
    withPersonStyle,
    onChoosePersonStyle,
    variation,
    onVariationChange,
    promptPreview,
    copiedPrompt,
    onCopyPrompt,
    onGenerateHere,
    onSaveScenario,
    saving,
    savedNotice,
    myScenarios,
    myScenariosLoading,
    onLoadScenario,
    onDeleteScenario,
  } = props;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showMyScenarios, setShowMyScenarios] = useState(false);

  const hasEnoughCredits = userCredits >= CREDIT_COSTS.describe_scene;
  const showPersonQuestion = description !== null && description.hasPerson && withPersonStyle === null;

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    onPhotoSelect(file);
  };

  return (
    <section
      aria-label="Copiar foto"
      className="space-y-4 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 dark:border-white/10 dark:bg-[#13121A]"
    >
      <div>
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
          <CopyIcon className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
          Copiar foto
        </p>
        <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A1A1AA]">
          Mande uma foto que você gostou — a IA descreve só o cenário e monta o prompt com o seu
          rosto. O rosto de quem está na foto nunca entra no prompt.
        </p>
      </div>

      {/* Foto enviada */}
      {photo === null ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Enviar uma foto para copiar o cenário"
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
            dragOver
              ? 'border-violet-600 bg-violet-50 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/15'
              : 'border-slate-300 bg-slate-50 hover:border-violet-500 dark:border-white/15 dark:bg-white/[0.03] dark:hover:border-[#8B5CF6]/60'
          }`}
        >
          <ImagePlus className="h-8 w-8 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-950 dark:text-white">
            Toque para enviar a foto ou arraste ela aqui
          </p>
          <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
            Pode ser uma foto da internet, de uma revista ou uma que você tirou — JPG, PNG ou WebP,
            até 6 MB.
          </p>
        </div>
      ) : (
        <div className="flex items-start gap-3">
          <div className="relative h-28 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-300 dark:border-white/15">
            <img src={photo.previewUrl} alt="Foto enviada para copiar o cenário" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
              {description === null
                ? 'Foto pronta. A descrição custa 1 crédito e a IA descreve só o cenário.'
                : 'Foto descrita. Você pode trocar a foto e descrever de novo (1 crédito por descrição).'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onDescribe}
                disabled={describing || !hasEnoughCredits || photo.file === null}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                {describing ? (
                  <>
                    <ButtonSpinner size="xs" />
                    Descrevendo...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Descrever foto · 1 crédito
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={onPhotoClear}
                disabled={describing}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-400 disabled:opacity-50 dark:border-white/15 dark:bg-transparent dark:text-[#D4D4D8] dark:hover:border-white/30"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Trocar foto
              </button>
            </div>
            {!hasEnoughCredits && (
              <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                Você precisa de 1 crédito para descrever. <a href="/planos" className="underline">Ver planos</a>
              </p>
            )}
          </div>
        </div>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {describeError !== null && (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-800 dark:text-red-300">
          {describeError}
        </p>
      )}

      {/* Resultado da descrição */}
      {description !== null && (
        <div className="space-y-3 border-t border-slate-200 pt-3 dark:border-white/10">
          {/* Pergunta da pessoa — só quando a IA viu alguém na foto */}
          {showPersonQuestion && (
            <div
              role="group"
              aria-label="Copiar o estilo e a roupa da pessoa da foto?"
              className="space-y-2 rounded-2xl border border-violet-500/40 bg-violet-50/70 p-3 dark:border-[#8B5CF6]/50 dark:bg-[#7C3AED]/12"
            >
              <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-950 dark:text-white">
                <Sparkles className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
                Tem uma pessoa na foto
              </p>
              <p className="text-xs text-slate-700 dark:text-[#D4D4D8]">
                Quer copiar o estilo e a roupa dela também? Se você disser não, o prompt usa só o
                cenário — o rosto dela nunca entra de qualquer jeito.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onChoosePersonStyle(true)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6D28D9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                >
                  Sim, copiar estilo e roupa
                </button>
                <button
                  type="button"
                  onClick={() => onChoosePersonStyle(false)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400 dark:border-white/15 dark:bg-transparent dark:text-[#D4D4D8] dark:hover:border-white/30"
                >
                  Não, só o cenário
                </button>
              </div>
            </div>
          )}
          {description.hasPerson && withPersonStyle !== null && (
            <p className="text-xs text-slate-600 dark:text-[#A1A1AA]">
              {withPersonStyle
                ? 'Copiando o estilo e a roupa da pessoa da foto.'
                : 'Usando só o cenário — sem o estilo da pessoa.'}{' '}
              <button
                type="button"
                onClick={() => onChoosePersonStyle(null)}
                className="font-semibold text-violet-700 underline dark:text-[#C4B5FD]"
              >
                Trocar
              </button>
            </p>
          )}

          <div>
            <label htmlFor="copy-scene-title" className="mb-1 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
              Título do cenário
            </label>
            <input
              id="copy-scene-title"
              type="text"
              value={title}
              onChange={(e) => onTitleChange(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {FIELD_LABELS.map(({ key, label, placeholder }) => (
              <div key={key}>
                <label htmlFor={`copy-scene-${key}`} className="mb-1 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
                  {label}
                </label>
                <input
                  id={`copy-scene-${key}`}
                  type="text"
                  value={fields[key]}
                  placeholder={placeholder}
                  onChange={(e) => onFieldsChange({ ...fields, [key]: e.target.value })}
                  className={inputClassName}
                />
              </div>
            ))}
          </div>

          {/* Variações rápidas da mesma cena */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
              Variação rápida da mesma cena
            </span>
            <div className="flex flex-wrap gap-1.5">
              {VARIATIONS.map((v) => {
                const selected = variation === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onVariationChange(selected ? null : v.id)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] ${
                      selected
                        ? 'border-violet-600 bg-violet-50 text-violet-950 dark:border-[#8B5CF6] dark:bg-[#7C3AED]/20 dark:text-white'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-violet-500 dark:border-white/15 dark:bg-transparent dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]/60'
                    }`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt pronto */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
              Seu prompt pronto
            </span>
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-800 dark:border-white/10 dark:bg-[#0B0B10] dark:text-[#D4D4D8]">
              {promptPreview}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGenerateHere}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] via-[#A855F7] to-[#EC4899] px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-[#7C3AED]/25 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Gerar minha foto aqui
            </button>
            <button
              type="button"
              onClick={onCopyPrompt}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:border-violet-500 dark:border-white/15 dark:bg-transparent dark:text-[#D4D4D8] dark:hover:border-[#8B5CF6]/60"
            >
              {copiedPrompt ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  Copiado
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Copiar prompt
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onSaveScenario}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-600/50 bg-violet-50 px-3.5 py-2 text-xs font-semibold text-violet-900 hover:bg-violet-100 disabled:opacity-50 dark:border-[#8B5CF6]/60 dark:bg-[#7C3AED]/20 dark:text-white dark:hover:bg-[#7C3AED]/30"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  Salvando...
                </>
              ) : (
                'Salvar como meu cenário'
              )}
            </button>
          </div>
          {savedNotice && (
            <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Cenário salvo nos seus cenários — você pode reutilizar sem mandar a foto de novo.
            </p>
          )}
        </div>
      )}

      {/* Meus cenários salvos */}
      <div className="border-t border-slate-200 pt-3 dark:border-white/10">
        <button
          type="button"
          onClick={() => setShowMyScenarios((prev) => !prev)}
          aria-expanded={showMyScenarios}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 hover:text-violet-900 dark:text-[#C4B5FD] dark:hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-lg"
        >
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showMyScenarios ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
          Meus cenários ({myScenarios.length})
        </button>
        {showMyScenarios && (
          <div className="mt-2.5">
            {myScenariosLoading ? (
              <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-[#A1A1AA]">
                <ButtonSpinner size="xs" className="text-violet-700 dark:text-[#A855F7]" />
                Carregando seus cenários...
              </p>
            ) : myScenarios.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-[#A1A1AA]">
                Nenhum cenário salvo ainda. Descreva uma foto e salve como seu cenário para usar
                de novo sem mandar a foto.
              </p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {myScenarios.map((item) => (
                  <li key={item.id} className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-white/[0.03]">
                    <button
                      type="button"
                      onClick={() => onLoadScenario(item)}
                      className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded-xl"
                    >
                      {item.coverUrl !== null ? (
                        <span className="block aspect-[4/3] overflow-hidden bg-slate-900">
                          <img src={item.coverUrl} alt="" aria-hidden="true" className="h-full w-full object-cover object-top" />
                        </span>
                      ) : (
                        <span className="block aspect-[4/3] bg-gradient-to-br from-[#8B5CF6]/25 to-[#EC4899]/25" aria-hidden="true" />
                      )}
                      <span className="block truncate px-2.5 py-2 text-xs font-semibold text-slate-950 dark:text-white">
                        {item.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteScenario(item.id)}
                      aria-label={`Excluir cenário ${item.title}`}
                      className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
