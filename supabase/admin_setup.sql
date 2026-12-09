-- PlayForge Hub administration, public catalog merge, and safe image uploads.
-- Run in the Supabase SQL Editor. Bootstrap the first admin using the example below.

create table if not exists public.admin_users (
  email text primary key check (email = lower(trim(email))),
  created_at timestamptz not null default now()
);

create table if not exists public.managed_games (
  id uuid primary key default gen_random_uuid(),
  catalog text not null check (catalog in ('web_arcade', 'pc_vault')),
  slug text not null unique,
  title_en text not null,
  title_ar text not null,
  summary_en text not null default '',
  summary_ar text not null default '',
  play_url text not null default '',
  download_url text not null default '',
  cover_url text not null default '',
  genre text not null default 'Arcade',
  tags text[] not null default '{}',
  screenshots text[] not null default '{}',
  rating numeric(2, 1) not null default 4.5 check (rating >= 0 and rating <= 5),
  featured_hero boolean not null default false,
  hidden boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.managed_games
  add column if not exists allow_iframe boolean not null default false;

alter table public.managed_games
  add column if not exists primary_url text not null default '',
  add column if not exists secondary_url text not null default '',
  add column if not exists minimum_requirements jsonb not null default '{}'::jsonb;

update public.managed_games
set allow_iframe = true
where allow_iframe = false
  and (payload ->> 'allow_iframe' = 'true' or payload ->> 'embeddable' = 'true');

create index if not exists managed_games_catalog_visibility_idx
  on public.managed_games (catalog, hidden, featured_hero);

create table if not exists public.site_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.site_settings (key, value)
values ('pc_vault_enabled', 'true')
on conflict (key) do nothing;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.admin_users
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.managed_games enable row level security;
alter table public.site_settings enable row level security;

grant select on public.admin_users to authenticated;
grant insert, update, delete on public.admin_users to authenticated;
grant select on public.managed_games to anon, authenticated;
grant insert, update, delete on public.managed_games to authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list"
  on public.admin_users for select to authenticated
  using (
    email = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.is_platform_admin()
  );

drop policy if exists "Admins can add admins" on public.admin_users;
create policy "Admins can add admins"
  on public.admin_users for insert to authenticated
  with check (public.is_platform_admin());

drop policy if exists "Admins can update admins" on public.admin_users;
create policy "Admins can update admins"
  on public.admin_users for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists "Admins can remove admins" on public.admin_users;
create policy "Admins can remove admins"
  on public.admin_users for delete to authenticated
  using (public.is_platform_admin());

drop policy if exists "Public can read visible managed games" on public.managed_games;
create policy "Public can read visible managed games"
  on public.managed_games for select to anon, authenticated
  using (not hidden or public.is_platform_admin());

create or replace function public.list_hidden_managed_game_slugs()
returns table(catalog text, slug text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select game.catalog, game.slug
  from public.managed_games as game
  where game.hidden = true;
$$;

revoke all on function public.list_hidden_managed_game_slugs() from public;
grant execute on function public.list_hidden_managed_game_slugs() to anon, authenticated;

drop policy if exists "Admins can insert managed games" on public.managed_games;
create policy "Admins can insert managed games"
  on public.managed_games for insert to authenticated
  with check (public.is_platform_admin());

drop policy if exists "Admins can update managed games" on public.managed_games;
create policy "Admins can update managed games"
  on public.managed_games for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists "Admins can delete managed games" on public.managed_games;
create policy "Admins can delete managed games"
  on public.managed_games for delete to authenticated
  using (public.is_platform_admin());

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
  on public.site_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert site settings" on public.site_settings;
create policy "Admins can insert site settings"
  on public.site_settings for insert to authenticated
  with check (public.is_platform_admin());

drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings"
  on public.site_settings for update to authenticated
  using (public.is_platform_admin())
  with check (public.is_platform_admin());

drop policy if exists "Admins can delete site settings" on public.site_settings;
create policy "Admins can delete site settings"
  on public.site_settings for delete to authenticated
  using (public.is_platform_admin());

create or replace function public.prevent_last_admin_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform pg_advisory_xact_lock(6700123);
  if (select count(*) from public.admin_users) <= 1 then
    raise exception 'At least one platform administrator must remain.';
  end if;
  return old;
end;
$$;

drop trigger if exists prevent_last_admin_delete_trigger on public.admin_users;
create trigger prevent_last_admin_delete_trigger
  before delete on public.admin_users
  for each row execute function public.prevent_last_admin_delete();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('game-assets', 'game-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('profile-avatars', 'profile-avatars', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can read game assets" on storage.objects;
create policy "Public can read game assets"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'game-assets');

drop policy if exists "Admins can upload game assets" on storage.objects;
create policy "Admins can upload game assets"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'game-assets' and public.is_platform_admin());

drop policy if exists "Admins can update game assets" on storage.objects;
create policy "Admins can update game assets"
  on storage.objects for update to authenticated
  using (bucket_id = 'game-assets' and public.is_platform_admin())
  with check (bucket_id = 'game-assets' and public.is_platform_admin());

drop policy if exists "Admins can delete game assets" on storage.objects;
create policy "Admins can delete game assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'game-assets' and public.is_platform_admin());

drop policy if exists "Public can read profile avatars" on storage.objects;
create policy "Public can read profile avatars"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'profile-avatars');

drop policy if exists "Users can upload own profile avatars" on storage.objects;
create policy "Users can upload own profile avatars"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can update own profile avatars" on storage.objects;
create policy "Users can update own profile avatars"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Users can delete own profile avatars" on storage.objects;
create policy "Users can delete own profile avatars"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'profile-avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Bootstrap the first administrator manually after creating their account:
-- insert into public.admin_users (email)
-- values (lower('owner@example.com'))
-- on conflict (email) do nothing;
