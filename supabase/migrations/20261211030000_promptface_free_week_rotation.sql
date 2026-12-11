-- PromptFace — migração 33: 10 prompts grátis por semana (11/12/2026).
--
-- Decisão do JR: o plano Gratuito libera 10 prompts por semana, os
-- mesmos para todo mundo, trocando toda segunda-feira 00h (horário de
-- Brasília) e travando de novo quando a semana vira. Nunca repete:
-- o histórico em free_prompt_rotation guarda tudo que já foi grátis e
-- a rotação só escolhe prompt inédito; se o estoque inédito acabar,
-- volta para os que foram grátis há mais tempo.
--
-- Mistura da semana: 6 mais copiados + 4 mais recentes, no máximo 2
-- por categoria em cada leva (com preenchimento se faltar candidato).
-- Prompt exclusivo PRO nunca entra na vitrine grátis.
--
-- A rotação é preguiçosa e segura: get_free_week_prompts() garante a
-- semana atual na primeira chamada (sem depender de cron); o pg_cron,
-- se existir, também roda segunda 03:00 UTC (= 00:00 em Brasília).
--
-- Idempotente: pode rodar de novo no SQL Editor sem quebrar.
--
-- Pré-requisito embutido (descoberto ao vivo em 11/12/2026): as colunas
-- da migração 29 NÃO existiam no banco (is_free, is_pro_exclusive,
-- status, copy_count, created_at) — a 29 nunca foi aplicada por inteiro.
-- Criamos aqui só as colunas de que a rotação e o front precisam.

alter table public.scenarios
  add column if not exists is_free boolean not null default false,
  add column if not exists is_pro_exclusive boolean not null default false,
  add column if not exists status text not null default 'publicado'
    check (status in ('publicado', 'rascunho')),
  add column if not exists copy_count integer not null default 0,
  add column if not exists favorite_count integer not null default 0,
  add column if not exists created_at timestamptz not null default now();

-- Cenários antigos não são "novos": data base anterior ao lançamento.
update public.scenarios
set created_at = timestamptz '2026-12-01 12:00:00-03'
where created_at > now() - interval '1 hour';

-- copy_count real a partir do registro anti-flood, se ele existir.
do $$
begin
  if to_regclass('public.prompt_copies') is not null then
    update public.scenarios s
    set copy_count = coalesce(c.total, 0)
    from (
      select scenario_id, count(*)::integer as total
      from public.prompt_copies group by scenario_id
    ) c
    where c.scenario_id = s.id;
  end if;
end;
$$;

create table if not exists public.free_prompt_rotation (
  week_start date not null,
  scenario_id text not null references public.scenarios (id) on delete cascade,
  slot integer not null check (slot between 1 and 10),
  created_at timestamptz not null default now(),
  primary key (week_start, scenario_id),
  unique (week_start, slot)
);
create index if not exists free_prompt_rotation_scenario_idx
  on public.free_prompt_rotation (scenario_id);

alter table public.free_prompt_rotation enable row level security;
-- Sem policies: leitura só pela RPC abaixo (security definer).

-- Segunda-feira da semana atual no fuso de Brasília.
create or replace function public.free_week_start(p_at timestamptz default now())
returns date
language sql
stable
as $$
  select (date_trunc('week', p_at at time zone 'America/Sao_Paulo'))::date;
$$;

create or replace function public.rotate_free_prompts(p_week_start date)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing integer;
  v_inserted integer := 0;
  v_slot integer := 0;
  r record;
