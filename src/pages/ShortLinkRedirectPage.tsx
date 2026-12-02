import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isValidShortCode, normalizeShortCode, resolveShortLink } from '../shared/shortLinks';

// Uma resolução por código, por carregamento da página: se o efeito
// rodar duas vezes (remontagem, navegação dupla), a segunda vez usa a
// mesma promessa em vez de chamar o RPC de novo — sem ela, um clique
// podia contar duas vezes. Um novo carregamento (F5, outra visita)
// começa do zero e conta de novo, como deve ser.
const resolutions = new Map<string, Promise<string | null>>();

function resolveOnce(code: string): Promise<string | null> {
  let pending = resolutions.get(code);
  if (!pending) {
    pending = resolveShortLink(code);
    resolutions.set(code, pending);
  }
  return pending;
}

/**
 * Rota pública /r/:code — encurtador próprio do PromptFace.
 *
 * Resolve o código no banco (e conta 1 clique) e redireciona para o
 * destino com `replace` — o link curto não fica no histórico, então o
 * botão voltar não volta para cá. O destino é sempre um endereço do
 * próprio site com UTM, então a medição no /admin continua igual.
 *
 * Página focada (sem Navbar/Footer, como o painel da fila): quem abre
 * um link curto só vê o redirecionamento — ou, se o código não existe,
 * um aviso com o caminho para a lista de espera.
 */
export function ShortLinkRedirectPage() {
  const { code } = useParams();
  const [state, setState] = useState<'loading' | 'not-found' | 'error'>('loading');

  useEffect(() => {
    let cancelled = false;
    const normalized = normalizeShortCode(code ?? '');
    if (!isValidShortCode(normalized)) {
      setState('not-found');
      return;
    }
    resolveOnce(normalized)
      .then((destination) => {
        if (cancelled) return;
        if (destination) {
          window.location.replace(destination);
        } else {
          setState('not-found');
        }
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [code]);

  if (state === 'loading') {
    return (
      <div className="mx-auto max-w-md px-4 py-24 flex flex-col items-center justify-center gap-3 text-center">
        <div
          role="status"
          aria-live="polite"
          className="w-8 h-8 rounded-full border-2 border-violet-600/30 border-t-violet-600 dark:border-white/15 dark:border-t-[#A855F7] animate-spin"
        />
        <p className="text-sm font-medium text-slate-600 dark:text-[#A1A1AA]">
          Redirecionando…
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-24 flex flex-col items-center justify-center gap-4 text-center">
      <p className="font-display text-xl font-bold text-slate-950 dark:text-white">
        {state === 'not-found' ? 'Link não encontrado' : 'Não foi possível abrir o link'}
      </p>
      <p className="text-sm leading-relaxed text-slate-600 dark:text-[#A1A1AA]">
        {state === 'not-found'
          ? 'Esse link curto não existe ou foi desativado. Confira o endereço ou entre na lista de espera do PromptFace.'
          : 'Tivemos um problema ao abrir este link. Tente de novo ou entre na lista de espera do PromptFace.'}
      </p>
      <Link
        to="/"
        className="inline-flex items-center justify-center rounded-xl bg-[#7C3AED] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#6D28D9] transition-colors"
      >
        Ir para o PromptFace
      </Link>
    </div>
  );
}
