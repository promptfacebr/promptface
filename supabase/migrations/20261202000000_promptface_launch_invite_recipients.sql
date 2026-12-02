-- Migração 27 — Convite de lançamento: destinatários do PromptShop.
--
-- Tabela com os e-mails da lista antiga do PromptShop que vão receber o
-- convite único para a lista de espera do PromptFace (347, depois das
-- exclusões: conta admin da JR + 2 domínios com erro de digitação).
-- A Edge Function send-launch-invite lê os próximos 100 não enviados,
-- envia via Resend e carimba sent_at. O carregamento dos e-mails NÃO
-- vai para o repo (lista de e-mails pessoais) — só a estrutura da
-- tabela e os RPCs. A carga é feita à parte, no SQL Editor.
--
-- Leitura/escrita só via RPCs security definer (mesmo padrão da fila,
-- migração 20): a função usa service_role e os RPCs passam pelo RLS.

create table if not exists public.launch_invite_recipients (
  email text primary key,
  source text not null default 'promptshop',
  sent_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.launch_invite_recipients enable row level security;
-- Sem políticas: só service_role (Edge Function) lê/escreve. O frontend
-- nunca toca esta tabela. Nenhum grant para anon/authenticated de
-- propósito: os RPCs abaixo NÃO têm grant público — só service_role
-- os chama (o get_launch_invite_batch listaria os e-mails).

create or replace function public.get_launch_invite_batch(p_limit integer)
returns table (email text)
language sql
security definer
set search_path = public
as $$
  select email from public.launch_invite_recipients
  where sent_at is null
  order by email
  limit greatest(1, least(coalesce(p_limit, 100), 100));
$$;

create or replace function public.mark_launch_invite_sent(p_email text)
returns void
language sql
security definer
set search_path = public
as $$
  update public.launch_invite_recipients
  set sent_at = now()
  where email = p_email and sent_at is null;
$$;

create or replace function public.count_launch_invite_remaining()
returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::integer from public.launch_invite_recipients where sent_at is null;
$$;

create or replace function public.count_launch_invite_sent_today()
returns integer
language sql
security definer
set search_path = public
as $$
  select count(*)::integer from public.launch_invite_recipients
  where sent_at >= date_trunc('day', now());
$$;
