// PromptFace — encurtador próprio (promptface.com.br/r/CODIGO).
//
// O link curto redireciona para o link completo (com UTM): a medição
// no /admin continua igual, porque o destino guarda os parâmetros — e
// cada clique no curto é contado na tabela short_links (migração 28).
//
// Regras:
// - Código: 3 a 32 caracteres, minúsculas, números e traço; alguns
//   códigos são reservados (nomes de rotas do site).
// - Destino: só endereços do promptface.com.br (o banco barra qualquer
//   outro — proteção contra open redirect).
// - Criar/listar/desativar/excluir é só de admin (os RPCs conferem
//   is_admin()); resolver é público — é o que a rota /r/:code usa.

import { slugifyUtmValue } from './utmLinks';

// O cliente Supabase é importado sob demanda dentro das funções: o
// módulo `../lib/supabase` lê `import.meta.env` no carregamento (só
// existe no Vite), e este arquivo precisa continuar importável nos
// testes (tsx), que só exercem as funções puras. No navegador, o
// import dinâmico resolve para o mesmo singleton de sempre.
async function supabaseClient() {
  const { getSupabase } = await import('../lib/supabase');
  return getSupabase();
}

export const SHORT_LINK_ORIGIN = 'https://promptface.com.br';
export const SHORT_LINK_PREFIX = '/r/';

/** Códigos que nunca viram link curto (nomes de rotas e atalhos). */
export const RESERVED_SHORT_CODES = [
  'r',
  'admin',
  'login',
  'criar',
  'studio',
  'planos',
  'cenarios',
  'galeria',
  'convite',
  'convites',
  'meu-espaco',
  'perfil-visual',
  'lista-de-espera',
  'minha-fila',
  'termos',
  'privacidade',
  'lgpd',
  'api',
  'go',
  'link',
  'links',
  'teste-reflexo',
  '256987456',
];

export function normalizeShortCode(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidShortCode(value: string): boolean {
  const code = normalizeShortCode(value);
  if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(code)) return false;
  return !RESERVED_SHORT_CODES.includes(code);
}

/** Monta a URL curta. Devolve null quando o código é inválido. */
export function buildShortLinkUrl(code: string): string | null {
  const normalized = normalizeShortCode(code);
  if (!isValidShortCode(normalized)) return null;
  return `${SHORT_LINK_ORIGIN}${SHORT_LINK_PREFIX}${normalized}`;
}

/**
 * Sugestão de código a partir da origem + campanha
 * (ex.: instagram + lancamento-dezembro → instagram-lancamento-dezembro).
 * Só uma sugestão: o campo aceita qualquer código válido, e vazio gera
 * um código sozinho no banco.
 */
export function suggestShortCode(source: string, campaign: string): string {
  const slug = slugifyUtmValue(`${source}-${campaign}`);
  return slug.slice(0, 32).replace(/-+$/, '');
}

export interface ShortLinkRow {
  code: string;
  destination: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  click_count: number;
  is_active: boolean;
  created_at: string;
}

function rpcErrorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) {
    const message = String((error as { message: unknown }).message || '').trim();
    if (message) return message;
  }
  return 'Não foi possível completar a ação agora.';
}

export interface CreateShortLinkInput {
  /** Vazio = o banco gera um código sozinho. */
  code?: string;
  destination: string;
  source?: string;
  medium?: string;
  campaign?: string;
}

/** Cria um link curto (só admin). Devolve o código final ou o erro. */
export async function createShortLink(
  input: CreateShortLinkInput
): Promise<{ code: string } | { error: string }> {
  try {
    const supabase = await supabaseClient();
    const { data, error } = await supabase.rpc('create_short_link', {
      p_code: normalizeShortCode(input.code ?? ''),
      p_destination: input.destination,
      p_source: input.source ?? null,
      p_medium: input.medium ?? null,
      p_campaign: input.campaign ?? null,
    });
    if (error) return { error: rpcErrorMessage(error) };
    if (typeof data !== 'string' || !data) {
      return { error: 'O banco não devolveu o código do link.' };
    }
    return { code: data };
  } catch (err) {
    return { error: rpcErrorMessage(err) };
  }
}

/**
 * Resolve um código para o destino (e conta 1 clique). Devolve null
 * quando o código não existe ou está desativado.
 */
export async function resolveShortLink(code: string): Promise<string | null> {
  const supabase = await supabaseClient();
  const { data, error } = await supabase.rpc('resolve_short_link', {
    p_code: normalizeShortCode(code),
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return typeof data === 'string' && data ? data : null;
}

/** Lista todos os links curtos (só admin). */
export async function listShortLinks(): Promise<ShortLinkRow[]> {
  const supabase = await supabaseClient();
  const { data, error } = await supabase.rpc('list_short_links');
  if (error) throw new Error(rpcErrorMessage(error));
  if (!Array.isArray(data)) return [];
  return (data as ShortLinkRow[]).filter(
    (row) => row && typeof row.code === 'string' && typeof row.destination === 'string'
  );
}

/** Desativa/ativa um link curto (só admin). */
export async function setShortLinkActive(code: string, active: boolean): Promise<boolean> {
  const supabase = await supabaseClient();
  const { data, error } = await supabase.rpc('set_short_link_active', {
    p_code: normalizeShortCode(code),
    p_active: active,
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return data === true;
}

/** Exclui um link curto (só admin). */
export async function deleteShortLink(code: string): Promise<boolean> {
  const supabase = await supabaseClient();
  const { data, error } = await supabase.rpc('delete_short_link', {
    p_code: normalizeShortCode(code),
  });
  if (error) throw new Error(rpcErrorMessage(error));
  return data === true;
}
