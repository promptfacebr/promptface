-- PromptFace — Lista de Espera escalável (28/11/2026).
--
-- Transforma o campo simples de e-mail numa fila com crescimento viral
-- (código de indicação ?fila=CODIGO, escada de recompensas em créditos) e
-- liberação controlada por ondas (sem estourar cota de GPU/API).
--
-- Estratégia (definida pela JR):
--   1 indicação  -> prioridade na 1ª onda de liberação
--   3 indicações -> +10 créditos extras no lançamento
--   5 indicações -> +20 créditos extras (1 foto no Nano Banana Pro)
-- Pontos: +10 no priority_score por indicação válida; +5 único ao preencher
-- objetivo/WhatsApp pela 1ª vez. Bônus em créditos pagos na ativação
-- (activate_waitlist_signup, chamado no login), nunca na inscrição.
--
-- A tabela antiga já existia (migração 1) com unique (email, feature) e
-- feature em ('generation','payments','general'): p_source da RPC vira
-- feature (valor inválido cai para 'general') e a fila é por feature.

-- ---------------------------------------------------------------------------
-- 1. Colunas novas (defaults seguros; registros antigos ficam 'waiting')
-- ---------------------------------------------------------------------------
alter table public.waitlist
  add column if not exists referral_code text unique,
  add column if not exists referred_by_code text,
  add column if not exists referrals_count integer not null default 0,
  add column if not exists goal text
    check (goal is null or goal in ('linkedin', 'lifestyle', 'social', 'personal')),
  add column if not exists whatsapp text,
  add column if not exists utm_source text,
  add column if not exists utm_medium text,
  add column if not exists utm_campaign text,
  add column if not exists status text not null default 'waiting'
    check (status in ('waiting', 'invited', 'activated', 'expired')),
  add column if not exists priority_score integer not null default 0,
  add column if not exists invited_at timestamptz,
  add column if not exists invite_expires_at timestamptz;

create index if not exists waitlist_queue_idx
  on public.waitlist (status, priority_score desc, created_at asc);

-- ---------------------------------------------------------------------------
-- 2. Código de indicação (PF + 6 caracteres, mesmo alfabeto dos convites)
-- ---------------------------------------------------------------------------
create or replace function public.generate_waitlist_referral_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_i integer;
begin
  loop
    v_code := 'PF';
    for v_i in 1..6 loop
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.waitlist where referral_code = v_code);
  end loop;
  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Entrar na fila (público: anon + authenticated — a RPC valida tudo)
