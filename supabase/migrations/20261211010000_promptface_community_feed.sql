-- PromptFace — migração 32: feed social da Galeria da Comunidade (11/12/2026).
--
-- O front do feed (/galeria, commit 58f9a44) nasceu com estado local
-- (localStorage + posts de vitrine). Esta migração cria o back-end real:
-- bucket de fotos, posts, curtidas, comentários, salvos e as RPCs que o
-- src/lib/db.ts consome.
--
-- Bucket community-posts é PÚBLICO de leitura: a URL pública do Supabase
-- Storage responde com Access-Control-Allow-Origin: *, então o
-- imageUrlToFile() do navegador consegue fetch(imageUrl) no botão
-- "Gerar prompt" sem bloqueio de CORS. Upload só autenticado, na pasta
-- {auth.uid()}/..., só JPEG/PNG/WebP até 6 MB (limites no próprio bucket).
--
-- Autor público: só o PRIMEIRO nome + selo do plano vigente. E-mail e
-- qualquer outro dado de public.users nunca saem daqui.
--
-- Como rodar: Supabase Dashboard → SQL Editor → colar e Run. Idempotente.

-- ---------------------------------------------------------------------------
-- 1. Bucket de fotos dos posts
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'community-posts',
  'community-posts',
  true,
  6291456,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 6291456,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "community_posts_bucket_select_public" on storage.objects;
create policy "community_posts_bucket_select_public"
  on storage.objects
  for select
  to public
  using (bucket_id = 'community-posts');

drop policy if exists "community_posts_bucket_insert_own_folder" on storage.objects;
create policy "community_posts_bucket_insert_own_folder"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'community-posts'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "community_posts_bucket_delete_own_folder" on storage.objects;
create policy "community_posts_bucket_delete_own_folder"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'community-posts'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
    )
  );

-- ---------------------------------------------------------------------------
-- 2. Tabelas do feed
-- ---------------------------------------------------------------------------
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  caption text not null default '' check (char_length(caption) <= 1000),
  category_id text not null,
  category_name text not null,
  ai_tool text check (ai_tool in ('Gemini', 'ChatGPT', 'Midjourney', 'Flux', 'Outra IA')),
  image_path text not null,
  shares_count integer not null default 0 check (shares_count >= 0),
  created_at timestamptz not null default now()
);
create index if not exists community_posts_created_at_idx
  on public.community_posts (created_at desc);
create index if not exists community_posts_author_id_idx
  on public.community_posts (author_id);

create table if not exists public.community_post_likes (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.community_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts (id) on delete cascade,
  author_id uuid not null references public.users (id) on delete cascade,
  text text not null check (char_length(trim(text)) between 1 and 350),
  created_at timestamptz not null default now()
);
create index if not exists community_comments_post_id_idx
  on public.community_comments (post_id, created_at);

