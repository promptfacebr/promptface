import { useEffect, useState } from 'react';
import { Check, Copy, Link2, Trash2 } from 'lucide-react';
import {
  UTM_DESTINATIONS,
  UTM_MEDIUMS,
  UTM_SOURCES,
  buildUtmLink,
} from '../shared/utmLinks';

/**
 * Criador de links com UTM (aba Lista de espera do /admin).
 * A JR escolhe destino, origem (Facebook/Instagram/WhatsApp...), meio e
 * campanha; o link sai pronto para copiar. Quem entrar na fila por ele
 * aparece no admin com a origem (ex.: Instagram · reels ·
 * lancamento-dezembro) e no funil por origem.
 *
 * O histórico fica só no navegador dela (localStorage) — não é dado do
 * site, é rascunho de divulgação. O link NÃO inclui código de convite
 * (ver utmLinks.ts): UTM é só medição.
 */

interface SavedUtmLink {
  url: string;
  source: string;
  medium: string;
  campaign: string;
  path: string;
  createdAt: string;
}

const STORAGE_KEY = 'promptface_utm_links_v1';
const MAX_SAVED = 20;

function loadSaved(): SavedUtmLink[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedUtmLink =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as SavedUtmLink).url === 'string'
      )
      .slice(0, MAX_SAVED);
  } catch {
    return [];
  }
}

export function UtmLinkBuilder() {
  const [path, setPath] = useState('/');
  const [source, setSource] = useState('instagram');
  const [medium, setMedium] = useState('post');
  const [campaign, setCampaign] = useState('');
  const [saved, setSaved] = useState<SavedUtmLink[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setSaved(loadSaved());
  }, []);

  const link = buildUtmLink({ path, source, medium, campaign });

  const persist = (next: SavedUtmLink[]) => {
    setSaved(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Sem localStorage, o histórico só não persiste — o link continua válido.
    }
  };

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((v) => (v === key ? null : v)), 2500);
    } catch {
      // Ignora caso clipboard não esteja disponível.
    }
  };

  const handleCopyLink = async () => {
    if (!link) return;
    await copy('main', link);
    const entry: SavedUtmLink = {
      url: link,
      source,
      medium: medium || 'post',
      campaign,
      path,
      createdAt: new Date().toISOString(),
    };
    persist([entry, ...saved.filter((s) => s.url !== link)].slice(0, MAX_SAVED));
  };

  const removeSaved = (url: string) => {
    persist(saved.filter((s) => s.url !== url));
  };

  const chipClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-violet-800 dark:text-[#C4B5FD]'
        : 'border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/5'
    }`;

  return (
    <div className="rounded-2xl border border-slate-300 bg-white dark:border-white/10 dark:bg-[#17171F] p-6 space-y-5 shadow-sm dark:shadow-none">
      <div className="flex items-center gap-2">
        <Link2 className="h-4 w-4 text-violet-700 dark:text-[#A855F7]" aria-hidden="true" />
        <h2 className="font-display text-lg font-bold text-slate-950 dark:text-white">
          Criador de links (UTM)
        </h2>
      </div>
      <p className="text-xs text-slate-700 dark:text-[#A1A1AA] leading-relaxed">
        Monte um link diferente para cada lugar de divulgação. Quem entrar na fila por ele aparece
        no admin com a origem — por exemplo, Instagram · reels · lancamento-dezembro — e no funil
        por origem. Só conta quem entrar na fila: clique sem cadastro não aparece.
      </p>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="utm-destination" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Para onde o link leva
          </label>
          <select
            id="utm-destination"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
          >
            {UTM_DESTINATIONS.map((d) => (
              <option key={d.path} value={d.path}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="utm-source" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Origem — onde você vai divulgar
          </label>
          <div className="flex flex-wrap gap-1.5">
            {UTM_SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSource(s)}
                aria-pressed={source === s}
                className={chipClass(source === s)}
              >
                {s}
              </button>
            ))}
          </div>
          <input
            id="utm-source"
            type="text"
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="ex.: facebook"
            aria-label="Origem (utm_source)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="utm-medium" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Meio — formato da divulgação
          </label>
          <div className="flex flex-wrap gap-1.5">
            {UTM_MEDIUMS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMedium(m)}
                aria-pressed={medium === m}
                className={chipClass(medium === m)}
              >
                {m}
              </button>
            ))}
          </div>
          <input
            id="utm-medium"
            type="text"
            value={medium}
            onChange={(e) => setMedium(e.target.value)}
            placeholder="ex.: reels"
            aria-label="Meio (utm_medium)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="utm-campaign" className="block text-xs font-medium text-slate-700 dark:text-[#A1A1AA]">
            Campanha — nome para identificar a divulgação
          </label>
          <input
            id="utm-campaign"
            type="text"
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
            placeholder="ex.: lancamento-dezembro"
            aria-label="Campanha (utm_campaign)"
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
          />
          <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
            Use um nome por divulgação (ex.: grupos-whats-dezembro). Acentos e espaços viram traço sozinhos.
          </p>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-violet-600/45 bg-violet-50/70 dark:border-[#7C3AED]/45 dark:bg-[#7C3AED]/10 p-4">
        <span className="text-xs font-semibold text-violet-950 dark:text-white">Seu link</span>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            value={link ?? 'Preencha a origem e a campanha para gerar o link.'}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Link com UTM gerado"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-800 dark:border-white/15 dark:bg-[#08080C] dark:text-[#E4E4E7]"
          />
          <button
            type="button"
            disabled={!link}
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#7C3AED] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#6D28D9] disabled:opacity-60 whitespace-nowrap transition-colors"
          >
            {copiedKey === 'main' ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copiado</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copiar link</span>
              </>
            )}
          </button>
        </div>
        <p className="text-[11px] text-slate-600 dark:text-[#A1A1AA]">
          Copiar também salva o link na lista abaixo, neste navegador.
        </p>
      </div>

      {saved.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
              Links criados ({saved.length})
            </h3>
            <button
              type="button"
              onClick={() => persist([])}
              className="text-xs font-semibold text-slate-500 hover:underline dark:text-[#A1A1AA]"
            >
              Limpar histórico
            </button>
          </div>
          <ul className="space-y-2">
            {saved.map((item) => (
              <li
                key={item.url}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2.5 dark:border-white/10 dark:bg-[#101018]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-slate-950 dark:text-white" title={item.url}>
                    {item.url}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-[#A1A1AA]">
                    {item.source} · {item.medium} · {item.campaign}
                    {' · '}
                    {new Date(item.createdAt).toLocaleDateString('pt-BR')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void copy(item.url, item.url)}
                  aria-label={`Copiar ${item.url}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-[#D4D4D8] dark:hover:bg-white/5"
                >
                  {copiedKey === item.url ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      <span>Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => removeSaved(item.url)}
                  aria-label={`Remover ${item.url} do histórico`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-red-600 dark:border-white/15 dark:text-[#A1A1AA] dark:hover:bg-white/5"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
