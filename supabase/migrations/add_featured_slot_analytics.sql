create table if not exists public.featured_slot_stats_daily (
  stat_date date not null,
  slot_index smallint not null check (slot_index between 1 and 5),
  submission_id uuid not null,
  game_slug text not null check (
    game_slug = lower(btrim(game_slug))
    and char_length(game_slug) between 1 and 120
    and game_slug ~ '^[a-z0-9._%-]+$'
  ),
  game_title text not null check (game_title = btrim(game_title) and char_length(game_title) between 1 and 160),
  platform text not null check (platform in ('web', 'pc', 'mobile')),
  device_type text not null check (device_type in ('mobile', 'desktop')),
  locale text not null check (locale in ('ar', 'en')),
  clicks integer not null default 0 check (clicks >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  last_event_at timestamptz not null default now(),
  primary key (stat_date, slot_index, game_slug, submission_id, device_type, locale)
);

create index if not exists featured_slot_stats_daily_game_date_idx
  on public.featured_slot_stats_daily (submission_id, stat_date desc);

alter table public.featured_slot_stats_daily enable row level security;
revoke all on public.featured_slot_stats_daily from public, anon, authenticated;
grant select on public.featured_slot_stats_daily to authenticated;

drop policy if exists "Featured game managers can read daily slot analytics" on public.featured_slot_stats_daily;
create policy "Featured game managers can read daily slot analytics"
  on public.featured_slot_stats_daily for select to authenticated
  using (
    (select auth.uid()) is not null
    and (public.is_platform_owner() or public.has_admin_scope('manage_featured_games'))
  );

create or replace function public.track_featured_slot_event(
  p_slot_index integer,
  p_submission_id uuid,
  p_game_slug text,
  p_game_title text,
  p_platform text,
  p_event_type text,
  p_device_type text,
  p_locale text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  event_date date := (now() at time zone 'UTC')::date;
  event_clicks integer;
  event_impressions integer;
begin
  if auth.uid() is not null
     and (public.is_platform_owner() or public.has_admin_scope('manage_featured_games')) then
    return;
  end if;

  if p_slot_index is null or p_slot_index not between 1 and 5
     or p_submission_id is null
     or p_game_slug is null
     or p_game_slug <> lower(btrim(p_game_slug))
     or char_length(p_game_slug) not between 1 and 120
     or p_game_slug !~ '^[a-z0-9._%-]+$'
     or p_game_title is null
     or p_game_title <> btrim(p_game_title)
     or char_length(p_game_title) not between 1 and 160
     or p_platform is null or p_platform not in ('web', 'pc', 'mobile')
     or p_event_type is null or p_event_type not in ('click', 'impression')
     or p_device_type is null or p_device_type not in ('mobile', 'desktop')
     or p_locale is null or p_locale not in ('ar', 'en') then
    raise exception using errcode = '22023', message = 'INVALID_FEATURED_SLOT_EVENT';
  end if;

  event_clicks := case when p_event_type = 'click' then 1 else 0 end;
  event_impressions := case when p_event_type = 'impression' then 1 else 0 end;

  -- Intentionally validate the event payload, not the current active-slot assignment:
  -- an already-open page can still produce a real event immediately after rotation.
  insert into public.featured_slot_stats_daily (
    stat_date, slot_index, submission_id, game_slug, game_title, platform,
    device_type, locale, clicks, impressions
  ) values (
    event_date, p_slot_index, p_submission_id, p_game_slug, p_game_title, p_platform,
    p_device_type, p_locale, event_clicks, event_impressions
  )
  on conflict (stat_date, slot_index, game_slug, submission_id, device_type, locale)
  do update set
    game_title = excluded.game_title,
    platform = excluded.platform,
    clicks = featured_slot_stats_daily.clicks + excluded.clicks,
    impressions = featured_slot_stats_daily.impressions + excluded.impressions,
    last_event_at = now();
end;
$$;

revoke all on function public.track_featured_slot_event(integer, uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.track_featured_slot_event(integer, uuid, text, text, text, text, text, text) to anon, authenticated;

notify pgrst, 'reload schema';