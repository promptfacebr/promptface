-- Migração 29 — Biblioteca de Prompts (virada do produto, 10/12/2026).
--
-- O produto principal deixa de ser gerar fotos e passa a ser vender acesso
-- a prompts prontos. Esta migração cria o banco que o front-end da virada
-- (commit 8a6b8dc) espera nos marcadores BACKEND_INTEGRATION (Muse):
--
--   1. Colunas novas em scenarios: is_free, is_prompt_of_the_day,
--      is_pro_exclusive, difficulty, tags, copy_count, favorite_count,
--      status (publicado | rascunho) e prompt_of_the_day_at. A ordem de
--      exibição continua sendo sort_order (já existia — é o "order" do
--      front-end, chamado de display_order no marcador do AdminPage).
--   2. Novas tabelas com RLS: prompt_favorites, prompt_folders (com
--      folder_id no favorito), prompt_chatbot_versions (histórico v1, v2...),
--      custom_prompt_requests (1 pedido/mês do PREMIUM) e scenario_votes
--      (votação mensal dos próximos cenários).
--      ATENÇÃO AO NOME: o marcador no código diz "scenario_votes" e é esse
--      o nome criado aqui. O handoff da virada dizia "next_scenario_votes";
--      se o front-end for renomeado, basta renomear a tabela.
--   3. RPCs de cota (security definer, mesmo padrão das migrações 20 e 27):
--      get_prompt_library_usage, check_prompt_chatbot_quota,
--      record_chatbot_version, register_prompt_copy e
--      rotate_prompt_of_the_day (rotação diária do Prompt do dia).
--   4. users.plan_id passa a aceitar 'essencial' (o plano da biblioteca;
--      a ATRIBUIÇÃO de plano continua sendo do checkout — pagamento é via
--      Cakto e está fora desta migração, sem Price ID, sem webhook).
--
-- FORA DESTA MIGRAÇÃO (de propósito):
--   - Pagamento/Stripe/Cakto: nada de Price IDs, webhooks ou cobrança.
--   - Reset mensal de cotas: não precisa de job — as cotas são calculadas
--     pela janela do mês (created_at >= início do mês), então o "reset"
--     acontece sozinho na virada do mês.
--   - O front-end ainda lê o catálogo via loadCatalog/scenarioFromRow
--     (src/lib/db.ts), que ainda não mapeia as colunas novas — a leitura
--     do banco passa a valer quando esse mapeamento for feito (follow-up
--     pequeno em db.ts; até lá, o front usa os seeds + overrides locais).
--
-- Idempotente: pode rodar de novo no SQL Editor sem quebrar (IF NOT EXISTS,
-- DROP POLICY IF EXISTS, CREATE OR REPLACE nas funções, upsert do cron).

-- ---------------------------------------------------------------------------
-- 1. Colunas novas em scenarios
-- ---------------------------------------------------------------------------

alter table public.scenarios
  add column if not exists is_free boolean not null default false,
  add column if not exists is_prompt_of_the_day boolean not null default false,
  add column if not exists is_pro_exclusive boolean not null default false,
  add column if not exists difficulty text not null default 'iniciante'
    check (difficulty in ('iniciante', 'intermediário', 'avançado')),
  add column if not exists tags text[] not null default '{}',
  add column if not exists copy_count integer not null default 0,
  add column if not exists favorite_count integer not null default 0,
  add column if not exists status text not null default 'publicado'
    check (status in ('publicado', 'rascunho')),
  add column if not exists prompt_of_the_day_at timestamptz;

create index if not exists scenarios_is_prompt_of_the_day_idx
  on public.scenarios (is_prompt_of_the_day) where is_prompt_of_the_day = true;
create index if not exists scenarios_status_idx
  on public.scenarios (status);

-- Backfill dos metadados para os cenários que já existem no banco, com os
-- mesmos ids dos seeds do front-end (src/shared/catalog.ts). Se o banco só
-- tem os cenários criados pelo admin, estes UPDATEs não afetam nada.
update public.scenarios set is_free = true
  where id in ('luxo-1', 'viagens-1', 'profissoes-1', 'moda-1', 'redes-1');
update public.scenarios
  set is_prompt_of_the_day = true, prompt_of_the_day_at = now()
  where id = 'fotografia-1';
update public.scenarios set is_pro_exclusive = true
  where id in ('luxo-2', 'luxo-4', 'carros-1', 'cinematografico-1',
               'cinematografico-5', 'moda-2', 'fantasia-1', 'historicas-1');

