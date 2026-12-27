alter table public.featured_developer_games
  add column if not exists badge_type text not null default 'editorial';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_developer_games'::regclass
      and conname = 'featured_developer_games_badge_type_check'
  ) then
    alter table public.featured_developer_games
      add constraint featured_developer_games_badge_type_check
      check (badge_type in ('editorial', 'sponsored', 'featured'));
  end if;
end;
$$;

drop function if exists public.get_active_featured_developer_games();
create function public.get_active_featured_developer_games()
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
  expires_at timestamptz,
  badge_type text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    slot.slot_number,
    game.id,
    game.title,
    game.description,
    game.developer_name,
    game.genre,
    game.platform,
    case
      when coalesce(game.cover_image_url, '') = '' then game.cover_image_url
      else game.cover_image_url
        || case when position('?' in game.cover_image_url) > 0 then '&' else '?' end
        || 'pfh=' || floor(extract(epoch from game.updated_at) * 1000000)::bigint::text
    end,
    game.published_game_id,
    game.published_route,
    slot.starts_at,
    slot.expires_at,
    slot.badge_type
  from public.featured_developer_games as slot
  join public.developer_published_game_cards as game on game.id = slot.submission_id
  where slot.starts_at <= now()
    and (slot.expires_at is null or slot.expires_at > now())
  order by slot.slot_number asc;
$$;

drop function if exists public.get_featured_developer_games_admin();
create function public.get_featured_developer_games_admin()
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
  published_route text,
  badge_type text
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
    game.title,
    game.description,
    game.developer_name,
    game.genre,
    game.platform,
    case
      when coalesce(game.cover_image_url, '') = '' then game.cover_image_url
      else game.cover_image_url
        || case when position('?' in game.cover_image_url) > 0 then '&' else '?' end
        || 'pfh=' || floor(extract(epoch from game.updated_at) * 1000000)::bigint::text
    end,
    game.published_route,
    slot.badge_type
  from public.featured_developer_games as slot
  left join public.developer_published_game_cards as game on game.id = slot.submission_id
  where public.is_platform_owner() or public.has_admin_scope('manage_featured_games')
  order by slot.slot_number asc;
$$;

revoke all on function public.get_active_featured_developer_games() from public;
revoke all on function public.get_featured_developer_games_admin() from public, anon;
grant execute on function public.get_active_featured_developer_games() to anon, authenticated;
grant execute on function public.get_featured_developer_games_admin() to authenticated;
grant select on table public.featured_developer_games to service_role;

create table if not exists public.featured_promotion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  submission_id uuid references public.game_submissions(id) on delete set null,
  game_title text not null check (char_length(btrim(game_title)) between 2 and 120 and game_title = btrim(game_title)),
  game_url text not null check (char_length(btrim(game_url)) <= 500 and game_url = btrim(game_url) and game_url ~* '^https?://[^[:space:]]+$'),
  request_type text not null check (request_type in ('sponsored', 'cross_promo', 'community_feature')),
  duration_days smallint not null check (duration_days in (7, 14, 30)),
  budget_offer text check (budget_offer is null or (char_length(btrim(budget_offer)) <= 120 and budget_offer = btrim(budget_offer))),
  contact_channel text not null check (contact_channel in ('email', 'discord', 'telegram')),
  contact_value text not null check (char_length(btrim(contact_value)) between 3 and 160 and contact_value = btrim(contact_value)),
  notes text check (notes is null or (char_length(btrim(notes)) <= 500 and notes = btrim(notes))),
  language text not null default 'en' check (language in ('ar', 'en')),
  status text not null default 'new' check (status in ('new', 'reviewing', 'accepted', 'declined')),
  admin_notes text check (admin_notes is null or (char_length(btrim(admin_notes)) <= 1000 and admin_notes = btrim(admin_notes))),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint featured_promotion_email_check check (
    contact_channel <> 'email' or contact_value ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  )
);

create index if not exists featured_promotion_requests_status_created_idx
  on public.featured_promotion_requests (status, created_at desc);

alter table public.featured_promotion_requests enable row level security;
revoke all on public.featured_promotion_requests from public, anon, authenticated;

