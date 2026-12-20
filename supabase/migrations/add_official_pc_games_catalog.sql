-- Add the Official PC catalog without deleting any existing managed game rows.
-- NOT VALID preserves legacy rows while enforcing this catalog allowlist on new writes.
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'managed_games_catalog_check'
      and conrelid = 'public.managed_games'::regclass
      and pg_get_constraintdef(oid) not like '%pc_official%'
  ) then
    alter table public.managed_games drop constraint managed_games_catalog_check;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'managed_games_catalog_check'
      and conrelid = 'public.managed_games'::regclass
  ) then
    alter table public.managed_games
      add constraint managed_games_catalog_check
      check (catalog in ('web_arcade', 'pc_official')) not valid;
  end if;
end;
$$;

create or replace function public.save_managed_game(p_game jsonb, p_mode text)
returns public.managed_games
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_game public.managed_games;
  permission_key text;
begin
  if p_mode is null or p_mode not in ('add', 'edit') then
    raise exception 'Invalid game save mode.';
  end if;
  if p_game ->> 'catalog' is distinct from 'web_arcade'
     and p_game ->> 'catalog' is distinct from 'pc_official' then
    raise exception 'Only Web Arcade and Official PC games can be saved here.';
  end if;

  permission_key := case when p_mode = 'add' then 'can_add_games' else 'can_edit_games' end;
  if not public.has_admin_permission(permission_key) then
    raise exception 'Missing permission: %.', permission_key;
  end if;
  if nullif(trim(p_game ->> 'slug'), '') is null
     or nullif(trim(p_game ->> 'title_en'), '') is null
     or nullif(trim(p_game ->> 'title_ar'), '') is null then
    raise exception 'A slug and both English and Arabic titles are required.';
  end if;

  if p_mode = 'edit' and nullif(p_game ->> 'id', '') is not null then
    update public.managed_games
    set catalog = p_game ->> 'catalog',
        slug = p_game ->> 'slug',
        title_en = p_game ->> 'title_en',
        title_ar = p_game ->> 'title_ar',
        summary_en = coalesce(p_game ->> 'summary_en', ''),
        summary_ar = coalesce(p_game ->> 'summary_ar', ''),
        play_url = coalesce(p_game ->> 'play_url', ''),
        download_url = coalesce(p_game ->> 'download_url', ''),
        cover_url = coalesce(p_game ->> 'cover_url', ''),
        genre = coalesce(p_game ->> 'genre', 'Arcade'),
        tags = coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'tags', '[]'::jsonb))), array[]::text[]),
        screenshots = coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'screenshots', '[]'::jsonb))), array[]::text[]),
        rating = coalesce((p_game ->> 'rating')::numeric, 4.5),
        featured_hero = coalesce((p_game ->> 'featured_hero')::boolean, false),
        hidden = coalesce((p_game ->> 'hidden')::boolean, false),
        payload = coalesce(p_game -> 'payload', '{}'::jsonb),
        allow_iframe = false,
        primary_url = coalesce(p_game ->> 'primary_url', ''),
        secondary_url = coalesce(p_game ->> 'secondary_url', ''),
        minimum_requirements = coalesce(p_game -> 'minimum_requirements', '{}'::jsonb),
        updated_at = now()
    where id = (p_game ->> 'id')::uuid
      and catalog = p_game ->> 'catalog'
    returning * into saved_game;

    if saved_game.id is null then
      raise exception 'The game to edit was not found in the selected catalog.';
    end if;
  else
    if exists (
      select 1 from public.managed_games where slug = p_game ->> 'slug'
    ) then
      raise exception 'A game with this slug already exists.';
    end if;

    insert into public.managed_games (
      catalog, slug, title_en, title_ar, summary_en, summary_ar,
      play_url, download_url, cover_url, genre, tags, screenshots, rating,
      featured_hero, hidden, payload, allow_iframe, primary_url, secondary_url,
      minimum_requirements
    ) values (
      p_game ->> 'catalog',
      p_game ->> 'slug',
      p_game ->> 'title_en',
      p_game ->> 'title_ar',
      coalesce(p_game ->> 'summary_en', ''),
      coalesce(p_game ->> 'summary_ar', ''),
      coalesce(p_game ->> 'play_url', ''),
      coalesce(p_game ->> 'download_url', ''),
      coalesce(p_game ->> 'cover_url', ''),
      coalesce(p_game ->> 'genre', 'Arcade'),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'tags', '[]'::jsonb))), array[]::text[]),
      coalesce(array(select jsonb_array_elements_text(coalesce(p_game -> 'screenshots', '[]'::jsonb))), array[]::text[]),
      coalesce((p_game ->> 'rating')::numeric, 4.5),
      coalesce((p_game ->> 'featured_hero')::boolean, false),
      coalesce((p_game ->> 'hidden')::boolean, false),
      coalesce(p_game -> 'payload', '{}'::jsonb),
      false,
      coalesce(p_game ->> 'primary_url', ''),
      coalesce(p_game ->> 'secondary_url', ''),
      coalesce(p_game -> 'minimum_requirements', '{}'::jsonb)
    )
    returning * into saved_game;
  end if;

  return saved_game;
end;
$$;

revoke all on function public.save_managed_game(jsonb, text) from public;
grant execute on function public.save_managed_game(jsonb, text) to authenticated;

-- Existing RLS policies and all owner-protection/ownership-transfer routines are intentionally unchanged.