-- PromptFace — Grupo de WhatsApp da fila (01/12/2026).
--
-- A JR criou o grupo fechado "PromptFace | Acesso VIP" no WhatsApp e quer
-- oferecer o link para quem entra na fila, como alternativa ao aviso no
-- privado: o link aparece no painel pessoal, no card da fila e no e-mail 1
-- ("Você entrou na fila").
--
-- O link fica em settings (chave 'whatsapp_group') para ela trocar no admin
-- sem mexer em código. O site lê via fetchPublicSettings (leitura pública,
-- como as outras chaves da fila) e o e-mail 1 lê via RPC
-- get_whatsapp_group_link (mesmo padrão SECURITY DEFINER da migração 20:
-- a Edge Function nunca lê tabela direto).
--
-- O link de convite pode ser repassado por qualquer membro — o grupo não é
-- 100% fechado. Isso é aceito: o grupo também ajuda a espalhar a fila.

insert into public.settings (key, value)
values ('whatsapp_group', '{"url": "https://chat.whatsapp.com/HbpRSdmD1of7K1XEiNSlRQ"}'::jsonb)
on conflict (key) do update set value = excluded.value;

drop policy if exists "settings_select_public" on public.settings;
create policy "settings_select_public" on public.settings
  for select to anon, authenticated
  using (key in ('maintenance', 'fal_quota', 'waitlist_leadpage', 'signup_waitlist_only', 'whatsapp_group'));

create or replace function public.get_whatsapp_group_link()
returns text
language sql
security definer
set search_path = public
as $$
  select (value ->> 'url') from public.settings where key = 'whatsapp_group';
$$;

grant execute on function public.get_whatsapp_group_link() to anon, authenticated, service_role;
