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
              'manage_featured_games', 'manage_hero_placements', 'send_developer_emails',
              'manage_ai_content', 'manage_radar_bot', 'manage_complaints', 'manage_announcements', 'manage_settings'
            ) then admin.scopes -> required_scope = 'true'::jsonb else false end
          else
            case required_scope
              when 'manage_web_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_pc_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_mobile_games' then admin.permissions @> '{"can_add_games":true}'::jsonb or admin.permissions @> '{"can_edit_games":true}'::jsonb or admin.permissions @> '{"can_delete_games":true}'::jsonb
              when 'manage_game_submissions' then false
              when 'manage_featured_games' then false
              when 'manage_hero_placements' then false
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

create or replace function public.set_game_hero_placement(
  p_catalog text,
  p_slug text,
  p_placement text,
  p_enabled boolean,
  p_display_order integer default null
)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  placement_scope text;
  next_order integer;
begin
  if p_catalog is null or p_catalog not in ('web_arcade', 'pc_official', 'mobile_official')
     or p_placement is null or p_placement not in ('homepage', 'section')
     or p_slug is null or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
     or p_enabled is null then
    raise exception using errcode = '22023', message = 'INVALID_HERO_PLACEMENT';
  end if;

  placement_scope := case
    when p_placement = 'homepage' then 'manage_featured_games'
    when p_catalog = 'web_arcade' then 'manage_web_games'
    when p_catalog = 'pc_official' then 'manage_pc_games'
    else 'manage_mobile_games'
  end;
  if not (
    public.is_platform_owner()
    or public.has_admin_scope('manage_hero_placements')
    or public.has_admin_scope(placement_scope)
  ) then
    raise exception using errcode = '42501', message = 'HERO_PLACEMENT_SCOPE_REQUIRED';
  end if;

  if coalesce(p_enabled, false) then
    if p_display_order is null then
      select coalesce(max(placement_row.display_order), 0) + 10 into next_order
      from public.game_hero_placements placement_row
      where placement_row.placement = p_placement
        and (p_placement = 'homepage' or placement_row.catalog = p_catalog);
    else
      next_order := p_display_order;
    end if;
    if next_order < 0 or next_order > 10000 then
      raise exception using errcode = '22023', message = 'INVALID_HERO_PLACEMENT_ORDER';
    end if;
    insert into public.game_hero_placements (catalog, slug, placement, display_order, updated_by, updated_at)
    values (p_catalog, p_slug, p_placement, next_order, auth.uid(), now())
    on conflict (catalog, slug, placement) do update
      set display_order = excluded.display_order,
          updated_by = auth.uid(),
          updated_at = now();
  else
    delete from public.game_hero_placements placement_row
    where placement_row.catalog = p_catalog
      and placement_row.slug = p_slug
      and placement_row.placement = p_placement;
  end if;
  return true;
end;
$$;

revoke all on function public.set_game_hero_placement(text, text, text, boolean, integer) from public, anon, authenticated;
grant execute on function public.set_game_hero_placement(text, text, text, boolean, integer) to authenticated;

notify pgrst, 'reload schema';