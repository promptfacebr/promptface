-- Migração 31 — Contador de cópias por pessoa única (anti-flood, 11/12/2026).
--
-- Problema: a RPC register_prompt_copy (migração 29) incrementava
-- scenarios.copy_count a cada clique, sem limite — clicar 50 vezes em
-- "Copiar" inflava o contador do card. A JR pediu: cada conta conta no
-- máximo 1 cópia por prompt, para sempre.
--
-- O que esta migração faz:
--   1. Tabela public.prompt_copies: 1 linha por (cenário, conta) que já
--      copiou o prompt. É o registro que impede contar de novo.
--   2. register_prompt_copy passa a: registrar a cópia em prompt_copies
--      (ON CONFLICT DO NOTHING) e só incrementar scenarios.copy_count se
--      a linha foi inserida agora. Devolve a contagem atual (integer) para
--      o front sincronizar o número exibido; devolve null quando o cenário
--      só existe no seed do front-end (sem linha no banco).
--   3. RLS ligado em prompt_copies SEM policies: ninguém lê nem escreve
--      direto pela API — a única escrita é pela RPC (security definer) e
--      a leitura pública continua sendo scenarios.copy_count.
--
-- O que NÃO faz (de propósito):
--   - Não zera nem recalcula copy_count: a contagem atual é histórica e
--     continua valendo; daqui para frente só entra 1 por conta.
--   - Não mexe em pagamento, planos nem em nenhuma outra tabela.
--
-- Idempotente: pode rodar de novo no SQL Editor sem quebrar
-- (IF NOT EXISTS, DROP FUNCTION IF EXISTS antes de recriar com o novo
-- retorno — CREATE OR REPLACE não muda tipo de retorno).

-- ---------------------------------------------------------------------------
-- 1. Registro de quem já copiou cada prompt
-- ---------------------------------------------------------------------------

create table if not exists public.prompt_copies (
  scenario_id text not null references public.scenarios (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (scenario_id, user_id)
);

alter table public.prompt_copies enable row level security;
-- Sem policies de propósito: sem leitura pública e sem escrita direta.
-- Só a RPC abaixo (security definer) insere; o contador público é
-- scenarios.copy_count, que já é lido pelo catálogo.

-- ---------------------------------------------------------------------------
-- 2. register_prompt_copy: 1 cópia por conta por prompt
-- ---------------------------------------------------------------------------

-- O retorno muda de void para integer (contagem atual), então precisa
-- dropar a função antiga antes de recriar.
drop function if exists public.register_prompt_copy(text);

create function public.register_prompt_copy(p_scenario_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid := public.my_profile_id();
  v_count integer;
  v_inserted integer;
begin
  select copy_count into v_count
    from public.scenarios
    where id = p_scenario_id;

  -- Cenário só no seed do front-end (sem linha no banco): não conta,
  -- igual ao comportamento da migração 29.
  if not found then
    return null;
  end if;

  -- Sem perfil resolvido (sessão sem linha em public.users): devolve a
  -- contagem atual sem contar — copiar nunca pode falhar por causa disto.
  if v_profile_id is null then
    return v_count;
  end if;

  insert into public.prompt_copies (scenario_id, user_id)
  values (p_scenario_id, v_profile_id)
  on conflict (scenario_id, user_id) do nothing;

  get diagnostics v_inserted = row_count;

  -- Só incrementa se esta conta ainda não tinha copiado este prompt.
  if v_inserted > 0 then
    update public.scenarios
      set copy_count = copy_count + 1
      where id = p_scenario_id
      returning copy_count into v_count;
  end if;

  return v_count;
end;
$$;

revoke execute on function public.register_prompt_copy(text) from public, anon;
grant execute on function public.register_prompt_copy(text) to authenticated;
