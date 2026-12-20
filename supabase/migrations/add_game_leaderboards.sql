create extension if not exists "pgcrypto";

create table if not exists public.game_scores (
  id uuid primary key default gen_random_uuid(),
  game_slug text not null check (char_length(trim(game_slug)) between 1 and 120),
  user_id uuid not null references auth.users(id) on delete cascade,
  player_name text not null check (char_length(trim(player_name)) between 1 and 32),
  best_score integer not null check (best_score >= 0 and best_score <= 1000000000),
  updated_at timestamptz not null default now(),
  unique (game_slug, user_id)
);

create index if not exists idx_game_scores_slug_best
  on public.game_scores (game_slug, best_score desc, updated_at asc);

alter table public.game_scores enable row level security;
revoke all on public.game_scores from public, anon, authenticated;
grant select on public.game_scores to anon, authenticated;

drop policy if exists "Public can read game scores" on public.game_scores;
create policy "Public can read game scores"
  on public.game_scores for select
  to anon, authenticated
  using (true);

create or replace function public.submit_game_score(
  p_game_slug text,
  p_score integer,
  p_player_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  clean_game_slug text := trim(coalesce(p_game_slug, ''));
  profile_name text;
  metadata_name text;
  fallback_name text;
  clean_player_name text;
  previous_best integer;
  saved_best integer;
  is_new_best boolean;
  player_rank bigint;
begin
  if current_user_id is null then
    raise exception 'Authentication is required to submit a game score.';
  end if;
  if char_length(clean_game_slug) not between 1 and 120 then
    raise exception 'Game slug must contain between 1 and 120 characters.';
  end if;
  if p_score is null or p_score < 0 or p_score > 1000000000 then
    raise exception 'Score must be between 0 and 1000000000.';
  end if;

  select nullif(btrim(regexp_replace(display_name, '[[:cntrl:]]', '', 'g')), '')
    into profile_name
  from public.profiles
  where id = current_user_id;

  metadata_name := coalesce(
    auth.jwt() -> 'user_metadata' ->> 'display_name',
    auth.jwt() -> 'user_metadata' ->> 'full_name',
    auth.jwt() -> 'user_metadata' ->> 'name'
  );
  metadata_name := nullif(btrim(regexp_replace(coalesce(metadata_name, ''), '[[:cntrl:]]', '', 'g')), '');

  fallback_name := left(coalesce(nullif(split_part(coalesce(auth.jwt() ->> 'email', ''), '@', 1), ''), 'player'), 2) || '***';
  clean_player_name := nullif(btrim(regexp_replace(coalesce(p_player_name, ''), '[[:cntrl:]]', '', 'g')), '');
  if clean_player_name is null then
    clean_player_name := profile_name;
  end if;
  if clean_player_name is null then
    clean_player_name := metadata_name;
  end if;
  if clean_player_name is null then
    clean_player_name := fallback_name;
  end if;
  clean_player_name := left(clean_player_name, 32);

  select best_score into previous_best
  from public.game_scores
  where game_slug = clean_game_slug and user_id = current_user_id;
  is_new_best := not found or p_score > previous_best;

  insert into public.game_scores (game_slug, user_id, player_name, best_score)
  values (clean_game_slug, current_user_id, clean_player_name, p_score)
  on conflict (game_slug, user_id) do update
  set best_score = case
        when excluded.best_score > public.game_scores.best_score then excluded.best_score
        else public.game_scores.best_score
      end,
      player_name = case
        when excluded.player_name is distinct from public.game_scores.player_name then excluded.player_name
        else public.game_scores.player_name
      end,
      updated_at = case
        when excluded.best_score > public.game_scores.best_score then now()
        else public.game_scores.updated_at
      end
  returning best_score into saved_best;

  select count(*) + 1 into player_rank
  from public.game_scores
  where game_slug = clean_game_slug and best_score > saved_best;

  return jsonb_build_object(
    'best_score', saved_best,
    'is_new_best', is_new_best,
    'rank', player_rank
  );
end;
$$;

revoke all on function public.submit_game_score(text, integer, text) from public, anon, authenticated;
grant execute on function public.submit_game_score(text, integer, text) to authenticated;