create or replace function public.submit_featured_promotion_request(
  p_game_title text,
  p_game_url text,
  p_request_type text,
  p_duration_days smallint,
  p_budget_offer text,
  p_contact_channel text,
  p_contact_value text,
  p_notes text,
  p_language text,
  p_submission_id uuid
)
returns table (id uuid, created_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_game_title text := btrim(coalesce(p_game_title, ''));
  v_game_url text := btrim(coalesce(p_game_url, ''));
  v_request_type text := coalesce(p_request_type, '');
  v_budget_offer text := nullif(btrim(coalesce(p_budget_offer, '')), '');
  v_contact_channel text := coalesce(p_contact_channel, '');
  v_contact_value text := btrim(coalesce(p_contact_value, ''));
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_language text := coalesce(p_language, '');
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_created_at timestamptz;
begin
  if char_length(v_game_title) not between 2 and 120 then
    raise exception using errcode = 'P0001', message = 'INVALID_GAME_TITLE';
  end if;
  if char_length(v_game_url) > 500 or v_game_url !~* '^https?://[^[:space:]]+$' then
    raise exception using errcode = 'P0001', message = 'INVALID_GAME_URL';
  end if;
  if v_request_type not in ('sponsored', 'cross_promo', 'community_feature') then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST_TYPE';
  end if;
  if p_duration_days is null or p_duration_days not in (7, 14, 30) then
    raise exception using errcode = 'P0001', message = 'INVALID_DURATION';
  end if;
  if char_length(coalesce(v_budget_offer, '')) > 120 then
    raise exception using errcode = 'P0001', message = 'BUDGET_OFFER_TOO_LONG';
  end if;
  if v_contact_channel not in ('email', 'discord', 'telegram') then
    raise exception using errcode = 'P0001', message = 'INVALID_CONTACT_CHANNEL';
  end if;
  if char_length(v_contact_value) not between 3 and 160 then
    raise exception using errcode = 'P0001', message = 'INVALID_CONTACT_VALUE';
  end if;
  if v_contact_channel = 'email' and v_contact_value !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception using errcode = 'P0001', message = 'INVALID_CONTACT_EMAIL';
  end if;
  if char_length(coalesce(v_notes, '')) > 500 then
    raise exception using errcode = 'P0001', message = 'NOTES_TOO_LONG';
  end if;
  if v_language not in ('ar', 'en') then
    raise exception using errcode = 'P0001', message = 'INVALID_LANGUAGE';
  end if;
  if p_submission_id is not null and (
    v_user_id is null or not exists (
      select 1 from public.game_submissions submission
      where submission.id = p_submission_id
        and submission.user_id = v_user_id
        and submission.status = 'approved'
    )
  ) then
    raise exception using errcode = 'P0001', message = 'SUBMISSION_NOT_OWNED_OR_APPROVED';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(lower(v_game_url) || '|' || lower(v_contact_value), 0));
  if exists (
    select 1 from public.featured_promotion_requests request
    where lower(request.game_url) = lower(v_game_url)
      and lower(request.contact_value) = lower(v_contact_value)
      and request.created_at > now() - interval '10 minutes'
  ) then
    raise exception using errcode = 'P0001', message = 'DUPLICATE_REQUEST';
  end if;

  insert into public.featured_promotion_requests (
    user_id, submission_id, game_title, game_url, request_type, duration_days,
    budget_offer, contact_channel, contact_value, notes, language, status
  ) values (
    v_user_id, p_submission_id, v_game_title, v_game_url, v_request_type, p_duration_days,
    v_budget_offer, v_contact_channel, v_contact_value, v_notes, v_language, 'new'
  ) returning featured_promotion_requests.id, featured_promotion_requests.created_at
    into v_id, v_created_at;

  return query select v_id, v_created_at;
end;
$$;

revoke all on function public.submit_featured_promotion_request(text, text, text, smallint, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_featured_promotion_request(text, text, text, smallint, text, text, text, text, text, uuid) to anon, authenticated;

create or replace function public.get_featured_promotion_requests_admin(target_status text default null)
returns setof public.featured_promotion_requests
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (public.is_platform_owner() or public.has_admin_scope('manage_featured_games')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  if target_status is not null and target_status not in ('new', 'reviewing', 'accepted', 'declined') then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST_STATUS';
  end if;
  return query
    select request.* from public.featured_promotion_requests request
    where target_status is null or request.status = target_status
    order by request.created_at desc;
end;
$$;

create or replace function public.update_featured_promotion_request_admin(
  target_id uuid,
  target_status text,
  target_admin_notes text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_admin_notes text := nullif(btrim(coalesce(target_admin_notes, '')), '');
begin
  if not (public.is_platform_owner() or public.has_admin_scope('manage_featured_games')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  if target_status is null or target_status not in ('new', 'reviewing', 'accepted', 'declined') then
    raise exception using errcode = 'P0001', message = 'INVALID_REQUEST_STATUS';
  end if;
  if char_length(coalesce(v_admin_notes, '')) > 1000 then
    raise exception using errcode = 'P0001', message = 'ADMIN_NOTES_TOO_LONG';
  end if;
  update public.featured_promotion_requests request
  set status = target_status,
      admin_notes = v_admin_notes,
      updated_at = now()
  where request.id = target_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'PROMOTION_REQUEST_NOT_FOUND';
  end if;
  return true;
end;
$$;

revoke all on function public.get_featured_promotion_requests_admin(text) from public, anon;
revoke all on function public.update_featured_promotion_request_admin(uuid, text, text) from public, anon;
grant execute on function public.get_featured_promotion_requests_admin(text) to authenticated;
grant execute on function public.update_featured_promotion_request_admin(uuid, text, text) to authenticated;

notify pgrst, 'reload schema';