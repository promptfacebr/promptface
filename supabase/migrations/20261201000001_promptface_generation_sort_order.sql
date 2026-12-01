-- PromptFace — ordem manual da galeria (01/12/2026, pedido da JR):
-- o usuário arrasta as fotos na biblioteca do /criar para escolher a
-- ordem de cada uma, e a ordem fica salva na conta dele.
-- sort_order NULL = nunca ordenada manualmente (fotos novas continuam
-- aparecendo primeiro, como hoje, por created_at desc).
-- Nenhuma mudança de RLS: a policy generations_update_own já permite
-- ao navegador atualizar as próprias linhas (favorito/pasta/tags).
alter table public.generations
  add column if not exists sort_order integer;
