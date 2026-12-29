-- Preserve legacy promotion requests while requiring all new requests to come
-- from a signed-in owner of an approved, published PlayForge Hub game.
alter table public.featured_promotion_requests
  add column if not exists submission_id uuid,
  add column if not exists last_notified_at timestamptz,
  add column if not exists last_notification_status text,
  add column if not exists last_notification_language text,
  add column if not exists last_notification_decision text,
  add column if not exists last_notification_error text;

alter table public.featured_promotion_requests enable row level security;
revoke all on public.featured_promotion_requests from public, anon, authenticated;

grant select (id, submission_id, game_title, contact_channel, contact_value, status),
  update (last_notified_at, last_notification_status, last_notification_language, last_notification_decision, last_notification_error)
  on table public.featured_promotion_requests to service_role;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_promotion_requests'::regclass
      and conname = 'featured_promotion_requests_submission_id_fkey'
  ) then
    alter table public.featured_promotion_requests
      add constraint featured_promotion_requests_submission_id_fkey
      foreign key (submission_id) references public.game_submissions(id) on delete set null;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_promotion_requests'::regclass
      and conname = 'featured_promotion_requests_notification_status_check'
  ) then
    alter table public.featured_promotion_requests
      add constraint featured_promotion_requests_notification_status_check
      check (last_notification_status is null or last_notification_status in ('sent', 'failed'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_promotion_requests'::regclass
      and conname = 'featured_promotion_requests_notification_language_check'
  ) then
    alter table public.featured_promotion_requests
      add constraint featured_promotion_requests_notification_language_check
      check (last_notification_language is null or last_notification_language in ('ar', 'en'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_promotion_requests'::regclass
      and conname = 'featured_promotion_requests_notification_decision_check'
  ) then
    alter table public.featured_promotion_requests
      add constraint featured_promotion_requests_notification_decision_check
      check (last_notification_decision is null or last_notification_decision in ('accepted', 'declined'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.featured_promotion_requests'::regclass
      and conname = 'featured_promotion_requests_notification_error_check'
  ) then
    alter table public.featured_promotion_requests
      add constraint featured_promotion_requests_notification_error_check
      check (last_notification_error is null or (char_length(last_notification_error) <= 80 and last_notification_error ~ '^[a-z0-9_]+$'));
  end if;
end;
$$;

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
  eligible_submission public.game_submissions;
  canonical_game_url text;
  v_id uuid;
  v_created_at timestamptz;
begin
  if v_user_id is null then
    raise exception using errcode = '42501', message = 'SIGN_IN_REQUIRED';
  end if;
  if p_submission_id is null then
    raise exception using errcode = 'P0001', message = 'APPROVED_GAME_REQUIRED';
  end if;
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

  select submission.* into eligible_submission
  from public.game_submissions submission
  where submission.id = p_submission_id
    and submission.user_id = v_user_id
    and submission.status = 'approved'
    and submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$';
  if not found then
    raise exception using errcode = 'P0001', message = 'SUBMISSION_NOT_OWNED_OR_APPROVED';
  end if;
  canonical_game_url := 'https://www.playforgehub.me' || eligible_submission.published_route;
  if v_game_title <> eligible_submission.title or v_game_url <> canonical_game_url then
    raise exception using errcode = 'P0001', message = 'SUBMISSION_GAME_DETAILS_MISMATCH';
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
    v_user_id, eligible_submission.id, eligible_submission.title, canonical_game_url,
    v_request_type, p_duration_days, v_budget_offer, v_contact_channel,
    v_contact_value, v_notes, v_language, 'new'
  ) returning featured_promotion_requests.id, featured_promotion_requests.created_at
    into v_id, v_created_at;

  return query select v_id, v_created_at;
end;
$$;

revoke all on function public.submit_featured_promotion_request(text, text, text, smallint, text, text, text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.submit_featured_promotion_request(text, text, text, smallint, text, text, text, text, text, uuid) to authenticated;

create or replace function public.count_new_featured_promotion_requests_admin()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (public.is_platform_owner() or public.has_admin_scope('manage_featured_games')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  return (select count(*)::bigint from public.featured_promotion_requests request where request.status = 'new');
end;
$$;

revoke all on function public.count_new_featured_promotion_requests_admin() from public, anon, authenticated;
grant execute on function public.count_new_featured_promotion_requests_admin() to authenticated;

create or replace function public.record_featured_promotion_notification_admin(
  p_request_id uuid,
  p_decision text,
  p_language text,
  p_status text,
  p_error_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_error_code text := nullif(btrim(coalesce(p_error_code, '')), '');
begin
  if not (public.is_platform_owner() or public.has_admin_scope('manage_featured_games')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  if p_decision not in ('accepted', 'declined') or p_language not in ('ar', 'en')
     or p_status not in ('sent', 'failed')
     or (v_error_code is not null and (char_length(v_error_code) > 80 or v_error_code !~ '^[a-z0-9_]+$')) then
    raise exception using errcode = '22023', message = 'INVALID_PROMOTION_NOTIFICATION_STATUS';
  end if;
  update public.featured_promotion_requests request
  set last_notified_at = now(),
      last_notification_status = p_status,
      last_notification_language = p_language,
      last_notification_decision = p_decision,
      last_notification_error = v_error_code
  where request.id = p_request_id and request.status = p_decision;
  if not found then
    raise exception using errcode = 'P0001', message = 'PROMOTION_DECISION_NOT_SAVED';
  end if;
  return true;
end;
$$;

revoke all on function public.record_featured_promotion_notification_admin(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.record_featured_promotion_notification_admin(uuid, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';