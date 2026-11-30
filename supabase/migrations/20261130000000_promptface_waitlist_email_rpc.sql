-- PromptFace — RPCs da função de e-mail da fila (migração 20, 30/11/2026).
--
-- Por que RPCs e não leitura direta da tabela:
-- A Edge Function send-waitlist-email lia public.waitlist direto com a
-- chave de servidor e recebia "permission denied for table waitlist"
-- (logs de 30/11 ~07:52) — a linha existia, mas a função não conseguia
-- lê-la. Todo o resto da fila já usa RPCs security definer (join, painel,
-- liberação, preferências), que rodam como dono da tabela e passam pelo
-- RLS. Estas duas seguem o mesmo padrão: a função de e-mail nunca mais
-- toca na tabela direto.
--
-- Segurança:
-- get_waitlist_email_row só devolve a linha quando o hash sha256 do token
-- do painel bate com o guardado — sem o token certo, nada é devolvido
-- (o hash sozinho não revela o token). A linha preferida é a da feature
-- pedida; sem ela, vale qualquer feature do mesmo e-mail com o mesmo
-- token (o token continua sendo a credencial).
-- mark_waitlist_email_sent só marca o carimbo se ele ainda estiver vazio
-- (protege contra corrida) e só na linha da feature devolvida pela
-- leitura. Nenhum dos dois RPCs devolve o hash do token.

create or replace function public.get_waitlist_email_row(
  p_email text,
  p_feature text,
  p_token_hash text
)
returns table (
  email text,
  feature text,
  status text,
  joined_email_sent_at timestamptz,
  invited_email_sent_at timestamptz
)
language sql
security definer
set search_path = public, extensions
as $$
  select w.email, w.feature, w.status, w.joined_email_sent_at, w.invited_email_sent_at
  from public.waitlist w
  where w.email = lower(trim(p_email))
    and w.access_token_hash = p_token_hash
  order by (w.feature = p_feature) desc, w.created_at asc
  limit 1;
$$;

create or replace function public.mark_waitlist_email_sent(
  p_email text,
  p_feature text,
  p_kind text
)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_kind = 'invited' then
    update public.waitlist
      set invited_email_sent_at = now()
      where email = lower(trim(p_email))
        and feature = p_feature
        and invited_email_sent_at is null;
  else
    update public.waitlist
      set joined_email_sent_at = now()
      where email = lower(trim(p_email))
        and feature = p_feature
        and joined_email_sent_at is null;
  end if;
  return found;
end;
$$;

grant execute on function public.get_waitlist_email_row(text, text, text)
  to anon, authenticated, service_role;
grant execute on function public.mark_waitlist_email_sent(text, text, text)
  to anon, authenticated, service_role;
