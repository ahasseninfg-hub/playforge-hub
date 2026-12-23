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
              'manage_web_games', 'manage_pc_games', 'manage_mobile_games', 'manage_game_submissions', 'manage_ai_content',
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

drop policy if exists "Developers and authorized moderators can read submissions" on public.game_submissions;
create policy "Developers and authorized moderators can read submissions"
  on public.game_submissions for select to authenticated
  using (
    auth.uid() = user_id
    or public.is_platform_owner()
    or public.has_admin_scope('manage_game_submissions')
    or (platform = 'pc' and public.has_admin_scope('manage_pc_games'))
    or (platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
    or (platform = 'web' and public.has_admin_scope('manage_web_games'))
  );

notify pgrst, 'reload schema';