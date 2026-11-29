-- PromptFace — Painel pessoal da fila por link (29/11/2026).
--
-- Cada pessoa que entra na fila ganha um LINK SÓ DELA
-- (promptface.com.br/minha-fila/<token>) que abre o painel dela:
-- posição na fila, código de convite, bônus, WhatsApp e objetivo.
-- Na onda, o mesmo link vira a entrada (criar conta ali mesmo).
-- O envio do link por e-mail fica para a fase do Resend; nesta fase o
-- link aparece na tela e fica guardado no navegador.
--
-- Decisões de segurança (combinadas com a JR):
-- - O token NÃO é o código PF de convite (curto e público): são 32
--   caracteres aleatórios (base64url), impossíveis de adivinhar.
-- - No banco só fica o HASH sha256 do token (pgcrypto). Quem tiver o
--   link vê o painel; quem não tiver não acha nada por e-mail.
-- - O token só é devolvido na CRIAÇÃO da linha (ou quando uma linha
--   expirada volta para a fila). Reentrar com o mesmo e-mail NÃO
--   devolve o token de novo — senão qualquer um digitava o e-mail de
--   outra pessoa e abria o painel dela.
-- - Linhas antigas (antes desta migração) ganham um hash aleatório sem
--   token conhecido: o link delas só volta a existir na fase do e-mail.
-- - Uma linha 'expired' que reentra volta para 'waiting' (sem apagar
--   indicações/pontos e sem creditar a indicação de novo).
-- Aplicada ao vivo em 29/11/2026 com 2 adaptações (o pgcrypto mora no
-- schema extensions: search_path = public, extensions nas 3 funções; e o
-- regex de e-mail com 1 barra — com 2 barras o join rejeitava e-mails
-- válidos). O arquivo já traz as adaptações; o banco e o repo estão iguais.
-- - A expiração de 48h continua valendo no cadastro (migração 16): o
--   painel mostra "vaga expirada" e oferece entrar na fila de novo.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Coluna do hash do token + preenchimento das linhas antigas
-- ---------------------------------------------------------------------------
alter table public.waitlist
  add column if not exists access_token_hash text unique;

update public.waitlist
  set access_token_hash = encode(digest(gen_random_bytes(32), 'sha256'), 'hex')
  where access_token_hash is null;

-- ---------------------------------------------------------------------------
-- 2. Gerador do token (32 caracteres, seguro para URL)
-- ---------------------------------------------------------------------------
create or replace function public.generate_waitlist_panel_token()
returns text
language sql
security definer
set search_path = public, extensions
as $$ select replace(translate(encode(gen_random_bytes(24), 'base64'), '+/', '-_'), '=', ''); $$;

-- ---------------------------------------------------------------------------
-- 3. Entrar na fila v3: emite o token na criação (e na reentrada de
--    expirado) e devolve-o no resultado; reentrar não devolve o token.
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
set search_path = public, extensions
as $$
declare
  v_email text := lower(trim(p_email));
  v_feature text := 'general';
  v_row public.waitlist%rowtype;
  v_is_new boolean := false;
  v_rejoin_expired boolean := false;
  v_code text;
  v_token text;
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

  -- Linha expirada que volta: reentra na fila (mantém indicações e
  -- pontos; não credita a indicação de novo) e ganha um token novo.
  if v_row.id is not null and v_row.status = 'expired' then
    v_rejoin_expired := true;
    v_token := public.generate_waitlist_panel_token();
    update public.waitlist
      set status = 'waiting',
          invited_at = null,
          invite_expires_at = null,
          access_token_hash = encode(digest(v_token, 'sha256'), 'hex')
      where id = v_row.id
      returning * into v_row;
  end if;

  if v_row.id is null then
    v_is_new := true;
    v_code := public.generate_waitlist_referral_code();
    v_token := public.generate_waitlist_panel_token();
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
        status, priority_score, referrals_count, created_at,
        access_token_hash
      ) values (
        gen_random_uuid(), v_email, v_feature, v_code, v_referred_by,
        nullif(trim(p_utm_source), ''), nullif(trim(p_utm_medium), ''),
        nullif(trim(p_utm_campaign), ''),
        'waiting', 0, 0, now(),
        encode(digest(v_token, 'sha256'), 'hex')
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
    'whatsapp', v_row.whatsapp,
    'access_token', case when v_is_new or v_rejoin_expired then v_token else null end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Ler o painel pelo token (público: anon + authenticated — o token é
--    a credencial; sem token válido, nada é devolvido).
-- ---------------------------------------------------------------------------
create or replace function public.get_waitlist_panel(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token text := nullif(trim(p_token), '');
  v_row public.waitlist%rowtype;
  v_position integer;
  v_total integer;
begin
  if v_token is null then return null; end if;

  select * into v_row
  from public.waitlist
  where access_token_hash = encode(digest(v_token, 'sha256'), 'hex');
  if v_row.id is null then return null; end if;

  if v_row.status = 'waiting' then
    select 1 + count(*) into v_position
    from public.waitlist w
    where w.feature = v_row.feature
      and w.status = 'waiting'
      and (
        w.priority_score > v_row.priority_score
        or (w.priority_score = v_row.priority_score and w.created_at < v_row.created_at)
      );
    select count(*) into v_total
    from public.waitlist w
    where w.feature = v_row.feature
      and w.status = 'waiting';
  else
    v_position := null;
    v_total := null;
  end if;

  return jsonb_build_object(
    'email', v_row.email,
    'feature', v_row.feature,
    'referral_code', v_row.referral_code,
    'referrals_count', v_row.referrals_count,
    'queue_position', v_position,
    'queue_total', v_total,
    'status', v_row.status,
    'goal', v_row.goal,
    'whatsapp', v_row.whatsapp,
    'priority_score', v_row.priority_score,
    'invited_at', v_row.invited_at,
    'invite_expires_at', v_row.invite_expires_at,
    'created_at', v_row.created_at
  );
end;
$$;

grant execute on function public.get_waitlist_panel(text) to anon, authenticated;
grant execute on function public.generate_waitlist_panel_token() to anon, authenticated;