-- ---------------------------------------------------------------------------
-- 2. users.plan_id aceita 'essencial' (plano da biblioteca)
-- ---------------------------------------------------------------------------
-- O CHECK original (migração 1) só aceitava free_trial/pro/premium. O nome
-- da constraint é o padrão do Postgres para CHECK inline de coluna
-- (tabela_coluna_check); se ele for outro no banco, o DROP não faz nada e
-- o ADD cria a regra nova — conferir no pós-aplicação que 'essencial' é
-- aceito (ver SELECT de conferência no fim do arquivo, em comentário).

alter table public.users drop constraint if exists users_plan_id_check;
alter table public.users
  add constraint users_plan_id_check
  check (plan_id in ('free_trial', 'essencial', 'pro', 'premium'));

-- ---------------------------------------------------------------------------
-- 3. prompt_folders — pastas do usuário para organizar favoritos
-- ---------------------------------------------------------------------------

create table if not exists public.prompt_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

alter table public.prompt_folders enable row level security;

drop policy if exists "prompt_folders_select_own" on public.prompt_folders;
create policy "prompt_folders_select_own" on public.prompt_folders
  for select using (user_id = public.my_profile_id());
drop policy if exists "prompt_folders_insert_own" on public.prompt_folders;
create policy "prompt_folders_insert_own" on public.prompt_folders
  for insert with check (user_id = public.my_profile_id());
drop policy if exists "prompt_folders_update_own" on public.prompt_folders;
create policy "prompt_folders_update_own" on public.prompt_folders
  for update using (user_id = public.my_profile_id())
  with check (user_id = public.my_profile_id());
drop policy if exists "prompt_folders_delete_own" on public.prompt_folders;
create policy "prompt_folders_delete_own" on public.prompt_folders
  for delete using (user_id = public.my_profile_id());

grant select, insert, update, delete on public.prompt_folders to authenticated;

-- ---------------------------------------------------------------------------
-- 4. prompt_favorites — favoritos da biblioteca (com pasta opcional)
-- ---------------------------------------------------------------------------

create table if not exists public.prompt_favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  scenario_id text not null,
  folder_id uuid references public.prompt_folders (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, scenario_id)
);

create index if not exists prompt_favorites_user_idx
  on public.prompt_favorites (user_id, created_at desc);

alter table public.prompt_favorites enable row level security;

drop policy if exists "prompt_favorites_select_own" on public.prompt_favorites;
create policy "prompt_favorites_select_own" on public.prompt_favorites
  for select using (user_id = public.my_profile_id());
drop policy if exists "prompt_favorites_insert_own" on public.prompt_favorites;
create policy "prompt_favorites_insert_own" on public.prompt_favorites
  for insert with check (user_id = public.my_profile_id());
drop policy if exists "prompt_favorites_update_own" on public.prompt_favorites;
create policy "prompt_favorites_update_own" on public.prompt_favorites
  for update using (user_id = public.my_profile_id())
  with check (user_id = public.my_profile_id());
drop policy if exists "prompt_favorites_delete_own" on public.prompt_favorites;
create policy "prompt_favorites_delete_own" on public.prompt_favorites
  for delete using (user_id = public.my_profile_id());

grant select, insert, update, delete on public.prompt_favorites to authenticated;

-- Contador de favoritos do cenário: soma/subtrai sozinho quando alguém
-- favorita/desfavorita (trigger security definer, porque o usuário comum
-- não tem UPDATE em scenarios — só o admin).
create or replace function public.sync_scenario_favorite_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if TG_OP = 'INSERT' then
    update public.scenarios
      set favorite_count = favorite_count + 1
      where id = NEW.scenario_id;
    return NEW;
  elsif TG_OP = 'DELETE' then
    update public.scenarios
      set favorite_count = greatest(0, favorite_count - 1)
      where id = OLD.scenario_id;
    return OLD;
  end if;
  return null;
end;
$$;

drop trigger if exists prompt_favorites_count_trigger on public.prompt_favorites;
create trigger prompt_favorites_count_trigger
  after insert or delete on public.prompt_favorites
  for each row execute function public.sync_scenario_favorite_count();

-- ---------------------------------------------------------------------------
-- 5. prompt_chatbot_versions — histórico versionado do chatbot (v1, v2...)
-- ---------------------------------------------------------------------------

create table if not exists public.prompt_chatbot_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  scenario_id text not null,
  version integer not null,
  label text not null default '',
  instruction text not null default '',
  prompt text not null,
  created_at timestamptz not null default now(),
  unique (user_id, scenario_id, version)
);

create index if not exists prompt_chatbot_versions_user_scenario_idx
  on public.prompt_chatbot_versions (user_id, scenario_id, version);

