create extension if not exists "pgcrypto";

alter table public.community_games
  add column if not exists remixed_from_slug text,
  add column if not exists remixed_from_title text,
  add column if not exists remixed_from_author text,
  add column if not exists remix_count integer not null default 0,
  add column if not exists remix_generation_id uuid;

alter table public.studio_generation_logs
  add column if not exists generation_mode text not null default 'generate',
  add column if not exists source_slug text,
  add column if not exists remix_published_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'studio_generation_logs_generation_mode_check'
      and conrelid = 'public.studio_generation_logs'::regclass
  ) then
    alter table public.studio_generation_logs
      add constraint studio_generation_logs_generation_mode_check
      check (generation_mode in ('generate', 'remix')) not valid;
  end if;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'community_games_remix_count_nonnegative'
      and conrelid = 'public.community_games'::regclass
  ) then
    alter table public.community_games
      add constraint community_games_remix_count_nonnegative
      check (remix_count >= 0) not valid;
  end if;
end;
$$;

create index if not exists idx_community_games_remixed_from_slug
  on public.community_games (remixed_from_slug)
  where remixed_from_slug is not null;

create unique index if not exists idx_community_games_remix_generation_id
  on public.community_games (remix_generation_id)
  where remix_generation_id is not null;

create index if not exists idx_game_likes_game_id_user_id
  on public.game_likes (game_id, user_id);

create or replace function public.sync_community_game_remix_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  should_add_new_remix boolean := false;
  linked_generation_id uuid;
  existing_same_remix boolean := false;
begin
  if tg_op = 'DELETE' then
    if old.status = 'published'
       and old.remixed_from_slug is not null
       and old.remix_generation_id is not null
       and old.remixed_from_slug <> old.slug then
      update public.community_games
      set remix_count = greatest(remix_count - 1, 0)
      where slug = old.remixed_from_slug;
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'published'
       and old.remixed_from_slug is not null
       and old.remix_generation_id is not null
       and old.remixed_from_slug <> old.slug
       and (
         new.status <> 'published'
         or old.remixed_from_slug is distinct from new.remixed_from_slug
         or old.slug is distinct from new.slug
         or old.remix_generation_id is distinct from new.remix_generation_id
       ) then
      update public.community_games
      set remix_count = greatest(remix_count - 1, 0)
      where slug = old.remixed_from_slug;
    end if;
  end if;

  if tg_op = 'INSERT' then
    should_add_new_remix := new.status = 'published';
  elsif tg_op = 'UPDATE' then
    should_add_new_remix := new.status = 'published'
      and new.remix_generation_id is not null
      and (
        old.status <> 'published'
        or old.remixed_from_slug is distinct from new.remixed_from_slug
        or old.slug is distinct from new.slug
        or old.remix_generation_id is distinct from new.remix_generation_id
      );
  end if;

  if new.status = 'published'
     and new.remixed_from_slug is not null
     and new.remix_generation_id is null
     and pg_trigger_depth() <= 1 then
    if tg_op = 'INSERT' then
      raise exception 'A published remix must reference its completed Studio remix draft.';
    elsif old.status <> 'published'
       or old.remixed_from_slug is distinct from new.remixed_from_slug
       or old.slug is distinct from new.slug
       or old.remix_generation_id is distinct from new.remix_generation_id then
      raise exception 'A published remix must reference its completed Studio remix draft.';
    end if;
  end if;

  if should_add_new_remix
     and new.remixed_from_slug is not null
     and new.remixed_from_slug <> new.slug then
    if tg_op = 'UPDATE' then
      if old.status <> 'published'
         and old.slug = new.slug
         and old.remixed_from_slug = new.remixed_from_slug
         and old.remix_generation_id is not null
         and old.remix_generation_id = new.remix_generation_id then
        existing_same_remix := true;
      end if;
    end if;

    if not existing_same_remix then
      update public.studio_generation_logs
      set remix_published_at = now(), updated_at = now()
      where id = new.remix_generation_id
        and user_id = new.creator_id
        and status = 'completed'
        and generation_mode = 'remix'
        and source_slug = new.remixed_from_slug
        and remix_published_at is null
      returning id into linked_generation_id;

      if linked_generation_id is null then
        raise exception 'A published remix must use an unused completed Studio remix draft owned by its creator.';
      end if;
    end if;

    update public.community_games
    set remix_count = remix_count + 1
    where slug = new.remixed_from_slug
      and status = 'published'
    returning id into linked_generation_id;

    if linked_generation_id is null then
      raise exception 'A remix must reference an existing published parent game.';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.sync_community_game_remix_count() from public, anon, authenticated;
drop trigger if exists trg_community_games_sync_remix_count on public.community_games;
create trigger trg_community_games_sync_remix_count
  after insert or update or delete on public.community_games
  for each row execute function public.sync_community_game_remix_count();