begin
  select count(*) into v_existing
  from public.free_prompt_rotation where week_start = p_week_start;
  if v_existing >= 10 then
    return v_existing;
  end if;
  v_slot := v_existing;

  -- Candidatos: publicados, ativos, não exclusivos PRO.
  -- Prioridade: nunca foram grátis; depois, os que foram há mais tempo.
  -- Leva 1 (slots 1-6): mais copiados. Leva 2 (slots 7-10): mais recentes.
  -- Teto de 2 por categoria dentro da semana (relaxado no preenchimento).
  for r in
    with history as (
      select scenario_id, max(week_start) as last_free_week
      from public.free_prompt_rotation
      group by scenario_id
    ),
    candidates as (
      select
        s.id,
        s.category_id,
        s.copy_count,
        s.created_at,
        h.last_free_week,
        (h.scenario_id is null) as never_free
      from public.scenarios s
      left join history h on h.scenario_id = s.id
      where s.active = true
        and s.status = 'publicado'
        and s.is_pro_exclusive = false
        and not exists (
          select 1 from public.free_prompt_rotation f
          where f.week_start = p_week_start and f.scenario_id = s.id
        )
    ),
    popular as (
      select * from candidates
      order by never_free desc, last_free_week asc nulls first,
               copy_count desc, created_at desc
      limit 60
    ),
    recent as (
      select * from candidates
      order by never_free desc, last_free_week asc nulls first,
               created_at desc
      limit 60
    ),
    picks as (
      select id, category_id, 1 as leva,
             row_number() over (
               order by never_free desc, last_free_week asc nulls first,
                        copy_count desc, created_at desc
             ) as rn
      from popular
      union all
      select id, category_id, 2 as leva,
             row_number() over (
               order by never_free desc, last_free_week asc nulls first,
                        created_at desc
             ) as rn
      from recent
    )
    select id, category_id, leva
    from picks
    order by leva, rn
  loop
    exit when v_slot >= 10;
    -- Leva 1 enche até 6; leva 2 completa até 10.
    if r.leva = 1 and v_slot >= 6 then
      continue;
    end if;
    if exists (
      select 1 from public.free_prompt_rotation
      where week_start = p_week_start and scenario_id = r.id
    ) then
      continue;
    end if;
    if (
      select count(*) from public.free_prompt_rotation f
      join public.scenarios s2 on s2.id = f.scenario_id
      where f.week_start = p_week_start and s2.category_id = r.category_id
    ) >= 2 then
      continue;
    end if;
    v_slot := v_slot + 1;
    insert into public.free_prompt_rotation (week_start, scenario_id, slot)
    values (p_week_start, r.id, v_slot)
    on conflict do nothing;
    v_inserted := v_inserted + 1;
  end loop;

  -- Preenchimento sem teto de categoria, se ainda faltar.
  if v_slot < 10 then
    for r in
      select s.id
      from public.scenarios s
      left join (
        select scenario_id, max(week_start) as last_free_week
        from public.free_prompt_rotation group by scenario_id
      ) h on h.scenario_id = s.id
      where s.active = true
        and s.status = 'publicado'
        and s.is_pro_exclusive = false
        and not exists (
          select 1 from public.free_prompt_rotation f
          where f.week_start = p_week_start and f.scenario_id = s.id
        )
      order by (h.scenario_id is null) desc,
               h.last_free_week asc nulls first,
               s.copy_count desc, s.created_at desc
    loop
      exit when v_slot >= 10;
      v_slot := v_slot + 1;
      insert into public.free_prompt_rotation (week_start, scenario_id, slot)
      values (p_week_start, r.id, v_slot)
      on conflict do nothing;
      v_inserted := v_inserted + 1;
    end loop;
  end if;

  return v_slot;
end;
$$;

revoke all on function public.rotate_free_prompts(date) from public, anon, authenticated;
revoke all on function public.free_week_start(timestamptz) from public, anon, authenticated;

-- Leitura pública da semana: garante a rotação e devolve os ids.
create or replace function public.get_free_week_prompts()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_week date := public.free_week_start(now());
  v_ids jsonb;
begin
  perform public.rotate_free_prompts(v_week);
  select coalesce(jsonb_agg(scenario_id order by slot), '[]'::jsonb)
  into v_ids
  from public.free_prompt_rotation
  where week_start = v_week;
  return jsonb_build_object(
    'week_start', v_week,
    'next_change_at', ((v_week + 7)::timestamp at time zone 'America/Sao_Paulo'),
    'scenario_ids', v_ids
  );
end;
$$;

revoke all on function public.get_free_week_prompts() from public;
grant execute on function public.get_free_week_prompts() to anon, authenticated;

-- Os 5 fixos antigos deixam de valer: quem manda agora é a rotação.
update public.scenarios set is_free = false where is_free = true;

-- Cron semanal opcional (segunda 03:00 UTC = 00:00 Brasília).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid)
    from cron.job where jobname = 'promptface-free-week-rotation';
    perform cron.schedule(
      'promptface-free-week-rotation',
      '0 3 * * 1',
      $cron$select public.rotate_free_prompts(public.free_week_start(now()))$cron$
    );
  end if;
end;
$$;

-- Já gera a semana atual.
select public.rotate_free_prompts(public.free_week_start(now()));
