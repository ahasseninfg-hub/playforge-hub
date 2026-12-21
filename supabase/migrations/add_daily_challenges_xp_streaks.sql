create extension if not exists "pgcrypto";

create table if not exists public.daily_challenge_plays (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  challenge_type text not null check (challenge_type in ('guess_game', 'daily_trivia')),
  puzzle_date date not null,
  puzzle_number integer not null check (puzzle_number >= 1),
  won boolean not null,
  attempts_used smallint not null check (attempts_used between 1 and 10),
  max_attempts smallint not null check (max_attempts between 1 and 10),
  xp_earned integer not null check (xp_earned between 0 and 500),
  result_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (user_id, challenge_type, puzzle_date)
);

create index if not exists idx_daily_challenge_plays_user_type_date
  on public.daily_challenge_plays (user_id, challenge_type, puzzle_date desc);

create table if not exists public.user_daily_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_xp integer not null default 0 check (total_xp >= 0),
  guess_current_streak integer not null default 0 check (guess_current_streak >= 0),
  guess_best_streak integer not null default 0 check (guess_best_streak >= 0),
  guess_wins integer not null default 0 check (guess_wins >= 0),
  guess_played integer not null default 0 check (guess_played >= 0),
  guess_last_date date,
  trivia_current_streak integer not null default 0 check (trivia_current_streak >= 0),
  trivia_best_streak integer not null default 0 check (trivia_best_streak >= 0),
  trivia_last_date date,
  updated_at timestamptz not null default now()
);

alter table public.daily_challenge_plays enable row level security;
alter table public.user_daily_profiles enable row level security;
revoke all on public.daily_challenge_plays from public, anon, authenticated;
revoke all on public.user_daily_profiles from public, anon, authenticated;
grant select on public.daily_challenge_plays to authenticated;
grant select on public.user_daily_profiles to authenticated;

drop policy if exists "Users can read their daily challenge plays" on public.daily_challenge_plays;
create policy "Users can read their daily challenge plays"
  on public.daily_challenge_plays for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can read their daily profile" on public.user_daily_profiles;
create policy "Users can read their daily profile"
  on public.user_daily_profiles for select
  to authenticated
  using (auth.uid() = user_id);

drop function if exists public.record_daily_challenge_result(text, date, integer, boolean, smallint, smallint, jsonb);

