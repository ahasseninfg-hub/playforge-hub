create extension if not exists "pgcrypto";

create table if not exists public.radar_broadcast_log (
  id uuid primary key default gen_random_uuid(),
  item_key text not null unique check (char_length(trim(item_key)) between 3 and 200),
  category text not null check (category in ('free_game', 'ai_deal', 'ai_news')),
  title text not null,
  target_url text not null,
  telegram_sent boolean not null default false,
  discord_sent boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  sent_at timestamptz not null default now()
);

create index if not exists idx_radar_broadcast_log_category_sent_at
  on public.radar_broadcast_log (category, sent_at desc);

alter table public.radar_broadcast_log enable row level security;
revoke all on public.radar_broadcast_log from public, anon, authenticated;
grant all on public.radar_broadcast_log to service_role;

create or replace function public.get_recent_radar_broadcasts(p_limit integer default 20)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  current_limit integer := greatest(1, least(coalesce(p_limit, 20), 50));
  result jsonb;
begin
  if auth.uid() is null or not public.has_admin_permission('can_edit_games') then
    raise exception 'Missing permission: can_edit_games.';
  end if;

  select coalesce(jsonb_agg(to_jsonb(recent) order by recent.sent_at desc), '[]'::jsonb)
    into result
  from (
    select id, item_key, category, title, target_url,
           telegram_sent, discord_sent, metadata, sent_at
    from public.radar_broadcast_log
    order by sent_at desc
    limit current_limit
  ) as recent;

  return result;
end;
$$;

revoke all on function public.get_recent_radar_broadcasts(integer) from public, anon, authenticated;
grant execute on function public.get_recent_radar_broadcasts(integer) to authenticated;