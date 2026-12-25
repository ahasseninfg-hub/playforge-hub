create table if not exists public.developer_game_likes (
  game_submission_id uuid not null references public.game_submissions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (game_submission_id, user_id)
);

create table if not exists public.developer_game_comments (
  id uuid primary key default gen_random_uuid(),
  game_submission_id uuid not null references public.game_submissions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid references public.developer_game_comments(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  is_hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists developer_game_comments_public_page_idx
  on public.developer_game_comments (game_submission_id, parent_id, created_at desc)
  where is_hidden = false;

create table if not exists public.developer_game_comment_likes (
  comment_id uuid not null references public.developer_game_comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

create table if not exists public.developer_game_comment_reports (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.developer_game_comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  created_at timestamptz not null default now(),
  unique (comment_id, reporter_id)
);

create index if not exists developer_game_likes_game_idx
  on public.developer_game_likes (game_submission_id);
create index if not exists developer_game_comment_likes_comment_idx
  on public.developer_game_comment_likes (comment_id);

alter table public.developer_game_likes enable row level security;
alter table public.developer_game_comments enable row level security;
alter table public.developer_game_comment_likes enable row level security;
alter table public.developer_game_comment_reports enable row level security;

revoke all on public.developer_game_likes from public, anon, authenticated;
revoke all on public.developer_game_comments from public, anon, authenticated;
revoke all on public.developer_game_comment_likes from public, anon, authenticated;
revoke all on public.developer_game_comment_reports from public, anon, authenticated;

grant select, insert, delete on public.developer_game_likes to authenticated;
grant select, insert, update, delete on public.developer_game_comments to authenticated;
grant select, insert, delete on public.developer_game_comment_likes to authenticated;
grant select, insert on public.developer_game_comment_reports to authenticated;
grant select on public.developer_game_comments to anon;

create or replace function public.can_moderate_developer_game_comment(target_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(public.is_platform_owner(), false) or exists (
    select 1 from public.game_submissions submission
    where submission.id = target_submission_id
      and (
        (submission.platform = 'web' and public.has_admin_scope('manage_web_games'))
        or (submission.platform = 'pc' and public.has_admin_scope('manage_pc_games'))
        or (submission.platform = 'mobile' and public.has_admin_scope('manage_mobile_games'))
      )
  );
$$;
revoke all on function public.can_moderate_developer_game_comment(uuid) from public, anon, authenticated;
grant execute on function public.can_moderate_developer_game_comment(uuid) to authenticated;

drop policy if exists "Users can read their developer game likes" on public.developer_game_likes;
create policy "Users can read their developer game likes"
  on public.developer_game_likes for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can like approved developer games" on public.developer_game_likes;
create policy "Users can like approved developer games"
  on public.developer_game_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.developer_published_games submission
      where submission.id = game_submission_id
    )
  );
drop policy if exists "Users can remove their developer game likes" on public.developer_game_likes;
create policy "Users can remove their developer game likes"
  on public.developer_game_likes for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Public can read visible developer game comments" on public.developer_game_comments;
create policy "Public can read visible developer game comments"
  on public.developer_game_comments for select to anon, authenticated
  using (
    is_hidden = false
    and exists (
      select 1 from public.developer_published_games submission
      where submission.id = game_submission_id
    )
  );
drop policy if exists "Users can comment on approved developer games" on public.developer_game_comments;
create policy "Users can comment on approved developer games"
  on public.developer_game_comments for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.developer_published_games submission
      where submission.id = game_submission_id
    )
  );
drop policy if exists "Comment owners and game moderators can update developer comments" on public.developer_game_comments;
create policy "Comment owners and game moderators can update developer comments"
  on public.developer_game_comments for update to authenticated
  using (
    auth.uid() = user_id
    or public.can_moderate_developer_game_comment(game_submission_id)
  )
  with check (
    auth.uid() = user_id
    or public.can_moderate_developer_game_comment(game_submission_id)
  );
