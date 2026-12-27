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
              'manage_featured_games', 'send_developer_emails', 'manage_ai_content', 'manage_radar_bot',
              'manage_complaints', 'manage_announcements', 'manage_settings'
            ) then admin.scopes -> required_scope = 'true'::jsonb else false end
          else
            case required_scope
              when 'manage_web_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_pc_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_mobile_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_game_submissions' then false
              when 'manage_featured_games' then false
              when 'send_developer_emails' then false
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

create table if not exists public.developer_email_logs (
  id uuid primary key default gen_random_uuid(),
  sender_user_id uuid references auth.users(id) on delete set null,
  source_type text not null check (source_type in ('submission', 'promotion_request', 'manual')),
  submission_id uuid references public.game_submissions(id) on delete set null,
  promotion_request_id uuid references public.featured_promotion_requests(id) on delete set null,
  recipient_email text not null check (
    recipient_email = lower(btrim(recipient_email))
    and char_length(recipient_email) between 3 and 160
    and recipient_email ~* '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$'
  ),
  recipient_name text check (recipient_name is null or (recipient_name = btrim(recipient_name) and char_length(recipient_name) <= 120)),
  game_title text check (game_title is null or (game_title = btrim(game_title) and char_length(game_title) <= 120)),
  template_key text not null check (template_key in ('spotlight_invite', 'promotion_followup', 'developer_update', 'custom')),
  language text not null default 'ar' check (language in ('ar', 'en')),
  subject text not null check (char_length(btrim(subject)) between 2 and 160 and subject !~ E'[\r\n]'),
  body_text text not null check (char_length(btrim(body_text)) between 5 and 4000),
  status text not null check (status in ('sent', 'failed')),
  provider_message_id text check (provider_message_id is null or (char_length(provider_message_id) <= 200 and provider_message_id ~ '^[A-Za-z0-9._-]+$')),
  error_summary text check (error_summary is null or (char_length(error_summary) <= 500 and error_summary ~ '^[A-Za-z0-9_. -]+$')),
  created_at timestamptz not null default now()
);

create index if not exists developer_email_logs_created_idx
  on public.developer_email_logs (created_at desc);
create index if not exists developer_email_logs_sender_created_idx
  on public.developer_email_logs (sender_user_id, created_at desc);
create index if not exists developer_email_logs_recipient_created_idx
  on public.developer_email_logs (lower(recipient_email), created_at desc);

alter table public.developer_email_logs enable row level security;
revoke all on public.developer_email_logs from public, anon, authenticated;
revoke update, delete, truncate on public.developer_email_logs from service_role;
grant select, insert on public.developer_email_logs to service_role;

create table if not exists public.developer_email_polish_rate_limits (
  sender_user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  request_count integer not null check (request_count between 1 and 20),
  updated_at timestamptz not null default now()
);

alter table public.developer_email_polish_rate_limits enable row level security;
revoke all on public.developer_email_polish_rate_limits from public, anon, authenticated;
grant select, insert, update on public.developer_email_polish_rate_limits to service_role;

