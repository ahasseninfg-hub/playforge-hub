create or replace view public.developer_published_game_cards
with (security_barrier = true)
as
select
  submission.id,
  coalesce(
    nullif(btrim(live_game.payload ->> 'developer'), ''),
    nullif(btrim(live_game.payload ->> 'publisher'), ''),
    nullif(btrim(live_game.payload #>> '{mobileGame,developer}'), ''),
    submission.developer_name
  ) as developer_name,
  coalesce(nullif(profile.username, ''), '') as profile_username,
  coalesce(nullif(profile.display_name, ''), submission.developer_name) as profile_display_name,
  case live_game.catalog
    when 'web_arcade' then 'web'
    when 'pc_official' then 'pc'
    when 'mobile_official' then 'mobile'
    else submission.platform
  end::text as platform,
  coalesce(nullif(btrim(live_game.title_en), ''), submission.title) as title,
  coalesce(nullif(btrim(live_game.summary_en), ''), submission.description) as description,
  coalesce(nullif(btrim(live_game.genre), ''), submission.genre) as genre,
  case
    when coalesce(array_length(live_game.tags, 1), 0) > 0 then live_game.tags
    else submission.tags
  end as tags,
  coalesce(nullif(btrim(live_game.play_url), ''), nullif(btrim(live_game.primary_url), ''), submission.game_url) as game_url,
  coalesce(nullif(btrim(live_game.cover_url), ''), submission.cover_image_url) as cover_image_url,
  jsonb_strip_nulls(jsonb_build_object(
    'title_ar', coalesce(nullif(btrim(live_game.title_ar), ''), submission.platform_meta ->> 'title_ar'),
    'summary_ar', coalesce(nullif(btrim(live_game.summary_ar), ''), submission.platform_meta ->> 'summary_ar'),
    'summary_en', coalesce(nullif(btrim(live_game.summary_en), ''), submission.platform_meta ->> 'summary_en'),
    'store', submission.platform_meta -> 'store',
    'priceLabel', submission.platform_meta -> 'priceLabel',
    'mobileOs', submission.platform_meta -> 'mobileOs',
    'mode', submission.platform_meta -> 'mode',
    'platforms', submission.platform_meta -> 'platforms',
    'officialLinks', jsonb_strip_nulls(jsonb_build_object(
      'googlePlay', submission.platform_meta -> 'officialLinks' -> 'googlePlay',
      'appStore', submission.platform_meta -> 'officialLinks' -> 'appStore',
      'webPlay', submission.platform_meta -> 'officialLinks' -> 'webPlay',
      'officialSite', submission.platform_meta -> 'officialLinks' -> 'officialSite'
    )),
    'developer', coalesce(
      nullif(btrim(live_game.payload ->> 'developer'), ''),
      nullif(btrim(live_game.payload ->> 'publisher'), ''),
      nullif(btrim(live_game.payload #>> '{mobileGame,developer}'), ''),
      submission.developer_name
    ),
    'orientation', submission.platform_meta -> 'orientation',
    'pricing', submission.platform_meta -> 'pricing',
    'offlinePlayable', submission.platform_meta -> 'offlinePlayable',
    'multiplayer', submission.platform_meta -> 'multiplayer',
    'sizeLabel', submission.platform_meta -> 'sizeLabel',
    'rating', submission.platform_meta -> 'rating',
    'mobileFriendly', submission.platform_meta -> 'mobileFriendly',
    'controls', submission.platform_meta -> 'controls'
  )) as platform_meta,
  coalesce(submission.published_game_id, live_game.id::text) as published_game_id,
  coalesce(
    case
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'web_arcade' then '/game/' || live_game.slug
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'pc_official' then '/pc-game/' || live_game.slug
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'mobile_official' then '/mobile-games/' || live_game.slug
      else null
    end,
    submission.published_route
  ) as published_route,
  submission.created_at,
  greatest(submission.updated_at, coalesce(live_game.updated_at, submission.updated_at)) as updated_at,
  submission.reviewed_at as approved_at
from public.game_submissions as submission
left join public.profiles as profile on profile.id = submission.user_id
left join lateral (
  select game.*
  from public.managed_games as game
  where game.id::text = submission.published_game_id
     or game.payload ->> 'developerSubmissionId' = submission.id::text
  order by coalesce(game.id::text = submission.published_game_id, false) desc, game.updated_at desc
  limit 1
) as live_game on true
where submission.status = 'approved'
  and coalesce(
    case
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'web_arcade' then '/game/' || live_game.slug
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'pc_official' then '/pc-game/' || live_game.slug
      when live_game.slug ~ '^[A-Za-z0-9_%.-]+$' and live_game.catalog = 'mobile_official' then '/mobile-games/' || live_game.slug
      else null
    end,
    submission.published_route
  ) ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$';

revoke all on public.developer_published_game_cards from public, anon, authenticated;
grant select on public.developer_published_game_cards to anon, authenticated;
revoke all on public.developer_published_games from anon, authenticated;

create or replace function public.get_active_featured_developer_games()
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
  expires_at timestamptz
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
    slot.expires_at
  from public.featured_developer_games as slot
  join public.developer_published_game_cards as game on game.id = slot.submission_id
  where slot.starts_at <= now()
    and (slot.expires_at is null or slot.expires_at > now())
  order by slot.slot_number asc;
$$;

create or replace function public.get_featured_developer_games_admin()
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
  published_route text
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
    game.published_route
  from public.featured_developer_games as slot
  left join public.developer_published_game_cards as game on game.id = slot.submission_id
  where public.is_platform_owner() or public.has_admin_scope('manage_featured_games')
  order by slot.slot_number asc;
$$;

create or replace function public.get_approved_featured_developer_game_candidates()
returns table (
  submission_id uuid,
  title text,
  description text,
  developer_name text,
  genre text,
  platform text,
  cover_image_url text,
  published_route text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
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
    game.published_route
  from public.developer_published_game_cards as game
  where public.is_platform_owner() or public.has_admin_scope('manage_featured_games')
  order by game.title;
$$;

revoke all on function public.get_active_featured_developer_games() from public;
revoke all on function public.get_featured_developer_games_admin() from public, anon;
revoke all on function public.get_approved_featured_developer_game_candidates() from public, anon;
grant execute on function public.get_active_featured_developer_games() to anon, authenticated;
grant execute on function public.get_featured_developer_games_admin() to authenticated;
grant execute on function public.get_approved_featured_developer_game_candidates() to authenticated;
grant select on table public.featured_developer_games to service_role;

create or replace function public.is_public_developer_submission(target_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.game_submissions as submission
    where submission.id = target_submission_id
      and submission.status = 'approved'
      and submission.published_route ~ '^/(game|pc-game|mobile-games)/[A-Za-z0-9_%.-]+$'
  );
$$;

revoke all on function public.is_public_developer_submission(uuid) from public;
grant execute on function public.is_public_developer_submission(uuid) to anon, authenticated;

drop policy if exists "Users can like approved developer games" on public.developer_game_likes;
create policy "Users can like approved developer games"
  on public.developer_game_likes for insert to authenticated
  with check (auth.uid() = user_id and public.is_public_developer_submission(game_submission_id));

drop policy if exists "Public can read visible developer game comments" on public.developer_game_comments;
create policy "Public can read visible developer game comments"
  on public.developer_game_comments for select to anon, authenticated
  using (is_hidden = false and public.is_public_developer_submission(game_submission_id));

drop policy if exists "Users can comment on approved developer games" on public.developer_game_comments;
create policy "Users can comment on approved developer games"
  on public.developer_game_comments for insert to authenticated
  with check (auth.uid() = user_id and public.is_public_developer_submission(game_submission_id));

drop policy if exists "Users can like visible developer comments" on public.developer_game_comment_likes;
create policy "Users can like visible developer comments"
  on public.developer_game_comment_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1
      from public.developer_game_comments as comment
      where comment.id = comment_id
        and comment.is_hidden = false
        and public.is_public_developer_submission(comment.game_submission_id)
    )
  );

create or replace function public.get_developer_game_comments_public(
  target_submission_id uuid,
  target_offset integer default 0,
  target_limit integer default 10,
  target_sort text default 'newest'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  page jsonb;
  owner_user_id uuid;
  public_comments jsonb;
begin
  select submission.user_id into owner_user_id
  from public.game_submissions as submission
  where submission.id = target_submission_id and submission.status = 'approved';
  if owner_user_id is null then
    return jsonb_build_object('total_count', 0, 'root_count', 0, 'comments', '[]'::jsonb);
  end if;

  page := public.get_developer_game_comments(target_submission_id, target_offset, target_limit, target_sort);
  select coalesce(jsonb_agg(
    root.value || jsonb_build_object(
      'is_game_developer', coalesce(root.value ->> 'user_id' = owner_user_id::text, false),
      'replies', coalesce((
        select jsonb_agg(
          reply.value || jsonb_build_object(
            'is_game_developer', coalesce(reply.value ->> 'user_id' = owner_user_id::text, false)
          ) order by reply.ordinality
        )
        from jsonb_array_elements(coalesce(root.value -> 'replies', '[]'::jsonb)) with ordinality as reply(value, ordinality)
      ), '[]'::jsonb)
    ) order by root.ordinality
  ), '[]'::jsonb) into public_comments
  from jsonb_array_elements(coalesce(page -> 'comments', '[]'::jsonb)) with ordinality as root(value, ordinality);

  return jsonb_set(page, '{comments}', public_comments, true);
end;
$$;

revoke all on function public.get_developer_game_comments_public(uuid, integer, integer, text) from public;
grant execute on function public.get_developer_game_comments_public(uuid, integer, integer, text) to anon, authenticated;

notify pgrst, 'reload schema';