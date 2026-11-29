-- PromptFace — e-mails da fila via Resend + opt-in de WhatsApp (29/11/2026).
--
-- O que muda:
-- 1. Anti-duplicata de e-mail: waitlist ganha joined_email_sent_at e
--    invited_email_sent_at. A Edge Function send-waitlist-email só envia
--    cada tipo uma vez por linha e marca o carimbo após enviar.
-- 2. Opt-in de WhatsApp (LGPD): waitlist.notify_whatsapp boolean,
--    default false. Desmarcado por padrão — só vale quando a pessoa marca
--    "Quero receber o aviso da liberação também no WhatsApp". Não existe
--    envio real por WhatsApp nesta fase: a permissão só fica registrada
--    para a JR avisar manualmente, e o admin vê quem autorizou.
-- 3. LINK NOVO NA LIBERAÇÃO: o token do painel só é devolvido no join
--    (migração 18, só o hash fica no banco), então o e-mail de liberação
--    não tinha como trazer o link. A partir daqui, cada liberação
--    ROTACIONA o token: admin_release_waitlist_batch v3 gera um token
--    novo por pessoa liberada, atualiza o hash e devolve o token novo no
--    resultado — é esse link que vai no e-mail 2. O link antigo do painel
--    deixa de valer; o e-mail 2 avisa isso explicitamente.
-- 4. update_waitlist_preferences v2: aceita p_notify_whatsapp (null =
--    não muda) e devolve notify_whatsapp. get_waitlist_panel v2 também
--    devolve notify_whatsapp, para o painel mostrar o estado salvo.
--
-- A regra dos +5 NÃO muda: bônus único de prioridade na 1ª vez que
-- preencher objetivo OU WhatsApp (migração 14). Só a explicação visual
-- no painel/card passa a deixar isso explícito.
--
-- Aplicar com: supabase db push (ou colar no SQL Editor do Supabase).
-- NÃO aplicar por aqui sem confirmar com a JR.

-- ---------------------------------------------------------------------------
-- 1. Colunas novas
-- ---------------------------------------------------------------------------
alter table public.waitlist
  add column if not exists joined_email_sent_at timestamptz,
  add column if not exists invited_email_sent_at timestamptz,
  add column if not exists notify_whatsapp boolean not null default false;

-- ---------------------------------------------------------------------------
-- 2. update_waitlist_preferences v2 — com opt-in de WhatsApp
-- ---------------------------------------------------------------------------
drop function if exists public.update_waitlist_preferences(text, text, text, text);

