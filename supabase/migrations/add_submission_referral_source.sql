alter table public.game_submissions
  add column if not exists referral_source text,
  add column if not exists referral_source_other text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.game_submissions'::regclass
      and conname = 'game_submissions_referral_source_check'
  ) then
    alter table public.game_submissions
      add constraint game_submissions_referral_source_check
      check (referral_source is null or referral_source in ('reddit', 'discord', 'itch_io', 'other'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.game_submissions'::regclass
      and conname = 'game_submissions_referral_source_other_check'
  ) then
    alter table public.game_submissions
      add constraint game_submissions_referral_source_other_check
      check (
        referral_source_other is null
        or (
          referral_source = 'other'
          and referral_source_other = btrim(referral_source_other)
          and char_length(btrim(referral_source_other)) between 1 and 60
          and referral_source_other !~ E'[\r\n]'
        )
      );
  end if;
end;
$$;

-- Keep the referral fields writable on submission but absent from ordinary authenticated reads.
revoke select, insert, update on public.game_submissions from public, anon, authenticated;
grant select (
  id, user_id, developer_name, contact_email, platform, title, description, genre, tags,
  game_url, cover_image_url, platform_meta, status, review_note, reviewed_by, reviewed_at,
  published_game_id, published_route, email_notification_status, created_at, updated_at
) on public.game_submissions to authenticated;
grant insert (
  user_id, developer_name, contact_email, platform, title, description, genre, tags,
  game_url, cover_image_url, platform_meta, status, referral_source, referral_source_other
) on public.game_submissions to authenticated;
grant update (
  user_id, developer_name, contact_email, platform, title, description, genre, tags,
  game_url, cover_image_url, platform_meta, status, review_note, reviewed_by, reviewed_at,
  published_game_id, published_route, email_notification_status, updated_at
) on public.game_submissions to authenticated;

create or replace function public.get_game_submission_referral_sources_admin()
returns table (
  submission_id uuid,
  referral_source text,
  referral_source_other text
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not (
    public.is_platform_owner()
    or public.has_admin_scope('manage_game_submissions')
    or public.has_admin_scope('manage_pc_games')
    or public.has_admin_scope('manage_mobile_games')
    or public.has_admin_scope('manage_web_games')
  ) then
    raise exception using errcode = '42501', message = 'ADMIN_SCOPE_REQUIRED';
  end if;

  return query
    select submission.id, submission.referral_source, submission.referral_source_other
    from public.game_submissions as submission
    where submission.referral_source is not null
    order by submission.created_at desc;
end;
$$;

revoke all on function public.get_game_submission_referral_sources_admin() from public, anon, authenticated;
grant execute on function public.get_game_submission_referral_sources_admin() to authenticated;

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

notify pgrst, 'reload schema';