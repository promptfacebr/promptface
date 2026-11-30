-- PromptFace — correção da migração 21 (30/11/2026).
--
-- Causa do erro "structure of query does not match function result type"
-- no /admin: em admin_list_waitlist a posição na fila era calculada como
-- `1 + count(*)` — count(*) é bigint, mas a coluna declarada no
-- RETURNS TABLE é integer, e o Postgres não aceita bigint onde integer
-- foi declarado no RETURN QUERY. Correção: cast explícito para integer.
-- Nenhuma outra RPC muda (as demais devolvem campos da tabela ou usam
-- atribuição em variável, onde o cast é permitido).
--
-- Aplicar com: colar no SQL Editor do Supabase.

-- ---------------------------------------------------------------------------
-- admin_list_waitlist — mesma função da migração 21, com o cast corrigido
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
      select (1 + count(*))::integer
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
