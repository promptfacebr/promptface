-- PromptFace — admin da fila: lista completa, ações por pessoa e origens (30/11/2026).
--
-- O que muda:
-- 1. admin_waitlist_summary v3: mantém todos os campos atuais e soma
--    byOrigin (funil por origem, com a mesma regra de derivação do
--    deriveWaitlistOrigin no frontend: utm_source=whatsapp → whatsapp;
--    outro utm_source → utm; código de indicação → invite; nada →
--    direct) e emailStats (quantos e-mails de entrada/liberação já
--    foram enviados e quantos estão pendentes).
-- 2. admin_list_waitlist: lista paginada de TODAS as pessoas da fila
--    (antes o admin só via o último lote liberado), com filtros por
--    status, fila, origem e busca por e-mail. A posição na fila usa a
--    mesma ordem do join (prioridade desc, mais antigo primeiro) e só
--    vale para quem está aguardando. Devolve total_count em cada linha
--    para a paginação.
-- 3. admin_release_waitlist_one: libera UMA pessoa (mesma lógica do
--    lote: status invited, 48h, token do painel rotacionado como na
--    migração 19) e devolve o token novo para o e-mail 2.
-- 4. admin_extend_waitlist_invite: prorroga o prazo do convite
--    (invite_expires_at = agora + N horas, 1–720h), só para invited.
-- 5. admin_remove_waitlist: remove a pessoa da fila; se ela entrou por
--    indicação, quem indicou perde 1 indicação e os 10 pontos que
--    ganhou por ela (espelha o crédito do join_priority_waitlist).
-- 6. admin_prepare_waitlist_email_resend: prepara o reenvio de um dos
--    2 e-mails — limpa o carimbo correspondente e rotaciona o token do
--    painel (só o hash fica no banco, como na liberação), devolvendo o
--    token novo para o frontend chamar sendWaitlistEmail, que carimba
--    de novo via mark_waitlist_email_sent. E-mail de liberação só pode
--    ser reenviado para quem está convidado.
--
-- Segurança: todas as RPCs são SECURITY DEFINER e checam is_admin()
-- no início (mesmo padrão das migrações 19 e 20). O front chama via
-- supabase.rpc com a sessão do admin; sem role admin, a RPC recusa.
--
-- Aplicar com: colar no SQL Editor do Supabase. NÃO precisa reimplantar
-- nenhuma Edge Function.

