// PromptFace — gerador de links com UTM (para a JR medir cada divulgação).
//
// Módulo PURO: monta links https://promptface.com.br<destino>?utm_source=
// utm_medium=&utm_campaign=. O site já captura esses 3 parâmetros quando a
// pessoa entra na fila (parseWaitlistAttribution + join_priority_waitlist) e
// o /admin mostra a origem de cada pessoa (deriveWaitlistOrigin) e o funil
// por origem — então cada link gerado aqui aparece lá com a origem certa.
//
// Regras:
// - source e campaign são obrigatórios; medium vazio vira "post".
// - Valores passam por slugify: minúsculo, sem acento, espaços viram "-".
// - O link NÃO inclui código de convite (?fila=): um link público com o
//   código dela pagaria +10 créditos por cadastro na conta dela (o bônus
//   de indicação no cadastro não tem teto). UTM é só medição, não convite.

export const UTM_SITE_ORIGIN = 'https://promptface.com.br';

export interface UtmDestination {
  path: string;
  label: string;
}

/** Destinos que fazem sentido divulgar no pré-lançamento. */
export const UTM_DESTINATIONS: UtmDestination[] = [
  { path: '/', label: 'Home — biblioteca de prompts' },
  { path: '/planos', label: 'Planos' },
  { path: '/cenarios', label: 'Cenários' },
];

/** Origens mais usadas por ela (campo aceita qualquer outra). */
export const UTM_SOURCES = ['facebook', 'instagram', 'whatsapp', 'tiktok', 'youtube', 'google'];

/** Meios mais usados por ela (campo aceita qualquer outro). */
export const UTM_MEDIUMS = ['post', 'stories', 'reels', 'grupo', 'bio', 'anuncio', 'mensagem'];

export function slugifyUtmValue(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface UtmLinkInput {
  /** Caminho de destino; qualquer valor fora da lista vira '/'. */
  path?: string;
  source: string;
  medium?: string;
  campaign: string;
}

/**
 * Monta o link com UTM. Devolve null quando faltar origem ou campanha —
 * sem os dois o link não mede nada.
 */
export function buildUtmLink(input: UtmLinkInput): string | null {
  const source = slugifyUtmValue(input.source);
  const campaign = slugifyUtmValue(input.campaign);
  if (!source || !campaign) return null;
  const medium = slugifyUtmValue(input.medium ?? '') || 'post';
  const path =
    input.path && UTM_DESTINATIONS.some((d) => d.path === input.path) ? input.path : '/';
  const params = new URLSearchParams({
    utm_source: source,
    utm_medium: medium,
    utm_campaign: campaign,
  });
  return `${UTM_SITE_ORIGIN}${path}?${params.toString()}`;
}