create table if not exists public.community_comment_likes (
  comment_id uuid not null references public.community_comments (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table if not exists public.community_post_saves (
  post_id uuid not null references public.community_posts (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- ---------------------------------------------------------------------------
-- 3. RLS + grants (o grant geral antigo não cobre tabelas novas)
-- ---------------------------------------------------------------------------
alter table public.community_posts enable row level security;
alter table public.community_post_likes enable row level security;
alter table public.community_comments enable row level security;
alter table public.community_comment_likes enable row level security;
alter table public.community_post_saves enable row level security;

drop policy if exists "community_posts_select_public" on public.community_posts;
create policy "community_posts_select_public"
  on public.community_posts for select to public using (true);

drop policy if exists "community_posts_insert_own" on public.community_posts;
create policy "community_posts_insert_own"
  on public.community_posts for insert to authenticated
  with check (author_id = public.my_profile_id());

drop policy if exists "community_posts_delete_own_or_admin" on public.community_posts;
create policy "community_posts_delete_own_or_admin"
  on public.community_posts for delete to authenticated
  using (author_id = public.my_profile_id() or public.is_admin());

drop policy if exists "community_post_likes_select_public" on public.community_post_likes;
create policy "community_post_likes_select_public"
  on public.community_post_likes for select to public using (true);

drop policy if exists "community_post_likes_insert_own" on public.community_post_likes;
create policy "community_post_likes_insert_own"
  on public.community_post_likes for insert to authenticated
  with check (user_id = public.my_profile_id());

drop policy if exists "community_post_likes_delete_own" on public.community_post_likes;
create policy "community_post_likes_delete_own"
  on public.community_post_likes for delete to authenticated
  using (user_id = public.my_profile_id());

drop policy if exists "community_comments_select_public" on public.community_comments;
create policy "community_comments_select_public"
  on public.community_comments for select to public using (true);

drop policy if exists "community_comments_insert_own" on public.community_comments;
create policy "community_comments_insert_own"
  on public.community_comments for insert to authenticated
  with check (author_id = public.my_profile_id());

drop policy if exists "community_comments_delete_own_or_admin" on public.community_comments;
create policy "community_comments_delete_own_or_admin"
  on public.community_comments for delete to authenticated
  using (author_id = public.my_profile_id() or public.is_admin());

drop policy if exists "community_comment_likes_select_public" on public.community_comment_likes;
create policy "community_comment_likes_select_public"
  on public.community_comment_likes for select to public using (true);

drop policy if exists "community_comment_likes_insert_own" on public.community_comment_likes;
create policy "community_comment_likes_insert_own"
  on public.community_comment_likes for insert to authenticated
  with check (user_id = public.my_profile_id());

drop policy if exists "community_comment_likes_delete_own" on public.community_comment_likes;
create policy "community_comment_likes_delete_own"
  on public.community_comment_likes for delete to authenticated
  using (user_id = public.my_profile_id());

-- Salvos são privados: só o dono lê/cria/remove os próprios.
drop policy if exists "community_post_saves_select_own" on public.community_post_saves;
create policy "community_post_saves_select_own"
  on public.community_post_saves for select to authenticated
  using (user_id = public.my_profile_id());

drop policy if exists "community_post_saves_insert_own" on public.community_post_saves;
create policy "community_post_saves_insert_own"
  on public.community_post_saves for insert to authenticated
  with check (user_id = public.my_profile_id());

drop policy if exists "community_post_saves_delete_own" on public.community_post_saves;
create policy "community_post_saves_delete_own"
  on public.community_post_saves for delete to authenticated
  using (user_id = public.my_profile_id());

grant select on public.community_posts to anon, authenticated;
grant insert, delete on public.community_posts to authenticated;
grant select on public.community_post_likes to anon, authenticated;
grant insert, delete on public.community_post_likes to authenticated;
grant select on public.community_comments to anon, authenticated;
grant insert, delete on public.community_comments to authenticated;
grant select on public.community_comment_likes to anon, authenticated;
grant insert, delete on public.community_comment_likes to authenticated;
grant select, insert, delete on public.community_post_saves to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Selo do plano vigente (helper interno das RPCs)
-- ---------------------------------------------------------------------------
create or replace function public.community_plan_badge(
  p_plan_id text,
  p_subscription_status text,
  p_plan_expires_at timestamptz
)
returns text
language sql
immutable
as $$
  select case
    when p_plan_id not in ('essencial', 'pro', 'premium') then null
    when p_subscription_status = 'active' then
      case p_plan_id
        when 'essencial' then 'Essencial'
        when 'pro' then 'PRO'
        when 'premium' then 'PREMIUM'
      end
    when p_plan_expires_at is not null and p_plan_expires_at > now() then
      case p_plan_id
        when 'essencial' then 'Essencial'
        when 'pro' then 'PRO'
        when 'premium' then 'PREMIUM'
      end
    else null
  end;
$$;

revoke all on function public.community_plan_badge(text, text, timestamptz)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. RPC: feed completo (posts + comentários + contagens + meu estado)
--    Retorna jsonb (array) no formato que o db.ts mapeia p/ CommunityPost.
--    image_path vai cru; o front monta a URL pública do bucket.
-- ---------------------------------------------------------------------------
create or replace function public.get_community_feed_posts(
  p_limit integer default 30,
  p_offset integer default 0
)
returns jsonb
language sql
security definer
stable
set search_path = public
as $$
  with me as (
    select public.my_profile_id() as profile_id
  ),
  page as (
    select p.*
    from public.community_posts p
    order by p.created_at desc
    limit greatest(1, least(coalesce(p_limit, 30), 100))
    offset greatest(0, coalesce(p_offset, 0))
  )
  select coalesce(jsonb_agg(post_obj order by created_at desc), '[]'::jsonb)
  from (
    select
      p.created_at,
      jsonb_build_object(
        'id', p.id,
        'author_id', p.author_id,
        'author_first_name', coalesce(nullif(split_part(trim(u.name), ' ', 1), ''), 'Membro'),
        'author_plan_badge', public.community_plan_badge(
          u.plan_id, u.subscription_status, u.plan_expires_at
        ),
        'title', p.title,
        'caption', p.caption,
        'category_id', p.category_id,
        'category_name', p.category_name,
        'ai_tool', p.ai_tool,
        'image_path', p.image_path,
        'shares_count', p.shares_count,
        'likes_count', (
          select count(*)::integer from public.community_post_likes l
          where l.post_id = p.id
        ),
        'liked_by_me', exists (
          select 1 from public.community_post_likes l, me
          where l.post_id = p.id and l.user_id = me.profile_id
        ),
        'saved_by_me', exists (
          select 1 from public.community_post_saves s, me
          where s.post_id = p.id and s.user_id = me.profile_id
        ),
        'created_at', p.created_at,
        'comments', coalesce((
          select jsonb_agg(comment_obj order by c_created_at asc)
          from (
            select
              c.created_at as c_created_at,
              jsonb_build_object(
                'id', c.id,
                'post_id', c.post_id,
                'author_id', c.author_id,
                'author_first_name', coalesce(
                  nullif(split_part(trim(cu.name), ' ', 1), ''), 'Membro'
                ),
                'author_plan_badge', public.community_plan_badge(
                  cu.plan_id, cu.subscription_status, cu.plan_expires_at
                ),
                'text', c.text,
                'created_at', c.created_at,
                'likes_count', (
                  select count(*)::integer from public.community_comment_likes cl
                  where cl.comment_id = c.id
                ),
                'liked_by_me', exists (
                  select 1 from public.community_comment_likes cl, me
                  where cl.comment_id = c.id and cl.user_id = me.profile_id
                )
              ) as comment_obj
            from public.community_comments c
            join public.users cu on cu.id = c.author_id
            where c.post_id = p.id
          ) comments_sub
        ), '[]'::jsonb)
      ) as post_obj
    from page p
    join public.users u on u.id = p.author_id
  ) posts_sub;
$$;

revoke all on function public.get_community_feed_posts(integer, integer) from public;
grant execute on function public.get_community_feed_posts(integer, integer)
  to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. RPCs de interação (exigem login; retornam o novo estado)
-- ---------------------------------------------------------------------------
create or replace function public.toggle_community_post_like(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
  v_deleted integer;
begin
  if v_me is null then
    raise exception 'Você precisa estar logado para curtir.';
  end if;
  delete from public.community_post_likes
  where post_id = p_post_id and user_id = v_me;
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then
    return false;
  end if;
  insert into public.community_post_likes (post_id, user_id)
  values (p_post_id, v_me)
  on conflict (post_id, user_id) do nothing;
  return true;
end;
$$;

create or replace function public.toggle_community_post_save(p_post_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
  v_deleted integer;
begin
  if v_me is null then
    raise exception 'Você precisa estar logado para salvar.';
  end if;
  delete from public.community_post_saves
  where post_id = p_post_id and user_id = v_me;
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then
    return false;
  end if;
  insert into public.community_post_saves (post_id, user_id)
  values (p_post_id, v_me)
  on conflict (post_id, user_id) do nothing;
  return true;
end;
$$;

create or replace function public.toggle_community_comment_like(p_comment_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := public.my_profile_id();
  v_deleted integer;
begin
  if v_me is null then
    raise exception 'Você precisa estar logado para curtir comentários.';
  end if;
  delete from public.community_comment_likes
  where comment_id = p_comment_id and user_id = v_me;
  get diagnostics v_deleted = row_count;
  if v_deleted > 0 then
    return false;
  end if;
  insert into public.community_comment_likes (comment_id, user_id)
  values (p_comment_id, v_me)
  on conflict (comment_id, user_id) do nothing;
  return true;
end;
$$;

create or replace function public.increment_community_post_share(p_post_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total integer;
begin
  update public.community_posts
  set shares_count = shares_count + 1
  where id = p_post_id
  returning shares_count into v_total;
  return coalesce(v_total, 0);
end;
$$;

revoke all on function public.toggle_community_post_like(uuid) from public, anon;
revoke all on function public.toggle_community_post_save(uuid) from public, anon;
revoke all on function public.toggle_community_comment_like(uuid) from public, anon;
revoke all on function public.increment_community_post_share(uuid) from public;
grant execute on function public.toggle_community_post_like(uuid) to authenticated;
grant execute on function public.toggle_community_post_save(uuid) to authenticated;
grant execute on function public.toggle_community_comment_like(uuid) to authenticated;
grant execute on function public.increment_community_post_share(uuid)
  to anon, authenticated;