alter table public.prompt_chatbot_versions enable row level security;

drop policy if exists "prompt_chatbot_versions_select_own" on public.prompt_chatbot_versions;
create policy "prompt_chatbot_versions_select_own" on public.prompt_chatbot_versions
  for select using (user_id = public.my_profile_id());
drop policy if exists "prompt_chatbot_versions_insert_own" on public.prompt_chatbot_versions;
create policy "prompt_chatbot_versions_insert_own" on public.prompt_chatbot_versions
  for insert with check (user_id = public.my_profile_id());
drop policy if exists "prompt_chatbot_versions_update_own" on public.prompt_chatbot_versions;
create policy "prompt_chatbot_versions_update_own" on public.prompt_chatbot_versions
  for update using (user_id = public.my_profile_id())
  with check (user_id = public.my_profile_id());
drop policy if exists "prompt_chatbot_versions_delete_own" on public.prompt_chatbot_versions;
create policy "prompt_chatbot_versions_delete_own" on public.prompt_chatbot_versions
  for delete using (user_id = public.my_profile_id());

grant select, insert, update, delete on public.prompt_chatbot_versions to authenticated;

-- ---------------------------------------------------------------------------
-- 6. custom_prompt_requests — pedido personalizado (1/mês do PREMIUM)
-- ---------------------------------------------------------------------------

create table if not exists public.custom_prompt_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  details text not null,
  reference_style text,
  status text not null default 'pendente'
    check (status in ('pendente', 'em_producao', 'entregue')),
  delivered_prompt text,
  month_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, month_key)
);

create index if not exists custom_prompt_requests_month_idx
  on public.custom_prompt_requests (month_key, created_at desc);

alter table public.custom_prompt_requests enable row level security;

-- O usuário vê só os próprios pedidos; o admin vê todos e é o único que
-- muda status e entrega o prompt pronto.
drop policy if exists "custom_prompt_requests_select" on public.custom_prompt_requests;
create policy "custom_prompt_requests_select" on public.custom_prompt_requests
  for select using (user_id = public.my_profile_id() or public.is_admin());
drop policy if exists "custom_prompt_requests_insert_own" on public.custom_prompt_requests;
create policy "custom_prompt_requests_insert_own" on public.custom_prompt_requests
  for insert with check (user_id = public.my_profile_id());
drop policy if exists "custom_prompt_requests_update_admin" on public.custom_prompt_requests;
create policy "custom_prompt_requests_update_admin" on public.custom_prompt_requests
  for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "custom_prompt_requests_delete_admin" on public.custom_prompt_requests;
create policy "custom_prompt_requests_delete_admin" on public.custom_prompt_requests
  for delete using (public.is_admin());

grant select, insert, update, delete on public.custom_prompt_requests to authenticated;

create or replace function public.set_custom_prompt_request_updated_at()
returns trigger
language plpgsql
as $$
begin
  NEW.updated_at := now();
  return NEW;
end;
$$;

drop trigger if exists custom_prompt_requests_updated_at_trigger on public.custom_prompt_requests;
create trigger custom_prompt_requests_updated_at_trigger
  before update on public.custom_prompt_requests
  for each row execute function public.set_custom_prompt_request_updated_at();

-- ---------------------------------------------------------------------------
-- 7. scenario_votes — votação mensal dos próximos cenários (PREMIUM)
-- ---------------------------------------------------------------------------
-- Nome conforme o marcador no código (MySpacePromptLibrarySection.tsx:314).
-- O handoff da virada chamava de "next_scenario_votes"; se o front-end for
-- renomeado, renomear a tabela junto.

create table if not exists public.scenario_votes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  option_id text not null,
  month_key text not null,
  created_at timestamptz not null default now(),
  unique (user_id, option_id, month_key)
);

create index if not exists scenario_votes_month_option_idx
  on public.scenario_votes (month_key, option_id);

alter table public.scenario_votes enable row level security;

drop policy if exists "scenario_votes_select" on public.scenario_votes;
create policy "scenario_votes_select" on public.scenario_votes
  for select using (user_id = public.my_profile_id() or public.is_admin());
drop policy if exists "scenario_votes_insert_own" on public.scenario_votes;
create policy "scenario_votes_insert_own" on public.scenario_votes
  for insert with check (user_id = public.my_profile_id());
drop policy if exists "scenario_votes_delete_own" on public.scenario_votes;
create policy "scenario_votes_delete_own" on public.scenario_votes
  for delete using (user_id = public.my_profile_id());