create or replace function public.record_daily_challenge_result_for_user(
  p_user_id uuid,
  p_challenge_type text,
  p_puzzle_date date,
  p_puzzle_number integer,
  p_won boolean,
  p_attempts_used smallint,
  p_max_attempts smallint,
  p_result_summary jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := p_user_id;
  existing_play public.daily_challenge_plays;
  daily_profile public.user_daily_profiles;
  last_recorded_date date;
  server_xp integer := 0;
  streak_bonus integer := 0;
  next_streak integer := 0;
  next_best_streak integer := 0;
  total_plays integer := 0;
  total_wins integer := 0;
  current_streak integer := 0;
  best_streak integer := 0;
  utc_today date := (now() at time zone 'UTC')::date;
  safe_summary jsonb := coalesce(p_result_summary, '{}'::jsonb);
begin
  if current_user_id is null then
    raise exception 'A verified user id is required to record a daily challenge result.';
  end if;
  if p_challenge_type is null or p_challenge_type not in ('guess_game', 'daily_trivia') then
    raise exception 'Invalid daily challenge type.';
  end if;
  if p_puzzle_date is null or p_puzzle_date < utc_today - 1 or p_puzzle_date > utc_today then
    raise exception 'Puzzle date is outside the allowed UTC window.';
  end if;
  if p_puzzle_number is null or p_puzzle_number < 1 then
    raise exception 'Puzzle number must be positive.';
  end if;
  if p_won is null
     or p_max_attempts is null or p_max_attempts not between 1 and 10
     or p_attempts_used is null or p_attempts_used not between 1 and p_max_attempts then
    raise exception 'Invalid daily challenge attempt count.';
  end if;
  if jsonb_typeof(safe_summary) <> 'object' or octet_length(safe_summary::text) > 4000 then
    raise exception 'Invalid daily challenge result summary.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text || ':' || p_challenge_type, 0));

  select max(puzzle_date) into last_recorded_date
  from public.daily_challenge_plays
  where user_id = current_user_id
    and challenge_type = p_challenge_type;
  if last_recorded_date is not null and p_puzzle_date < last_recorded_date then
    raise exception 'An older puzzle date cannot be recorded after a newer result.';
  end if;

  select * into existing_play
  from public.daily_challenge_plays
  where user_id = current_user_id
    and challenge_type = p_challenge_type
    and puzzle_date = p_puzzle_date;

  insert into public.user_daily_profiles (user_id)
  values (current_user_id)
  on conflict (user_id) do nothing;
  select * into daily_profile
  from public.user_daily_profiles
  where user_id = current_user_id
  for update;

  if existing_play.id is not null then
    select count(*)::integer,
           count(*) filter (where won)::integer
      into total_plays, total_wins
    from public.daily_challenge_plays
    where user_id = current_user_id and challenge_type = p_challenge_type;
    if p_challenge_type = 'guess_game' then
      current_streak := case
        when daily_profile.guess_last_date is null or daily_profile.guess_last_date < utc_today - 1 then 0
        else daily_profile.guess_current_streak
      end;
      best_streak := daily_profile.guess_best_streak;
    else
      current_streak := case
        when daily_profile.trivia_last_date is null or daily_profile.trivia_last_date < utc_today - 1 then 0
        else daily_profile.trivia_current_streak
      end;
      best_streak := daily_profile.trivia_best_streak;
    end if;
    return jsonb_build_object(
      'already_recorded', true,
      'xp_earned', existing_play.xp_earned,
      'total_xp', daily_profile.total_xp,
      'current_streak', current_streak,
      'best_streak', best_streak,
      'games_played', total_plays,
      'games_won', total_wins
    );
  end if;

  if p_challenge_type = 'guess_game' then
    server_xp := case
      when p_won then 40 + ((p_max_attempts - p_attempts_used) * 15)
      else 15
    end;
    if p_won then
      next_streak := case
        when daily_profile.guess_last_date = p_puzzle_date - 1 then daily_profile.guess_current_streak + 1
        else 1
      end;
      if next_streak >= 3 then
        streak_bonus := 10;
        server_xp := server_xp + streak_bonus;
      end if;
      next_best_streak := greatest(daily_profile.guess_best_streak, next_streak);
    else
      next_streak := 0;
      next_best_streak := daily_profile.guess_best_streak;
    end if;
    update public.user_daily_profiles
    set total_xp = total_xp + server_xp,
        guess_current_streak = next_streak,
        guess_best_streak = next_best_streak,
        guess_wins = guess_wins + case when p_won then 1 else 0 end,
        guess_played = guess_played + 1,
        guess_last_date = greatest(coalesce(guess_last_date, p_puzzle_date), p_puzzle_date),
        updated_at = now()
    where user_id = current_user_id
    returning * into daily_profile;
    current_streak := daily_profile.guess_current_streak;
    best_streak := daily_profile.guess_best_streak;
  else
    -- Daily Trivia shares the profile and idempotent play ledger; its XP formula is added with that challenge.
    if p_won then
      next_streak := case
        when daily_profile.trivia_last_date = p_puzzle_date - 1 then daily_profile.trivia_current_streak + 1
        else 1
      end;
      next_best_streak := greatest(daily_profile.trivia_best_streak, next_streak);
    else
      next_streak := 0;
      next_best_streak := daily_profile.trivia_best_streak;
    end if;
    update public.user_daily_profiles
    set trivia_current_streak = next_streak,
        trivia_best_streak = next_best_streak,
        trivia_last_date = greatest(coalesce(trivia_last_date, p_puzzle_date), p_puzzle_date),
        updated_at = now()
    where user_id = current_user_id
    returning * into daily_profile;
    current_streak := daily_profile.trivia_current_streak;
    best_streak := daily_profile.trivia_best_streak;
  end if;

  insert into public.daily_challenge_plays (
    user_id, challenge_type, puzzle_date, puzzle_number, won,
    attempts_used, max_attempts, xp_earned, result_summary
  ) values (
    current_user_id, p_challenge_type, p_puzzle_date, p_puzzle_number, p_won,
    p_attempts_used, p_max_attempts, server_xp, safe_summary
  ) returning * into existing_play;

  select count(*)::integer,
         count(*) filter (where won)::integer
    into total_plays, total_wins
  from public.daily_challenge_plays
  where user_id = current_user_id and challenge_type = p_challenge_type;

  return jsonb_build_object(
    'already_recorded', false,
    'xp_earned', server_xp,
    'total_xp', daily_profile.total_xp,
    'current_streak', current_streak,
    'best_streak', best_streak,
    'games_played', total_plays,
    'games_won', total_wins
  );
end;
$$;

create or replace function public.get_my_daily_profile()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  daily_profile public.user_daily_profiles;
  today_utc date := (now() at time zone 'UTC')::date;
  today_records jsonb := '[]'::jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required to read a daily profile.';
  end if;

  select * into daily_profile
  from public.user_daily_profiles
  where user_id = current_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'challenge_type', play.challenge_type,
    'puzzle_date', play.puzzle_date,
    'puzzle_number', play.puzzle_number,
    'won', play.won,
    'attempts_used', play.attempts_used,
    'max_attempts', play.max_attempts,
    'xp_earned', play.xp_earned
  ) order by play.challenge_type), '[]'::jsonb)
  into today_records
  from public.daily_challenge_plays as play
  where play.user_id = current_user_id and play.puzzle_date = today_utc;

  return jsonb_build_object(
    'total_xp', coalesce(daily_profile.total_xp, 0),
    'guess_current_streak', case
      when daily_profile.guess_last_date is null or daily_profile.guess_last_date < today_utc - 1 then 0
      else coalesce(daily_profile.guess_current_streak, 0)
    end,
    'guess_best_streak', coalesce(daily_profile.guess_best_streak, 0),
    'guess_wins', coalesce(daily_profile.guess_wins, 0),
    'guess_played', coalesce(daily_profile.guess_played, 0),
    'guess_last_date', daily_profile.guess_last_date,
    'trivia_current_streak', case
      when daily_profile.trivia_last_date is null or daily_profile.trivia_last_date < today_utc - 1 then 0
      else coalesce(daily_profile.trivia_current_streak, 0)
    end,
    'trivia_best_streak', coalesce(daily_profile.trivia_best_streak, 0),
    'trivia_last_date', daily_profile.trivia_last_date,
    'today_records', today_records
  );
end;
$$;

revoke all on function public.record_daily_challenge_result_for_user(uuid, text, date, integer, boolean, smallint, smallint, jsonb) from public, anon, authenticated;
grant execute on function public.record_daily_challenge_result_for_user(uuid, text, date, integer, boolean, smallint, smallint, jsonb) to service_role;
revoke all on function public.get_my_daily_profile() from public, anon, authenticated;
grant execute on function public.get_my_daily_profile() to authenticated;