-- Migração 26 — Copiar foto: gastar créditos + cenários salvos do usuário.
--
-- 1) spend_user_credits: debita créditos do usuário logado de forma
--    atômica (saldo + lançamento no credit_ledger na mesma transação).
--    Usado pela Edge Function describe-user-scene (1 crédito por descrição).
--    Erro 'Créditos insuficientes.' quando o saldo não cobre o valor.
-- 2) user_scenarios: cenas descritas que o usuário salvou como "meu
--    cenário" para reutilizar sem mandar a foto de novo. Só o dono vê.
--    image_path é o caminho no bucket privado generated-images
--    (<profileId>/user-scenes/<arquivo>.webp); a leitura usa URL assinada.

create or replace function public.spend_user_credits(
  p_amount integer,
  p_operation text,
  p_reference text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile_id uuid;
  v_balance integer;
  v_new_balance integer;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'Valor inválido.';
  end if;
  if p_operation is null or btrim(p_operation) = '' then
    raise exception 'Operação inválida.';
  end if;
  select id, credits into v_profile_id, v_balance
  from public.users
  where auth_user_id = auth.uid();
  if v_profile_id is null then
    raise exception 'Perfil não encontrado.';
  end if;
  if v_balance < p_amount then
    raise exception 'Créditos insuficientes.';
  end if;
  v_new_balance := v_balance - p_amount;
  update public.users set credits = v_new_balance where id = v_profile_id;
  insert into public.credit_ledger (
    id, user_id, type, operation, amount, balance_after, description, created_at
  ) values (
    gen_random_uuid(), v_profile_id, 'confirm', p_operation, -p_amount,
    v_new_balance,
    'Uso de créditos: ' || p_operation ||
      case when p_reference is not null and btrim(p_reference) <> ''
        then ' (' || p_reference || ')'
        else '' end,
    now()
  );
  return v_new_balance;
end;
$$;

grant execute on function public.spend_user_credits(integer, text, text) to authenticated;

create table if not exists public.user_scenarios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  description text not null default '',
  outfit text not null default '',
  environment text not null default '',
  pose text not null default '',
  lighting text not null default '',
  style text not null default '',
  image_path text,
  has_person boolean not null default false,
  person_outfit text not null default '',
  person_pose text not null default '',
  person_style text not null default '',
  created_at timestamptz not null default now()
);

alter table public.user_scenarios enable row level security;

create policy "user_scenarios_select_own" on public.user_scenarios
  for select using (user_id = public.my_profile_id());
create policy "user_scenarios_insert_own" on public.user_scenarios
  for insert with check (user_id = public.my_profile_id());
create policy "user_scenarios_delete_own" on public.user_scenarios
  for delete using (user_id = public.my_profile_id());

grant select, insert, delete on public.user_scenarios to authenticated;
