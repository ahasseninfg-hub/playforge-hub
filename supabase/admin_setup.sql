-- PlayForge Hub administration, public catalog merge, and safe image uploads.
-- Run in the Supabase SQL Editor. Initialize owner_email and the owner row using the
-- bootstrap example at the bottom of this file before enabling owner-only administration.

create table if not exists public.admin_users (
  email text primary key check (email = lower(trim(email))),
  created_at timestamptz not null default now(),
  role text not null default 'moderator' check (role in ('owner', 'moderator')),
  permissions jsonb not null default '{"can_add_games": true, "can_edit_games": true, "can_delete_games": false, "can_manage_settings": false, "can_manage_tickets": false}'::jsonb
);

alter table public.admin_users
  add column if not exists role text not null default 'moderator',
  add column if not exists permissions jsonb not null default '{"can_add_games": true, "can_edit_games": true, "can_delete_games": false, "can_manage_settings": false, "can_manage_tickets": false}'::jsonb;

alter table public.admin_users
  alter column permissions set default '{"can_add_games": true, "can_edit_games": true, "can_delete_games": false, "can_manage_settings": false, "can_manage_tickets": false}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'admin_users_role_check'
      and conrelid = 'public.admin_users'::regclass
  ) then
    alter table public.admin_users
      add constraint admin_users_role_check check (role in ('owner', 'moderator'));
  end if;
end;
$$;

create table if not exists public.managed_games (
  id uuid primary key default gen_random_uuid(),
  catalog text not null check (catalog in ('web_arcade', 'pc_official')),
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

do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'managed_games_catalog_check'
      and conrelid = 'public.managed_games'::regclass
      and pg_get_constraintdef(oid) not like '%pc_official%'
  ) then
    alter table public.managed_games drop constraint managed_games_catalog_check;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'managed_games_catalog_check'
      and conrelid = 'public.managed_games'::regclass
  ) then
    alter table public.managed_games
      add constraint managed_games_catalog_check
      check (catalog in ('web_arcade', 'pc_official')) not valid;
  end if;
end;
$$;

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
values
  ('pc_vault_enabled', 'true'),
  ('owner_email', ''),
  ('support_email', '')
on conflict (key) do nothing;

create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  name text check (name is null or length(name) <= 120),
  email text not null check (length(email) <= 320),
  ticket_type text not null check (ticket_type in ('complaint', 'game_issue', 'maintenance')),
  details text not null check (length(trim(details)) between 1 and 5000),
  status text not null default 'new' check (status in ('new', 'processed')),
  created_at timestamptz not null default now()
);

create index if not exists support_tickets_status_created_idx
  on public.support_tickets (status, created_at desc);

update public.admin_users as admin
set role = 'owner'
where admin.email = (
  select lower(trim(value))
  from public.site_settings
  where key = 'owner_email'
    and value <> ''
)
and admin.role <> 'owner';

create or replace function public.is_platform_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.site_settings
    where key = 'owner_email'
      and trim(value) <> ''
      and lower(trim(value)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
  )
    or exists (
      select 1
      from public.admin_users
      where email = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        and role = 'owner'
    );
$$;

