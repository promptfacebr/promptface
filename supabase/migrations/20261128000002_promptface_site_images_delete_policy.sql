-- PromptFace — permitir que o admin remova capas do bucket site-images (28/11/2026).
--
-- Sem esta política, o helper deleteSiteCover (src/lib/db.ts) não consegue
-- apagar a capa antiga quando um cenário/categoria é excluído ou tem a capa
-- substituída: o envio já era liberado só para admin (migração 12), mas a
-- remoção não tinha política nenhuma e caía em RLS. Mesmo padrão da
-- migração 12 — só admin, via is_admin(). A leitura pública continua igual.

create policy "site_images_delete_admin"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'site-images'
    and is_admin()
  );
