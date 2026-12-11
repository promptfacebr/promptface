-- PromptFace — migração 31: pagamentos via Cakto (11/12/2026).
--
-- Produtos novos criados na Cakto (Cartão + Pix Automático + PIX):
--   Essencial db087dab-bed0-4609-bcb6-236bff6716e0 (19,90 / 53,70 / 191,00)
--   PRO       3e25512c-a2ae-468c-8870-8e4a5564e356 (39,90 / 107,70 / 383,00)
--   PREMIUM   5fe65ad3-d2f9-41d0-b071-e21d06e193b0 (79,90 / 215,70 / 767,00)
-- O webhook (Edge Function cakto-webhook) valida a assinatura HMAC da
-- Cakto, casa o produto+preço com public.cakto_offers, identifica o
-- usuário pelo sck do link de checkout (fallback: e-mail do comprador)
-- e ativa/renova/cancela o plano. Idempotente por (provider, pedido,
-- evento): aviso repetido não credita duas vezes.
--
-- Como rodar: Supabase Dashboard → SQL Editor → colar e Run. Idempotente.

-- 1) users: vínculo com a Cakto + vencimento do plano -----------------------
alter table public.users
  add column if not exists cakto_customer_id text,
  add column if not exists cakto_subscription_id text,
  add column if not exists plan_expires_at timestamptz;

create index if not exists users_cakto_subscription_id_idx
  on public.users (cakto_subscription_id)
  where cakto_subscription_id is not null;

-- 2) payments: origem Cakto, dedupe e pagamento sem usuário casado ----------
alter table public.payments
  add column if not exists provider text not null default 'cakto',
  add column if not exists provider_order_id text,
  add column if not exists provider_event text,
  add column if not exists provider_subscription_id text,
  add column if not exists customer_email text;

-- Pagamento cujo comprador não casou com nenhuma conta fica registrado
-- com user_id NULL para conciliação manual no /admin (não se perde).
alter table public.payments alter column user_id drop not null;

do $$
begin
  if exists (select 1 from pg_constraint where conname = 'payments_status_check') then
    alter table public.payments drop constraint payments_status_check;
  end if;
end $$;
alter table public.payments
  add constraint payments_status_check
  check (status in ('paid', 'canceled', 'refunded', 'pending', 'chargedback', 'refused'));

create unique index if not exists payments_provider_order_event_unique
  on public.payments (provider, provider_order_id, provider_event)
  where provider_order_id is not null;

-- 3) Mapa produto+preço da Cakto → plano/período ----------------------------
create table if not exists public.cakto_offers (
  product_id text not null,
  plan_id text not null check (plan_id in ('essencial', 'pro', 'premium')),
  billing_interval text not null check (billing_interval in ('monthly', 'quarterly', 'yearly')),
  months integer not null check (months in (1, 3, 12)),
  price_brl numeric not null,
  checkout_url text not null,
  primary key (product_id, billing_interval)
);

-- Só a Edge Function (service role) lê esta tabela: sem políticas para
-- anon/authenticated, o navegador não enxerga nada.
alter table public.cakto_offers enable row level security;

