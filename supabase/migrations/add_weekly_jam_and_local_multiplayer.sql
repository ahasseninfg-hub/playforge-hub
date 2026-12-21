create extension if not exists "pgcrypto";

alter table public.community_games
  add column if not exists player_mode text not null default 'single',
  add column if not exists weekly_jam_id uuid;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'community_games_player_mode_check'
      and conrelid = 'public.community_games'::regclass
  ) then
    alter table public.community_games
      add constraint community_games_player_mode_check
      check (player_mode in ('single', 'local_2p')) not valid;
  end if;
end;
$$;

create index if not exists idx_community_games_player_mode_status
  on public.community_games (player_mode, status);
create index if not exists idx_community_games_weekly_jam_status
  on public.community_games (weekly_jam_id, status)
  where weekly_jam_id is not null;

create table if not exists public.weekly_jams (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (char_length(trim(slug)) between 3 and 64),
  title_ar text not null,
  title_en text not null,
  theme_ar text not null,
  theme_en text not null,
  rules_ar text not null default '',
  rules_en text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'active' check (status in ('upcoming', 'active', 'completed')),
  winner_slugs text[] not null default array[]::text[],
  finalized_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'community_games_weekly_jam_id_fkey'
      and conrelid = 'public.community_games'::regclass
  ) then
    alter table public.community_games
      add constraint community_games_weekly_jam_id_fkey
      foreign key (weekly_jam_id) references public.weekly_jams(id)
      on delete set null not valid;
  end if;
end;
$$;

alter table public.weekly_jams enable row level security;
revoke all on public.weekly_jams from public, anon, authenticated;
grant select on public.weekly_jams to anon, authenticated;

drop policy if exists "Public can read Weekly Jams" on public.weekly_jams;
create policy "Public can read Weekly Jams"
  on public.weekly_jams for select
  to anon, authenticated
  using (true);

insert into public.weekly_jams (
  slug, title_ar, title_en, theme_ar, theme_en, rules_ar, rules_en,
  starts_at, ends_at, status
)
values (
  'neon-rush-showdown-2026-w52',
  'مواجهة النيون السريعة',
  'Neon Rush Showdown',
  'لعبة أركيد سريعة أو مبارزة للاعبَين',
  'Fast Arcade or 2-Player Duel',
  'اصنع لعبة أصلية مستوحاة من السرعة والنيون. يمكن أن تكون للاعب واحد أو للاعبَين على الجهاز نفسه.',
  'Create an original game inspired by speed and neon. It may be a solo arcade game or a local 2-player duel.',
  now(), now() + interval '7 days', 'active'
)
on conflict (slug) do nothing;