drop policy if exists "Comment owners and game moderators can delete developer comments" on public.developer_game_comments;
create policy "Comment owners and game moderators can delete developer comments"
  on public.developer_game_comments for delete to authenticated
  using (
    auth.uid() = user_id
    or public.can_moderate_developer_game_comment(game_submission_id)
  );

drop policy if exists "Users can read their developer comment likes" on public.developer_game_comment_likes;
create policy "Users can read their developer comment likes"
  on public.developer_game_comment_likes for select to authenticated
  using (auth.uid() = user_id);
drop policy if exists "Users can like visible developer comments" on public.developer_game_comment_likes;
create policy "Users can like visible developer comments"
  on public.developer_game_comment_likes for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.developer_game_comments comment
      join public.developer_published_games submission on submission.id = comment.game_submission_id
      where comment.id = comment_id and comment.is_hidden = false
    )
  );
drop policy if exists "Users can remove their developer comment likes" on public.developer_game_comment_likes;
create policy "Users can remove their developer comment likes"
  on public.developer_game_comment_likes for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Reporters can read their developer comment reports" on public.developer_game_comment_reports;
create policy "Reporters can read their developer comment reports"
  on public.developer_game_comment_reports for select to authenticated
  using (auth.uid() = reporter_id);
drop policy if exists "Users can report developer game comments" on public.developer_game_comment_reports;
create policy "Users can report developer game comments"
  on public.developer_game_comment_reports for insert to authenticated
  with check (
    auth.uid() = reporter_id
    and exists (
      select 1 from public.developer_game_comments comment
      where comment.id = comment_id and comment.is_hidden = false
    )
  );

create or replace function public.guard_developer_game_comment()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  can_moderate boolean;
begin
  can_moderate := public.can_moderate_developer_game_comment(new.game_submission_id);
  if tg_op = 'INSERT' then
    if auth.uid() is null or new.user_id <> auth.uid() then
      raise exception 'Comments must be created by their signed-in author.';
    end if;
    new.content := btrim(new.content);
    if char_length(new.content) not between 1 and 500 then
      raise exception 'Comments must contain between 1 and 500 characters.';
    end if;
    if new.is_hidden or not exists (
      select 1 from public.game_submissions submission
      where submission.id = new.game_submission_id and submission.status = 'approved'
    ) then
      raise exception 'Comments can only be added to approved games.';
    end if;
    new.created_at := now();
    new.updated_at := new.created_at;
    if new.parent_id is not null and not exists (
      select 1 from public.developer_game_comments parent
      where parent.id = new.parent_id
        and parent.game_submission_id = new.game_submission_id
        and parent.parent_id is null
        and parent.is_hidden = false
    ) then
      raise exception 'Replies must be attached to a visible top-level comment.';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(new.game_submission_id::text || new.user_id::text, 0));
    if exists (
      select 1 from public.developer_game_comments recent
      where recent.game_submission_id = new.game_submission_id
        and recent.user_id = new.user_id
        and recent.created_at > now() - interval '8 seconds'
    ) then
      raise exception 'Please wait before posting another comment.';
    end if;
    return new;
  end if;

  new.content := btrim(new.content);
  if char_length(new.content) not between 1 and 500 then
    raise exception 'Comments must contain between 1 and 500 characters.';
  end if;
  if not can_moderate and (
    auth.uid() is null or new.user_id <> auth.uid()
    or new.game_submission_id is distinct from old.game_submission_id
    or new.parent_id is distinct from old.parent_id
    or new.created_at is distinct from old.created_at
    or new.is_hidden is distinct from old.is_hidden
  ) then
    raise exception 'Comment owners may only edit their own comment text.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.guard_developer_game_comment() from public, anon, authenticated;
drop trigger if exists guard_developer_game_comment_trigger on public.developer_game_comments;
create trigger guard_developer_game_comment_trigger
  before insert or update on public.developer_game_comments
  for each row execute function public.guard_developer_game_comment();

