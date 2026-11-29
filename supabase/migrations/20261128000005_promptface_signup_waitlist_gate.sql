-- PromptFace — Trava de cadastro: só quem foi liberado na fila cria conta (28/11/2026).
--
-- Decisão da JR: no pré-lançamento NÃO existe "criar conta grátis" aberto —
-- o visitante entra na lista de espera e é avisado quando a vaga liberar.
-- Enquanto a chave 'signup_waitlist_only' estiver ligada (padrão: ligada),
-- só e-mails com status 'invited' dentro das 48h (ou 'activated', já
-- liberados antes) conseguem criar conta. O admin desliga a trava no
-- lançamento oficial (aba Lista de espera, sem mexer no código).
--
-- Trava em 2 camadas: o trigger no auth.users é a trava real (não dá para
-- furar chamando o Supabase direto); a RPC check_signup_allowed é a
-- pré-checagem amigável do /login (mostra o motivo antes de tentar).
-- Sem a chave no banco, a trava fica DESLIGADA (fail open: o cadastro
-- continua como antes) — a migração semeia a chave como ligada.

-- ---------------------------------------------------------------------------
-- 1. Chave em settings (ligada por padrão)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value)
values ('signup_waitlist_only', '{"enabled": true}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Pré-checagem pública: pode este e-mail criar conta?
-- ---------------------------------------------------------------------------
create or replace function public.check_signup_allowed(p_email text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_gated boolean;
  v_status text;
  v_queue_status text;
begin
  select (value->>'enabled')::boolean into v_gated
  from public.settings where key = 'signup_waitlist_only';
  v_gated := coalesce(v_gated, false);
  if not v_gated then
    return jsonb_build_object('allowed', true, 'gated', false, 'status', null, 'queue_status', null, 'reason', null);
  end if;

  select status into v_status
  from public.waitlist
  where email = v_email
    and (
      status = 'activated'
      or (status = 'invited' and (invite_expires_at is null or invite_expires_at > now()))
    )
  order by case when status = 'activated' then 0 else 1 end, invited_at desc nulls last
  limit 1;

  if v_status is not null then
    return jsonb_build_object('allowed', true, 'gated', true, 'status', v_status, 'queue_status', v_status, 'reason', null);
  end if;

  select status into v_queue_status
  from public.waitlist
  where email = v_email
  order by created_at desc
  limit 1;

  if v_queue_status = 'waiting' then
    return jsonb_build_object(
      'allowed', false, 'gated', true, 'status', null, 'queue_status', 'waiting',
      'reason', 'Você já está na lista de espera — avisaremos quando sua vaga abrir.'
    );
  end if;

  return jsonb_build_object(
    'allowed', false, 'gated', true, 'status', null, 'queue_status', v_queue_status,
    'reason', 'O cadastro está liberado só para quem foi convidado na lista de espera. Entre na fila e aguarde sua liberação.'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Trava real: trigger BEFORE INSERT em auth.users
-- ---------------------------------------------------------------------------
create or replace function public.check_signup_waitlist_gate()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_gated boolean;
  v_allowed boolean := false;
begin
  select (value->>'enabled')::boolean into v_gated
  from public.settings where key = 'signup_waitlist_only';
  v_gated := coalesce(v_gated, false);
  if not v_gated then return new; end if;

  select exists (
    select 1 from public.waitlist
    where email = lower(new.email)
      and (
        status = 'activated'
        or (status = 'invited' and (invite_expires_at is null or invite_expires_at > now()))
      )
  ) into v_allowed;
  if v_allowed then return new; end if;

  raise exception 'Cadastro liberado apenas para quem foi convidado na lista de espera.';
end;
$$;

drop trigger if exists trg_check_signup_waitlist on auth.users;
create trigger trg_check_signup_waitlist
  before insert on auth.users
  for each row execute function public.check_signup_waitlist_gate();

-- ---------------------------------------------------------------------------
-- 4. Permissões da pré-checagem (pública: o /login consulta sem login)
-- ---------------------------------------------------------------------------
grant execute on function public.check_signup_allowed(text) to anon, authenticated;
