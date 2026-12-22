create extension if not exists "pgcrypto";

create table if not exists public.game_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  developer_name text not null check (char_length(trim(developer_name)) between 1 and 80),
  contact_email text not null check (char_length(trim(contact_email)) between 3 and 254),
  platform text not null check (platform in ('pc', 'mobile', 'web')),
  title text not null check (char_length(trim(title)) between 1 and 120),
  description text not null check (char_length(trim(description)) between 1 and 4000),
  genre text not null check (char_length(trim(genre)) between 1 and 60),
  tags text[] not null default '{}',
  game_url text not null check (game_url ~ '^https://' and game_url !~* '(javascript:|data:|iframe|embed)'),
  cover_image_url text not null check (cover_image_url ~ '^https://' and cover_image_url !~* '(javascript:|data:|iframe|embed)'),
  platform_meta jsonb not null default '{}'::jsonb check (jsonb_typeof(platform_meta) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  published_game_id text,
  published_route text,
  email_notification_status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (cardinality(tags) <= 12),
  check (octet_length(platform_meta::text) <= 12000)
);

create index if not exists game_submissions_status_platform_created_idx
  on public.game_submissions (status, platform, created_at desc);
create index if not exists game_submissions_user_status_created_idx
  on public.game_submissions (user_id, status, created_at desc);

create or replace function public.guard_game_submission()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  active_pending_count integer;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or new.user_id <> auth.uid() or new.status <> 'pending'
       or new.reviewed_by is not null or new.reviewed_at is not null
       or new.published_game_id is not null or new.published_route is not null then
      raise exception 'New game submissions must be created by their signed-in owner as pending.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    select count(*) into active_pending_count
    from public.game_submissions
    where user_id = new.user_id and status = 'pending';
    if active_pending_count >= 5 and not public.is_platform_owner() then
      raise exception 'At most five pending game submissions are allowed.';
    end if;
    new.contact_email := lower(trim(new.contact_email));
    new.developer_name := trim(new.developer_name);
    new.title := trim(new.title);
    new.description := trim(new.description);
    new.genre := trim(new.genre);
    new.review_note := null;
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.published_game_id := null;
    new.published_route := null;
    new.email_notification_status := 'pending';
    new.created_at := now();
    new.updated_at := now();
  else
    if auth.uid() is not null and coalesce(auth.role(), '') <> 'service_role' then
      if new.user_id is distinct from old.user_id
         or new.contact_email is distinct from old.contact_email
         or new.created_at is distinct from old.created_at then
        raise exception 'Submission owner, contact email, and creation time cannot be changed.';
      end if;
      if old.status <> 'pending' then
        raise exception 'Reviewed submissions are immutable.';
      end if;
      if new.status = 'pending' then
        if new.review_note is not null or new.reviewed_by is not null or new.reviewed_at is not null
           or new.published_game_id is not null or new.published_route is not null
           or new.email_notification_status is distinct from old.email_notification_status then
          raise exception 'Pending submission edits cannot alter review or notification state.';
        end if;
      elsif new.reviewed_by is distinct from auth.uid() or new.reviewed_at is null then
        raise exception 'A review decision must be recorded by the authenticated moderator.';
      end if;
    end if;
    new.updated_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.guard_game_submission() from public, anon, authenticated;
drop trigger if exists guard_game_submission_trigger on public.game_submissions;
create trigger guard_game_submission_trigger
  before insert or update on public.game_submissions
  for each row execute function public.guard_game_submission();

alter table public.game_submissions enable row level security;
revoke all on public.game_submissions from public, anon, authenticated;
grant select, insert, update on public.game_submissions to authenticated;
grant select, update on public.game_submissions to service_role;

drop policy if exists "Developers can read their submissions" on public.game_submissions;
create policy "Developers can read their submissions"
  on public.game_submissions for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Authorized game moderators can read submissions" on public.game_submissions;
create policy "Authorized game moderators can read submissions"
  on public.game_submissions for select to authenticated
  using (
    public.is_platform_owner()
    or (platform = 'pc' and public.has_admin_scope('manage_pc_games'))
    or (platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
    or (platform = 'web' and public.has_admin_scope('manage_web_games'))
  );

drop policy if exists "Signed-in developers can submit games" on public.game_submissions;
create policy "Signed-in developers can submit games"
  on public.game_submissions for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

drop policy if exists "Authorized game moderators can review submissions" on public.game_submissions;
create policy "Authorized game moderators can review submissions"
  on public.game_submissions for update to authenticated
  using (
    public.is_platform_owner()
    or (platform = 'pc' and public.has_admin_scope('manage_pc_games'))
    or (platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
    or (platform = 'web' and public.has_admin_scope('manage_web_games'))
  )
  with check (
    public.is_platform_owner()
    or (platform = 'pc' and public.has_admin_scope('manage_pc_games'))
    or (platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
    or (platform = 'web' and public.has_admin_scope('manage_web_games'))
  );

create or replace view public.developer_published_games as
select
  game.id,
  game.user_id,
  game.developer_name,
  coalesce(nullif(profile.username, ''), '') as profile_username,
  coalesce(nullif(profile.display_name, ''), game.developer_name) as profile_display_name,
  game.platform,
  game.title,
  game.description,
  game.genre,
  game.tags,
  game.game_url,
  game.cover_image_url,
  jsonb_strip_nulls(jsonb_build_object(
    'title_ar', game.platform_meta -> 'title_ar',
    'summary_ar', game.platform_meta -> 'summary_ar',
    'summary_en', game.platform_meta -> 'summary_en',
    'store', game.platform_meta -> 'store',
    'priceLabel', game.platform_meta -> 'priceLabel',
    'mobileOs', game.platform_meta -> 'mobileOs',
    'mode', game.platform_meta -> 'mode',
    'platforms', game.platform_meta -> 'platforms',
    'officialLinks', jsonb_strip_nulls(jsonb_build_object(
      'googlePlay', game.platform_meta -> 'officialLinks' -> 'googlePlay',
      'appStore', game.platform_meta -> 'officialLinks' -> 'appStore',
      'webPlay', game.platform_meta -> 'officialLinks' -> 'webPlay',
      'officialSite', game.platform_meta -> 'officialLinks' -> 'officialSite'
    )),
    'developer', game.platform_meta -> 'developer',
    'orientation', game.platform_meta -> 'orientation',
    'pricing', game.platform_meta -> 'pricing',
    'offlinePlayable', game.platform_meta -> 'offlinePlayable',
    'multiplayer', game.platform_meta -> 'multiplayer',
    'sizeLabel', game.platform_meta -> 'sizeLabel',
    'rating', game.platform_meta -> 'rating',
    'mobileFriendly', game.platform_meta -> 'mobileFriendly',
    'controls', game.platform_meta -> 'controls'
  )) as platform_meta,
  game.published_game_id,
  game.published_route,
  game.created_at,
  game.updated_at
from public.game_submissions as game
left join public.profiles as profile on profile.id = game.user_id
where game.status = 'approved';

revoke all on public.developer_published_games from public, anon, authenticated;
grant select on public.developer_published_games to anon, authenticated;

drop policy if exists "Developers can upload their own submission covers" on storage.objects;
create policy "Developers can upload their own submission covers"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'game-assets'
    and (storage.foldername(name))[1] = 'developer_submissions'
    and (storage.foldername(name))[2] = auth.uid()::text
    and coalesce(metadata ->> 'mimetype', '') in ('image/webp', 'image/jpeg', 'image/png')
    and coalesce((metadata ->> 'size')::bigint, 0) <= 2097152
  );

notify pgrst, 'reload schema';