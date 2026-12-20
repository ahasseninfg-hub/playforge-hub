-- Restore default game-management access for newly created moderator records.
-- Existing explicit permission choices are left unchanged.
alter table public.admin_users
  alter column permissions set default '{"can_add_games": true, "can_edit_games": true, "can_delete_games": false, "can_manage_settings": false, "can_manage_tickets": false}'::jsonb;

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
revoke all on function public.is_platform_admin() from public;
grant execute on function public.is_platform_owner() to anon, authenticated;
grant execute on function public.has_admin_permission(text) to authenticated;
grant execute on function public.is_platform_admin() to anon, authenticated;

alter table public.admin_users enable row level security;
alter table public.managed_games enable row level security;
grant select on public.admin_users to authenticated;
grant insert, update, delete on public.admin_users to authenticated;
grant select on public.managed_games to anon, authenticated;
grant insert, update, delete on public.managed_games to authenticated;

drop policy if exists "Admins can read admin list" on public.admin_users;
create policy "Admins can read admin list"
  on public.admin_users for select to authenticated
  using (
    email = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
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
  if p_game ->> 'catalog' is distinct from 'web_arcade' then
    raise exception 'Only Web Arcade games can be saved here.';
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
    set catalog = 'web_arcade',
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
        allow_iframe = coalesce((p_game ->> 'allow_iframe')::boolean, false),
        primary_url = coalesce(p_game ->> 'primary_url', ''),
        secondary_url = coalesce(p_game ->> 'secondary_url', ''),
        minimum_requirements = coalesce(p_game -> 'minimum_requirements', '{}'::jsonb),
        updated_at = now()
    where id = (p_game ->> 'id')::uuid
      and catalog = 'web_arcade'
    returning * into saved_game;

    if saved_game.id is null then
      raise exception 'The Web Arcade game to edit was not found.';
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
      'web_arcade',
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
      coalesce((p_game ->> 'allow_iframe')::boolean, false),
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

-- Owner-record/email guards, last-admin deletion guard, and ownership-transfer
-- function/triggers from admin_setup.sql are intentionally not modified here.