create table if not exists public.user_studio_quotas (
  user_id uuid primary key references auth.users(id) on delete cascade,
  used integer not null default 0 check (used >= 0),
  max_generations integer not null default 2 check (max_generations = 2),
  updated_at timestamptz not null default now()
);

create table if not exists public.studio_generation_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'completed', 'failed')),
  model text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_studio_quotas enable row level security;
alter table public.studio_generation_logs enable row level security;

drop policy if exists "Users can read their own Studio quota" on public.user_studio_quotas;
create policy "Users can read their own Studio quota"
  on public.user_studio_quotas for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.user_studio_quotas from anon, authenticated;
grant select on public.user_studio_quotas to authenticated;
grant all on public.user_studio_quotas to service_role;
revoke all on public.studio_generation_logs from anon, authenticated;
grant all on public.studio_generation_logs to service_role;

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
begin
  if p_user_id is null or p_max is distinct from 2 then
    raise exception 'Invalid Studio quota request';
  end if;

  insert into public.user_studio_quotas (user_id, used, max_generations)
  values (p_user_id, 0, 2)
  on conflict (user_id) do nothing;

  update public.user_studio_quotas
  set used = used + 1, updated_at = now()
  where user_id = p_user_id and used < max_generations
  returning used, max_generations into current_used, current_max;

  if found then
    return jsonb_build_object(
      'allowed', true,
      'used', current_used,
      'max', current_max,
      'remaining', greatest(current_max - current_used, 0)
    );
  end if;

  select used, max_generations into current_used, current_max
  from public.user_studio_quotas
  where user_id = p_user_id;

  return jsonb_build_object(
    'allowed', false,
    'used', current_used,
    'max', current_max,
    'remaining', 0
  );
end;
$$;

drop function if exists public.refund_studio_quota(uuid);
create or replace function public.refund_studio_quota(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_used integer;
  current_max integer;
begin
  update public.user_studio_quotas
  set used = greatest(used - 1, 0), updated_at = now()
  where user_id = p_user_id
  returning used, max_generations into current_used, current_max;

  if not found then
    return jsonb_build_object('used', 0, 'max', 2, 'remaining', 2);
  end if;

  return jsonb_build_object(
    'used', current_used,
    'max', current_max,
    'remaining', greatest(current_max - current_used, 0)
  );
end;
$$;

revoke all on function public.consume_studio_quota(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_studio_quota(uuid, integer) to service_role;
revoke all on function public.refund_studio_quota(uuid) from public, anon, authenticated;
grant execute on function public.refund_studio_quota(uuid) to service_role;