create or replace function public.get_weekly_jam_spotlight(p_jam_slug text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  selected_jam public.weekly_jams;
  jam_json jsonb;
  entries_json jsonb := '[]'::jsonb;
  top_three_json jsonb := '[]'::jsonb;
  past_jams_json jsonb := '[]'::jsonb;
begin
  if nullif(trim(coalesce(p_jam_slug, '')), '') is not null then
    select * into selected_jam
    from public.weekly_jams
    where slug = trim(p_jam_slug)
    limit 1;
  end if;

  if selected_jam.id is null then
    select * into selected_jam
    from public.weekly_jams
    where status = 'active'
    order by starts_at desc
    limit 1;
  end if;

  if selected_jam.id is null then
    select * into selected_jam
    from public.weekly_jams
    where status = 'completed'
    order by finalized_at desc nulls last, ends_at desc
    limit 1;
  end if;

  if selected_jam.id is not null then
    select to_jsonb(selected_jam) into jam_json;

    with entry_scores as (
      select
        game.id,
        game.slug,
        game.creator_id,
        coalesce(nullif(profile.display_name, ''), profile.username, 'Creator') as creator_name,
        game.title,
        game.description,
        game.genre,
        game.art_style,
        game.game_language,
        game.cover_image,
        game.tags,
        game.plays_count,
        game.likes_count,
        game.player_mode,
        game.created_at,
        (
          select count(distinct liked.user_id)::integer
          from public.game_likes as liked
          where liked.game_id = game.id
            and liked.user_id <> game.creator_id
        ) as real_likes,
        (
          select count(distinct score.user_id)::integer
          from public.game_scores as score
          where score.game_slug = game.slug
            and score.user_id <> game.creator_id
        ) as distinct_players,
        (
          select count(distinct remix.creator_id)::integer
          from public.community_games as remix
          where remix.remixed_from_slug = game.slug
            and remix.slug <> game.slug
            and remix.status = 'published'
            and remix.remix_generation_id is not null
            and remix.creator_id <> game.creator_id
        ) as valid_remixes
      from public.community_games as game
      left join public.profiles as profile on profile.id = game.creator_id
      where game.weekly_jam_id = selected_jam.id
        and game.status = 'published'
    ), scored_entries as (
      select entry_scores.*,
        (real_likes * 3 + distinct_players * 2 + valid_remixes * 2)::integer as jam_score
      from entry_scores
    ), entries as (
      select * from scored_entries
      order by jam_score desc, created_at asc, slug asc
    )
    select coalesce(jsonb_agg(to_jsonb(entries) order by jam_score desc, slug asc), '[]'::jsonb)
      into entries_json
    from entries;

    with entry_scores as (
      select
        game.id, game.slug, game.creator_id,
        coalesce(nullif(profile.display_name, ''), profile.username, 'Creator') as creator_name,
        game.title, game.description, game.genre, game.art_style, game.game_language,
        game.cover_image, game.tags, game.plays_count, game.likes_count, game.player_mode,
        (select count(distinct liked.user_id)::integer from public.game_likes as liked
          where liked.game_id = game.id and liked.user_id <> game.creator_id) as real_likes,
        (select count(distinct score.user_id)::integer from public.game_scores as score
          where score.game_slug = game.slug and score.user_id <> game.creator_id) as distinct_players,
        (select count(distinct remix.creator_id)::integer from public.community_games as remix
          where remix.remixed_from_slug = game.slug and remix.slug <> game.slug
            and remix.status = 'published' and remix.remix_generation_id is not null
            and remix.creator_id <> game.creator_id) as valid_remixes
      from public.community_games as game
      left join public.profiles as profile on profile.id = game.creator_id
      where game.weekly_jam_id = selected_jam.id and game.status = 'published'
    ), scored_entries as (
      select entry_scores.*,
        (real_likes * 3 + distinct_players * 2 + valid_remixes * 2)::integer as jam_score
      from entry_scores
    ), creator_best as (
      select scored_entries.*,
        row_number() over (partition by creator_id order by jam_score desc, slug asc) as creator_rank
      from scored_entries
    ), winners as (
      select creator_best.*,
        row_number() over (order by jam_score desc, slug asc) as podium_rank
      from creator_best
      where creator_rank = 1
      order by jam_score desc, slug asc
      limit 3
    )
    select coalesce(jsonb_agg(to_jsonb(winners) - 'creator_rank' - 'podium_rank' order by podium_rank), '[]'::jsonb)
      into top_three_json
    from winners;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', jam.id,
    'slug', jam.slug,
    'title_ar', jam.title_ar,
    'title_en', jam.title_en,
    'starts_at', jam.starts_at,
    'ends_at', jam.ends_at,
    'winner_slugs', jam.winner_slugs
  ) order by jam.ends_at desc), '[]'::jsonb)
  into past_jams_json
  from (
    select id, slug, title_ar, title_en, starts_at, ends_at, winner_slugs
    from public.weekly_jams
    where status = 'completed'
    order by ends_at desc
    limit 12
  ) as jam;

  return jsonb_build_object(
    'jam', jam_json,
    'entries', entries_json,
    'top_three', top_three_json,
    'past_jams', past_jams_json
  );
end;
$$;

create or replace function public.save_weekly_jam(p_jam jsonb)
returns public.weekly_jams
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  saved_jam public.weekly_jams;
  requested_id uuid;
  requested_slug text := lower(trim(coalesce(p_jam ->> 'slug', '')));
  requested_status text := coalesce(p_jam ->> 'status', 'upcoming');
  requested_starts_at timestamptz;
  requested_ends_at timestamptz;
