-- Repair developer submission writes and scoped admin review access without changing existing data.
alter table public.game_submissions enable row level security;

revoke all on public.game_submissions from public, anon, authenticated;
grant select, insert, update on public.game_submissions to authenticated;
grant select, update on public.game_submissions to service_role;
grant select on public.developer_published_games to anon, authenticated;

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

drop policy if exists "Developers can read their submissions" on public.game_submissions;
drop policy if exists "Authorized game moderators can read submissions" on public.game_submissions;
drop policy if exists "Signed-in developers can submit games" on public.game_submissions;
drop policy if exists "Authorized game moderators can review submissions" on public.game_submissions;
drop policy if exists "Developers and authorized moderators can read submissions" on public.game_submissions;

create policy "Developers and authorized moderators can read submissions"
  on public.game_submissions for select to authenticated
  using (
    auth.uid() = user_id
    or public.is_platform_owner()
    or (platform = 'pc' and public.has_admin_scope('manage_pc_games'))
    or (platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
    or (platform = 'web' and public.has_admin_scope('manage_web_games'))
  );

create policy "Signed-in developers can submit games"
  on public.game_submissions for insert to authenticated
  with check (auth.uid() = user_id and status = 'pending');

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

notify pgrst, 'reload schema';