create or replace function public.consume_developer_email_polish_rate_limit(p_sender_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_limit public.developer_email_polish_rate_limits%rowtype;
begin
  if p_sender_user_id is null then
    return false;
  end if;
  insert into public.developer_email_polish_rate_limits (sender_user_id, window_started_at, request_count, updated_at)
  values (p_sender_user_id, now(), 1, now())
  on conflict (sender_user_id) do nothing;
  select * into v_limit
  from public.developer_email_polish_rate_limits
  where sender_user_id = p_sender_user_id
  for update;
  if v_limit.window_started_at <= now() - interval '1 hour' then
    update public.developer_email_polish_rate_limits
    set window_started_at = now(), request_count = 1, updated_at = now()
    where sender_user_id = p_sender_user_id;
    return true;
  end if;
  if v_limit.request_count >= 20 then
    return false;
  end if;
  update public.developer_email_polish_rate_limits
  set request_count = request_count + 1, updated_at = now()
  where sender_user_id = p_sender_user_id;
  return true;
end;
$$;

revoke all on function public.consume_developer_email_polish_rate_limit(uuid) from public, anon, authenticated;
grant execute on function public.consume_developer_email_polish_rate_limit(uuid) to service_role;

create or replace function public.get_email_composer_recipients_admin()
returns table (
  source_type text,
  source_id uuid,
  recipient_email text,
  recipient_name text,
  game_title text,
  source_url text,
  source_status text,
  language text,
  source_created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (public.is_platform_owner() or public.has_admin_scope('send_developer_emails')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  return query
    select sources.source_type, sources.source_id, sources.recipient_email, sources.recipient_name,
      sources.game_title, sources.source_url, sources.source_status, sources.language, sources.source_created_at
    from (
    select
      'submission'::text as source_type,
      submission.id as source_id,
      lower(btrim(submission.contact_email)) as recipient_email,
      left(btrim(submission.developer_name), 120) as recipient_name,
      left(btrim(submission.title), 120) as game_title,
      coalesce(submission.published_route, submission.game_url) as source_url,
      submission.status::text as source_status,
      case
        when coalesce(submission.platform_meta ->> 'title_ar', '') <> '' or submission.title ~ '[؀-ۿ]' then 'ar'
        else 'en'
      end as language,
      submission.created_at as source_created_at
    from public.game_submissions as submission
    where char_length(btrim(submission.contact_email)) between 3 and 160
      and submission.contact_email ~* '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$'
    union all
    select
      'promotion_request'::text,
      request.id,
      lower(btrim(request.contact_value)),
      coalesce(nullif(btrim(profile.display_name), ''), nullif(btrim(profile.username), '')),
      left(btrim(request.game_title), 120),
      request.game_url,
      request.status,
      request.language,
      request.created_at
    from public.featured_promotion_requests as request
    left join public.profiles as profile on profile.id = request.user_id
    where request.contact_channel = 'email'
      and char_length(btrim(request.contact_value)) between 3 and 160
      and request.contact_value ~* '^[^[:space:]@,;]+@[^[:space:]@,;]+\.[^[:space:]@,;]+$'
    ) as sources
    order by sources.source_created_at desc;
end;
$$;

create or replace function public.get_developer_email_logs_admin(p_limit integer default 50, p_status text default null)
returns table (
  id uuid,
  sender_user_id uuid,
  sender_email text,
  recipient_email text,
  recipient_name text,
  game_title text,
  template_key text,
  language text,
  subject text,
  body_text text,
  status text,
  provider_message_id text,
  error_summary text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (public.is_platform_owner() or public.has_admin_scope('send_developer_emails')) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;
  if p_status is not null and p_status not in ('sent', 'failed') then
    raise exception using errcode = '22023', message = 'INVALID_EMAIL_LOG_STATUS';
  end if;
  return query
    select
      log.id,
      log.sender_user_id,
      sender.email::text,
      log.recipient_email,
      log.recipient_name,
      log.game_title,
      log.template_key,
      log.language,
      log.subject,
      log.body_text,
      log.status,
      log.provider_message_id,
      log.error_summary,
      log.created_at
    from public.developer_email_logs as log
    left join auth.users as sender on sender.id = log.sender_user_id
    where p_status is null or log.status = p_status
    order by log.created_at desc
    limit greatest(1, least(coalesce(p_limit, 50), 200));
end;
$$;

revoke all on function public.get_email_composer_recipients_admin() from public, anon;
revoke all on function public.get_developer_email_logs_admin(integer, text) from public, anon;
grant execute on function public.get_email_composer_recipients_admin() to authenticated;
grant execute on function public.get_developer_email_logs_admin(integer, text) to authenticated;

notify pgrst, 'reload schema';