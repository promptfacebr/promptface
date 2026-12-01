-- PromptFace — migração 25: capa de pasta + ordem das pastas (Meu Espaço)
--
-- Pedido da JR (01/12/2026): a pasta tem capa com ícone de pasta por padrão e
-- a pessoa pode mandar uma foto de capa; as pastas podem ser arrastadas para
-- mudar a ordem.
--
-- - cover_filename: caminho da capa no bucket privado generated-images, dentro
--   da pasta da pessoa (<userId>/folder-covers/<folderId>-<rand>.webp).
--   NULL = sem foto de capa (a capa vira o ícone de pasta).
-- - sort_order: ordem manual das pastas. NULL = nunca ordenada (vale a ordem
--   de criação, como antes); pastas novas continuam no fim.
--
-- Nenhuma mudança de RLS: a policy folders_update_own já permite à pessoa
-- atualizar as próprias linhas (é a mesma usada para renomear a pasta).
-- Nenhuma mudança de Storage: a capa usa as policies existentes do bucket
-- generated-images (insert/select/update/delete na própria pasta da pessoa).

alter table public.folders
  add column if not exists cover_filename text,
  add column if not exists sort_order integer;