grant select, insert, delete on public.scenario_votes to authenticated;

-- ---------------------------------------------------------------------------
-- 8. RPCs de cota e uso (security definer, padrão das migrações 20 e 27)
-- ---------------------------------------------------------------------------
-- Regras de cota da biblioteca (src/shared/promptLibrary.ts):
--   Chatbot: Essencial 5/mês, PRO e PREMIUM ilimitado, Gratuito 0.
--   Foto (Criar prompt): PRO 10/mês, PREMIUM ilimitado, demais 0.
--   Pedido personalizado: PREMIUM 1/mês (garantido pelo unique).
-- As cotas são por janela de mês (created_at >= início do mês), por isso
-- não existe job de "reset mensal": a virada do mês zera sozinha.

-- Uso do mês corrente: edições do chatbot, análises de foto (linhas em
-- user_scenarios criadas no mês) e se já pediu o personalizado do mês.
create or replace function public.get_prompt_library_usage()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid := public.my_profile_id();
  v_month text := to_char(now(), 'YYYY-MM');
  v_month_start timestamptz := date_trunc('month', now());
  v_chatbot_used integer := 0;
  v_photo_used integer := 0;
  v_custom_requested boolean := false;
begin
  if v_profile_id is null then
    raise exception 'Não autenticado.';
  end if;

  select count(*) into v_chatbot_used
    from public.prompt_chatbot_versions
    where user_id = v_profile_id and created_at >= v_month_start;

  select count(*) into v_photo_used
    from public.user_scenarios
    where user_id = v_profile_id and created_at >= v_month_start;

  v_custom_requested := exists (
    select 1 from public.custom_prompt_requests
    where user_id = v_profile_id and month_key = v_month
  );

  return jsonb_build_object(
    'month_key', v_month,
    'chatbot_used', v_chatbot_used,
    'photo_used', v_photo_used,
    'custom_requested', v_custom_requested
  );
end;
$$;

grant execute on function public.get_prompt_library_usage() to authenticated;

-- Cota do chatbot para o usuário logado: { allowed, used, quota, plan }.
-- quota null = ilimitado.
create or replace function public.check_prompt_chatbot_quota()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid := public.my_profile_id();
  v_plan text;
  v_quota integer;
  v_used integer := 0;
begin
  if v_profile_id is null then
    raise exception 'Não autenticado.';
  end if;

  select plan_id into v_plan from public.users where id = v_profile_id;

  v_quota := case v_plan
    when 'premium' then null
    when 'pro' then null
    when 'essencial' then 5
    else 0
  end;

  select count(*) into v_used
    from public.prompt_chatbot_versions
    where user_id = v_profile_id
      and created_at >= date_trunc('month', now());

  return jsonb_build_object(
    'allowed', (v_quota is null or v_used < v_quota),
    'used', v_used,
    'quota', v_quota,
    'plan', v_plan
  );
end;
$$;

grant execute on function public.check_prompt_chatbot_quota() to authenticated;

