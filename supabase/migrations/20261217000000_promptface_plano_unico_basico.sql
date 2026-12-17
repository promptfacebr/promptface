-- Plano único Básico R$ 9,90/mês (17/12/2026, decisão de JR).
-- Produto novo na Cakto: PromptFace Básico.
insert into public.cakto_offers (product_id, plan_id, billing_interval, months, price_brl, checkout_url) values
  ('f9b8dd85-c182-4010-8bfa-16fe261db94a', 'essencial', 'monthly', 1, 9.90, 'https://pay.cakto.com.br/425nrzz_1489757')
on conflict (product_id, billing_interval) do update set
  plan_id = excluded.plan_id,
  months = excluded.months,
  price_brl = excluded.price_brl,
  checkout_url = excluded.checkout_url;

-- Chatbot sem limite mensal para o plano único (essencial = Básico).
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
    when 'essencial' then null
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
    when 'essencial' then null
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