begin
  if auth.uid() is null or not public.has_admin_permission('can_edit_games') then
    raise exception 'Missing permission: can_edit_games.';
  end if;
  if jsonb_typeof(p_jam) <> 'object' then
    raise exception 'A Weekly Jam object is required.';
  end if;
  if requested_slug !~ '^[a-z0-9][a-z0-9-]{2,63}$' then
    raise exception 'Jam slug must contain 3 to 64 lowercase letters, numbers, or hyphens.';
  end if;
  if nullif(trim(p_jam ->> 'title_ar'), '') is null
     or nullif(trim(p_jam ->> 'title_en'), '') is null
     or nullif(trim(p_jam ->> 'theme_ar'), '') is null
     or nullif(trim(p_jam ->> 'theme_en'), '') is null then
    raise exception 'Arabic and English titles and themes are required.';
  end if;
  if requested_status not in ('upcoming', 'active', 'completed') then
    raise exception 'Invalid Weekly Jam status.';
  end if;
  begin
    requested_starts_at := (p_jam ->> 'starts_at')::timestamptz;
    requested_ends_at := (p_jam ->> 'ends_at')::timestamptz;
  exception when others then
    raise exception 'Valid start and end dates are required.';
  end;
  if requested_starts_at is null or requested_ends_at is null or requested_ends_at <= requested_starts_at then
    raise exception 'Jam end date must be later than its start date.';
  end if;
  if nullif(p_jam ->> 'id', '') is not null then
    begin
      requested_id := (p_jam ->> 'id')::uuid;
    exception when others then
      raise exception 'Invalid Weekly Jam id.';
    end;
    perform pg_advisory_xact_lock(hashtextextended(requested_id::text, 0));
    if exists (
      select 1 from public.weekly_jams
      where id = requested_id and status = 'completed' and finalized_at is not null
    ) then
      raise exception 'Finalized Weekly Jams cannot be edited.';
    end if;
    if requested_status = 'completed' and not exists (
      select 1 from public.weekly_jams
      where id = requested_id and status = 'completed' and finalized_at is not null
    ) then
      raise exception 'Use finalize_weekly_jam to complete a jam and award its prizes.';
    end if;
  else
    if requested_status = 'completed' then
      raise exception 'Use finalize_weekly_jam to complete a jam and award its prizes.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(requested_slug, 0));
  end if;

  perform pg_advisory_xact_lock(hashtextextended('weekly-jam-active-status', 0));
  if requested_id is not null and exists (
    select 1 from public.weekly_jams
    where id = requested_id and status = 'active'
  ) and requested_status <> 'active' then
    raise exception 'Finalize the active jam to close it and award its prizes.';
  end if;

  if requested_status = 'active' and exists (
    select 1 from public.weekly_jams as existing
    where existing.status = 'active'
      and (requested_id is null or existing.id <> requested_id)
  ) then
    raise exception 'Another Weekly Jam is active. Finalize it before activating a new jam.';
  end if;

  if requested_id is null then
    insert into public.weekly_jams (
      slug, title_ar, title_en, theme_ar, theme_en, rules_ar, rules_en,
      starts_at, ends_at, status, created_by
    ) values (
      requested_slug,
      trim(p_jam ->> 'title_ar'), trim(p_jam ->> 'title_en'),
      trim(p_jam ->> 'theme_ar'), trim(p_jam ->> 'theme_en'),
      coalesce(p_jam ->> 'rules_ar', ''), coalesce(p_jam ->> 'rules_en', ''),
      requested_starts_at, requested_ends_at, requested_status, auth.uid()
    ) returning * into saved_jam;
  else
    update public.weekly_jams
    set slug = requested_slug,
        title_ar = trim(p_jam ->> 'title_ar'),
        title_en = trim(p_jam ->> 'title_en'),
        theme_ar = trim(p_jam ->> 'theme_ar'),
        theme_en = trim(p_jam ->> 'theme_en'),
        rules_ar = coalesce(p_jam ->> 'rules_ar', ''),
        rules_en = coalesce(p_jam ->> 'rules_en', ''),
        starts_at = requested_starts_at,
        ends_at = requested_ends_at,
        status = requested_status
    where id = requested_id
    returning * into saved_jam;
    if saved_jam.id is null then
      raise exception 'Weekly Jam not found.';
    end if;
  end if;
  return saved_jam;
end;
$$;

