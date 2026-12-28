create table if not exists public.saved_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  catalog text not null check (catalog in ('web_arcade', 'pc_official', 'mobile_official')),
  game_slug text not null check (
    game_slug = lower(btrim(game_slug))
    and char_length(game_slug) between 1 and 200
    and game_slug ~ '^[a-z0-9._-]+$'
  ),
  game_title text check (game_title is null or char_length(game_title) <= 200),
  game_cover_url text check (game_cover_url is null or char_length(game_cover_url) <= 2048),
  game_route text check (
    game_route is null
    or (
      char_length(game_route) <= 500
      and game_route ~ '^/(game|pc-game|mobile-games)/[a-z0-9._-]+$'
    )
  ),
  created_at timestamptz not null default now(),
  constraint saved_games_user_catalog_slug_unique unique (user_id, catalog, game_slug)
);

create index if not exists saved_games_user_created_idx
  on public.saved_games (user_id, created_at desc);
create index if not exists saved_games_catalog_slug_idx
  on public.saved_games (catalog, game_slug);

alter table public.saved_games enable row level security;
revoke all on public.saved_games from public, anon, authenticated;
grant select, insert, delete on public.saved_games to authenticated;

drop policy if exists "Users can read own saved games" on public.saved_games;
create policy "Users can read own saved games"
  on public.saved_games for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users can save games to own profile" on public.saved_games;
create policy "Users can save games to own profile"
  on public.saved_games for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own saved games" on public.saved_games;
create policy "Users can remove own saved games"
  on public.saved_games for delete to authenticated
  using (auth.uid() = user_id);

insert into public.saved_games (
  user_id,
  catalog,
  game_slug,
  game_title,
  game_cover_url,
  game_route,
  created_at
)
select
  bookmark.user_id,
  'web_arcade',
  lower(btrim(game.slug)),
  left(game.title_en, 200),
  left(game.cover_url, 2048),
  '/game/' || lower(btrim(game.slug)),
  bookmark.created_at
from public.game_bookmarks as bookmark
join public.external_games as game on game.id = bookmark.external_game_id
where game.slug = lower(btrim(game.slug))
  and char_length(btrim(game.slug)) between 1 and 200
  and btrim(game.slug) ~ '^[a-z0-9._-]+$'
on conflict (user_id, catalog, game_slug) do nothing;

drop policy if exists "Bookmarks are publicly readable" on public.game_bookmarks;
drop policy if exists "Users can read own bookmarks" on public.game_bookmarks;
create policy "Users can read own bookmarks"
  on public.game_bookmarks for select to authenticated
  using (auth.uid() = user_id);
revoke select on public.game_bookmarks from anon;
grant select on public.game_bookmarks to authenticated;

notify pgrst, 'reload schema';