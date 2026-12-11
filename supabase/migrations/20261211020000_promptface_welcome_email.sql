-- PromptFace — E-mail de boas-vindas (11/12/2026).
--
-- users.welcome_email_sent_at marca quando o e-mail de boas-vindas foi
-- enviado. Conta nova nasce com NULL; no primeiro login o front chama a
-- Edge Function send-welcome-email, que marca esta coluna de forma
-- atômica (update ... where welcome_email_sent_at is null) antes de
-- enviar pelo Resend — recarregar a página nunca manda de novo.
--
-- Contas que já existiam são marcadas como "já enviadas" aqui para
-- ninguém antigo receber boas-vindas atrasado.
--
-- Idempotente: pode rodar de novo no SQL Editor sem quebrar.

alter table public.users
  add column if not exists welcome_email_sent_at timestamptz;

update public.users
set welcome_email_sent_at = now()
where welcome_email_sent_at is null
  and created_at < timestamptz '2026-12-11 16:00:00+00';
