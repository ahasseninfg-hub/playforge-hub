-- Add the isolated mobile catalog discriminator while preserving all current rows and RLS policies.
do $$
begin
  if exists (
    select 1
    from pg_constraint
    where conname = 'managed_games_catalog_check'
      and conrelid = 'public.managed_games'::regclass
      and (
        pg_get_constraintdef(oid) not like '%mobile_official%'
        or pg_get_constraintdef(oid) like '%pc_vault%'
      )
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
      check (catalog in ('web_arcade', 'pc_official', 'mobile_official')) not valid;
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
  mobile_payload jsonb;
  mobile_links jsonb;
  mobile_link record;
  mobile_host text;
  mobile_has_store boolean := false;
  mobile_has_web boolean := false;
  mobile_link_count integer := 0;
begin
  if p_mode is null or p_mode not in ('add', 'edit') then
    raise exception 'Invalid game save mode.';
  end if;
  if p_game ->> 'catalog' is distinct from 'web_arcade'
     and p_game ->> 'catalog' is distinct from 'pc_official'
     and p_game ->> 'catalog' is distinct from 'mobile_official' then
    raise exception 'Only Web Arcade, Official PC, and Mobile games can be saved here.';
  end if;

  permission_key := case when p_mode = 'add' then 'can_add_games' else 'can_edit_games' end;
  if not public.has_admin_permission(permission_key) then
    raise exception 'Missing permission: %.', permission_key;
  end if;

  if p_game ->> 'catalog' = 'mobile_official' then
    mobile_payload := p_game -> 'payload' -> 'mobileGame';
    mobile_links := mobile_payload -> 'officialLinks';
    if jsonb_typeof(mobile_payload) is distinct from 'object'
       or jsonb_typeof(mobile_links) is distinct from 'object'
       or mobile_payload ->> 'slug' is distinct from p_game ->> 'slug'
       or mobile_payload ->> 'title' is distinct from p_game ->> 'title_en'
       or mobile_payload ->> 'summary_en' is distinct from p_game ->> 'summary_en'
       or mobile_payload ->> 'summary_ar' is distinct from p_game ->> 'summary_ar'
       or mobile_payload ->> 'coverUrl' is distinct from p_game ->> 'cover_url'
       or mobile_payload ->> 'mode' is null
       or mobile_payload ->> 'mode' not in ('store', 'mobile_web', 'hybrid')
       or jsonb_typeof(mobile_payload -> 'platforms') is distinct from 'array'
       or not (mobile_payload -> 'platforms' @> '["android"]'::jsonb
            or mobile_payload -> 'platforms' @> '["ios"]'::jsonb
            or mobile_payload -> 'platforms' @> '["mobile_web"]'::jsonb) then
      raise exception 'Mobile game metadata is incomplete or does not match the game record.';
    end if;

    for mobile_link in select key, value from jsonb_each_text(mobile_links) loop
      if mobile_link.key not in ('googlePlay', 'appStore', 'webPlay', 'officialSite')
         or length(mobile_link.value) > 2048
         or mobile_link.value ~* '(iframe|embed)'
         or mobile_link.value !~ '^https://[A-Za-z0-9.-]+(/[^[:space:]<>"'']*)?$' then
        raise exception 'Mobile store links must be safe direct HTTPS URLs.';
      end if;
      mobile_host := lower(regexp_replace(mobile_link.value, '^https://([^/:?#]+).*$', '\1'));

      if mobile_link.key = 'googlePlay' then
        if mobile_host <> 'play.google.com'
           or mobile_link.value !~ '^https://play\.google\.com/store/apps/details\?id=[A-Za-z0-9._-]+(&[^[:space:]<>]*)?$'
           or not (mobile_payload -> 'platforms' @> '["android"]'::jsonb) then
          raise exception 'Google Play must be a direct app listing and Android must be selected.';
        end if;
        mobile_has_store := true;
      elsif mobile_link.key = 'appStore' then
        if mobile_host <> 'apps.apple.com'
           or mobile_link.value !~ '^https://apps\.apple\.com/[a-z]{2}/app/[^/?#]+/id[0-9]+([?][^[:space:]<>]*)?$'
           or not (mobile_payload -> 'platforms' @> '["ios"]'::jsonb) then
          raise exception 'App Store must be a direct app listing and iOS must be selected.';
        end if;
        mobile_has_store := true;
      elsif mobile_link.key = 'webPlay' then
        if not (mobile_payload -> 'platforms' @> '["mobile_web"]'::jsonb)
           or not exists (
             select 1
             from unnest(array[
               'lichess.org', 'slither.io', 'agar.io', 'skribbl.io', 'garticphone.com',
               'codenames.game', 'colonist.io', 'nytimes.com', 'geoguessr.com', 'boardgamearena.com',
               'play2048.co', 'slowroads.io', 'tetr.io', 'jstris.jezevec10.com', 'chess.com', 'sudoku.com',
               'worldle.teuteuf.fr', 'globle-game.com', 'gartic.io', 'drawasaurus.org',
               'adarkroom.doublespeakgames.com', 'orteil.dashnet.org', 'hextris.io', 'territorial.io',
               '1v1.lol', 'krunker.io', 'diep.io', 'deeeep.io', 'haxball.com', 'tetris.com', 'puzzmo.com', 'neal.fun',
               'itch.io'
             ]) as allowed(host)
             where mobile_host = allowed.host or mobile_host like '%.' || allowed.host
           ) then
          raise exception 'Mobile web play URLs must use a verified official game domain.';
        end if;
        mobile_has_web := true;
      elsif mobile_link.key = 'officialSite' and mobile_host in (
        'freetogame.com', 'crazygames.com', 'poki.com', 'gamepix.com', 'y8.com', 'kizi.com',
        'miniclip.com', 'apkpure.com', 'apkmirror.com', 'uptodown.com'
      ) then
        raise exception 'Use the game publisher website, not a portal or third-party mirror.';
      end if;
      mobile_link_count := mobile_link_count + 1;
    end loop;

    if mobile_link_count = 0
       or (mobile_payload ->> 'mode' = 'store' and not mobile_has_store)
       or (mobile_payload ->> 'mode' = 'mobile_web' and not mobile_has_web)
       or (mobile_payload ->> 'mode' = 'hybrid' and not (mobile_has_store or mobile_has_web)) then
      raise exception 'At least one official link compatible with the selected mobile mode is required.';
    end if;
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

revoke all on function public.save_managed_game(jsonb, text) from public, anon, authenticated;
grant execute on function public.save_managed_game(jsonb, text) to authenticated;

-- Permission checks and all admin/owner RLS, triggers, and ownership routines remain unchanged.