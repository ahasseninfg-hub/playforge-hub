-- ============================================================================
-- PlayForge Hub: Setup Supabase Storage Bucket (`game-covers`) + Policies
-- Run once in Supabase SQL Editor. Safe & idempotent.
-- ============================================================================

-- 1. Ensure `cover_image` column exists on `community_games`
alter table public.community_games
  add column if not exists cover_image text not null default '';

-- 2. Create public `game-covers` storage bucket (5MB max file size, image MIME types)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'game-covers',
  'game-covers',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/webp']
)
on conflict (id) do update set
  public = true,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

-- 3. Storage RLS policies for `game-covers`
drop policy if exists "Public read access for game covers" on storage.objects;
create policy "Public read access for game covers"
  on storage.objects for select
  using (bucket_id = 'game-covers');

drop policy if exists "Authenticated users upload own game covers" on storage.objects;
create policy "Authenticated users upload own game covers"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'game-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users update own game covers" on storage.objects;
create policy "Authenticated users update own game covers"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'game-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'game-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users delete own game covers" on storage.objects;
create policy "Authenticated users delete own game covers"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'game-covers'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