create or replace function public.update_waitlist_preferences(
  p_email text,
  p_referral_code text,
  p_goal text default null,
  p_whatsapp text default null,
  p_notify_whatsapp boolean default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_code text := upper(trim(p_referral_code));
  v_row public.waitlist%rowtype;
  v_goal text := nullif(trim(p_goal), '');
  v_whatsapp text := nullif(trim(p_whatsapp), '');
  v_bonus integer := 0;
  v_position integer;
begin
  if v_goal is not null and v_goal not in ('linkedin', 'lifestyle', 'social', 'personal') then
    raise exception 'Objetivo inválido.';
  end if;
  if v_whatsapp is not null and length(v_whatsapp) > 32 then
    raise exception 'WhatsApp inválido.';
  end if;

  select * into v_row
  from public.waitlist
  where email = v_email and referral_code = v_code;
  if v_row.id is null then
    raise exception 'Cadastro não encontrado na lista de espera.';
  end if;

  -- bônus único de prioridade (+5) na 1ª vez que preencher objetivo/WhatsApp
  if (v_row.goal is null and v_row.whatsapp is null)
    and (v_goal is not null or v_whatsapp is not null) then
    v_bonus := 5;
  end if;

  update public.waitlist
    set goal = coalesce(v_goal, goal),
        whatsapp = coalesce(v_whatsapp, whatsapp),
        notify_whatsapp = coalesce(p_notify_whatsapp, notify_whatsapp),
        priority_score = priority_score + v_bonus
    where id = v_row.id
    returning * into v_row;

  if v_row.status = 'waiting' then
    select 1 + count(*) into v_position
    from public.waitlist w
    where w.feature = v_row.feature
      and w.status = 'waiting'
      and (
        w.priority_score > v_row.priority_score
        or (w.priority_score = v_row.priority_score and w.created_at < v_row.created_at)
      );
  else
    v_position := null;
  end if;

  return jsonb_build_object(
    'email', v_row.email,
    'referral_code', v_row.referral_code,
    'referrals_count', v_row.referrals_count,
    'queue_position', v_position,
    'status', v_row.status,
    'goal', v_row.goal,
    'whatsapp', v_row.whatsapp,
    'notify_whatsapp', coalesce(v_row.notify_whatsapp, false)
  );
end;
$$;

grant execute on function public.update_waitlist_preferences(text, text, text, text, boolean)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. get_waitlist_panel v2 — devolve notify_whatsapp
-- ---------------------------------------------------------------------------
create or replace function public.get_waitlist_panel(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text := nullif(trim(p_token), '');
  v_row public.waitlist%rowtype;
  v_position integer;
  v_total integer;
begin
  if v_token is null then return null; end if;

  select * into v_row
  from public.waitlist
  where access_token_hash = encode(digest(v_token, 'sha256'), 'hex');
  if v_row.id is null then return null; end if;

  if v_row.status = 'waiting' then
    select 1 + count(*) into v_position
    from public.waitlist w
    where w.feature = v_row.feature
      and w.status = 'waiting'
      and (
        w.priority_score > v_row.priority_score
        or (w.priority_score = v_row.priority_score and w.created_at < v_row.created_at)
      );
    select count(*) into v_total
    from public.waitlist w
    where w.feature = v_row.feature
      and w.status = 'waiting';
  else
    v_position := null;
    v_total := null;
  end if;

  return jsonb_build_object(
    'email', v_row.email,
    'feature', v_row.feature,
    'referral_code', v_row.referral_code,
    'referrals_count', v_row.referrals_count,
    'queue_position', v_position,
    'queue_total', v_total,
    'status', v_row.status,
    'goal', v_row.goal,
    'whatsapp', v_row.whatsapp,
    'notify_whatsapp', coalesce(v_row.notify_whatsapp, false),
    'priority_score', v_row.priority_score,
    'invited_at', v_row.invited_at,
    'invite_expires_at', v_row.invite_expires_at,
    'created_at', v_row.created_at
  );
end;
$$;

grant execute on function public.get_waitlist_panel(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. admin_release_waitlist_batch v3 — rotaciona o token e devolve o novo
-- ---------------------------------------------------------------------------
drop function if exists public.admin_release_waitlist_batch(integer, text, text);

create or replace function public.admin_release_waitlist_batch(
  p_limit integer default 50,
  p_goal_filter text default null,
  p_feature_filter text default null
)
returns table (
  email text,
  feature text,
  referral_code text,
  referrals_count integer,
  goal text,
  whatsapp text,
  notify_whatsapp boolean,
  priority_score integer,
  invited_at timestamptz,
  invite_expires_at timestamptz,
  access_token text
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 500);
  v_id uuid;
  v_token text;
  v_row public.waitlist%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode liberar a fila.';
  end if;

  for v_id in
    select w.id
    from public.waitlist w
    where w.status = 'waiting'
      and (p_goal_filter is null or w.goal = p_goal_filter)
      and (p_feature_filter is null or w.feature = p_feature_filter)
    order by w.priority_score desc, w.created_at asc
    limit v_limit
  loop
    -- NOVO LINK NA LIBERAÇÃO: o token antigo não pode ser recuperado
    -- (só o hash fica no banco), então cada liberação gera um token
    -- novo e devolve ele — é esse link que vai no e-mail de "vaga
    -- abriu". O link anterior do painel deixa de valer.
    v_token := public.generate_waitlist_panel_token();
    update public.waitlist w
      set status = 'invited',
          invited_at = now(),
          invite_expires_at = now() + interval '48 hours',
          access_token_hash = encode(digest(v_token, 'sha256'), 'hex')
      where w.id = v_id
      returning * into v_row;

    email := v_row.email;
    feature := v_row.feature;
    referral_code := v_row.referral_code;
    referrals_count := v_row.referrals_count;
    goal := v_row.goal;
    whatsapp := v_row.whatsapp;
    notify_whatsapp := coalesce(v_row.notify_whatsapp, false);
    priority_score := v_row.priority_score;
    invited_at := v_row.invited_at;
    invite_expires_at := v_row.invite_expires_at;
    access_token := v_token;
    return next;
  end loop;
  return;
end;
$$;

grant execute on function public.admin_release_waitlist_batch(integer, text, text)
  to authenticated;