-- ---------------------------------------------------------------------------
-- 1. admin_waitlist_summary v3 — + byOrigin e emailStats
-- ---------------------------------------------------------------------------
create or replace function public.admin_waitlist_summary()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_waiting integer;
  v_invited integer;
  v_activated integer;
  v_expired integer;
  v_sources jsonb;
  v_features jsonb;
  v_origins jsonb;
  v_email_stats jsonb;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode ver o resumo da fila.';
  end if;

  select
    count(*) filter (where status = 'waiting'),
    count(*) filter (where status = 'invited'),
    count(*) filter (where status = 'activated'),
    count(*) filter (where status = 'expired')
  into v_waiting, v_invited, v_activated, v_expired
  from public.waitlist;

  select coalesce(jsonb_agg(s), '[]'::jsonb) into v_sources
  from (
    select jsonb_build_object('source', coalesce(utm_source, 'direto'), 'count', count(*)) as s
    from public.waitlist
    group by utm_source
    order by count(*) desc
    limit 8
  ) t;

  select coalesce(jsonb_agg(f), '[]'::jsonb) into v_features
  from (
    select jsonb_build_object(
      'feature', feature,
      'waiting', count(*) filter (where status = 'waiting'),
      'invited', count(*) filter (where status = 'invited'),
      'activated', count(*) filter (where status = 'activated')
    ) as f
    from public.waitlist
    group by feature
    order by feature
  ) t;

  -- Funil por origem — mesma regra do deriveWaitlistOrigin (frontend):
  -- whatsapp > utm > invite > direct.
  select coalesce(jsonb_agg(o), '[]'::jsonb) into v_origins
  from (
    select jsonb_build_object(
      'origin', origin_kind,
      'waiting', count(*) filter (where status = 'waiting'),
      'invited', count(*) filter (where status = 'invited'),
      'activated', count(*) filter (where status = 'activated'),
      'expired', count(*) filter (where status = 'expired')
    ) as o
    from (
      select status,
        case
          when lower(coalesce(utm_source, '')) = 'whatsapp' then 'whatsapp'
          when utm_source is not null and btrim(utm_source) <> '' then 'utm'
          when referred_by_code is not null and btrim(referred_by_code) <> '' then 'invite'
          else 'direct'
        end as origin_kind
      from public.waitlist
    ) s
    group by origin_kind
    order by count(*) desc
  ) t;

  select jsonb_build_object(
    'joinedSent', count(*) filter (where joined_email_sent_at is not null),
    'invitedSent', count(*) filter (where invited_email_sent_at is not null),
    'joinedPending', count(*) filter (where joined_email_sent_at is null),
    'invitedPending', count(*) filter (where status = 'invited' and invited_email_sent_at is null)
  ) into v_email_stats
  from public.waitlist;

  return jsonb_build_object(
    'waiting', v_waiting,
    'invited', v_invited,
    'activated', v_activated,
    'expired', v_expired,
    'topSources', v_sources,
    'byFeature', v_features,
    'byOrigin', v_origins,
    'emailStats', v_email_stats
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. admin_list_waitlist — lista paginada + filtros + posição na fila
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_waitlist(
  p_status text default null,
  p_feature text default null,
  p_source text default null,
  p_search text default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  total_count bigint,
  email text,
  feature text,
  status text,
  priority_score integer,
  referrals_count integer,
  queue_position integer,
  referral_code text,
  referred_by_code text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  goal text,
  whatsapp text,
  notify_whatsapp boolean,
  joined_email_sent_at timestamptz,
  invited_email_sent_at timestamptz,
  created_at timestamptz,
  invited_at timestamptz,
  invite_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Só admin pode listar a fila.';
  end if;

  return query
  with filtered as (
    select w.*
    from public.waitlist w
    where (p_status is null or w.status = p_status)
      and (p_feature is null or w.feature = p_feature)
      and (v_search is null or w.email ilike '%' || v_search || '%')
      and (
        p_source is null
        or (p_source = 'whatsapp' and lower(coalesce(w.utm_source, '')) = 'whatsapp')
        or (p_source = 'utm'
          and w.utm_source is not null and btrim(w.utm_source) <> ''
          and lower(w.utm_source) <> 'whatsapp')
        or (p_source = 'invite'
          and (w.utm_source is null or btrim(w.utm_source) = '')
          and w.referred_by_code is not null and btrim(w.referred_by_code) <> '')
        or (p_source = 'direct'
          and (w.utm_source is null or btrim(w.utm_source) = '')
          and (w.referred_by_code is null or btrim(w.referred_by_code) = ''))
      )
  )
  select
    (select count(*) from filtered),
    f.email, f.feature, f.status,
    f.priority_score, f.referrals_count,
    case when f.status = 'waiting' then (
      select 1 + count(*)
      from public.waitlist w2
      where w2.feature = f.feature
        and w2.status = 'waiting'
        and (
          w2.priority_score > f.priority_score
          or (w2.priority_score = f.priority_score and w2.created_at < f.created_at)
        )
    ) else null end,
    f.referral_code, f.referred_by_code,
    f.utm_source, f.utm_medium, f.utm_campaign,
    f.goal, f.whatsapp, coalesce(f.notify_whatsapp, false),
    f.joined_email_sent_at, f.invited_email_sent_at,
    f.created_at, f.invited_at, f.invite_expires_at
  from filtered f
  order by f.priority_score desc, f.created_at asc
  limit v_limit offset v_offset;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. admin_release_waitlist_one — libera UMA pessoa (token rotacionado)
-- ---------------------------------------------------------------------------
create or replace function public.admin_release_waitlist_one(
  p_email text,
  p_feature text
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
  v_email text := lower(trim(p_email));
  v_token text;
  v_row public.waitlist%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode liberar a fila.';
  end if;

  select * into v_row
  from public.waitlist
  where email = v_email and feature = p_feature;
  if v_row.id is null then
    raise exception 'Cadastro não encontrado na lista de espera.';
  end if;
  if v_row.status <> 'waiting' then
    raise exception 'Cadastro não está aguardando na fila.';
  end if;

  -- Token novo do painel, como no lote (migração 19): o link antigo
  -- deixa de valer e é este que vai no e-mail de "vaga abriu".
  v_token := public.generate_waitlist_panel_token();
  update public.waitlist w
    set status = 'invited',
        invited_at = now(),
        invite_expires_at = now() + interval '48 hours',
        access_token_hash = encode(digest(v_token, 'sha256'), 'hex')
    where w.id = v_row.id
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
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. admin_extend_waitlist_invite — prorroga o prazo (só invited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_extend_waitlist_invite(
  p_email text,
  p_feature text,
  p_hours integer default 48
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_hours integer := least(greatest(coalesce(p_hours, 48), 1), 720);
  v_expires timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode prorrogar convites.';
  end if;

  update public.waitlist
    set invite_expires_at = now() + (v_hours || ' hours')::interval
    where email = v_email and feature = p_feature and status = 'invited'
    returning invite_expires_at into v_expires;
  if v_expires is null then
    raise exception 'Convite não encontrado ou não está ativo.';
  end if;
  return v_expires;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. admin_remove_waitlist — remove da fila e desfaz a indicação
-- ---------------------------------------------------------------------------
create or replace function public.admin_remove_waitlist(
  p_email text,
  p_feature text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_row public.waitlist%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode remover da fila.';
  end if;

  delete from public.waitlist
  where email = v_email and feature = p_feature
  returning * into v_row;
  if v_row.id is null then return false; end if;

  -- A indicação contava +1 e +10 pontos para quem indicou (join):
  -- remover a pessoa desfaz os dois, sem zerar o saldo de ninguém.
  if v_row.referred_by_code is not null and btrim(v_row.referred_by_code) <> '' then
    update public.waitlist
      set referrals_count = greatest(referrals_count - 1, 0),
          priority_score = greatest(priority_score - 10, 0)
      where referral_code = v_row.referred_by_code;
  end if;
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. admin_prepare_waitlist_email_resend — limpa o carimbo + rotaciona token
-- ---------------------------------------------------------------------------
create or replace function public.admin_prepare_waitlist_email_resend(
  p_email text,
  p_feature text,
  p_kind text
)
returns table (
  email text,
  feature text,
  access_token text,
  queue_position integer,
  referral_code text,
  referrals_count integer,
  invite_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(p_email));
  v_token text;
  v_row public.waitlist%rowtype;
  v_position integer;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode reenviar e-mails da fila.';
  end if;
  if p_kind not in ('joined', 'invited') then
    raise exception 'Tipo de e-mail inválido.';
  end if;

  select * into v_row
  from public.waitlist
  where email = v_email and feature = p_feature;
  if v_row.id is null then
    raise exception 'Cadastro não encontrado na lista de espera.';
  end if;
  if p_kind = 'invited' and v_row.status <> 'invited' then
    raise exception 'Só dá para reenviar o e-mail de liberação para quem já foi convidado.';
  end if;

  -- Limpa o carimbo para a função de e-mail poder enviar de novo e
  -- rotaciona o token (só o hash fica no banco), como na liberação:
  -- o link antigo do painel deixa de valer e o e-mail leva o novo.
  v_token := public.generate_waitlist_panel_token();
  update public.waitlist w
    set access_token_hash = encode(digest(v_token, 'sha256'), 'hex'),
        joined_email_sent_at = case when p_kind = 'joined' then null else joined_email_sent_at end,
        invited_email_sent_at = case when p_kind = 'invited' then null else invited_email_sent_at end
    where w.id = v_row.id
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

  email := v_row.email;
  feature := v_row.feature;
  access_token := v_token;
  queue_position := v_position;
  referral_code := v_row.referral_code;
  referrals_count := v_row.referrals_count;
  invite_expires_at := v_row.invite_expires_at;
  return next;
  return;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Permissões de execução das RPCs
-- ---------------------------------------------------------------------------
grant execute on function public.admin_waitlist_summary()
  to anon, authenticated, service_role;
grant execute on function public.admin_list_waitlist(text, text, text, text, integer, integer)
  to anon, authenticated, service_role;
grant execute on function public.admin_release_waitlist_one(text, text)
  to anon, authenticated, service_role;
grant execute on function public.admin_extend_waitlist_invite(text, text, integer)
  to anon, authenticated, service_role;
grant execute on function public.admin_remove_waitlist(text, text)
  to anon, authenticated, service_role;
grant execute on function public.admin_prepare_waitlist_email_resend(text, text, text)
  to anon, authenticated, service_role;
