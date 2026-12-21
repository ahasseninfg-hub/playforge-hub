create extension if not exists "pgcrypto";

alter table public.admin_users
  add column if not exists scopes jsonb not null default '{}'::jsonb;

create or replace function public.has_admin_scope(required_scope text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_platform_owner()
    or exists (
      select 1
      from public.admin_users as admin
      where admin.email = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
        and admin.role = 'moderator'
        and case
          when jsonb_typeof(admin.scopes) = 'object' and admin.scopes <> '{}'::jsonb then
            case when required_scope in (
              'manage_web_games', 'manage_pc_games', 'manage_mobile_games', 'manage_ai_content',
              'manage_radar_bot', 'manage_complaints', 'manage_announcements', 'manage_settings'
            ) then admin.scopes -> required_scope = 'true'::jsonb else false end
          else
            case required_scope
              when 'manage_web_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_pc_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_mobile_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_ai_content' then false
              when 'manage_radar_bot' then admin.permissions @> '{"can_edit_games":true}'::jsonb
              when 'manage_complaints' then admin.permissions @> '{"can_manage_tickets":true}'::jsonb
              when 'manage_announcements' then admin.permissions @> '{"can_manage_settings":true}'::jsonb
              when 'manage_settings' then admin.permissions @> '{"can_manage_settings":true}'::jsonb
              else false
            end
        end
    );
$$;

revoke all on function public.has_admin_scope(text) from public, anon;
grant execute on function public.has_admin_scope(text) to authenticated;

create or replace function public.can_access_support_tickets()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.is_platform_owner()
    or public.has_admin_scope('manage_complaints')
    or exists (
      select 1 from public.site_settings
      where key = 'support_email'
        and trim(value) <> ''
        and lower(trim(value)) = lower(trim(coalesce(auth.jwt() ->> 'email', '')))
    );
$$;

create table if not exists public.managed_ai_offers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  target_section text not null check (target_section in ('offers', 'student_pack')),
  provider text not null,
  title_ar text not null,
  title_en text not null,
  summary_ar text not null default '',
  summary_en text not null default '',
  category text not null check (category in ('free_tier', 'credits', 'discount', 'trial', 'open_source', 'student')),
  badge_ar text not null default '',
  badge_en text not null default '',
  promo_code text,
  official_url text not null check (official_url ~ '^https://'),
  expires_at timestamptz,
  is_featured boolean not null default false,
  is_hidden boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_ai_offers_section_expiry_idx
  on public.managed_ai_offers (target_section, expires_at, is_featured desc);

create table if not exists public.managed_ai_news (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  source_name text not null,
  title_ar text not null,
  title_en text not null,
  summary_ar text not null default '',
  summary_en text not null default '',
  body_ar text,
  body_en text,
  tag text not null check (tag in ('model_release', 'tools', 'gaming_ai', 'industry', 'tutorial', 'update')),
  official_url text not null check (official_url ~ '^https://'),
  cover_url text check (cover_url is null or cover_url ~ '^https://'),
  published_at timestamptz not null default now(),
  is_pinned boolean not null default false,
  is_hidden boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists managed_ai_news_public_order_idx
  on public.managed_ai_news (is_hidden, is_pinned desc, published_at desc);

create or replace function public.touch_managed_ai_content_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
  elsif auth.uid() is not null then
    new.created_by := auth.uid();
  end if;
  if auth.uid() is not null then new.updated_by := auth.uid(); end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.touch_managed_ai_content_updated_at() from public, anon, authenticated;
drop trigger if exists touch_managed_ai_offers_updated_at on public.managed_ai_offers;
create trigger touch_managed_ai_offers_updated_at
  before insert or update on public.managed_ai_offers
  for each row execute function public.touch_managed_ai_content_updated_at();
drop trigger if exists touch_managed_ai_news_updated_at on public.managed_ai_news;
create trigger touch_managed_ai_news_updated_at
  before insert or update on public.managed_ai_news
  for each row execute function public.touch_managed_ai_content_updated_at();

alter table public.managed_ai_offers enable row level security;
alter table public.managed_ai_news enable row level security;
revoke all on public.managed_ai_offers from public, anon, authenticated;
revoke all on public.managed_ai_news from public, anon, authenticated;
grant select on public.managed_ai_offers to anon, authenticated;
grant select, insert, update, delete on public.managed_ai_offers to authenticated;
grant select on public.managed_ai_news to anon, authenticated;
grant select, insert, update, delete on public.managed_ai_news to authenticated;

drop policy if exists "Public can read active managed AI offers" on public.managed_ai_offers;
create policy "Public can read active managed AI offers"
  on public.managed_ai_offers for select to anon, authenticated
  using (not is_hidden and (expires_at is null or expires_at > now()));
drop policy if exists "AI content moderators can read all managed offers" on public.managed_ai_offers;
create policy "AI content moderators can read all managed offers"
  on public.managed_ai_offers for select to authenticated
  using (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can insert managed offers" on public.managed_ai_offers;
create policy "AI content moderators can insert managed offers"
  on public.managed_ai_offers for insert to authenticated
  with check (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can update managed offers" on public.managed_ai_offers;
create policy "AI content moderators can update managed offers"
  on public.managed_ai_offers for update to authenticated
  using (public.has_admin_scope('manage_ai_content'))
  with check (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can delete managed offers" on public.managed_ai_offers;
create policy "AI content moderators can delete managed offers"
  on public.managed_ai_offers for delete to authenticated
  using (public.has_admin_scope('manage_ai_content'));

drop policy if exists "Public can read visible managed AI news" on public.managed_ai_news;
create policy "Public can read visible managed AI news"
  on public.managed_ai_news for select to anon, authenticated
  using (not is_hidden);
drop policy if exists "AI content moderators can read all managed news" on public.managed_ai_news;
create policy "AI content moderators can read all managed news"
  on public.managed_ai_news for select to authenticated
  using (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can insert managed news" on public.managed_ai_news;
create policy "AI content moderators can insert managed news"
  on public.managed_ai_news for insert to authenticated
  with check (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can update managed news" on public.managed_ai_news;
create policy "AI content moderators can update managed news"
  on public.managed_ai_news for update to authenticated
  using (public.has_admin_scope('manage_ai_content'))
  with check (public.has_admin_scope('manage_ai_content'));
drop policy if exists "AI content moderators can delete managed news" on public.managed_ai_news;
create policy "AI content moderators can delete managed news"
  on public.managed_ai_news for delete to authenticated
  using (public.has_admin_scope('manage_ai_content'));

-- Restrict all three managed game catalogs by their own section scope.
drop policy if exists "Admins can insert managed games" on public.managed_games;
create policy "Admins can insert managed games"
  on public.managed_games for insert to authenticated
  with check (
    (public.has_admin_permission('can_add_games') or public.is_platform_owner())
    and case catalog
      when 'web_arcade' then public.has_admin_scope('manage_web_games')
      when 'pc_official' then public.has_admin_scope('manage_pc_games')
      when 'mobile_official' then public.has_admin_scope('manage_mobile_games')
      else false
    end
  );
drop policy if exists "Admins can update managed games" on public.managed_games;
create policy "Admins can update managed games"
  on public.managed_games for update to authenticated
  using (
    (public.has_admin_permission('can_edit_games') or public.is_platform_owner())
    and case catalog
      when 'web_arcade' then public.has_admin_scope('manage_web_games')
      when 'pc_official' then public.has_admin_scope('manage_pc_games')
      when 'mobile_official' then public.has_admin_scope('manage_mobile_games')
      else false
    end
  )
  with check (
    (public.has_admin_permission('can_edit_games') or public.is_platform_owner())
    and case catalog
      when 'web_arcade' then public.has_admin_scope('manage_web_games')
      when 'pc_official' then public.has_admin_scope('manage_pc_games')
      when 'mobile_official' then public.has_admin_scope('manage_mobile_games')
      else false
    end
  );
drop policy if exists "Admins can delete managed games" on public.managed_games;
create policy "Admins can delete managed games"
  on public.managed_games for delete to authenticated
  using (
    public.has_admin_permission('can_delete_games')
    and case catalog
      when 'web_arcade' then public.has_admin_scope('manage_web_games')
      when 'pc_official' then public.has_admin_scope('manage_pc_games')
      when 'mobile_official' then public.has_admin_scope('manage_mobile_games')
      else false
    end
  );

create or replace function public.enforce_managed_game_admin_scope()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  required_scope text;
  permission_key text;
begin
  required_scope := case new.catalog
    when 'web_arcade' then 'manage_web_games'
    when 'pc_official' then 'manage_pc_games'
    when 'mobile_official' then 'manage_mobile_games'
    else null
  end;
  if required_scope is null or public.is_platform_owner() then return new; end if;
  permission_key := case when tg_op = 'INSERT' then 'can_add_games' else 'can_edit_games' end;
  if not public.has_admin_permission(permission_key) or not public.has_admin_scope(required_scope) then
    raise exception 'Missing permission for this game catalog.';
  end if;
  if tg_op = 'UPDATE' and old.catalog is distinct from new.catalog then
    raise exception 'A game cannot be moved between catalogs by a moderator.';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_managed_game_admin_scope() from public, anon, authenticated;
drop trigger if exists enforce_managed_game_admin_scope_trigger on public.managed_games;
create trigger enforce_managed_game_admin_scope_trigger
  before insert or update on public.managed_games
  for each row execute function public.enforce_managed_game_admin_scope();

drop policy if exists "Admins can insert site settings" on public.site_settings;
drop policy if exists "Admins can insert scoped site settings" on public.site_settings;
create policy "Admins can insert scoped site settings"
  on public.site_settings for insert to authenticated
  with check (
    public.is_platform_owner()
    or (key in ('hero_announcement', 'maintenance_banner') and public.has_admin_scope('manage_announcements'))
    or (key in ('hero_autoplay_ms', 'support_email') and public.has_admin_scope('manage_settings'))
  );
drop policy if exists "Admins can update site settings" on public.site_settings;
drop policy if exists "Admins can update scoped site settings" on public.site_settings;
create policy "Admins can update scoped site settings"
  on public.site_settings for update to authenticated
  using (
    public.is_platform_owner()
    or (key in ('hero_announcement', 'maintenance_banner') and public.has_admin_scope('manage_announcements'))
    or (key in ('hero_autoplay_ms', 'support_email') and public.has_admin_scope('manage_settings'))
  )
  with check (
    public.is_platform_owner()
    or (key in ('hero_announcement', 'maintenance_banner') and public.has_admin_scope('manage_announcements'))
    or (key in ('hero_autoplay_ms', 'support_email') and public.has_admin_scope('manage_settings'))
  );

drop policy if exists "Admins can upload game assets" on storage.objects;
create policy "Admins can upload game assets"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'game-assets'
    and (public.is_platform_owner()
      or (name like 'web_arcade/%' and public.has_admin_scope('manage_web_games'))
      or (name like 'pc_official/%' and public.has_admin_scope('manage_pc_games'))
      or (name like 'mobile_official/%' and public.has_admin_scope('manage_mobile_games'))
      or (name like 'ai_content/%' and (public.has_admin_scope('manage_ai_content') or public.has_admin_scope('manage_radar_bot'))))
  );
drop policy if exists "Admins can update game assets" on storage.objects;
create policy "Admins can update game assets"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'game-assets'
    and (public.is_platform_owner()
      or (name like 'web_arcade/%' and public.has_admin_scope('manage_web_games'))
      or (name like 'pc_official/%' and public.has_admin_scope('manage_pc_games'))
      or (name like 'mobile_official/%' and public.has_admin_scope('manage_mobile_games'))
      or (name like 'ai_content/%' and (public.has_admin_scope('manage_ai_content') or public.has_admin_scope('manage_radar_bot'))))
  )
  with check (
    bucket_id = 'game-assets'
    and (public.is_platform_owner()
      or (name like 'web_arcade/%' and public.has_admin_scope('manage_web_games'))
      or (name like 'pc_official/%' and public.has_admin_scope('manage_pc_games'))
      or (name like 'mobile_official/%' and public.has_admin_scope('manage_mobile_games'))
      or (name like 'ai_content/%' and (public.has_admin_scope('manage_ai_content') or public.has_admin_scope('manage_radar_bot'))))
  );

drop policy if exists "Admins can delete game assets" on storage.objects;
create policy "Admins can delete game assets"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'game-assets'
    and (public.is_platform_owner()
      or (name like 'web_arcade/%' and public.has_admin_permission('can_delete_games') and public.has_admin_scope('manage_web_games'))
      or (name like 'pc_official/%' and public.has_admin_permission('can_delete_games') and public.has_admin_scope('manage_pc_games'))
      or (name like 'mobile_official/%' and public.has_admin_permission('can_delete_games') and public.has_admin_scope('manage_mobile_games'))
      or (name like 'ai_content/%' and public.has_admin_scope('manage_ai_content')))
  );

drop policy if exists "Owner and support inbox can read tickets" on public.support_tickets;
drop policy if exists "Owner and scoped moderators can read tickets" on public.support_tickets;
create policy "Owner and scoped moderators can read tickets"
  on public.support_tickets for select to authenticated
  using (public.can_access_support_tickets());
drop policy if exists "Owner and support inbox can update tickets" on public.support_tickets;
drop policy if exists "Owner and scoped moderators can update tickets" on public.support_tickets;
create policy "Owner and scoped moderators can update tickets"
  on public.support_tickets for update to authenticated
  using (public.can_access_support_tickets())
  with check (public.can_access_support_tickets());

create or replace function public.get_recent_radar_broadcasts(p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  current_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  result jsonb;
begin
  if auth.uid() is null or not public.has_admin_scope('manage_radar_bot') then
    raise exception 'Missing permission: manage_radar_bot.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(recent) order by recent.sent_at desc), '[]'::jsonb)
    into result
  from (
    select id, item_key, category, title, target_url,
           telegram_sent, discord_sent, metadata, sent_at
    from public.radar_broadcast_log
    order by sent_at desc
    limit current_limit
  ) as recent;

  return result;
end;
$$;

revoke all on function public.get_recent_radar_broadcasts(integer) from public, anon, authenticated;
grant execute on function public.get_recent_radar_broadcasts(integer) to authenticated;

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_email text not null,
  actor_name text,
  actor_role text not null check (actor_role in ('owner', 'moderator')),
  section text not null check (section in ('web_games', 'pc_games', 'mobile_games', 'ai_offers', 'ai_news', 'radar_bot', 'complaints', 'announcements', 'team', 'settings')),
  action text not null check (action in ('create', 'update', 'delete', 'hide', 'unhide', 'feature', 'unfeature', 'pin', 'unpin', 'resolve', 'broadcast', 'permissions_update')),
  target_id text,
  target_title text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_activity_logs_created_idx on public.admin_activity_logs (created_at desc);
create index if not exists admin_activity_logs_actor_idx on public.admin_activity_logs (actor_email);
create index if not exists admin_activity_logs_section_idx on public.admin_activity_logs (section);
create index if not exists admin_activity_logs_action_idx on public.admin_activity_logs (action);

alter table public.admin_activity_logs enable row level security;
revoke all on public.admin_activity_logs from public, anon, authenticated;
grant select on public.admin_activity_logs to authenticated;
drop policy if exists "Only owner can read admin activity logs" on public.admin_activity_logs;
create policy "Only owner can read admin activity logs"
  on public.admin_activity_logs for select to authenticated
  using (public.is_platform_owner());

create or replace function public.prevent_admin_activity_log_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'Admin activity logs are append-only.';
end;
$$;

revoke all on function public.prevent_admin_activity_log_mutation() from public, anon, authenticated;
drop trigger if exists prevent_admin_activity_log_mutation_trigger on public.admin_activity_logs;
create trigger prevent_admin_activity_log_mutation_trigger
  before update or delete on public.admin_activity_logs
  for each row execute function public.prevent_admin_activity_log_mutation();

create or replace function public.log_admin_activity(
  p_section text,
  p_action text,
  p_target_id text,
  p_target_title text,
  p_details jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  v_actor_role text;
  required_scope text;
  current_name text := nullif(trim(coalesce(
    auth.jwt() -> 'user_metadata' ->> 'display_name',
    auth.jwt() -> 'user_metadata' ->> 'full_name',
    auth.jwt() -> 'user_metadata' ->> 'name',
    ''
  )), '');
  safe_details jsonb := coalesce(p_details, '{}'::jsonb);
  inserted_id uuid;
begin
  if auth.uid() is null or current_email = '' then
    raise exception 'Authentication is required to record admin activity.';
  end if;
  if public.is_platform_owner() then
    v_actor_role := 'owner';
  elsif exists (
    select 1 from public.admin_users
    where email = current_email and role = 'moderator'
  ) then
    v_actor_role := 'moderator';
  else
    raise exception 'An active admin account is required to record activity.';
  end if;
  if p_section is null or p_section not in ('web_games', 'pc_games', 'mobile_games', 'ai_offers', 'ai_news', 'radar_bot', 'complaints', 'announcements', 'team', 'settings')
     or p_action is null or p_action not in ('create', 'update', 'delete', 'hide', 'unhide', 'feature', 'unfeature', 'pin', 'unpin', 'resolve', 'broadcast', 'permissions_update')
     or nullif(trim(p_target_title), '') is null
     or length(p_target_title) > 200
     or (p_target_id is not null and length(p_target_id) > 200)
     or jsonb_typeof(safe_details) <> 'object'
     or octet_length(safe_details::text) > 4000
     or safe_details::text ~* '(bearer|password|secret|token|api[_-]?key)'
     or exists (
       select 1 from jsonb_object_keys(safe_details) as detail(key)
       where detail.key not in (
         'catalog', 'cover', 'screenshots', 'mode', 'platforms', 'hidden', 'featured',
         'status', 'scopes', 'expires_at', 'promo_code', 'pinned', 'section', 'candidates',
         'broadcasts', 'seeded', 'keys', 'changed_fields', 'weekly_jam_id', 'winner_slugs',
         'awarded_creators'
       )
     ) then
    raise exception 'Invalid admin activity entry.';
  end if;
  required_scope := case p_section
    when 'web_games' then 'manage_web_games'
    when 'pc_games' then 'manage_pc_games'
    when 'mobile_games' then 'manage_mobile_games'
    when 'ai_offers' then 'manage_ai_content'
    when 'ai_news' then 'manage_ai_content'
    when 'radar_bot' then 'manage_radar_bot'
    when 'complaints' then 'manage_complaints'
    when 'announcements' then 'manage_announcements'
    when 'settings' then 'manage_settings'
    else null
  end;
  if v_actor_role = 'moderator' and (required_scope is null or not public.has_admin_scope(required_scope)) then
    raise exception 'Missing permission to record activity for this section.';
  end if;
  insert into public.admin_activity_logs (
    actor_user_id, actor_email, actor_name, actor_role, section, action, target_id, target_title, details
  ) values (
    auth.uid(), current_email, current_name, v_actor_role, p_section, p_action,
    nullif(trim(p_target_id), ''), trim(p_target_title), safe_details
  ) returning id into inserted_id;
  return inserted_id;
end;
$$;

revoke all on function public.log_admin_activity(text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.log_admin_activity(text, text, text, text, jsonb) to authenticated;

create or replace function public.transfer_site_ownership_with_audit(p_new_owner_email text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  actor_id uuid := auth.uid();
  actor_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  actor_name text := nullif(trim(coalesce(
    auth.jwt() -> 'user_metadata' ->> 'display_name',
    auth.jwt() -> 'user_metadata' ->> 'full_name',
    auth.jwt() -> 'user_metadata' ->> 'name',
    ''
  )), '');
  new_owner_email text := lower(trim(coalesce(p_new_owner_email, '')));
begin
  if actor_id is null or not public.is_platform_owner() then
    raise exception 'Only the current owner can transfer ownership.';
  end if;

  -- Keep the existing owner-transfer implementation and its protection triggers intact.
  perform public.transfer_site_ownership(new_owner_email);

  begin
    insert into public.admin_activity_logs (
      actor_user_id, actor_email, actor_name, actor_role, section, action, target_id, target_title, details
    ) values (
      actor_id, actor_email, actor_name, 'owner', 'team', 'update', new_owner_email,
      'Site ownership transfer', '{"changed_fields":["owner_email"]}'::jsonb
    );
  exception when others then
    -- Audit persistence is best effort; a logging failure must not undo the guarded transfer.
    null;
  end;
end;
$$;

revoke all on function public.transfer_site_ownership_with_audit(text) from public, anon, authenticated;
grant execute on function public.transfer_site_ownership_with_audit(text) to authenticated;

-- All admin_users owner-only write policies and owner-protection/ownership routines remain unchanged.