alter table public.support_tickets
  add column if not exists resolution_action text,
  add column if not exists resolution_game_title text,
  add column if not exists resolution_game_url text,
  add column if not exists resolution_target_username text,
  add column if not exists resolution_note text,
  add column if not exists resolution_language text,
  add column if not exists resolution_email_status text,
  add column if not exists resolved_by uuid references auth.users(id) on delete set null,
  add column if not exists resolved_at timestamptz;

alter table public.support_tickets
  drop constraint if exists support_tickets_status_check;
alter table public.support_tickets
  add constraint support_tickets_status_check
  check (status in ('new', 'processed', 'resolved', 'rejected'));

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_resolution_action_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_resolution_action_check
      check (resolution_action is null or resolution_action in ('claim', 'remove', 'reject'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_resolution_language_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_resolution_language_check
      check (resolution_language is null or resolution_language in ('ar', 'en'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_resolution_email_status_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_resolution_email_status_check
      check (resolution_email_status is null or resolution_email_status in ('pending', 'sending', 'sent', 'failed', 'skipped_not_configured'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_resolution_note_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_resolution_note_check
      check (resolution_note is null or char_length(resolution_note) <= 500);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.support_tickets'::regclass
      and conname = 'support_tickets_resolution_game_url_check'
  ) then
    alter table public.support_tickets
      add constraint support_tickets_resolution_game_url_check
      check (resolution_game_url is null or resolution_game_url ~* '^https://(www\.)?playforgehub\.me(/|$)');
  end if;
end;
$$;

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
      if new.user_id is distinct from old.user_id then
        if old.status = 'approved'
           and public.can_access_support_tickets()
           and (to_jsonb(new) - 'user_id' - 'updated_at') = (to_jsonb(old) - 'user_id' - 'updated_at') then
          new.updated_at := now();
          return new;
        end if;
        raise exception 'Submission ownership can only be transferred by the support inbox.';
      end if;
      if new.contact_email is distinct from old.contact_email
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

create or replace function public.approve_developer_rights_claim(
  p_ticket_id uuid,
  p_target_username text,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ticket public.support_tickets;
  submission public.game_submissions;
  target_user_id uuid;
  submission_id_text text;
  target_username text := lower(regexp_replace(btrim(coalesce(p_target_username, '')), '^@', ''));
  admin_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  game_page_url text;
  resolution_record text;
  v_resolution_language text;
begin
  if not public.can_access_support_tickets() then
    raise exception 'Only authorized support inbox administrators can resolve these requests.';
  end if;
  if length(admin_note) > 500 then raise exception 'Admin notes must be 500 characters or fewer.'; end if;
  if target_username !~ '^[a-z0-9_]{3,24}$' then
    raise exception 'Enter a valid PlayForge Hub username.';
  end if;

  select * into ticket from public.support_tickets where id = p_ticket_id for update;
  if not found or ticket.status not in ('new', 'processed') then
    raise exception 'This request is not open or has already been resolved.';
  end if;
  if ticket.ticket_type <> 'complaint'
     or ticket.details !~ '^\[(Developer Rights - Claim|حقوق المطورين - نقل ملكية)\]' then
    raise exception 'This ticket is not a Developer Rights ownership claim.';
  end if;
  submission_id_text := coalesce(
    (regexp_match(ticket.details, '(?im)^Submission ID:[[:space:]]*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))[1],
    (regexp_match(ticket.details, '(?im)^معرّف الإرسال:[[:space:]]*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))[1]
  );
  if submission_id_text is null then raise exception 'The ticket has no valid linked game submission ID.'; end if;

  select profile.id into target_user_id
  from public.profiles profile
  where lower(profile.username) = target_username;
  if target_user_id is null then raise exception 'The PlayForge Hub username was not found.'; end if;

  select * into submission
  from public.game_submissions game
  where game.id = submission_id_text::uuid and game.status = 'approved'
  for update;
  if not found then raise exception 'The approved game submission was not found.'; end if;
  if submission.user_id = target_user_id then raise exception 'This game is already owned by that PlayForge Hub account.'; end if;

  if submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$' then
    game_page_url := 'https://www.playforgehub.me' || submission.published_route;
  else
    game_page_url := coalesce(
      (regexp_match(ticket.details, '(?im)^PlayForge Hub Page URL:[[:space:]]*(https://[^[:space:]]+)'))[1],
      (regexp_match(ticket.details, '(?im)^رابط صفحة PlayForge Hub:[[:space:]]*(https://[^[:space:]]+)'))[1]
    );
    if game_page_url !~* '^https://(www\.)?playforgehub\.me(/|$)' then game_page_url := null; end if;
  end if;
  if game_page_url is null then raise exception 'A safe public game page URL could not be determined.'; end if;

  update public.game_submissions set user_id = target_user_id where id = submission.id;
  v_resolution_language := case when ticket.details like '[حقوق المطورين - %' then 'ar' else 'en' end;
  resolution_record := case when v_resolution_language = 'ar'
    then 'سجل المعالجة: تمت الموافقة ونقل الملكية إلى @' || target_username
    else 'Resolution: ownership approved and transferred to @' || target_username end;
  if admin_note is not null then
    resolution_record := resolution_record || case when v_resolution_language = 'ar' then ' — ملاحظة: ' else ' — Note: ' end || admin_note;
  end if;

  update public.support_tickets
  set status = 'resolved',
      resolution_action = 'claim',
      resolution_game_title = submission.title,
      resolution_game_url = game_page_url,
      resolution_target_username = target_username,
      resolution_note = admin_note,
      resolution_language = v_resolution_language,
      resolution_email_status = 'pending',
      resolved_by = auth.uid(),
      resolved_at = now(),
      details = left(details, greatest(1, 5000 - char_length(resolution_record) - 2)) || E'\n\n' || resolution_record
  where id = ticket.id;
end;
$$;

create or replace function public.approve_developer_rights_removal(
  p_ticket_id uuid,
  p_admin_note text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ticket public.support_tickets;
  submission public.game_submissions;
  submission_id_text text;
  admin_note text := nullif(btrim(coalesce(p_admin_note, '')), '');
  game_page_url text;
  resolution_record text;
  v_resolution_language text;
begin
  if not public.can_access_support_tickets() then
    raise exception 'Only authorized support inbox administrators can resolve these requests.';
  end if;
  if length(admin_note) > 500 then raise exception 'Admin notes must be 500 characters or fewer.'; end if;

  select * into ticket from public.support_tickets where id = p_ticket_id for update;
  if not found or ticket.status not in ('new', 'processed') then
    raise exception 'This request is not open or has already been resolved.';
  end if;
  if ticket.ticket_type <> 'complaint'
     or ticket.details !~ '^\[(Developer Rights - Removal|حقوق المطورين - طلب إزالة)\]' then
    raise exception 'This ticket is not a Developer Rights removal request.';
  end if;
  submission_id_text := coalesce(
    (regexp_match(ticket.details, '(?im)^Submission ID:[[:space:]]*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))[1],
    (regexp_match(ticket.details, '(?im)^معرّف الإرسال:[[:space:]]*([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'))[1]
  );
  if submission_id_text is null then raise exception 'The ticket has no valid linked game submission ID.'; end if;

  select * into submission
  from public.game_submissions game
  where game.id = submission_id_text::uuid and game.status = 'approved'
  for update;
  if not found then raise exception 'The approved game submission was not found.'; end if;
  if submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$' then
    game_page_url := 'https://www.playforgehub.me' || submission.published_route;
  else
    game_page_url := coalesce(
      (regexp_match(ticket.details, '(?im)^PlayForge Hub Page URL:[[:space:]]*(https://[^[:space:]]+)'))[1],
      (regexp_match(ticket.details, '(?im)^رابط صفحة PlayForge Hub:[[:space:]]*(https://[^[:space:]]+)'))[1]
    );
    if game_page_url !~* '^https://(www\.)?playforgehub\.me(/|$)' then game_page_url := null; end if;
  end if;

  delete from public.managed_games managed
  where managed.id::text = submission.published_game_id
     or managed.payload ->> 'developerSubmissionId' = submission.id::text;
  delete from public.game_submissions where id = submission.id;

  v_resolution_language := case when ticket.details like '[حقوق المطورين - %' then 'ar' else 'en' end;
  resolution_record := case when v_resolution_language = 'ar'
    then 'سجل المعالجة: تمت الموافقة على إزالة اللعبة من الموقع.'
    else 'Resolution: the game was approved for removal from the site.' end;
  if admin_note is not null then
    resolution_record := resolution_record || case when v_resolution_language = 'ar' then ' — ملاحظة: ' else ' — Note: ' end || admin_note;
  end if;

  update public.support_tickets
  set status = 'resolved',
      resolution_action = 'remove',
      resolution_game_title = submission.title,
      resolution_game_url = game_page_url,
      resolution_note = admin_note,
      resolution_language = v_resolution_language,
      resolution_email_status = 'pending',
      resolved_by = auth.uid(),
      resolved_at = now(),
      details = left(details, greatest(1, 5000 - char_length(resolution_record) - 2)) || E'\n\n' || resolution_record
  where id = ticket.id;
end;
$$;

create or replace function public.reject_developer_rights_request(
  p_ticket_id uuid,
  p_rejection_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  ticket public.support_tickets;
  game_title text;
  game_page_url text;
  rejection_reason text := nullif(btrim(coalesce(p_rejection_reason, '')), '');
  resolution_record text;
  v_resolution_language text;
begin
  if not public.can_access_support_tickets() then
    raise exception 'Only authorized support inbox administrators can resolve these requests.';
  end if;
  if length(rejection_reason) > 500 then raise exception 'Rejection reasons must be 500 characters or fewer.'; end if;

  select * into ticket from public.support_tickets where id = p_ticket_id for update;
  if not found or ticket.status not in ('new', 'processed') then
    raise exception 'This request is not open or has already been resolved.';
  end if;
  if ticket.ticket_type <> 'complaint'
     or ticket.details !~ '^\[(Developer Rights - (Claim|Removal)|حقوق المطورين - (نقل ملكية|طلب إزالة))\]' then
    raise exception 'This ticket is not a Developer Rights request.';
  end if;

  v_resolution_language := case when ticket.details like '[حقوق المطورين - %' then 'ar' else 'en' end;
  game_title := coalesce(
    (regexp_match(ticket.details, '(?im)^Game Name/(?:PlayForge Hub )?URL:[[:space:]]*([^\r\n]+)'))[1],
    (regexp_match(ticket.details, '(?im)^اسم اللعبة أو رابط(?: صفحة PlayForge Hub)?[[:space:]]*:[[:space:]]*([^\r\n]+)'))[1]
  );
  game_page_url := coalesce(
    (regexp_match(ticket.details, '(?im)^PlayForge Hub Page URL:[[:space:]]*(https://[^[:space:]]+)'))[1],
    (regexp_match(ticket.details, '(?im)^رابط صفحة PlayForge Hub:[[:space:]]*(https://[^[:space:]]+)'))[1]
  );
  if game_page_url !~* '^https://(www\.)?playforgehub\.me(/|$)' then game_page_url := null; end if;

  resolution_record := case when v_resolution_language = 'ar'
    then 'سجل المعالجة: تم رفض طلب حقوق المطوّر.'
    else 'Resolution: the Developer Rights request was rejected.' end;
  if rejection_reason is not null then
    resolution_record := resolution_record || case when v_resolution_language = 'ar' then ' السبب: ' else ' Reason: ' end || rejection_reason;
  end if;

  update public.support_tickets
  set status = 'rejected',
      resolution_action = 'reject',
      resolution_game_title = game_title,
      resolution_game_url = game_page_url,
      resolution_note = rejection_reason,
      resolution_language = v_resolution_language,
      resolution_email_status = 'pending',
      resolved_by = auth.uid(),
      resolved_at = now(),
      details = left(details, greatest(1, 5000 - char_length(resolution_record) - 2)) || E'\n\n' || resolution_record
  where id = ticket.id;
end;
$$;

revoke all on function public.approve_developer_rights_claim(uuid, text, text) from public, anon, authenticated;
revoke all on function public.approve_developer_rights_removal(uuid, text) from public, anon, authenticated;
revoke all on function public.reject_developer_rights_request(uuid, text) from public, anon, authenticated;
grant execute on function public.approve_developer_rights_claim(uuid, text, text) to authenticated;
grant execute on function public.approve_developer_rights_removal(uuid, text) to authenticated;
grant execute on function public.reject_developer_rights_request(uuid, text) to authenticated;

notify pgrst, 'reload schema';