create or replace function public.refresh_remix_count_after_parent_publish()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'published' then
    update public.community_games as parent
    set remix_count = (
      select count(*)::integer
      from public.community_games as remix
      where remix.remixed_from_slug = new.slug
        and remix.slug <> new.slug
        and remix.remix_generation_id is not null
        and remix.status = 'published'
    )
    where parent.id = new.id;
  end if;
  return new;
end;
$$;

revoke all on function public.refresh_remix_count_after_parent_publish() from public, anon, authenticated;
drop trigger if exists trg_community_games_refresh_remix_count on public.community_games;
create trigger trg_community_games_refresh_remix_count
  after update of status, slug on public.community_games
  for each row
  when (old.status is distinct from new.status or old.slug is distinct from new.slug)
  execute function public.refresh_remix_count_after_parent_publish();

update public.community_games as parent
set remix_count = (
  select count(*)::integer
  from public.community_games as remix
  where remix.remixed_from_slug = parent.slug
    and remix.slug <> parent.slug
    and remix.remix_generation_id is not null
    and remix.status = 'published'
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'community_games_remix_generation_id_fkey'
      and conrelid = 'public.community_games'::regclass
  ) then
    alter table public.community_games
      add constraint community_games_remix_generation_id_fkey
      foreign key (remix_generation_id)
      references public.studio_generation_logs(id)
      on delete set null
      not valid;
  end if;
end;
$$;

