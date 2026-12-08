-- PlayForge Hub: De-duplicate game play views per browser session.
-- Run once after schema.sql in Supabase SQL Editor.

create table if not exists public.game_play_views (
  game_id uuid not null references public.community_games(id) on delete cascade,
  session_key text not null check (char_length(session_key) between 8 and 128),
  viewed_at timestamptz not null default now(),
  primary key (game_id, session_key)
);

alter table public.game_play_views enable row level security;

create or replace function public.increment_game_plays(
  target_game_id uuid,
  session_key text default ''
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  updated_plays integer;
begin
  if char_length(coalesce(session_key, '')) between 8 and 128 then
    begin
      insert into public.game_play_views(game_id, session_key)
      values (target_game_id, session_key);
    exception when unique_violation then
      select plays_count
      into updated_plays
      from public.community_games
      where id = target_game_id
        and status = 'published';
      return coalesce(updated_plays, 0);
    end;
  end if;

  update public.community_games
  set plays_count = plays_count + 1
  where id = target_game_id
    and status = 'published'
  returning plays_count into updated_plays;

  return coalesce(updated_plays, 0);
end;
$$;

grant execute on function public.increment_game_plays(uuid, text) to anon, authenticated;