-- ---------------------------------------------------------------------------
create or replace function public.join_priority_waitlist(
  p_email text,
  p_source text,
  p_referred_by_code text default null,
  p_utm_source text default null,
  p_utm_medium text default null,
  p_utm_campaign text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_feature text := 'general';
  v_row public.waitlist%rowtype;
  v_is_new boolean := false;
  v_code text;
  v_referred_by text := upper(nullif(trim(p_referred_by_code), ''));
  v_position integer;
begin
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Informe um e-mail válido.';
  end if;
  if p_source in ('generation', 'payments', 'general') then
    v_feature := p_source;
  end if;

  select * into v_row
  from public.waitlist
  where email = v_email and feature = v_feature;

  if v_row.id is null then
    v_is_new := true;
    v_code := public.generate_waitlist_referral_code();
    -- autoindicação: o código de quem indicou não pode ser o próprio
    if v_referred_by is not null and v_referred_by = v_code then
      v_referred_by := null;
    end if;
    -- só vale se o código existir na fila
    if v_referred_by is not null and not exists (
      select 1 from public.waitlist where referral_code = v_referred_by
    ) then
      v_referred_by := null;
    end if;
    begin
      insert into public.waitlist (
        id, email, feature, referral_code, referred_by_code,
        utm_source, utm_medium, utm_campaign,
        status, priority_score, referrals_count, created_at
      ) values (
        gen_random_uuid(), v_email, v_feature, v_code, v_referred_by,
        nullif(trim(p_utm_source), ''), nullif(trim(p_utm_medium), ''),
        nullif(trim(p_utm_campaign), ''),
        'waiting', 0, 0, now()
      )
      returning * into v_row;
    exception when unique_violation then
      -- corrida com outra inscrição do mesmo e-mail: usa a linha existente
      select * into v_row
      from public.waitlist
      where email = v_email and feature = v_feature;
      v_is_new := false;
    end;

    -- crédito da indicação só na 1ª inscrição deste e-mail (+10 pontos)
    if v_is_new and v_referred_by is not null then
      update public.waitlist
        set referrals_count = referrals_count + 1,
            priority_score = priority_score + 10
        where referral_code = v_referred_by;
    end if;
  end if;

  -- posição na fila da feature: quantos 'waiting' estão na frente
  select 1 + count(*) into v_position
  from public.waitlist w
  where w.feature = v_feature
    and w.status = 'waiting'
    and (
      w.priority_score > v_row.priority_score
      or (w.priority_score = v_row.priority_score and w.created_at < v_row.created_at)
    );

  return jsonb_build_object(
    'email', v_row.email,
    'referral_code', v_row.referral_code,
    'referrals_count', v_row.referrals_count,
    'queue_position', v_position,
    'status', v_row.status,
    'goal', v_row.goal,
    'whatsapp', v_row.whatsapp
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Preferências (objetivo + WhatsApp) — valida o par (email, código)
-- ---------------------------------------------------------------------------
create or replace function public.update_waitlist_preferences(
  p_email text,
  p_referral_code text,
  p_goal text default null,
  p_whatsapp text default null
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
    'whatsapp', v_row.whatsapp
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Liberar lote (só admin) — próximos 'waiting' por prioridade
-- ---------------------------------------------------------------------------
create or replace function public.admin_release_waitlist_batch(
  p_limit integer default 50,
  p_goal_filter text default null
)
returns table (
  email text,
  referral_code text,
  referrals_count integer,
  goal text,
  whatsapp text,
  priority_score integer,
  invited_at timestamptz,
  invite_expires_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 500);
begin
  if not public.is_admin() then
    raise exception 'Só admin pode liberar a fila.';
  end if;

  return query
  with batch as (
    select w.id
    from public.waitlist w
    where w.status = 'waiting'
      and (p_goal_filter is null or w.goal = p_goal_filter)
    order by w.priority_score desc, w.created_at asc
    limit v_limit
  )
  update public.waitlist w
    set status = 'invited',
        invited_at = now(),
        invite_expires_at = now() + interval '48 hours'
    from batch
    where w.id = batch.id
    returning w.email, w.referral_code, w.referrals_count, w.goal, w.whatsapp,
              w.priority_score, w.invited_at, w.invite_expires_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Resumo da fila para o admin (só admin; evita trazer a tabela inteira)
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

  return jsonb_build_object(
    'waiting', v_waiting,
    'invited', v_invited,
    'activated', v_activated,
    'expired', v_expired,
    'topSources', v_sources
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Ativação no login (opcional): convidado que entra vira 'activated' e
--    resgata o bônus das indicações (10 créditos com 3+, 20 com 5+).
--    Chamado pelo frontend no carregamento do perfil; usa o e-mail do
--    próprio login (auth.uid()), nunca um e-mail passado pelo cliente.
--    Idempotente: só age sobre status 'invited' e só credita uma vez.
-- ---------------------------------------------------------------------------
do $$
begin
  -- o tipo novo precisa entrar no check de credit_ledger.type
  alter table public.credit_ledger drop constraint if exists credit_ledger_type_check;
  alter table public.credit_ledger
    add constraint credit_ledger_type_check
    check (type in (
      'signup_bonus', 'reserve', 'confirm', 'refund',
      'subscription_grant', 'admin_adjustment', 'waitlist_referral_bonus'
    ));
end $$;

create or replace function public.activate_waitlist_signup()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.users%rowtype;
  v_row public.waitlist%rowtype;
  v_bonus integer := 0;
  v_new_balance integer;
begin
  select * into v_profile from public.users where auth_user_id = auth.uid();
  if v_profile.id is null then return null; end if;

  select * into v_row
  from public.waitlist
  where email = lower(v_profile.email)
    and status = 'invited'
  order by invited_at desc nulls last
  limit 1;
  if v_row.id is null then return null; end if;

  if v_row.referrals_count >= 5 then v_bonus := 20;
  elsif v_row.referrals_count >= 3 then v_bonus := 10;
  end if;

  update public.waitlist set status = 'activated' where id = v_row.id;

  if v_bonus > 0
    and not exists (
      select 1 from public.credit_ledger
      where user_id = v_profile.id
        and type = 'waitlist_referral_bonus'
        and operation = 'waitlist_activation'
    ) then
    update public.users
      set credits = credits + v_bonus
      where id = v_profile.id
      returning credits into v_new_balance;
    insert into public.credit_ledger (
      id, user_id, type, operation, amount, balance_after, description, created_at
    ) values (
      gen_random_uuid(), v_profile.id, 'waitlist_referral_bonus', 'waitlist_activation',
      v_bonus, v_new_balance,
      'Bônus de indicações da Lista de Espera (' || v_row.referrals_count || ' amigos)',
      now()
    );
  end if;

  return jsonb_build_object('activated', true, 'bonus_credits', v_bonus);
end;
$$;

-- ---------------------------------------------------------------------------
-- 8. Permissões de execução das RPCs
-- ---------------------------------------------------------------------------
grant execute on function public.join_priority_waitlist(text, text, text, text, text, text)
  to anon, authenticated;
grant execute on function public.update_waitlist_preferences(text, text, text, text)
  to anon, authenticated;
grant execute on function public.admin_release_waitlist_batch(integer, text)
  to authenticated;
grant execute on function public.admin_waitlist_summary()
  to authenticated;
grant execute on function public.activate_waitlist_signup()
  to authenticated;