create table if not exists public.studio_draft_polishes (
  id uuid primary key default gen_random_uuid(),
  draft_id uuid not null references public.studio_generation_logs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  pass_number smallint not null check (pass_number between 1 and 2),
  status text not null default 'pending' check (status in ('pending', 'completed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (draft_id, pass_number)
);

create index if not exists idx_studio_draft_polishes_owner
  on public.studio_draft_polishes (user_id, draft_id);

alter table public.studio_draft_polishes enable row level security;
revoke all on public.studio_draft_polishes from public, anon, authenticated;
grant all on public.studio_draft_polishes to service_role;

create table if not exists public.studio_credit_rewards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reward_key text not null,
  credits_awarded integer not null check (credits_awarded between 1 and 3),
  reason text not null,
  created_at timestamptz not null default now(),
  unique (user_id, reward_key)
);

create index if not exists idx_studio_credit_rewards_user_created
  on public.studio_credit_rewards (user_id, created_at desc);

alter table public.studio_credit_rewards enable row level security;
revoke all on public.studio_credit_rewards from public, anon, authenticated;
grant select on public.studio_credit_rewards to authenticated;

drop policy if exists "Users can read their own Studio credit rewards" on public.studio_credit_rewards;
create policy "Users can read their own Studio credit rewards"
  on public.studio_credit_rewards for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.sync_and_get_studio_credits()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  game_record record;
  reward_key_value text;
  inserted_reward_id uuid;
  total_bonus integer := 0;
  monthly_bonus integer := 0;
  used_generations integer := 0;
  remaining_credits integer := 0;
  next_hint text;
  newly_awarded jsonb := '[]'::jsonb;
begin
  if current_user_id is null then
    raise exception 'Authentication is required to sync Studio credits.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(current_user_id::text, 0));

  insert into public.user_studio_quotas (user_id, used, max_generations)
  values (current_user_id, 0, 2)
  on conflict (user_id) do nothing;

  for game_record in
    select
      game.slug,
      count(distinct score.user_id)::integer as distinct_players,
      (
        select count(distinct likes.user_id)::integer
        from public.game_likes as likes
        where likes.game_id = game.id
          and likes.user_id <> game.creator_id
      ) as real_likes,
      (
        select count(distinct remix.creator_id)::integer
        from public.community_games as remix
        where remix.remixed_from_slug = game.slug
          and remix.slug <> game.slug
          and remix.status = 'published'
          and remix.remix_generation_id is not null
          and remix.creator_id <> game.creator_id
      ) as distinct_remixers
    from public.community_games as game
    left join public.game_scores as score
      on score.game_slug = game.slug
      and score.user_id <> current_user_id
    where game.creator_id = current_user_id
      and game.status = 'published'
    group by game.id, game.slug, game.creator_id
  loop
    if game_record.distinct_players >= 3
       or game_record.real_likes >= 5
       or game_record.distinct_remixers >= 1 then
      reward_key_value := 'engagement:' || game_record.slug || ':tier1';
      if (select coalesce(sum(credits_awarded), 0)::integer
          from public.studio_credit_rewards
          where user_id = current_user_id
            and reward_key like 'engagement:%'
            and created_at >= now() - interval '30 days') < 5 then
        inserted_reward_id := null;
        insert into public.studio_credit_rewards (user_id, reward_key, credits_awarded, reason)
        values (current_user_id, reward_key_value, 1, 'Published game reached its first community engagement milestone.')
        on conflict (user_id, reward_key) do nothing
        returning id into inserted_reward_id;
        if inserted_reward_id is not null then
          newly_awarded := newly_awarded || jsonb_build_array(reward_key_value);
        end if;
      end if;
    end if;

    if game_record.distinct_players >= 10 or game_record.real_likes >= 15 then
      reward_key_value := 'engagement:' || game_record.slug || ':tier2';
      if (select coalesce(sum(credits_awarded), 0)::integer
          from public.studio_credit_rewards
          where user_id = current_user_id
            and reward_key like 'engagement:%'
            and created_at >= now() - interval '30 days') < 5 then
        inserted_reward_id := null;
        insert into public.studio_credit_rewards (user_id, reward_key, credits_awarded, reason)
        values (current_user_id, reward_key_value, 1, 'Published game reached its second community engagement milestone.')
        on conflict (user_id, reward_key) do nothing
        returning id into inserted_reward_id;
        if inserted_reward_id is not null then
          newly_awarded := newly_awarded || jsonb_build_array(reward_key_value);
        end if;
      end if;
    end if;
  end loop;

  select coalesce(sum(credits_awarded), 0)::integer
    into total_bonus
  from public.studio_credit_rewards
  where user_id = current_user_id;

  select coalesce(sum(credits_awarded), 0)::integer
    into monthly_bonus
  from public.studio_credit_rewards
  where user_id = current_user_id
    and reward_key like 'engagement:%'
    and created_at >= now() - interval '30 days';

  select used into used_generations
  from public.user_studio_quotas
  where user_id = current_user_id;

  remaining_credits := greatest(2 + total_bonus - used_generations, 0);

  if monthly_bonus >= 5 then
    next_hint := 'monthly_cap_reached';
  elsif not exists (
    select 1 from public.community_games
    where creator_id = current_user_id and status = 'published'
  ) then
    next_hint := 'publish_a_game';
  elsif exists (
    select 1
    from public.community_games as game
    where game.creator_id = current_user_id
      and game.status = 'published'
      and not exists (
        select 1 from public.studio_credit_rewards as reward
        where reward.user_id = current_user_id
          and reward.reward_key = 'engagement:' || game.slug || ':tier1'
      )
  ) then
    next_hint := 'tier1_engagement';
  elsif exists (
    select 1
    from public.community_games as game
    where game.creator_id = current_user_id
      and game.status = 'published'
      and not exists (
        select 1 from public.studio_credit_rewards as reward
        where reward.user_id = current_user_id
          and reward.reward_key = 'engagement:' || game.slug || ':tier2'
      )
  ) then
    next_hint := 'tier2_engagement';
  else
    next_hint := 'all_milestones_reached';
  end if;

  return jsonb_build_object(
    'base_limit', 2,
    'used_generations', used_generations,
    'bonus_credits_earned', total_bonus,
    'remaining_credits', remaining_credits,
    'monthly_bonus_used', monthly_bonus,
    'monthly_bonus_cap', 5,
    'newly_awarded', newly_awarded,
    'next_milestone_hint', next_hint
  );
end;
$$;

revoke all on function public.sync_and_get_studio_credits() from public, anon, authenticated;
grant execute on function public.sync_and_get_studio_credits() to authenticated;

drop function if exists public.consume_studio_quota(uuid, integer);
create or replace function public.consume_studio_quota(p_user_id uuid, p_max integer)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_used integer;
  current_max integer;
  earned_bonus integer;
begin
  if p_user_id is null or p_max is distinct from 2 then
    raise exception 'Invalid Studio quota request';
  end if;

  insert into public.user_studio_quotas (user_id, used, max_generations)
  values (p_user_id, 0, 2)
  on conflict (user_id) do nothing;

  select coalesce(sum(credits_awarded), 0)::integer
    into earned_bonus
  from public.studio_credit_rewards
  where user_id = p_user_id;
  current_max := p_max + earned_bonus;

  update public.user_studio_quotas
  set used = used + 1, updated_at = now()
  where user_id = p_user_id and used < current_max
  returning used into current_used;

  if found then
    return jsonb_build_object(
      'allowed', true,
      'used', current_used,
      'max', current_max,
      'remaining', greatest(current_max - current_used, 0),
      'base_limit', p_max,
      'bonus_credits_earned', earned_bonus
    );
  end if;

  select used into current_used
  from public.user_studio_quotas
  where user_id = p_user_id;

  return jsonb_build_object(
    'allowed', false,
    'used', current_used,
    'max', current_max,
    'remaining', 0,
    'base_limit', p_max,
    'bonus_credits_earned', earned_bonus
  );
end;
$$;

revoke all on function public.consume_studio_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_studio_quota(uuid, integer) to service_role;