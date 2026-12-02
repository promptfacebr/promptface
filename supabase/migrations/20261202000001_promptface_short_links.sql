-- Migração 28 — Encurtador próprio de links (promptface.com.br/r/CODIGO).
--
-- Os links com UTM do /admin são longos; com o encurtador, a JR pode
-- divulgar um link curto (ex.: /r/lancamento) que redireciona para o
-- link completo com UTM — a medição no /admin continua igual, porque o
-- destino guarda os parâmetros UTM. De quebra, cada clique no link
-- curto é contado (antes só se media quem entrava na fila).
--
-- Tabela + RPCs security definer (mesmo padrão das migrações 20 e 27).
-- Criação/gerência só de admin (is_admin()); a resolução é pública
-- (qualquer visitante do link curto) e só devolve o destino — que por
-- construção é sempre um endereço do próprio site, nunca um destino
-- externo (proteção contra open redirect). Sem grants públicos nas
-- funções de admin: o is_admin() dentro delas barra quem não é admin.

create table if not exists public.short_links (
  code text primary key,
  destination text not null,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  click_count integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid
);

alter table public.short_links enable row level security;
-- Sem políticas: só service_role e os RPCs abaixo tocam a tabela.
-- O frontend nunca lê a tabela direto.

-- Gera um código aleatório de 6 caracteres (a-z, 0-9) que ainda não
-- existe. O loop protege contra colisão; 10 tentativas bastam (2 bi
-- de combinações para poucos links).
create or replace function public.generate_short_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_attempts integer := 0;
begin
  loop
    v_attempts := v_attempts + 1;
    if v_attempts > 10 then
      raise exception 'Não foi possível gerar um código curto.';
    end if;
    select string_agg(substr('abcdefghijklmnopqrstuvwxyz0123456789', (random() * 36)::integer + 1, 1), '')
      into v_code
      from generate_series(1, 6);
    exit when not exists (select 1 from public.short_links where code = v_code);
  end loop;
  return v_code;
end;
$$;

-- Cria um link curto. Código vazio = gerado sozinho. Devolve o código
-- final (o pedido ou o gerado). Destino só do próprio site.
create or replace function public.create_short_link(
  p_code text,
  p_destination text,
  p_source text default null,
  p_medium text default null,
  p_campaign text default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_dest text;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode criar links curtos.';
  end if;
  v_dest := btrim(coalesce(p_destination, ''));
  if v_dest like '/%' then
    v_dest := 'https://promptface.com.br' || v_dest;
  elsif v_dest <> 'https://promptface.com.br'
    and v_dest not like 'https://promptface.com.br/%' then
    raise exception 'Destino inválido: só links do promptface.com.br.';
  end if;
  v_code := lower(btrim(coalesce(p_code, '')));
  if v_code = '' then
    v_code := public.generate_short_code();
  else
    if v_code !~ '^[a-z0-9][a-z0-9-]{2,31}$' then
      raise exception 'Código inválido: 3 a 32 caracteres, letras minúsculas, números e traço.';
    end if;
    if v_code = any (array[
      'r', 'admin', 'login', 'criar', 'studio', 'planos', 'cenarios',
      'galeria', 'convite', 'convites', 'meu-espaco', 'perfil-visual',
      'lista-de-espera', 'minha-fila', 'termos', 'privacidade', 'lgpd',
      'api', 'go', 'link', 'links', 'teste-reflexo', '256987456'
    ]) then
      raise exception 'Código reservado.';
    end if;
    if exists (select 1 from public.short_links where code = v_code) then
      raise exception 'Esse código já existe.';
    end if;
  end if;
  insert into public.short_links
    (code, destination, utm_source, utm_medium, utm_campaign, created_by)
  values (
    v_code,
    v_dest,
    nullif(btrim(coalesce(p_source, '')), ''),
    nullif(btrim(coalesce(p_medium, '')), ''),
    nullif(btrim(coalesce(p_campaign, '')), ''),
    auth.uid()
  )
  on conflict (code) do nothing;
  if not found then
    raise exception 'Esse código já existe.';
  end if;
  return v_code;
end;
$$;

-- Resolve um link curto para o destino e conta 1 clique. Devolve null
-- quando o código não existe ou está desativado. Pública por desenho:
-- o destino é sempre um endereço do próprio site.
create or replace function public.resolve_short_link(p_code text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
  v_dest text;
begin
  v_code := lower(btrim(coalesce(p_code, '')));
  select destination into v_dest
  from public.short_links
  where code = v_code and is_active;
  if v_dest is null then
    return null;
  end if;
  update public.short_links
  set click_count = click_count + 1
  where code = v_code;
  return v_dest;
end;
$$;
grant execute on function public.resolve_short_link(text) to anon, authenticated;

-- Lista todos os links curtos (só admin; fora do admin devolve vazio).
create or replace function public.list_short_links()
returns table (
  code text,
  destination text,
  utm_source text,
  utm_medium text,
  utm_campaign text,
  click_count integer,
  is_active boolean,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select code, destination, utm_source, utm_medium, utm_campaign,
    click_count, is_active, created_at
  from public.short_links
  where public.is_admin()
  order by created_at desc;
$$;
grant execute on function public.list_short_links() to authenticated;

-- Desativa/ativa um link curto (só admin). Devolve true se achou o código.
create or replace function public.set_short_link_active(p_code text, p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_found boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode gerenciar links curtos.';
  end if;
  update public.short_links
  set is_active = p_active
  where code = lower(btrim(coalesce(p_code, '')))
  returning true into v_found;
  return coalesce(v_found, false);
end;
$$;
grant execute on function public.set_short_link_active(text, boolean) to authenticated;

-- Exclui um link curto (só admin). Devolve true se achou o código.
create or replace function public.delete_short_link(p_code text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_found boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Só admin pode excluir links curtos.';
  end if;
  delete from public.short_links
  where code = lower(btrim(coalesce(p_code, '')))
  returning true into v_found;
  return coalesce(v_found, false);
end;
$$;
grant execute on function public.delete_short_link(text) to authenticated;
