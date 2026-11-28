-- PromptFace — Lista de Espera: alinhamento com a Leadpage de pré-lançamento (28/11/2026).
--
-- 1. Fila por feature (decisão): a Leadpage e o Criar esperam 'generation',
--    a Home e os Planos esperam 'payments'. São filas DIFERENTES (intenções
--    diferentes), então a unicidade continua (email, feature). O admin agora
--    pode liberar por feature (p_feature_filter) e ver contagens por feature.
--    O código de indicação continua valendo entre filas: um ?fila=CODIGO
--    credita a linha dona do código, seja qual for a feature de quem entra.
-- 2. Preferências (Etapa 2): null agora LIMPA o campo (antes preservava).
--    O bônus de +5 só é pago uma vez (flag preferences_bonus_paid), então
--    limpar e preencher de novo não farmacia pontos.
-- 3. Chave da Leadpage em settings ('waitlist_leadpage', enabled): o App.tsx
--    passa a ler useAuth().config.waitlistLeadpageEnabled em vez do
--    WAITLIST_LEADPAGE_MODE fixo; o admin liga/desliga no painel.

-- ---------------------------------------------------------------------------
-- 1. Trava do bônus de preferências (quem já preencheu não ganha de novo)
-- ---------------------------------------------------------------------------
alter table public.waitlist
  add column if not exists preferences_bonus_paid boolean not null default false;

update public.waitlist
  set preferences_bonus_paid = true
  where (goal is not null or whatsapp is not null)
    and preferences_bonus_paid = false;

-- ---------------------------------------------------------------------------
-- 2. update_waitlist_preferences v2 — null limpa; bônus só uma vez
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

  -- bônus único de prioridade (+5): só na primeira vez que preencher
  -- objetivo/WhatsApp; limpar e preencher de novo não paga outra vez.
  if not v_row.preferences_bonus_paid
    and (v_goal is not null or v_whatsapp is not null) then
    v_bonus := 5;
  end if;

  update public.waitlist
    set goal = v_goal,
        whatsapp = v_whatsapp,
        priority_score = priority_score + v_bonus,
        preferences_bonus_paid = preferences_bonus_paid or (v_bonus > 0)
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
-- 3. admin_release_waitlist_batch v2 — filtro opcional por feature
--    (a assinatura muda: derruba a v1 para não deixar duas funções)
-- ---------------------------------------------------------------------------
drop function if exists public.admin_release_waitlist_batch(integer, text);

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
      and (p_feature_filter is null or w.feature = p_feature_filter)
    order by w.priority_score desc, w.created_at asc
    limit v_limit
  )
  update public.waitlist w
    set status = 'invited',
        invited_at = now(),
        invite_expires_at = now() + interval '48 hours'
    from batch
    where w.id = batch.id
    returning w.email, w.feature, w.referral_code, w.referrals_count, w.goal,
              w.whatsapp, w.priority_score, w.invited_at, w.invite_expires_at;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. admin_waitlist_summary v2 — contagens por feature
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

  return jsonb_build_object(
    'waiting', v_waiting,
    'invited', v_invited,
    'activated', v_activated,
    'expired', v_expired,
    'topSources', v_sources,
    'byFeature', v_features
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Chave da Leadpage em settings (ligada por padrão)
-- ---------------------------------------------------------------------------
insert into public.settings (key, value)
values ('waitlist_leadpage', '{"enabled": true}'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 6. Permissões da nova assinatura da liberação
-- ---------------------------------------------------------------------------
grant execute on function public.admin_release_waitlist_batch(integer, text, text)
  to authenticated;