create or replace function public.get_developer_game_engagement(target_submission_id uuid)
returns table (likes_count bigint, comments_count bigint, liked_by_viewer boolean)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    (select count(*) from public.developer_game_likes likes where likes.game_submission_id = submission.id),
    (select count(*) from public.developer_game_comments comment where comment.game_submission_id = submission.id and comment.is_hidden = false),
    exists (
      select 1 from public.developer_game_likes likes
      where likes.game_submission_id = submission.id and likes.user_id = auth.uid()
    )
  from public.game_submissions submission
  where submission.id = target_submission_id and submission.status = 'approved';
$$;

create or replace function public.toggle_developer_game_like(target_submission_id uuid)
returns table (likes_count bigint, liked_by_viewer boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to like a game.'; end if;
  if not exists (
    select 1 from public.game_submissions submission
    where submission.id = target_submission_id and submission.status = 'approved'
  ) then raise exception 'This developer game is not available.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_submission_id::text || auth.uid()::text, 1));
  if exists (
    select 1 from public.developer_game_likes likes
    where likes.game_submission_id = target_submission_id and likes.user_id = auth.uid()
  ) then
    delete from public.developer_game_likes likes
    where likes.game_submission_id = target_submission_id and likes.user_id = auth.uid();
  else
    insert into public.developer_game_likes (game_submission_id, user_id)
    values (target_submission_id, auth.uid())
    on conflict (game_submission_id, user_id) do nothing;
  end if;
  return query
    select count(*)::bigint, exists (
      select 1 from public.developer_game_likes likes
      where likes.game_submission_id = target_submission_id and likes.user_id = auth.uid()
    )
    from public.developer_game_likes likes
    where likes.game_submission_id = target_submission_id;
end;
$$;

create or replace function public.toggle_developer_comment_like(target_comment_id uuid)
returns table (likes_count bigint, liked_by_viewer boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_game_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in to like a comment.'; end if;
  select comment.game_submission_id into target_game_id
  from public.developer_game_comments comment
  join public.game_submissions submission on submission.id = comment.game_submission_id
  where comment.id = target_comment_id and comment.is_hidden = false and submission.status = 'approved';
  if target_game_id is null then raise exception 'This comment is not available.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(target_comment_id::text || auth.uid()::text, 2));
  if exists (
    select 1 from public.developer_game_comment_likes likes
    where likes.comment_id = target_comment_id and likes.user_id = auth.uid()
  ) then
    delete from public.developer_game_comment_likes likes
    where likes.comment_id = target_comment_id and likes.user_id = auth.uid();
  else
    insert into public.developer_game_comment_likes (comment_id, user_id)
    values (target_comment_id, auth.uid())
    on conflict (comment_id, user_id) do nothing;
  end if;
  return query
    select count(*)::bigint, exists (
      select 1 from public.developer_game_comment_likes likes
      where likes.comment_id = target_comment_id and likes.user_id = auth.uid()
    )
    from public.developer_game_comment_likes likes
    where likes.comment_id = target_comment_id;
end;
$$;

create or replace function public.get_developer_game_comments(
  target_submission_id uuid,
  target_offset integer default 0,
  target_limit integer default 10,
  target_sort text default 'newest'
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  visible_count bigint;
  root_count bigint;
  result_comments jsonb;
begin
  if not exists (
    select 1 from public.game_submissions submission
    where submission.id = target_submission_id and submission.status = 'approved'
  ) then
    return jsonb_build_object('total_count', 0, 'root_count', 0, 'comments', '[]'::jsonb);
  end if;

  select count(*) into visible_count
  from public.developer_game_comments comment
  where comment.game_submission_id = target_submission_id and comment.is_hidden = false;

  select count(*) into root_count
  from public.developer_game_comments comment
  where comment.game_submission_id = target_submission_id
    and comment.parent_id is null and comment.is_hidden = false;

  select coalesce(jsonb_agg(
    page.comment_json
    order by case when target_sort = 'top' then page.top_likes else 0 end desc, page.created_at desc
  ), '[]'::jsonb) into result_comments
  from (
    select jsonb_build_object(
      'id', root.id,
      'game_submission_id', root.game_submission_id,
      'user_id', root.user_id,
      'parent_id', root.parent_id,
      'content', root.content,
      'created_at', root.created_at,
      'updated_at', root.updated_at,
      'likes_count', root_likes.likes_count,
      'liked_by_viewer', exists (
        select 1 from public.developer_game_comment_likes own_like
        where own_like.comment_id = root.id and own_like.user_id = auth.uid()
      ),
      'user', jsonb_build_object('id', author.id, 'username', author.username, 'display_name', author.display_name, 'avatar_url', author.avatar_url),
      'replies', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', reply.id,
          'game_submission_id', reply.game_submission_id,
          'user_id', reply.user_id,
          'parent_id', reply.parent_id,
          'content', reply.content,
          'created_at', reply.created_at,
          'updated_at', reply.updated_at,
          'likes_count', reply_likes.likes_count,
          'liked_by_viewer', exists (
            select 1 from public.developer_game_comment_likes reply_own_like
            where reply_own_like.comment_id = reply.id and reply_own_like.user_id = auth.uid()
          ),
          'user', jsonb_build_object('id', reply_author.id, 'username', reply_author.username, 'display_name', reply_author.display_name, 'avatar_url', reply_author.avatar_url),
          'replies', '[]'::jsonb
        ) order by reply.created_at asc)
        from public.developer_game_comments reply
        join public.profiles reply_author on reply_author.id = reply.user_id
        cross join lateral (
          select count(*)::bigint as likes_count
          from public.developer_game_comment_likes likes
          where likes.comment_id = reply.id
        ) reply_likes
        where reply.parent_id = root.id and reply.is_hidden = false
      ), '[]'::jsonb)
    ) as comment_json,
    root.created_at,
    root_likes.likes_count as top_likes
    from public.developer_game_comments root
    join public.profiles author on author.id = root.user_id
    cross join lateral (
      select count(*)::bigint as likes_count
      from public.developer_game_comment_likes likes
      where likes.comment_id = root.id
    ) root_likes
    where root.game_submission_id = target_submission_id
      and root.parent_id is null and root.is_hidden = false
    order by
      case when target_sort = 'top' then root_likes.likes_count else 0 end desc,
      root.created_at desc
    limit greatest(1, least(coalesce(target_limit, 10), 10))
    offset greatest(coalesce(target_offset, 0), 0)
  ) page;

  return jsonb_build_object('total_count', visible_count, 'root_count', root_count, 'comments', result_comments);
end;
$$;

create or replace function public.get_developer_total_game_likes(target_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select count(*)::bigint
  from public.developer_game_likes likes
  join public.game_submissions submission on submission.id = likes.game_submission_id
  where submission.user_id = target_user_id and submission.status = 'approved';
$$;

revoke all on function public.get_developer_game_engagement(uuid) from public;
revoke all on function public.toggle_developer_game_like(uuid) from public, anon;
revoke all on function public.toggle_developer_comment_like(uuid) from public, anon;
revoke all on function public.get_developer_game_comments(uuid, integer, integer, text) from public;
revoke all on function public.get_developer_total_game_likes(uuid) from public;
grant execute on function public.get_developer_game_engagement(uuid) to anon, authenticated;
grant execute on function public.toggle_developer_game_like(uuid) to authenticated;
grant execute on function public.toggle_developer_comment_like(uuid) to authenticated;
grant execute on function public.get_developer_game_comments(uuid, integer, integer, text) to anon, authenticated;
grant execute on function public.get_developer_total_game_likes(uuid) to anon, authenticated;

notify pgrst, 'reload schema';