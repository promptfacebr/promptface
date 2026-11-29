-- PromptFace — Leitura pública das chaves da fila (29/11/2026).
--
-- BUG ENCONTRADO NA VERIFICAÇÃO AO VIVO (29/11): o card mostrava
-- "Criar conta grátis (+10 créditos)" para um e-mail ainda aguardando na
-- fila, quando deveria mostrar "Você será avisado quando sua vaga abrir."
-- Causa: a policy settings_select_public só libera leitura pública das
-- chaves ('maintenance', 'fal_quota'). As chaves novas 'waitlist_leadpage'
-- e 'signup_waitlist_only' (migrações 15 e 16) não eram legíveis por anon/
-- authenticated, então o site caía nos padrões (leadpage ligada por acaso
-- certo, trava desligada por acaso errado). A trava REAL no banco (trigger)
-- sempre funcionou; só os avisos na tela estavam errados.
-- Esta migração amplia a lista de chaves públicas. Sem ela, o botão
-- liga/desliga da Leadpage no admin também não teria efeito no site.

drop policy if exists "settings_select_public" on public.settings;
create policy "settings_select_public" on public.settings
  for select to anon, authenticated
  using (key in ('maintenance', 'fal_quota', 'waitlist_leadpage', 'signup_waitlist_only'));
