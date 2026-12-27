create table if not exists public.game_hero_placements (
  catalog text not null check (catalog in ('web_arcade', 'pc_official', 'mobile_official')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  placement text not null check (placement in ('homepage', 'section')),
  display_order integer not null default 10 check (display_order between 0 and 10000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (catalog, slug, placement)
);

create index if not exists game_hero_placements_order_idx
  on public.game_hero_placements (placement, catalog, display_order, slug);

alter table public.game_hero_placements enable row level security;
revoke all on public.game_hero_placements from public, anon, authenticated;
grant select (catalog, slug, placement, display_order)
  on public.game_hero_placements to anon, authenticated;

drop policy if exists "Public can read game hero placements" on public.game_hero_placements;
create policy "Public can read game hero placements"
  on public.game_hero_placements for select to anon, authenticated
  using (true);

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
  if not (public.is_platform_owner() or public.has_admin_scope(placement_scope)) then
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

create or replace function public.clear_deleted_game_hero_placements()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.game_hero_placements
  where catalog = old.catalog and slug = old.slug;
  return old;
end;
$$;

revoke all on function public.clear_deleted_game_hero_placements() from public, anon, authenticated;
drop trigger if exists clear_deleted_game_hero_placements_trigger on public.managed_games;
create trigger clear_deleted_game_hero_placements_trigger
  after delete on public.managed_games
  for each row execute function public.clear_deleted_game_hero_placements();

notify pgrst, 'reload schema';