create or replace function public.finalize_weekly_jam(p_jam_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  jam_row public.weekly_jams;
  winner record;
  winner_list text[] := array[]::text[];
  awarded_count integer := 0;
  inserted_count integer := 0;
begin
  if auth.uid() is null or not public.has_admin_permission('can_edit_games') then
    raise exception 'Missing permission: can_edit_games.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('weekly-jam-active-status', 0));
  select * into jam_row
  from public.weekly_jams
  where id = p_jam_id
  for update;
  if jam_row.id is null then
    raise exception 'Weekly Jam not found.';
  end if;

  if jam_row.status = 'completed' and jam_row.finalized_at is not null then
    return jsonb_build_object(
      'jam_id', jam_row.id,
      'winner_slugs', to_jsonb(jam_row.winner_slugs),
      'awarded_creators', 0,
      'already_finalized', true
    );
  end if;

  for winner in
    with entry_scores as (
      select
        game.slug,
        game.creator_id,
        (
          (select count(distinct liked.user_id)::integer from public.game_likes as liked
            where liked.game_id = game.id and liked.user_id <> game.creator_id) * 3
          + (select count(distinct score.user_id)::integer from public.game_scores as score
            where score.game_slug = game.slug and score.user_id <> game.creator_id) * 2
          + (select count(distinct remix.creator_id)::integer from public.community_games as remix
            where remix.remixed_from_slug = game.slug and remix.slug <> game.slug
              and remix.status = 'published' and remix.remix_generation_id is not null
              and remix.creator_id <> game.creator_id) * 2
        )::integer as jam_score
      from public.community_games as game
      where game.weekly_jam_id = jam_row.id
        and game.status = 'published'
    ), creator_best as (
      select entry_scores.*,
        row_number() over (partition by creator_id order by jam_score desc, slug asc) as creator_rank
      from entry_scores
    ), podium as (
      select creator_best.*,
        row_number() over (order by jam_score desc, slug asc) as rank_num
      from creator_best
      where creator_rank = 1
    )
    select slug, creator_id, rank_num
    from podium
    where rank_num <= 3
    order by rank_num
  loop
    winner_list := array_append(winner_list, winner.slug);
    insert into public.studio_credit_rewards (user_id, reward_key, credits_awarded, reason)
    values (
      winner.creator_id,
      'weekly_jam:' || jam_row.slug || ':rank' || winner.rank_num::text,
      1,
      'Top ' || winner.rank_num::text || ' creator in the Weekly Jam ' || jam_row.slug
    )
    on conflict (user_id, reward_key) do nothing;
    get diagnostics inserted_count = row_count;
    awarded_count := awarded_count + inserted_count;
  end loop;

  update public.weekly_jams
  set status = 'completed',
      winner_slugs = winner_list,
      finalized_at = coalesce(finalized_at, now())
  where id = jam_row.id
  returning * into jam_row;

  return jsonb_build_object(
    'jam_id', jam_row.id,
    'winner_slugs', to_jsonb(jam_row.winner_slugs),
    'awarded_creators', awarded_count,
    'already_finalized', false
  );
end;
$$;

create or replace function public.enforce_active_weekly_jam_entry()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  jam_status text;
  jam_starts_at timestamptz;
  jam_ends_at timestamptz;
  is_new_attachment boolean;
begin
  if tg_op = 'INSERT' then
    is_new_attachment := true;
  else
    is_new_attachment := old.weekly_jam_id is distinct from new.weekly_jam_id
      or (old.status is distinct from 'published' and new.status = 'published');
  end if;

  if new.weekly_jam_id is not null and is_new_attachment then
    select status, starts_at, ends_at
      into jam_status, jam_starts_at, jam_ends_at
    from public.weekly_jams
    where id = new.weekly_jam_id
    for share;

    if not found or jam_status <> 'active' or now() < jam_starts_at or now() >= jam_ends_at then
      raise exception 'Games can only enter a Weekly Jam while it is active.';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_active_weekly_jam_entry() from public, anon, authenticated;
drop trigger if exists trg_community_games_active_weekly_jam on public.community_games;
create trigger trg_community_games_active_weekly_jam
  before insert or update of weekly_jam_id, status on public.community_games
  for each row execute function public.enforce_active_weekly_jam_entry();

revoke all on function public.get_weekly_jam_spotlight(text) from public, anon, authenticated;
grant execute on function public.get_weekly_jam_spotlight(text) to anon, authenticated;
revoke all on function public.save_weekly_jam(jsonb) from public, anon, authenticated;
grant execute on function public.save_weekly_jam(jsonb) to authenticated;
revoke all on function public.finalize_weekly_jam(uuid) from public, anon, authenticated;
grant execute on function public.finalize_weekly_jam(uuid) to authenticated;