create or replace function public.has_admin_permission(permission_key text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_platform_owner()
    or exists (
      select 1
      from public.admin_users
      where email = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        and role = 'moderator'
        and permissions @> jsonb_build_object(permission_key, true)
    );
$$;

create or replace function public.can_access_support_tickets()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_platform_owner()
    or exists (
      select 1
      from public.site_settings
      where key = 'support_email'
        and trim(value) <> ''
        and lower(trim(value)) = lower(coalesce(auth.jwt() ->> 'email', ''))
    );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_platform_owner()
    or public.has_admin_permission('can_add_games')
    or public.has_admin_permission('can_edit_games')
    or public.has_admin_permission('can_delete_games');
$$;

revoke all on function public.is_platform_owner() from public;
revoke all on function public.has_admin_permission(text) from public;
revoke all on function public.can_access_support_tickets() from public;
revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_owner() to anon, authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;
grant execute on function public.can_access_support_tickets() to authenticated;
grant execute on function public.is_platform_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.managed_games enable row level security;
alter table public.site_settings enable row level security;
alter table public.support_tickets enable row level security;

grant select on public.admin_users to authenticated;
grant insert, update, delete on public.admin_users to authenticated;
grant select on public.managed_games to anon, authenticated;
grant insert, update, delete on public.managed_games to authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
grant insert on public.support_tickets to anon, authenticated;
grant select on public.support_tickets to authenticated;
grant update (status) on public.support_tickets to authenticated;

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list"
  on public.admin_users for select to authenticated
  using (
    email = lower(coalesce(auth.jwt() ->> 'email', ''))
    or public.is_platform_owner()
  );

drop policy if exists "Admins can add admins" on public.admin_users;
create policy "Admins can add admins"
  on public.admin_users for insert to authenticated
  with check (public.is_platform_owner() and role = 'moderator');

drop policy if exists "Admins can update admins" on public.admin_users;
create policy "Admins can update admins"
  on public.admin_users for update to authenticated
  using (public.is_platform_owner())
  with check (public.is_platform_owner());

drop policy if exists "Admins can remove admins" on public.admin_users;
create policy "Admins can remove admins"
  on public.admin_users for delete to authenticated
  using (public.is_platform_owner());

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
  with check (public.has_admin_permission('can_add_games'));

drop policy if exists "Admins can update managed games" on public.managed_games;
create policy "Admins can update managed games"
  on public.managed_games for update to authenticated
  using (public.has_admin_permission('can_edit_games'))
  with check (public.has_admin_permission('can_edit_games'));

drop policy if exists "Admins can delete managed games" on public.managed_games;
create policy "Admins can delete managed games"
  on public.managed_games for delete to authenticated
  using (public.has_admin_permission('can_delete_games'));

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
  on public.site_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admins can insert site settings" on public.site_settings;
create policy "Admins can insert site settings"
  on public.site_settings for insert to authenticated
  with check (public.has_admin_permission('can_manage_settings'));

drop policy if exists "Admins can update site settings" on public.site_settings;
create policy "Admins can update site settings"
  on public.site_settings for update to authenticated
  using (public.has_admin_permission('can_manage_settings'))
  with check (public.has_admin_permission('can_manage_settings'));

drop policy if exists "Admins can delete site settings" on public.site_settings;
create policy "Admins can delete site settings"
  on public.site_settings for delete to authenticated
  using (public.is_platform_owner());

drop policy if exists "Public can submit support tickets" on public.support_tickets;
create policy "Public can submit support tickets"
  on public.support_tickets for insert to anon, authenticated
  with check (
    status = 'new'
    and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    and length(trim(details)) between 1 and 5000
  );

drop policy if exists "Owner and support inbox can read tickets" on public.support_tickets;
create policy "Owner and support inbox can read tickets"
  on public.support_tickets for select to authenticated
  using (public.can_access_support_tickets());

drop policy if exists "Owner and support inbox can update tickets" on public.support_tickets;
create policy "Owner and support inbox can update tickets"
  on public.support_tickets for update to authenticated
  using (public.can_access_support_tickets())
  with check (public.can_access_support_tickets());

create or replace function public.save_managed_game(p_game jsonb, p_mode text)
returns public.managed_games
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_game public.managed_games;
  permission_key text;
begin
  if p_mode is null or p_mode not in ('add', 'edit') then
    raise exception 'Invalid game save mode.';
  end if;
  if p_game ->> 'catalog' is distinct from 'web_arcade'
     and p_game ->> 'catalog' is distinct from 'pc_official' then
    raise exception 'Only Web Arcade and Official PC games can be saved here.';
  end if;

  permission_key := case when p_mode = 'add' then 'can_add_games' else 'can_edit_games' end;
  if not public.has_admin_permission(permission_key) then
    raise exception 'Missing permission: %.', permission_key;
  end if;
  if nullif(trim(p_game ->> 'slug'), '') is null
     or nullif(trim(p_game ->> 'title_en'), '') is null
     or nullif(trim(p_game ->> 'title_ar'), '') is null then
    raise exception 'A slug and both English and Arabic titles are required.';
  end if;

  if p_mode = 'edit' and nullif(p_game ->> 'id', '') is not null then
    update public.managed_games
    set catalog = p_game ->> 'catalog',
        slug = p_game ->> 'slug',
        title_en = p_game ->> 'title_en',
        title_ar = p_game ->> 'title_ar',
        summary_en = coalesce(p_game ->> 'summary_en', ''),
        summary_ar = coalesce(p_game ->> 'summary_ar', ''),
        play_url = coalesce(p_game ->> 'play_url', ''),
        download_url = coalesce(p_game ->> 'download_url', ''),
        cover_url = coalesce(p_game ->> 'cover_url', ''),
        genre = coalesce(p_game ->> 'genre', 'Arcade'),
        tags = coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'tags', '[]'::jsonb))), array[]::text[]),
        screenshots = coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'screenshots', '[]'::jsonb))), array[]::text[]),
        rating = coalesce((p_game ->> 'rating')::numeric, 4.5),
        featured_hero = coalesce((p_game ->> 'featured_hero')::boolean, false),
        hidden = coalesce((p_game ->> 'hidden')::boolean, false),
        payload = coalesce(p_game -> 'payload', '{}'::jsonb),
        allow_iframe = false,
        primary_url = coalesce(p_game ->> 'primary_url', ''),
        secondary_url = coalesce(p_game ->> 'secondary_url', ''),
        minimum_requirements = coalesce(p_game -> 'minimum_requirements', '{}'::jsonb),
        updated_at = now()
    where id = (p_game ->> 'id')::uuid
      and catalog = p_game ->> 'catalog'
    returning * into saved_game;

    if saved_game.id is null then
      raise exception 'The game to edit was not found in the selected catalog.';
    end if;
  else
    if exists (
      select 1 from public.managed_games where slug = p_game ->> 'slug'
    ) then
      raise exception 'A game with this slug already exists.';
    end if;

    insert into public.managed_games (
      catalog, slug, title_en, title_ar, summary_en, summary_ar,
      play_url, download_url, cover_url, genre, tags, screenshots, rating,
      featured_hero, hidden, payload, allow_iframe, primary_url, secondary_url,
      minimum_requirements
    ) values (
      p_game ->> 'catalog',
      p_game ->> 'slug',
      p_game ->> 'title_en',
      p_game ->> 'title_ar',
      coalesce(p_game ->> 'summary_en', ''),
      coalesce(p_game ->> 'summary_ar', ''),
      coalesce(p_game ->> 'play_url', ''),
      coalesce(p_game ->> 'download_url', ''),
      coalesce(p_game ->> 'cover_url', ''),
      coalesce(p_game ->> 'genre', 'Arcade'),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'tags', '[]'::jsonb))), array[]::text[]),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'screenshots', '[]'::jsonb))), array[]::text[]),
      coalesce((p_game ->> 'rating')::numeric, 4.5),
      coalesce((p_game ->> 'featured_hero')::boolean, false),
      coalesce((p_game ->> 'hidden')::boolean, false),
      coalesce(p_game -> 'payload', '{}'::jsonb),
      false,
      coalesce(p_game ->> 'primary_url', ''),
      coalesce(p_game ->> 'secondary_url', ''),
      coalesce(p_game -> 'minimum_requirements', '{}'::jsonb)
    )
    returning * into saved_game;
  end if;

  return saved_game;