-- Grava uma versão do chatbot já gerada pela Edge Function, aplicando a
-- cota no servidor (atômico: quem chama a IA sem passar aqui não grava).
-- Devolve { version, used, quota, remaining } — remaining null = ilimitado.
create or replace function public.record_chatbot_version(
  p_scenario_id text,
  p_label text,
  p_instruction text,
  p_prompt text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid := public.my_profile_id();
  v_plan text;
  v_quota integer;
  v_used integer := 0;
  v_version integer;
begin
  if v_profile_id is null then
    raise exception 'Não autenticado.';
  end if;
  if nullif(btrim(coalesce(p_scenario_id, '')), '') is null then
    raise exception 'Cenário inválido.';
  end if;
  if nullif(btrim(coalesce(p_prompt, '')), '') is null then
    raise exception 'Prompt vazio.';
  end if;

  select plan_id into v_plan from public.users where id = v_profile_id;

  v_quota := case v_plan
    when 'premium' then null
    when 'pro' then null
    when 'essencial' then 5
    else 0
  end;

  select count(*) into v_used
    from public.prompt_chatbot_versions
    where user_id = v_profile_id
      and created_at >= date_trunc('month', now());

  if v_quota is not null and v_used >= v_quota then
    raise exception 'Limite mensal de edições do chatbot atingido.';
  end if;

  select coalesce(max(version), 0) + 1 into v_version
    from public.prompt_chatbot_versions
    where user_id = v_profile_id and scenario_id = p_scenario_id;

  insert into public.prompt_chatbot_versions
    (user_id, scenario_id, version, label, instruction, prompt)
  values
    (v_profile_id, p_scenario_id, v_version,
     nullif(btrim(coalesce(p_label, '')), ''),
     nullif(btrim(coalesce(p_instruction, '')), ''),
     btrim(p_prompt));

  return jsonb_build_object(
    'version', v_version,
    'used', v_used + 1,
    'quota', v_quota,
    'remaining', (case when v_quota is null then null else greatest(0, v_quota - v_used - 1) end)
  );
end;
$$;

grant execute on function public.record_chatbot_version(text, text, text, text) to authenticated;

-- Conta 1 cópia do prompt no cenário. Não faz nada quando o cenário só
-- existe no seed do front-end (sem linha no banco) — o contador local do
-- front continua valendo nesses casos.
create or replace function public.register_prompt_copy(p_scenario_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.scenarios
    set copy_count = copy_count + 1
    where id = p_scenario_id;
end;
$$;

grant execute on function public.register_prompt_copy(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 9. Rotação diária do Prompt do dia
-- ---------------------------------------------------------------------------
-- Escolhe o próximo cenário publicado por sort_order (volta ao início quando
-- acaba a lista). Se o admin fixou um Prompt do dia há menos de 24h
-- (prompt_of_the_day_at), não rotaciona — o fixo manual vence no dia.
-- Só o postgres/service_role executa (revogado do public); o pg_cron roda
-- como postgres, então o agendamento abaixo funciona.

create or replace function public.rotate_prompt_of_the_day()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_id text;
  v_current_at timestamptz;
  v_current_order integer;
  v_next_id text;
begin
  select id, prompt_of_the_day_at, sort_order
    into v_current_id, v_current_at, v_current_order
    from public.scenarios
    where is_prompt_of_the_day = true
    order by prompt_of_the_day_at desc nulls last
    limit 1;

  if v_current_id is not null
     and v_current_at is not null
     and v_current_at > now() - interval '24 hours' then
    return v_current_id;
  end if;

  select id into v_next_id
    from public.scenarios
    where status = 'publicado' and active = true
      and (v_current_id is null or sort_order > coalesce(v_current_order, -1))
    order by sort_order asc, id asc
    limit 1;

  if v_next_id is null then
    select id into v_next_id
      from public.scenarios
      where status = 'publicado' and active = true
      order by sort_order asc, id asc
      limit 1;
  end if;

  if v_next_id is null then
    return null;
  end if;

  update public.scenarios set is_prompt_of_the_day = false
    where is_prompt_of_the_day = true;
  update public.scenarios
    set is_prompt_of_the_day = true, prompt_of_the_day_at = now()
    where id = v_next_id;

  return v_next_id;
end;
$$;

revoke execute on function public.rotate_prompt_of_the_day() from public;
grant execute on function public.rotate_prompt_of_the_day() to service_role;

-- Agenda a rotação todo dia às 09h UTC (06h de Brasília), só se o pg_cron
-- estiver habilitado no projeto. Idempotente: remove o agendamento antigo
-- antes de criar (re-rodar a migração não duplica o job).
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('rotate-prompt-of-the-day');
    perform cron.schedule(
      'rotate-prompt-of-the-day',
      '0 9 * * *',
      $$select public.rotate_prompt_of_the_day()$$
    );
  end if;
end $do$;

-- ---------------------------------------------------------------------------
-- Conferência pós-aplicação (rodar no SQL Editor, uma por vez):
--
--   select column_name from information_schema.columns
--     where table_schema = 'public' and table_name = 'scenarios'
--     and column_name in ('is_free','is_prompt_of_the_day','is_pro_exclusive',
--       'difficulty','tags','copy_count','favorite_count','status',
--       'prompt_of_the_day_at');
--     -- esperado: 9 linhas
--   select table_name from information_schema.tables
--     where table_schema = 'public'
--     and table_name in ('prompt_favorites','prompt_folders',
--       'prompt_chatbot_versions','custom_prompt_requests','scenario_votes');
--     -- esperado: 5 linhas
--   select conname from pg_constraint
--     where conrelid = 'public.users'::regclass and conname = 'users_plan_id_check';
--     -- esperado: 1 linha (e 'essencial' passa a ser aceito em plan_id)
--   select cron.jobname, cron.schedule from cron.job
--     where jobname = 'rotate-prompt-of-the-day';
--     -- esperado: 1 linha com schedule '0 9 * * *' (ou 0 linhas se o
--     -- pg_cron não estiver habilitado — nesse caso, habilitar o pg_cron
--     -- no dashboard e re-rodar só o bloco DO do item 9)
-- ---------------------------------------------------------------------------