insert into public.cakto_offers (product_id, plan_id, billing_interval, months, price_brl, checkout_url) values
  ('db087dab-bed0-4609-bcb6-236bff6716e0', 'essencial', 'monthly',   1,  19.90, 'https://pay.cakto.com.br/neruuae_1448922'),
  ('db087dab-bed0-4609-bcb6-236bff6716e0', 'essencial', 'quarterly', 3,  53.70, 'https://pay.cakto.com.br/jngaoic'),
  ('db087dab-bed0-4609-bcb6-236bff6716e0', 'essencial', 'yearly',    12, 191.00, 'https://pay.cakto.com.br/3knke7i'),
  ('3e25512c-a2ae-468c-8870-8e4a5564e356', 'pro',       'monthly',   1,  39.90, 'https://pay.cakto.com.br/37nxbrv_1448948'),
  ('3e25512c-a2ae-468c-8870-8e4a5564e356', 'pro',       'quarterly', 3,  107.70, 'https://pay.cakto.com.br/3uppgww'),
  ('3e25512c-a2ae-468c-8870-8e4a5564e356', 'pro',       'yearly',    12, 383.00, 'https://pay.cakto.com.br/s8syx2y'),
  ('5fe65ad3-d2f9-41d0-b071-e21d06e193b0', 'premium',   'monthly',   1,  79.90, 'https://pay.cakto.com.br/3638uht_1448967'),
  ('5fe65ad3-d2f9-41d0-b071-e21d06e193b0', 'premium',   'quarterly', 3,  215.70, 'https://pay.cakto.com.br/355rr6d'),
  ('5fe65ad3-d2f9-41d0-b071-e21d06e193b0', 'premium',   'yearly',    12, 767.00, 'https://pay.cakto.com.br/j67umgq')
on conflict (product_id, billing_interval) do update set
  plan_id = excluded.plan_id,
  months = excluded.months,
  price_brl = excluded.price_brl,
  checkout_url = excluded.checkout_url;

-- 4) Bônus de convite na 1ª assinatura (+30 convidador / +10 convidado) -----
-- Regra combinada no programa de convites: paga UMA VEZ, no primeiro plano
-- pago do convidado. Quem chama é o webhook (service role).
alter table public.invites
  add column if not exists subscription_bonus_paid_at timestamptz;

create or replace function public.grant_invite_subscription_bonus(p_invited_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invite public.invites%rowtype;
  v_inviter_credits integer;
  v_invited_credits integer;
begin
  select * into v_invite
  from public.invites
  where invited_user_id = p_invited_user_id
    and subscription_bonus_paid_at is null
  for update;

  if not found then
    return false;
  end if;

  update public.invites
  set subscription_bonus_paid_at = now()
  where id = v_invite.id;

  update public.users
  set credits = credits + 30
  where id = v_invite.inviter_user_id
  returning credits into v_inviter_credits;

  insert into public.credit_ledger (
    id, user_id, type, operation, amount, balance_after, description, created_at
  ) values (
    gen_random_uuid(), v_invite.inviter_user_id, 'invite_reward',
    'invite_subscription_' || p_invited_user_id, 30, v_inviter_credits,
    'Seu convidado assinou o primeiro plano (+30 créditos)', now()
  );

  update public.users
  set credits = credits + 10
  where id = p_invited_user_id
  returning credits into v_invited_credits;

  insert into public.credit_ledger (
    id, user_id, type, operation, amount, balance_after, description, created_at
  ) values (
    gen_random_uuid(), p_invited_user_id, 'invite_reward',
    'invite_subscription_self', 10, v_invited_credits,
    'Bônus por assinar seu primeiro plano pelo convite (+10 créditos)', now()
  );

  return true;
end;
$$;

revoke all on function public.grant_invite_subscription_bonus(uuid) from public, anon, authenticated;

-- 5) Rebaixa plano vencido (cancelado/atrasado e passou do vencimento) -----
create or replace function public.expire_overdue_plans()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  update public.users
  set plan_id = 'free_trial',
      subscription_status = 'inactive',
      plan_expires_at = null,
      current_period_end = null
  where plan_id <> 'free_trial'
    and role <> 'admin'
    and plan_expires_at is not null
    and plan_expires_at < now()
    and subscription_status <> 'active';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_overdue_plans() from public, anon, authenticated;

-- Agenda diária se o pg_cron estiver disponível (mesmo padrão da migração 29).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('promptface-expire-plans')
    where exists (select 1 from cron.job where jobname = 'promptface-expire-plans');
    perform cron.schedule(
      'promptface-expire-plans',
      '15 6 * * *',
      'select public.expire_overdue_plans()'
    );
  end if;
end $$;