end;
$$;

revoke all on function public.save_managed_game(jsonb, text) from public;
grant execute on function public.save_managed_game(jsonb, text) to authenticated;

create or replace function public.transfer_site_ownership(p_new_owner_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  old_owner_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  new_owner_email text := lower(trim(coalesce(p_new_owner_email, '')));
begin
  if not public.is_platform_owner() then
    raise exception 'Only the current owner can transfer ownership.';
  end if;
  if new_owner_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid buyer email address.';
  end if;
  if new_owner_email = old_owner_email then
    raise exception 'That email is already the owner.';
  end if;

  perform set_config('app.allow_owner_transfer', 'true', true);
  insert into public.site_settings (key, value)
  values ('owner_email', new_owner_email)
  on conflict (key) do update set value = excluded.value, updated_at = now();

  update public.admin_users
  set role = 'moderator',
      permissions = '{"can_add_games": false, "can_edit_games": false, "can_delete_games": false, "can_manage_settings": false, "can_manage_tickets": false}'::jsonb
  where email = old_owner_email;

  insert into public.admin_users (email, role, permissions)
  values (new_owner_email, 'owner', '{}'::jsonb)
  on conflict (email) do update set role = 'owner', permissions = '{}'::jsonb;
end;
$$;

revoke all on function public.transfer_site_ownership(text) from public;
grant execute on function public.transfer_site_ownership(text) to authenticated;

create or replace function public.protect_owner_admin_record()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  protected_email text;
begin
  if tg_op = 'INSERT' then
    if new.role = 'owner'
       and current_setting('app.allow_owner_transfer', true) is distinct from 'true'
       and current_user not in ('postgres', 'service_role') then
      raise exception 'An owner can only be appointed through the ownership transfer action.';
    end if;
    return new;
  end if;

  select lower(trim(value)) into protected_email
  from public.site_settings
  where key = 'owner_email';

  if tg_op = 'DELETE' then
    if old.role = 'owner' or old.email = coalesce(protected_email, '') then
      raise exception 'The primary owner cannot be removed.';
    end if;
    return old;
  end if;

  if (old.role = 'owner' or old.email = coalesce(protected_email, ''))
     and current_setting('app.allow_owner_transfer', true) is distinct from 'true'
     and current_user not in ('postgres', 'service_role')
     and (new.email <> old.email or new.role <> old.role or new.permissions <> old.permissions) then
    raise exception 'The primary owner cannot be demoted or have permissions changed.';
  end if;
  if new.role = 'owner' and old.role <> 'owner'
     and current_setting('app.allow_owner_transfer', true) is distinct from 'true'
     and current_user not in ('postgres', 'service_role') then
    raise exception 'An owner can only be appointed through the ownership transfer action.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_owner_admin_record_trigger on public.admin_users;
create trigger protect_owner_admin_record_trigger
  before insert or update or delete on public.admin_users
  for each row execute function public.protect_owner_admin_record();

create or replace function public.protect_owner_email_setting()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    if old.key = 'owner_email'
       and current_setting('app.allow_owner_transfer', true) is distinct from 'true' then
      if current_user in ('postgres', 'service_role') then
        return old;
      end if;
      raise exception 'Ownership can only be changed using the transfer action.';
    end if;
    return old;
  end if;
  if tg_op = 'UPDATE' then
    if old.key = 'owner_email' and new.value <> old.value
       and current_setting('app.allow_owner_transfer', true) is distinct from 'true'
       and current_user not in ('postgres', 'service_role')
    then
      raise exception 'Ownership can only be changed using the transfer action.';
    end if;
    return new;
  end if;
  if new.key = 'owner_email'
     and current_setting('app.allow_owner_transfer', true) is distinct from 'true'
     and current_user not in ('postgres', 'service_role') then
    raise exception 'Ownership can only be changed using the transfer action.';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_owner_email_setting_trigger on public.site_settings;
create trigger protect_owner_email_setting_trigger
  before insert or update or delete on public.site_settings
  for each row execute function public.protect_owner_email_setting();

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
  with check (
    bucket_id = 'game-assets'
    and (
      public.has_admin_permission('can_add_games')
      or public.has_admin_permission('can_edit_games')
    )
  );

drop policy if exists "Admins can update game assets" on storage.objects;
create policy "Admins can update game assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'game-assets'
    and (
      public.has_admin_permission('can_add_games')
      or public.has_admin_permission('can_edit_games')
    )
  )
  with check (
    bucket_id = 'game-assets'
    and (
      public.has_admin_permission('can_add_games')
      or public.has_admin_permission('can_edit_games')
    )
  );

drop policy if exists "Admins can delete game assets" on storage.objects;
create policy "Admins can delete game assets"
  on storage.objects for delete to authenticated
  using (bucket_id = 'game-assets' and public.has_admin_permission('can_delete_games'));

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

-- One-time owner bootstrap (replace owner@example.com with VITE_ADMIN_EMAIL):
-- update public.site_settings
-- set value = lower(trim('owner@example.com')), updated_at = now()
-- where key = 'owner_email';
-- insert into public.admin_users (email, role, permissions)
-- values (
--   lower(trim('owner@example.com')),
--   'owner',
--   '{"can_add_games": true, "can_edit_games": true, "can_delete_games": true, "can_manage_settings": true, "can_manage_tickets": true}'::jsonb
-- )
-- on conflict (email) do update
-- set role = 'owner', permissions = excluded.permissions;
