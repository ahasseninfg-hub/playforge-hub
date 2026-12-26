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
              'manage_web_games', 'manage_pc_games', 'manage_mobile_games', 'manage_game_submissions',
              'manage_featured_games', 'manage_ai_content', 'manage_radar_bot', 'manage_complaints',
              'manage_announcements', 'manage_settings'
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

revoke all on function public.has_admin_scope(text) from public, anon, authenticated;
grant execute on function public.has_admin_scope(text) to authenticated;

create table if not exists public.featured_developer_games (
  slot_number smallint primary key check (slot_number between 1 and 5),
  submission_id uuid not null unique references public.game_submissions(id) on delete cascade,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint featured_developer_games_expiry_check check (expires_at is null or expires_at > starts_at)
);

create index if not exists featured_developer_games_active_idx
  on public.featured_developer_games (starts_at, expires_at, slot_number);

alter table public.featured_developer_games enable row level security;
revoke all on public.featured_developer_games from public, anon, authenticated;
grant select, insert, update, delete on public.featured_developer_games to authenticated;
grant select on table public.featured_developer_games to service_role;

create or replace function public.is_approved_featured_game_submission(target_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.game_submissions submission
    where submission.id = target_submission_id
      and submission.status = 'approved'
      and submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$'
  );
$$;

revoke all on function public.is_approved_featured_game_submission(uuid) from public, anon, authenticated;
grant execute on function public.is_approved_featured_game_submission(uuid) to authenticated;

drop policy if exists "Featured game managers can read slots" on public.featured_developer_games;
create policy "Featured game managers can read slots"
  on public.featured_developer_games for select to authenticated
  using (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'));

drop policy if exists "Featured game managers can insert slots" on public.featured_developer_games;
create policy "Featured game managers can insert slots"
  on public.featured_developer_games for insert to authenticated
  with check (
    (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'))
    and updated_by = auth.uid()
    and public.is_approved_featured_game_submission(submission_id)
  );

drop policy if exists "Featured game managers can update slots" on public.featured_developer_games;
create policy "Featured game managers can update slots"
  on public.featured_developer_games for update to authenticated
  using (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'))
  with check (
    (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'))
    and updated_by = auth.uid()
    and public.is_approved_featured_game_submission(submission_id)
  );

drop policy if exists "Featured game managers can delete slots" on public.featured_developer_games;
create policy "Featured game managers can delete slots"
  on public.featured_developer_games for delete to authenticated
  using (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'));

create or replace function public.touch_featured_developer_game_slot()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

revoke all on function public.touch_featured_developer_game_slot() from public, anon, authenticated;
drop trigger if exists touch_featured_developer_game_slot_trigger on public.featured_developer_games;
create trigger touch_featured_developer_game_slot_trigger
  before insert or update on public.featured_developer_games
  for each row execute function public.touch_featured_developer_game_slot();

create or replace function public.get_active_featured_developer_games()
returns table (
  slot_number smallint,
  submission_id uuid,
  title text,
  description text,
  developer_name text,
  genre text,
  platform text,
  cover_image_url text,
  published_game_id text,
  published_route text,
  starts_at timestamptz,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    slot.slot_number,
    submission.id,
    submission.title,
    submission.description,
    submission.developer_name,
    submission.genre,
    submission.platform::text,
    submission.cover_image_url,
    submission.published_game_id::text,
    submission.published_route,
    slot.starts_at,
    slot.expires_at
  from public.featured_developer_games slot
  join public.game_submissions submission on submission.id = slot.submission_id
  where submission.status = 'approved'
    and slot.starts_at <= now()
    and (slot.expires_at is null or slot.expires_at > now())
    and submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$'
  order by slot.slot_number asc;
$$;

create or replace function public.get_featured_developer_games_admin()
returns table (
  slot_number smallint,
  submission_id uuid,
  starts_at timestamptz,
  expires_at timestamptz,
  title text,
  description text,
  developer_name text,
  genre text,
  platform text,
  cover_image_url text,
  published_route text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    slot.slot_number,
    slot.submission_id,
    slot.starts_at,
    slot.expires_at,
    submission.title,
    submission.description,
    submission.developer_name,
    submission.genre,
    submission.platform::text,
    submission.cover_image_url,
    submission.published_route
  from public.featured_developer_games slot
  left join public.game_submissions submission
    on submission.id = slot.submission_id and submission.status = 'approved'
  where public.is_platform_owner() or public.has_admin_scope('manage_featured_games')
  order by slot.slot_number asc;
$$;

create or replace function public.get_approved_featured_developer_game_candidates()
returns table (
  submission_id uuid,
  title text,
  description text,
  developer_name text,
  genre text,
  platform text,
  cover_image_url text,
  published_route text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    submission.id,
    submission.title,
    submission.description,
    submission.developer_name,
    submission.genre,
    submission.platform::text,
    submission.cover_image_url,
    submission.published_route
  from public.game_submissions submission
  where submission.status = 'approved'
    and submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$'
    and (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'))
  order by submission.title;
$$;

revoke all on function public.get_active_featured_developer_games() from public, anon, authenticated;
revoke all on function public.get_featured_developer_games_admin() from public, anon, authenticated;
revoke all on function public.get_approved_featured_developer_game_candidates() from public, anon, authenticated;
grant execute on function public.get_active_featured_developer_games() to anon, authenticated;
grant execute on function public.get_featured_developer_games_admin() to authenticated;
grant execute on function public.get_approved_featured_developer_game_candidates() to authenticated;

notify pgrst, 'reload schema';