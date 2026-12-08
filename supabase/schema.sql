-- ============================================================================
-- PlayForge Hub — Complete PostgreSQL Schema, Triggers, RLS & RPC
-- Safe to run in Supabase SQL Editor (idempotent where possible)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text not null default '',
  created_at timestamptz not null default now()
);

-- Automatically create a profile with a clean unique username on user sign-up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_base text;
  clean_base text;
  final_username text;
  suffix text;
  display text;
begin
  raw_base := coalesce(
    new.raw_user_meta_data->>'username',
    new.raw_user_meta_data->>'preferred_username',
    split_part(coalesce(new.email, 'player'), '@', 1),
    'player'
  );

  clean_base := lower(regexp_replace(raw_base, '[^a-zA-Z0-9_]+', '_', 'g'));
  clean_base := trim(both '_' from clean_base);
  if length(clean_base) < 3 then
    clean_base := 'player_' || substring(replace(new.id::text, '-', ''), 1, 6);
  end if;
  clean_base := left(clean_base, 24);

  final_username := clean_base;
  if exists (select 1 from public.profiles where username = final_username) then
    suffix := substring(replace(new.id::text, '-', ''), 1, 5);
    final_username := left(clean_base, 18) || '_' || suffix;
  end if;

  display := coalesce(
    nullif(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'name', ''),
    nullif(new.raw_user_meta_data->>'display_name', ''),
    final_username
  );

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    final_username,
    display,
    coalesce(new.raw_user_meta_data->>'avatar_url', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. EXTERNAL GAMES (Curated Guides & Directory)
-- ----------------------------------------------------------------------------
create table if not exists public.external_games (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title_ar text not null,
  title_en text not null,
  summary_ar text not null,
  summary_en text not null,
  guide_ar text not null,
  guide_en text not null,
  tips_ar jsonb not null default '[]'::jsonb,
  tips_en jsonb not null default '[]'::jsonb,
  controls_json jsonb not null default '[]'::jsonb,
  external_url text not null,
  platform text not null check (char_length(trim(platform)) > 0),
  genre text not null,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  playtime_label text not null default '15-30 min',
  cover_url text not null default '',
  screenshots jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. COMMUNITY GAMES (AI Studio User Creations)
-- ----------------------------------------------------------------------------
create table if not exists public.community_games (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text not null default '',
  genre text not null,
  art_style text not null default 'Neon Cyberpunk',
  game_language text not null default 'en',
  html_code text not null check (octet_length(html_code) <= 512000),
  cover_image text not null default '',
  tags text[] not null default '{}',
  plays_count integer not null default 0,
  likes_count integer not null default 0,
  status text not null default 'published' check (status in ('published', 'flagged', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_games_creator on public.community_games(creator_id);
create index if not exists idx_community_games_status_created on public.community_games(status, created_at desc);

create or replace function public.set_community_game_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_community_games_updated_at on public.community_games;
create trigger trg_community_games_updated_at
  before update on public.community_games
  for each row execute function public.set_community_game_updated_at();

-- ----------------------------------------------------------------------------
-- 4. GAME LIKES (+ Automatic Likes Counter Sync)
-- ----------------------------------------------------------------------------
create table if not exists public.game_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_id uuid not null references public.community_games(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, game_id)
);

create or replace function public.sync_game_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.community_games
    set likes_count = likes_count + 1
    where id = new.game_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.community_games
    set likes_count = greatest(0, likes_count - 1)
    where id = old.game_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_game_likes_sync on public.game_likes;
create trigger trg_game_likes_sync
  after insert or delete on public.game_likes
  for each row execute function public.sync_game_likes_count();

-- ----------------------------------------------------------------------------
-- 5. GAME BOOKMARKS (Saved External Guides)
-- ----------------------------------------------------------------------------
create table if not exists public.game_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  external_game_id uuid not null references public.external_games(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, external_game_id)
);

-- ----------------------------------------------------------------------------
-- 6. GAME COMMENTS
-- ----------------------------------------------------------------------------
create table if not exists public.game_comments (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.community_games(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 500),
  created_at timestamptz not null default now()
);

create index if not exists idx_game_comments_game on public.game_comments(game_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 7. CREATOR FOLLOWS
-- ----------------------------------------------------------------------------
create table if not exists public.creator_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  following_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

-- ----------------------------------------------------------------------------
-- 8. GAME REPORTS
-- ----------------------------------------------------------------------------
create table if not exists public.game_reports (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.community_games(id) on delete cascade,
  reporter_id uuid references public.profiles(id) on delete set null,
  reason text not null check (char_length(trim(reason)) between 3 and 500),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 9. SAFE RPC: INCREMENT PLAYS WITHOUT GRANTING PUBLIC UPDATE
-- ----------------------------------------------------------------------------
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
      return (
        select plays_count
        from public.community_games
        where id = target_game_id
          and status = 'published'
      );
    end;
  end;

  update public.community_games
  set plays_count = plays_count + 1
  where id = target_game_id
    and status = 'published'
  returning plays_count into updated_plays;

  return coalesce(updated_plays, 0);
end;
$$;

grant execute on function public.increment_game_plays(uuid, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. STRICT ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.external_games enable row level security;
alter table public.community_games enable row level security;
alter table public.game_likes enable row level security;
alter table public.game_bookmarks enable row level security;
alter table public.game_comments enable row level security;
alter table public.creator_follows enable row level security;
alter table public.game_reports enable row level security;

-- profiles
drop policy if exists "Profiles are publicly readable" on public.profiles;
create policy "Profiles are publicly readable"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- external_games
drop policy if exists "External games are publicly readable" on public.external_games;
create policy "External games are publicly readable"
  on public.external_games for select
  using (true);

-- community_games
drop policy if exists "Published community games are publicly readable" on public.community_games;
create policy "Published community games are publicly readable"
  on public.community_games for select
  using (status = 'published' or auth.uid() = creator_id);

drop policy if exists "Authenticated users can publish own games" on public.community_games;
create policy "Authenticated users can publish own games"
  on public.community_games for insert
  to authenticated
  with check (auth.uid() = creator_id);

drop policy if exists "Creators can update own games" on public.community_games;
create policy "Creators can update own games"
  on public.community_games for update
  to authenticated
  using (auth.uid() = creator_id)
  with check (auth.uid() = creator_id);

drop policy if exists "Creators can delete own games" on public.community_games;
create policy "Creators can delete own games"
  on public.community_games for delete
  to authenticated
  using (auth.uid() = creator_id);

-- game_likes
drop policy if exists "Game likes are publicly readable" on public.game_likes;
create policy "Game likes are publicly readable"
  on public.game_likes for select
  using (true);

drop policy if exists "Authenticated users can like games" on public.game_likes;
create policy "Authenticated users can like games"
  on public.game_likes for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own likes" on public.game_likes;
create policy "Users can remove own likes"
  on public.game_likes for delete
  to authenticated
  using (auth.uid() = user_id);

-- game_bookmarks
drop policy if exists "Bookmarks are publicly readable" on public.game_bookmarks;
create policy "Bookmarks are publicly readable"
  on public.game_bookmarks for select
  using (true);

drop policy if exists "Authenticated users can bookmark external games" on public.game_bookmarks;
create policy "Authenticated users can bookmark external games"
  on public.game_bookmarks for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can remove own bookmarks" on public.game_bookmarks;
create policy "Users can remove own bookmarks"
  on public.game_bookmarks for delete
  to authenticated
  using (auth.uid() = user_id);

-- game_comments
drop policy if exists "Comments are publicly readable" on public.game_comments;
create policy "Comments are publicly readable"
  on public.game_comments for select
  using (true);

drop policy if exists "Authenticated users can create comments" on public.game_comments;
create policy "Authenticated users can create comments"
  on public.game_comments for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own comments" on public.game_comments;
create policy "Users can delete own comments"
  on public.game_comments for delete
  to authenticated
  using (auth.uid() = user_id);

-- creator_follows
drop policy if exists "Follows are publicly readable" on public.creator_follows;
create policy "Follows are publicly readable"
  on public.creator_follows for select
  using (true);

drop policy if exists "Authenticated users can follow creators" on public.creator_follows;
create policy "Authenticated users can follow creators"
  on public.creator_follows for insert
  to authenticated
  with check (auth.uid() = follower_id and follower_id <> following_id);

drop policy if exists "Users can unfollow creators" on public.creator_follows;
create policy "Users can unfollow creators"
  on public.creator_follows for delete
  to authenticated
  using (auth.uid() = follower_id);

-- game_reports
drop policy if exists "Anyone can submit a game report" on public.game_reports;
create policy "Anyone can submit a game report"
  on public.game_reports for insert
  to anon, authenticated
  with check (reporter_id is null or auth.uid() = reporter_id);

drop policy if exists "Reporters can view own reports" on public.game_reports;
create policy "Reporters can view own reports"
  on public.game_reports for select
  to authenticated
  using (auth.uid() = reporter_id);

-- Explicit PostgreSQL role grants (RLS policies enforce row-level access)
grant usage on schema public to anon, authenticated;

grant select on public.external_games to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;

grant select on public.community_games to anon, authenticated;
grant insert, update, delete on public.community_games to authenticated;

grant select on public.game_likes to anon, authenticated;
grant insert, delete on public.game_likes to authenticated;

grant select on public.game_bookmarks to anon, authenticated;
grant insert, delete on public.game_bookmarks to authenticated;

grant select on public.game_comments to anon, authenticated;
grant insert, delete on public.game_comments to authenticated;

grant select on public.creator_follows to anon, authenticated;
grant insert, delete on public.creator_follows to authenticated;

grant insert on public.game_reports to anon, authenticated;
grant select on public.game_reports to authenticated;

-- ----------------------------------------------------------------------------
-- 11. SEED EXTERNAL GAMES (30 Free 1-Click Browser Games)
-- ----------------------------------------------------------------------------
insert into public.external_games (
  slug, title_ar, title_en, summary_ar, summary_en, guide_ar, guide_en,
  tips_ar, tips_en, controls_json, external_url, platform, genre, difficulty,
  playtime_label, cover_url, screenshots, tags, created_at
)
values
(
  'krunker-io',
  'كرونكر (Krunker.io)',
  'Krunker.io',
  'لعبة تصويب منظور شخص أول فائقة السرعة تعمل مباشرة في المتصفح مع فئات أسلحة متعددة وحركة انزلاق بهلوانية.',
  'Ultra-fast browser FPS featuring pixelated arenas, distinct weapon classes, and skill-based slide-hopping movement.',
  'أتقن القفز المتتابع مع الانزلاق (Slide-Hopping) عبر النقر على Shift قبل الهبوط مباشرة للانطلاق بسرعة فائقة عبر الزوايا.',
  'Master slide-hopping by tapping Crouch just before touching the ground to carry high momentum around arena corners.',
  '["صوّب دائماً بمستوى الرأس عند مخارج الممرات.","جرّب فئة Triggerman أو Hunter حسب حجم الخريطة.","اضبط مجال الرؤية (FOV) وحساسية الماوس من الإعدادات."]'::jsonb,
  '["Keep crosshairs at head height when peeking corners.","Pick Triggerman for versatility or Hunter for quick-scope picks.","Tune FOV and mouse sensitivity in settings for crisp tracking."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Space"],"actionEn":"Jump","actionAr":"القفز"},{"keys":["Shift"],"actionEn":"Crouch / Slide","actionAr":"الانحناء والانزلاق"},{"keys":["Left Click","Right Click"],"actionEn":"Shoot / Aim","actionAr":"إطلاق النار / التصويب"},{"keys":["R"],"actionEn":"Reload","actionAr":"إعادة التلقيم"}]'::jsonb,
  'https://krunker.io/',
  'Web',
  'Action',
  'Medium',
  '10-25 min',
  'https://assets.krunker.io/promo/og_1200x630.jpg',
  '["https://assets.krunker.io/promo/og_1200x630.jpg"]'::jsonb,
  array['fps', 'arena', 'multiplayer', 'free']::text[],
  '2026-02-20T10:00:00Z'::timestamptz
),
(
  'shell-shockers',
  'شيل شوكرز (Shell Shockers)',
  'Shell Shockers',
  'لعبة تصويب جماعية ثلاثية الأبعاد بالمتصفح تتحكم فيها ببيضة مسلحة بسبعة أسلحة متنوعة.',
  'Chaotic multiplayer 3D egg shooter in the browser with seven distinct weapons and instant arena matchmaking.',
  'استخدم الحواجز بذكاء ولا تبقَ في المساحات المكشوفة؛ أعد التلقيم خلف ساتر واستفد من القنابل لإخراج الخصوم.',
  'Use arena cover carefully because your egg shell cracks fast in open lanes. Reload safely behind walls and toss grenades to clear rooms.',
  '["أعد التلقيم (R) دائماً خلف ساتر.","استخدم القنابل (Q) في الغرف الضيقة.","تحرّك بشكل جانبي متعرج أمام القناصين."]'::jsonb,
  '["Always reload behind cover with R.","Toss grenades with Q to flush opponents out.","Strafe unpredictably between shots."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Space"],"actionEn":"Jump","actionAr":"القفز"},{"keys":["Left Click","Shift"],"actionEn":"Fire / Aim","actionAr":"الإطلاق / التصويب"},{"keys":["Q"],"actionEn":"Throw Grenade","actionAr":"رمي قنبلة"},{"keys":["E"],"actionEn":"Switch Weapon","actionAr":"تبديل السلاح"}]'::jsonb,
  'https://shellshock.io/',
  'Web',
  'Action',
  'Medium',
  '10-20 min',
  'https://www.shellshock.io/img/previewImage_shellShockers.webp',
  '["https://www.shellshock.io/img/previewImage_shellShockers.webp"]'::jsonb,
  array['fps', 'multiplayer', 'arena', 'free']::text[],
  '2026-02-19T10:00:00Z'::timestamptz
),
(
  'deadshot-io',
  'ديدشوت (Deadshot.io)',
  'Deadshot.io',
  'لعبة تصويب تكتيكية سريعة بالمتصفح برسوم نظيفة ومواجهات فرق وحلبات مباشرة دون تحميل.',
  'Snappy tactical browser FPS with crisp low-poly maps, tight gunplay, and instant multiplayer lobbies.',
  'سيطر على نقاط الارتفاع والممرات الضيقة، وبدّل بين البندقية الرئيسية والمسدس الثانوي عند نفاد الذخيرة وسط الاشتباك.',
  'Hold high-ground angles and swap cleanly to your sidearm instead of reloading mid-duel.',
  '["بدّل للسلاح الثانوي بسرعة إذا فرغ المخزن.","راقب الرادار لمعرفة مواقع القتال النشطة.","توقف لجزء من الثانية عند القنص لثبات الطلقة."]'::jsonb,
  '["Swap to your secondary weapon to finish low-HP foes.","Read teammate positions to anticipate enemy flanks.","Pause briefly while scoping sniper shots for accuracy."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Left Click","Right Click"],"actionEn":"Shoot / ADS","actionAr":"إطلاق / تصويب"},{"keys":["Space"],"actionEn":"Jump","actionAr":"قفز"},{"keys":["Shift"],"actionEn":"Crouch / Slide","actionAr":"انحناء"}]'::jsonb,
  'https://deadshot.io/',
  'Web',
  'Action',
  'Medium',
  '10-20 min',
  'https://deadshot.io/promo/thumbnail.png',
  '["https://deadshot.io/promo/thumbnail.png"]'::jsonb,
  array['tactical', 'fps', 'multiplayer', 'shooter']::text[],
  '2026-02-18T10:00:00Z'::timestamptz
),
(
  '1v1-lol',
  '1v1.LOL (بناء وقتال)',
  '1v1.LOL',
  'ساحة باتل رويال وتحديات بناء وتصويب فورية في المتصفح لاختبار سرعة البناء والدقة ضد اللاعبين.',
  'Instant browser battle-royale and build-fight arena testing rapid ramp building, edits, and shotgun duels.',
  'ابنِ جداراً ومنحدراً فور تعرضك لإطلاق النار لتحصل على أفضلية الارتفاع، ثم افتح تعديل البناء (Edit) لتسديد ضربة مفاجئة.',
  'Drop walls and ramps the instant shots ring out to take high ground, then edit clean windows for shotgun peaks.',
  '["خصّص أزرار الجدار والمنحدر لتكون قريبة من WASD.","تدرّب في وضع Freebuild قبل الدخول لتحديات 1v1.","استخدم البندقية القريبة عند اقتحام الصناديق."]'::jsonb,
  '["Bind walls and ramps close to WASD for muscle memory.","Warm up edits in Freebuild mode.","Switch from AR pressure to shotgun up close."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Z","X","C"],"actionEn":"Build Wall / Floor / Ramp","actionAr":"بناء جدار / أرضية / منحدر"},{"keys":["G"],"actionEn":"Edit Structure","actionAr":"تعديل البناء"},{"keys":["Left Click"],"actionEn":"Shoot / Place","actionAr":"إطلاق / وضع"}]'::jsonb,
  'https://1v1.lol/',
  'Web',
  'Action',
  'Hard',
  '10-25 min',
  '',
  '[]'::jsonb,
  array['battle-royale', 'building', '1v1', 'shooter']::text[],
  '2026-02-17T10:00:00Z'::timestamptz
),
(
  'suroi-io',
  'سوروي (Suroi.io)',
  'Suroi.io',
  'لعبة باتل رويال ثنائية الأبعاد مفتوحة المصدر وسريعة الإيقاع في المتصفح مع أسلحة ودروع وعاصفة متقلصة.',
  'Open-source 2D browser battle royale featuring loot crates, scopes, armor, and frantic shrinking-zone skirmishes.',
  'اكسر الصناديق والبراميل مبكراً لجمع الأسلحة والدروع والعدسات المكبرة التي توسّع مجال رؤيتك للخريطة.',
  'Smash crates immediately after landing to grab armor, scopes for wider map vision, and healing items before the gas closes.',
  '["التقط العدسات المكبرة (Scopes) لزيادة مدى الرؤية فوراً.","احذر من البراميل المتفجرة القريبة أثناء القتال.","تحرّك دائماً مع حافة المنطقة الآمنة."]'::jsonb,
  '["Equip higher-tier scopes early to spot rivals first.","Watch out for explosive red barrels during firefights.","Use trees and rocks as cover while reloading."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Mouse"],"actionEn":"Aim & Shoot","actionAr":"التصويب والإطلاق"},{"keys":["F"],"actionEn":"Loot / Interact","actionAr":"جمع / تفاعل"},{"keys":["R"],"actionEn":"Reload","actionAr":"إعادة التلقيم"}]'::jsonb,
  'https://suroi.io/',
  'Web',
  'Action',
  'Medium',
  '5-15 min',
  '',
  '[]'::jsonb,
  array['battle-royale', '2d', 'survival', 'multiplayer']::text[],
  '2026-02-16T10:00:00Z'::timestamptz
),
(
  'smash-karts',
  'سماش كارتس (Smash Karts)',
  'Smash Karts',
  'حلبة سباق وقتال سيارات ثلاثية الأبعاد عبر المتصفح تجمع فيها الصناديق لإطلاق الصواريخ والألغام على المنافسين.',
  'Colorful 3D multiplayer kart battle arena where you drift around courses, snag mystery weapons, and blast rivals.',
  'اجمع الصناديق المضيئة باستمرار للحصول على صواريخ أو ألغام، واستغل المنحدرات لتفادي الكمائن.',
  'Keep sweeping mystery item boxes to stay armed with homing rockets or mines while drifting cleanly off ramps.',
  '["انتظر انتهاء درع الخصم قبل إطلاق الصاروخ.","ازرع الألغام قرب المنعطفات الضيقة.","استمر بالحركة الدائمة لتفادي الرشاشات."]'::jsonb,
  '["Hold rockets until enemy shields fade.","Drop mines right around tight corners.","Never park stationary in the center lane."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Drive & Steer","actionAr":"القيادة والتوجيه"},{"keys":["Space"],"actionEn":"Fire Weapon","actionAr":"إطلاق السلاح"}]'::jsonb,
  'https://smashkarts.io/',
  'Web',
  'Arcade',
  'Easy',
  '10-15 min',
  'https://smashkarts.io/images/SmashKartsBackground.jpg',
  '["https://smashkarts.io/images/SmashKartsBackground.jpg"]'::jsonb,
  array['kart', 'multiplayer', 'combat', 'racing']::text[],
  '2026-02-15T10:00:00Z'::timestamptz
),
(
  'slow-roads',
  'الطرق الهادئة (Slow Roads)',
  'Slow Roads',
  'رحلة قيادة لا نهائية ومريحة عبر مناظر طبيعية مولّدة تلقائياً، تتيح لك الاسترخاء وتبديل الطقس والوقت.',
  'Meditative endless driving escape through procedurally generated hills, coastlines, and seasons in your browser.',
  'استمتع بالقيادة السلسة عبر التلال والمنعطفات، وبدّل الطقس أو الكوكب أو فعّل القيادة التلقائية عبر زر F.',
  'Cruise endless procedural roads at your own pace, switch seasons/biomes anytime, or toggle auto-drive with F.',
  '["اضغط F لتفعيل القيادة التلقائية.","اضغط R للعودة الفورية للطريق.","جرّب تبديل الطقس والمركبات من الأعلى."]'::jsonb,
  '["Toggle auto-drive with F for pure scenic cruising.","Tap R to snap smoothly back onto the road.","Switch seasons and vehicles from the HUD."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Drive & Steer","actionAr":"القيادة والتوجيه"},{"keys":["Space"],"actionEn":"Handbrake","actionAr":"فرامل اليد"},{"keys":["F"],"actionEn":"Auto-Drive","actionAr":"قيادة تلقائية"},{"keys":["R"],"actionEn":"Reset Road","actionAr":"العودة للطريق"}]'::jsonb,
  'https://slowroads.io/',
  'Web',
  'Arcade',
  'Easy',
  '15-30 min',
  'https://slowroads.io/meta-winter-01.jpg',
  '["https://slowroads.io/meta-winter-01.jpg"]'::jsonb,
  array['zen', 'driving', 'procedural', 'relaxing']::text[],
  '2026-02-14T10:00:00Z'::timestamptz
),
(
  'polytrack',
  'بولي تراك (PolyTrack)',
  'PolyTrack',
  'لعبة سباق سريعة ثلاثية الأبعاد مستوحاة من TrackMania مع حلقات بهلوانية ومحرر مسارات ومنافسة الزمن.',
  'Sleek low-poly 3D time-trial racer inspired by TrackMania, featuring loops, ghost replays, and a track editor.',
  'خفّف البنزين لحظة قبل المنعطفات الضيقة للحفاظ على الثبات، واضغط R لإعادة المحاولة الفورية لتحطيم الزمن.',
  'Feather throttle slightly before sharp hairpins to keep clean exit speed, and press R for instant zero-wait restarts.',
  '["ادخل الحلقات والمنحدرات بالسيارة مستقيمة.","تعلّم خطوط القطع من الشبح الأسرع.","صمّم مساراتك الخاصة في المحرر."]'::jsonb,
  '["Align straight before entering loops and ramps.","Follow ghost replays to optimize corner lines.","Build custom tracks in the built-in editor."]'::jsonb,
  '[{"keys":["W","↑"],"actionEn":"Accelerate","actionAr":"تسارع"},{"keys":["S","↓"],"actionEn":"Brake / Reverse","actionAr":"فرامل / رجوع"},{"keys":["A","D"],"actionEn":"Steer","actionAr":"توجيه"},{"keys":["R"],"actionEn":"Quick Restart","actionAr":"إعادة فورية"}]'::jsonb,
  'https://www.kodub.com/apps/polytrack',
  'Web',
  'Arcade',
  'Medium',
  '15-30 min',
  'https://img.itch.zone/aW1nLzI2MDUxNTMzLnBuZw==/original/AEnurg.png',
  '["https://img.itch.zone/aW1nLzI2MDUxNTMzLnBuZw==/original/AEnurg.png"]'::jsonb,
  array['racing', 'time-trial', '3d', 'track-editor']::text[],
  '2026-02-13T10:00:00Z'::timestamptz
),
(
  'drift-hunters',
  'دريفت هنترز (Drift Hunters)',
  'Drift Hunters',
  'لعبة تفحيط وتعديل سيارات ثلاثية الأبعاد بالمتصفح تتيح لك تخصيص التيربو والمحرك وجمع نقاط الانجراف.',
  '3D browser car drifting simulator with deep tuning upgrades, multiple tracks, and long drift-combo multipliers.',
  'ابدأ بسيارة متوازنة، واطوّل مدة الانجراف عبر موازنة التوجيه العكسي مع فرامل اليد للحصول على مضاعفات نقاط ضخمة.',
  'Chain smooth counter-steered drifts across sweeping bends without spinning out to build massive point multipliers for upgrades.',
  '["طوّر التيربو وناقل الحركة أولاً لزيادة السيطرة.","حافظ على الانجراف متصلاً دون الاصطدام بالحواجز.","جرّب ضبط زوايا الإطارات من قائمة Tuning."]'::jsonb,
  '["Upgrade turbo and weight reduction early.","Keep combos alive without hitting walls.","Adjust brake balance and camber in Tuning."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Drive & Countersteer","actionAr":"القيادة والتوجيه"},{"keys":["Space"],"actionEn":"Handbrake Drift","actionAr":"فرامل اليد للانجراف"},{"keys":["C"],"actionEn":"Change Camera","actionAr":"تبديل الكاميرا"}]'::jsonb,
  'https://www.crazygames.com/game/drift-hunters',
  'Web',
  'Arcade',
  'Medium',
  '15-30 min',
  '',
  '[]'::jsonb,
  array['drifting', 'cars', '3d', 'tuning']::text[],
  '2026-02-12T10:00:00Z'::timestamptz
),
(
  'hexgl',
  'هيكس جي إل (HexGL)',
  'HexGL',
  'سباق مركبات مستقبلية فائق السرعة مبني بتقنية WebGL ومستوحى من Wipeout بأجواء إلكترونية مذهلة.',
  'Futuristic anti-gravity WebGL browser racer inspired by Wipeout & F-Zero with glowing neon tracks.',
  'استخدم المكابح الهوائية الجانبية (Q / E) في المنعطفات الحادة لتجنب الارتطام بجدران المضمار والحفاظ على سرعتك القصوى.',
  'Use side airbrakes on tight futuristic hairpins to keep your hull off the walls and protect your boost speed.',
  '["مرّ فوق منصات التسريع الزرقاء باستمرار.","استخدم Q و E للالتفاف الحاد.","راقب درع المركبة في الحواف الضيقة."]'::jsonb,
  '["Hit glowing speed pads down straightaways.","Tap airbrakes gently instead of slamming into walls.","Keep ship alignment centered after jumps."]'::jsonb,
  '[{"keys":["↑","↓"],"actionEn":"Thrust / Brake","actionAr":"الدفع / الكبح"},{"keys":["←","→"],"actionEn":"Steer Ship","actionAr":"توجيه المركبة"},{"keys":["Q","E"],"actionEn":"Left / Right Airbrake","actionAr":"مكابح هوائية"}]'::jsonb,
  'https://hexgl.bkcore.com/play/',
  'Web',
  'Sci-Fi',
  'Medium',
  '5-15 min',
  '',
  '[]'::jsonb,
  array['webgl', 'sci-fi', 'futuristic', 'racing']::text[],
  '2026-02-11T10:00:00Z'::timestamptz
),
(
  'bloxd-io',
  'بلوكسد (Bloxd.io)',
  'Bloxd.io',
  'عالم مكعبات جماعي مجاني بالمتصفح يضم أوضاع الباركور والبقاء والبناء الحر وحروب السرير (BedWars).',
  'Multiplayer browser voxel sandbox packed with parkour obbies, survival worlds, creative building, and BedWars.',
  'ابدأ بأوضاع BloxdHop لتطوير دقة القفز على المكعبات، أو انضم لسيرفرات البقاء والقتال الجماعي دون أي تسجيل إلزامي.',
  'Jump straight into BloxdHop parkour runs to dial in momentum jumps, or team up in BedWars and Survival servers instantly.',
  '["اضغط Shift للانحناء على حواف المكعبات دون سقوط.","جرّب وضع EvilTower أو CubeWarfare للتنوع.","اجمع الموارد مبكراً قبل حلول التحديات."]'::jsonb,
  '["Hold Shift at block edges to avoid slipping off.","Try BloxdHop, BedWars, and Survival modes.","Keep blocks in your hotbar for emergency saves."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Space"],"actionEn":"Jump","actionAr":"قفز"},{"keys":["Left Click","Right Click"],"actionEn":"Break / Place Block","actionAr":"كسر / وضع مكعب"},{"keys":["Shift"],"actionEn":"Crouch / Sprint","actionAr":"انحناء"}]'::jsonb,
  'https://bloxd.io/',
  'Web',
  'Platformer',
  'Easy',
  '15-45 min',
  'https://bloxd.io/textures/miscImages/bloxd_io_free_online_games.jpg',
  '["https://bloxd.io/textures/miscImages/bloxd_io_free_online_games.jpg"]'::jsonb,
  array['voxel', 'parkour', 'sandbox', 'multiplayer']::text[],
  '2026-02-10T10:00:00Z'::timestamptz
),
(
  'minecraft-classic',
  'ماينكرافت كلاسيك (Minecraft Classic)',
  'Minecraft Classic',
  'النسخة الرسمية المجانية في المتصفح من ماينكرافت الكلاسيكية (2009) للبناء الحر بالمكعبات ومشاركة رابط العالم.',
  'The official free browser edition of 2009 Minecraft Creative mode—build voxel worlds instantly and invite friends via link.',
  'اختر المكعبات بالأرقام 1-9 واضغط B لفتح حقيبة المكعبات الكاملة؛ كما يمكنك نسخ رابط الغرفة ودعوة أصدقائك للبناء معاً.',
  'Select blocks with 1-9 or press B for the full classic inventory, and copy the session invite link to build collaboratively in seconds.',
  '["اضغط B لعرض كل أنواع المكعبات المتاحة.","اضغط Right Click للتبديل بين وضع البناء والهدم.","اضغط R لإعادة موقعك فوق الخريطة."]'::jsonb,
  '["Press B to open the complete classic block palette.","Right Click toggles between placing and breaking.","Press Enter to save a respawn point."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move","actionAr":"الحركة"},{"keys":["Space"],"actionEn":"Jump","actionAr":"قفز"},{"keys":["B"],"actionEn":"Block Inventory","actionAr":"قائمة المكعبات"},{"keys":["1","9"],"actionEn":"Hotbar Slots","actionAr":"شريط الأدوات"}]'::jsonb,
  'https://classic.minecraft.net/',
  'Web',
  'Platformer',
  'Easy',
  '15-60 min',
  '',
  '[]'::jsonb,
  array['sandbox', 'voxel', 'creative', 'official']::text[],
  '2026-02-09T10:00:00Z'::timestamptz
),
(
  'celeste-classic',
  'سيليست كلاسيك (Celeste Classic PICO-8)',
  'Celeste Classic (PICO-8)',
  'النسخة الرسمية المجانية لمتصفح PICO-8 من لعبة المنصات الدقيقة سيليست؛ تسلق الجبل بالقفز والاندفاع الهوائي.',
  'Official free PICO-8 browser edition of the razor-sharp precision platformer—master wall-jumps and air-dashes up Mount Celeste.',
  'تعتمد على القفز والتسلق والاندفاع الهوائي في 8 اتجاهات؛ يتجدد الاندفاع عند ملامسة الأرض أو البلورات الخضراء.',
  'Combine wall-clinging with an eight-directional air dash that refreshes upon touching solid ground or green crystals.',
  '["استخدم الاندفاع القطري للأعلى لتجاوز الفجوات الواسعة.","راقب المسار الآمن قبل مطاردة الفراولة الاختيارية.","اقفز من قمة النوابض لاكتساب ارتفاع مضاعف."]'::jsonb,
  '["Use diagonal up-dashes for max height and distance.","Map safe landings before chasing optional berries.","Jump at the peak of spring blocks for extra boost."]'::jsonb,
  '[{"keys":["←","→"],"actionEn":"Move","actionAr":"التحرك"},{"keys":["C","Z"],"actionEn":"Jump / Wall Jump","actionAr":"القفز / قفز الجدران"},{"keys":["X"],"actionEn":"Air Dash","actionAr":"الاندفاع الهوائي"}]'::jsonb,
  'https://www.lexaloffle.com/bbs/?tid=2145',
  'Web',
  'Platformer',
  'Hard',
  '20-40 min',
  'https://www.lexaloffle.com/bbs/preview/pico15133.png',
  '["https://www.lexaloffle.com/bbs/preview/pico15133.png"]'::jsonb,
  array['precision', 'pico-8', 'retro', 'platformer']::text[],
  '2026-02-08T10:00:00Z'::timestamptz
),
(
  'spelunky-html5',
  'سبيلانكي (Spelunky HTML5)',
  'Spelunky HTML5',
  'لعبة منصات روجلايك مجانية بالمتصفح تستكشف فيها كهوفاً عشوائية مليئة بالفخاخ والكنوز والقنابل.',
  'Free HTML5 browser port of the classic roguelike cave-exploring platformer packed with traps, whips, ropes, and treasure.',
  'احمل صخرة أو جرة معك لاختبار فخاخ السهام من بعيد قبل العبور، واحتفظ بالحبال والقنابل للغرف الصعبة.',
  'Carry a rock or pot to trigger arrow traps safely from afar, and save ropes and bombs for treasure vaults.',
  '["ارمِ حجراً أمام الفخاخ قبل القفز أمامها.","لا تغضب صاحب المتجر إلا إذا كنت مستعداً لقتاله.","استخدم الحبال للتسلق والهبوط الآمن."]'::jsonb,
  '["Toss rocks to disarm dart traps safely.","Save bombs to shortcut straight to golden chests.","Look down before dropping into unseen ledges."]'::jsonb,
  '[{"keys":["←","→","↑","↓"],"actionEn":"Move & Aim","actionAr":"الحركة والتوجيه"},{"keys":["Z"],"actionEn":"Jump","actionAr":"قفز"},{"keys":["X"],"actionEn":"Whip / Use Item","actionAr":"السوط / استخدام أداة"},{"keys":["C"],"actionEn":"Throw Bomb","actionAr":"رمي قنبلة"}]'::jsonb,
  'https://tinysubversions.com/game/spelunky/',
  'Web',
  'Platformer',
  'Hard',
  '15-30 min',
  '',
  '[]'::jsonb,
  array['roguelike', 'platformer', 'classic', 'html5']::text[],
  '2026-02-07T10:00:00Z'::timestamptz
),
(
  'vampire-survivors-web',
  'ناجي مصاصي الدماء (Vampire Survivors Web)',
  'Vampire Survivors (Web Classic)',
  'النسخة الكلاسيكية الرسمية المجانية في المتصفح؛ تحرّك وتفادَ موجات الوحوش بينما تطلق أسلحتك تلقائياً وتتطور.',
  'Free official web edition of the gothic bullet-heaven roguelite where auto-firing weapons evolve into super builds.',
  'تحرك في دوائر واسعة لتجميع جواهر الخبرة بأمان، وطوّر سلاحين إلى ثلاثة مع أدواتها السلبية للوصول للتطوير الأقصى.',
  'Kite swarms in wide circles to sweep XP gems cleanly and pair core weapons with matching passive evolutions.',
  '["ركّز ترقياتك على أسلحة محددة مبكراً.","Empty Tome يقلل وقت التهدئة لكل الأسلحة.","اكسر المشاعل للحصول على الشفاء والعملات."]'::jsonb,
  '["Level 2-3 core weapons early for survival power.","Empty Tome scales cooldowns across nearly all builds.","Smash light sources for healing items and magnets."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move & Dodge","actionAr":"التحرك والمراوغة"},{"keys":["Mouse"],"actionEn":"Virtual Joystick","actionAr":"التحريك بالماوس"},{"keys":["Esc"],"actionEn":"Pause","actionAr":"إيقاف مؤقت"}]'::jsonb,
  'https://poncle.itch.io/vampire-survivors',
  'Itch.io',
  'Action',
  'Medium',
  '20-30 min',
  'https://img.itch.zone/aW1nLzcyNDkxNTIucG5n/original/%2BFkg5j.png',
  '["https://img.itch.zone/aW1nLzcyNDkxNTIucG5n/original/%2BFkg5j.png"]'::jsonb,
  array['roguelite', 'survival', 'bullet-heaven', 'free']::text[],
  '2026-02-06T12:00:00Z'::timestamptz
),
(
  'lichess',
  'ليتشيس (Lichess - شطرنج مجاني)',
  'Lichess',
  'أفضل منصة شطرنج مجانية 100% ومفتوحة المصدر دون إعلانات؛ العب ضد لاعبين حول العالم أو حل الألغاز التكتيكية.',
  'The 100% free, ad-free, open-source online chess server with instant matchmaking, tactical puzzles, and Stockfish analysis.',
  'سيطر على وسط الرقعة في الافتتاحية، وحصّن الملك بالتبييت (Castling) مبكراً، ثم راجع أخطاءك مجاناً بالمحلل الذكي بعد كل مباراة.',
  'Control central squares early, castle your king to safety, and review every game for free with built-in Stockfish analysis.',
  '["ابدأ بالألغاز اليومية لتقوية الرؤية التكتيكية.","جرب أوضاع Bullet أو Rapid 10+0 للمتعة المتوازنة.","فعّل ميزة Premoves في الألعاب السريعة."]'::jsonb,
  '["Solve daily tactical puzzles to sharpen pattern recognition.","Play 10+0 Rapid for balanced thinking time.","Use free computer analysis after every match."]'::jsonb,
  '[{"keys":["Drag","Click"],"actionEn":"Move Pieces","actionAr":"تحريك القطع"},{"keys":["←","→"],"actionEn":"Step Through Moves","actionAr":"مراجعة النقلات"}]'::jsonb,
  'https://lichess.org/',
  'Web',
  'Strategy',
  'Medium',
  '5-30 min',
  '',
  '[]'::jsonb,
  array['chess', 'strategy', 'board-game', 'free']::text[],
  '2026-02-05T10:00:00Z'::timestamptz
),
(
  'tetr-io',
  'تتريو (TETR.IO)',
  'TETR.IO',
  'أشهر منصة حديثة لتحدي تتريس السريع عبر المتصفح مع وضع السرعة 40 خطاً والمنافسات التنافسية المباشرة.',
  'Sleek, ultra-responsive modern block-stacker featuring 40-Line sprints, Blitz score attacks, and competitive multiplayer.',
  'تدرّب على الإسقاط الفوري بالمسافة وتدوير القطع في الاتجاهين، واترك عموداً جانبياً مفتوحاً لتصفية 4 صفوف معاً.',
  'Build muscle memory for Spacebar Hard Drops and dual rotation keys while keeping one edge column open for clean Tetrises.',
  '["استخدم خانة الحفظ (Hold) لترتيب القطع الصعبة.","ابدأ بوضع 40 Lines Sprint لتطوير سرعتك.","حافظ على سطح الكتل مستوياً."]'::jsonb,
  '["Use Hold (Shift/C) to fix awkward stack shapes.","Grind 40 Lines Sprint to boost preview speed.","Keep your stack flat without single-cell holes."]'::jsonb,
  '[{"keys":["←","→"],"actionEn":"Move Piece","actionAr":"تحريك القطعة"},{"keys":["↑","Z"],"actionEn":"Rotate CW / CCW","actionAr":"تدوير يمين / يسار"},{"keys":["Space"],"actionEn":"Hard Drop","actionAr":"إسقاط فوري"},{"keys":["C","Shift"],"actionEn":"Hold Piece","actionAr":"حفظ القطعة"}]'::jsonb,
  'https://tetr.io/',
  'Web',
  'Puzzle',
  'Medium',
  '10-30 min',
  'https://tetr.io/res/tetrio_social.png',
  '["https://tetr.io/res/tetrio_social.png"]'::jsonb,
  array['puzzle', 'competitive', 'arcade', 'reflex']::text[],
  '2026-02-04T10:00:00Z'::timestamptz
),
(
  '2048-puzzle',
  '2048 (لغز الأرقام الكلاسيكي)',
  '2048',
  'لعبة الأرقام والمنطق الإدمانية؛ ادمج المربعات المتطابقة بالأسهم أو السحب للوصول إلى الرقم 2048.',
  'The iconic minimalist number-sliding puzzle—merge matching powers of two until you forge the 2048 tile.',
  'حافظ دائماً على أكبر رقم في إحدى الزوايا الثابتة ولا تضغط في الاتجاه المعاكس لها إلا للضرورة القصوى.',
  'Anchor your highest tile inside one chosen corner and avoid swiping away from that edge unless forced.',
  '["اختر زاوية ثابتة لأكبر رقم (مثلاً الزاوية السفلية اليمنى).","رتّب الأرقام تنازلياً على طول الصف المجاور للزاوية.","تجنب الحركات العشوائية للأعلى إذا كانت الزاوية في الأسفل."]'::jsonb,
  '["Pick one corner and keep your biggest tile locked there.","Build descending chains along that edge row.","Never break your anchor edge unless out of moves."]'::jsonb,
  '[{"keys":["↑","↓","←","→"],"actionEn":"Slide Tiles","actionAr":"تحريك المربعات"},{"keys":["W","A","S","D"],"actionEn":"Slide (Alt)","actionAr":"تحريك (بديل)"}]'::jsonb,
  'https://play2048.co/',
  'Web',
  'Puzzle',
  'Easy',
  '5-15 min',
  '',
  '[]'::jsonb,
  array['numbers', 'puzzle', 'logic', 'classic']::text[],
  '2026-02-03T10:00:00Z'::timestamptz
),
(
  'wordle-nytimes',
  'ووردل (Wordle - لغز الكلمة اليومي)',
  'Wordle',
  'لغز الكلمات اليومي الشهير عالمياً؛ خمن الكلمة السرية المكونة من 5 أحرف خلال 6 محاولات باستخدام الألوان الإرشادية.',
  'The global daily 5-letter word puzzle—deduce the secret word within six guesses using color-coded letter feedback.',
  'ابدأ بكلمة تحتوي على أكبر عدد من الحروف المتحركة والأحرف الشائعة مثل CRANE أو SLATE لتضييق الاحتمالات من المحاولة الأولى.',
  'Open with vowel-rich common-consonant words like CRANE or SLATE to eliminate or lock key letters immediately.',
  '["استخدم كلمة ثانية مختلفة الأحرف لكشف الحروف المتبقية.","الحرف الأخضر في مكانه الصحيح، والأصفر موجود بمكان آخر.","احذر من تكرار الحروف في بعض الكلمات الصعبة."]'::jsonb,
  '["Use distinct letters in guesses 1 and 2 for coverage.","Remember letters can appear twice in valid solutions.","Track greyed-out letters carefully."]'::jsonb,
  '[{"keys":["A-Z"],"actionEn":"Type Letters","actionAr":"كتابة الحروف"},{"keys":["Enter"],"actionEn":"Submit Guess","actionAr":"إرسال التخمين"},{"keys":["Backspace"],"actionEn":"Delete Letter","actionAr":"مسح حرف"}]'::jsonb,
  'https://www.nytimes.com/games/wordle/index.html',
  'Web',
  'Puzzle',
  'Easy',
  '3-10 min',
  'https://www.nytimes.com/games-assets/v2/assets/wordle/wordle_og_1200x630.png',
  '["https://www.nytimes.com/games-assets/v2/assets/wordle/wordle_og_1200x630.png"]'::jsonb,
  array['words', 'daily', 'puzzle', 'brain-teaser']::text[],
  '2026-02-02T10:00:00Z'::timestamptz
),
(
  'territorial-io',
  'تيريتوريال (Territorial.io)',
  'Territorial.io',
  'لعبة استراتيجية جماعية سريعة للسيطرة على الخرائط؛ توازن فيها بين التوسع الاقتصادي والهجوم في التوقيت الحاسم.',
  'Fast-paced multiplayer map conquest strategy balancing troop interest, border expansion, and decisive attacks.',
  'لا تنفق كل قواتك مبكراً؛ احتفظ برصيد يولّد فائدة (Interest) وأرسل موجات بنسبة 20%-30% للاستحواذ الذكي.',
  'Hold reserves for compound troop interest and send lean 20%-30% waves during the early land grab.',
  '["اضبط شريط الهجوم بين 20% و35% في البداية.","استغل التحالفات المؤقتة مع الجيران الأقوياء.","هاجم البوتات الضعيفة لتعظيم مساحتك."]'::jsonb,
  '["Keep your attack slider around 25% early on.","Clean up weaker neighbors before duking out rivals.","Watch border troop counts before committing."]'::jsonb,
  '[{"keys":["Left Click"],"actionEn":"Attack / Expand","actionAr":"هجوم / توسع"},{"keys":["Slider","Scroll"],"actionEn":"Troop Percentage","actionAr":"نسبة القوات"},{"keys":["Right Click"],"actionEn":"Boat / Diplomacy","actionAr":"قارب / تحالف"}]'::jsonb,
  'https://territorial.io/',
  'Web',
  'Strategy',
  'Medium',
  '5-15 min',
  'https://play-lh.googleusercontent.com/jzLRWQ4M6iLr6OpUGNWrmlZ3hvdeNI90UAjNL6J66mOeFCrle_iSi1WFXQDS9hKHnYrx6KQI80Zpxq0yeNwLRg=s0-br30',
  '[]'::jsonb,
  array['strategy', 'conquest', 'multiplayer', 'io']::text[],
  '2026-02-01T10:00:00Z'::timestamptz
),
(
  'a-dark-room',
  'غرفة مظلمة (A Dark Room)',
  'A Dark Room',
  'تحفة نصية غامضة تبدأ بإشعال نار صغيرة في غرفة مظلمة وتتطور تدريجياً إلى بناء قرية واستكشاف خريطة شاسعة.',
  'Atmospheric minimalist text RPG unfolding from stoking a small fire into village management and wasteland survival.',
  'أشعل النار واجمع الحطب لبناء الأكواخ وتوظيف القرويين، ثم جهز الماء واللحم المملح قبل استكشاف الخريطة.',
  'Stoke the fire, build huts to automate resources, and pack waterskins and cured meat before exploring the wasteland.',
  '["وسّع سعة الماء قبل الخروج في رحلات بعيدة.","وازن توزيع القرويين حسب الموارد المطلوبة.","عد للقرية قبل نفاد الماء إلى النصف."]'::jsonb,
  '["Upgrade your waterskin and rucksack early.","Rebalance villagers between wood, traps, and leather.","Retreat when water hits half to survive."]'::jsonb,
  '[{"keys":["Left Click"],"actionEn":"Gather & Craft","actionAr":"جمع الموارد والبناء"},{"keys":["W","A","S","D"],"actionEn":"Explore Map","actionAr":"استكشاف الخريطة"}]'::jsonb,
  'https://adarkroom.doublespeakgames.com/',
  'Web',
  'Strategy',
  'Medium',
  '1-2 hrs',
  '',
  '[]'::jsonb,
  array['narrative', 'survival', 'minimalist', 'rpg']::text[],
  '2026-01-31T10:00:00Z'::timestamptz
),
(
  'cookie-clicker',
  'كوكي كليكر (Cookie Clicker)',
  'Cookie Clicker',
  'اللعبة الكلاسيكية الأشهر في فئة ألعاب النقر والتطور التدريجي؛ ابنِ إمبراطورية إنتاج كوكيز بأرقام فلكية.',
  'The iconic incremental idle classic where a single cookie click grows into grandmas, factories, and cosmic bakeries.',
  'استثمر في المباني والترقيات ذات العائد الأعلى، واضغط دائماً على الكوكيز الذهبية المتوهجة للحصول على مضاعفات هائلة.',
  'Invest in top CpS multipliers and click every Golden Cookie before it vanishes for huge frenzy boosts.',
  '["اشترِ ترقيات المضاعفة فور توفرها.","لا تفوّت الكوكيز الذهبية العابرة.","انتظر جمع مئات Heavenly Chips قبل الارتقاء."]'::jsonb,
  '["Prioritize percentage CpS upgrades.","Stack Golden Cookie frenzies whenever active.","Save solid Heavenly Chips before first Ascension."]'::jsonb,
  '[{"keys":["Left Click"],"actionEn":"Bake & Upgrade","actionAr":"صنع الكوكيز والترقية"},{"keys":["Ctrl+S"],"actionEn":"Manual Save","actionAr":"حفظ يدوي"}]'::jsonb,
  'https://orteil.dashnet.org/cookieclicker/',
  'Web',
  'Strategy',
  'Easy',
  'Endless',
  '',
  '[]'::jsonb,
  array['idle', 'clicker', 'strategy', 'incremental']::text[],
  '2026-01-30T10:00:00Z'::timestamptz
),
(
  'slither-io',
  'سليذر (Slither.io)',
  'Slither.io',
  'منافسة أركيد جماعية شهيرة تتحكم فيها بثعبان مضيء يجمع النقاط ويلتف حول الخصوم لإسقاطهم وتناول طاقتهم.',
  'Viral multiplayer snake arena where nimble boosts let even tiny worms topple the largest serpent on the leaderboard.',
  'اجعل الخصوم يصطدمون بجسمك ليتركوا كرات طاقة لامعة، واستخدم التسريع لقطع الطريق أمامهم فجأة.',
  'Cut cleanly across opponent paths so their head hits your body, then feast on the glowing orbs they leave behind.',
  '["لا تستهلك طولك في التسريع العشوائي بالبداية.","التفّ في دائرة حول الثعابين الأصغر عندما تكبر.","ابتعد عن الجدار الأحمر المحيط بالساحة."]'::jsonb,
  '["Conserve boost early to preserve mass.","Coil tightly around smaller worms once large.","Stay well inside the red outer border."]'::jsonb,
  '[{"keys":["Mouse"],"actionEn":"Steer Direction","actionAr":"توجيه الثعبان"},{"keys":["Left Click","Space"],"actionEn":"Speed Boost","actionAr":"تسريع مؤقت"}]'::jsonb,
  'https://slither.io/',
  'Web',
  'Arcade',
  'Easy',
  '5-20 min',
  'https://slither.io/s/fbthumb5.jpg',
  '["https://slither.io/s/fbthumb5.jpg"]'::jsonb,
  array['snake', 'multiplayer', 'arcade', 'io']::text[],
  '2026-01-29T10:00:00Z'::timestamptz
),
(
  'agar-io',
  'أغار (Agar.io)',
  'Agar.io',
  'اللعبة الجماعية الأيقونية التي تتحكم فيها بخلية تكبر عبر التهام النقاط والخلايا الأصغر مع الانقسام السريع.',
  'The legendary multiplayer cell-survival arena—absorb pellets, split-kill smaller rivals, and dodge spiky viruses.',
  'اضغط Space للانقسام والقفز نحو الخلايا الأصغر التي تعادل نصف حجمك، واستخدم W لقذف جزء من الكتلة نحو الفيروسات.',
  'Press Space to split-launch into cells half your mass, and feed viruses with W to launch green traps at giant leaders.',
  '["تجنب لمس الفيروسات الخضراء الشائكة عندما تكون كبيراً.","لا تنقسم إذا كان هناك خصم أكبر قريب منك.","استفد من حواف الخريطة لحصر الخصوم."]'::jsonb,
  '["Avoid green spiky viruses once larger than them.","Only split-attack when big predators are far away.","Pin fleeing targets against map corners."]'::jsonb,
  '[{"keys":["Mouse"],"actionEn":"Guide Cell","actionAr":"توجيه الخلية"},{"keys":["Space"],"actionEn":"Split Cell","actionAr":"انقسام سريع"},{"keys":["W"],"actionEn":"Eject Mass","actionAr":"إطلاق كتلة"}]'::jsonb,
  'https://agar.io/',
  'Web',
  'Arcade',
  'Easy',
  '5-20 min',
  '',
  '[]'::jsonb,
  array['multiplayer', 'io', 'arcade', 'survival']::text[],
  '2026-01-28T10:00:00Z'::timestamptz
),
(
  'diep-io',
  'ديب (Diep.io - ساحة الدبابات)',
  'Diep.io',
  'حلبة دبابات جماعية تدمّر فيها الأشكال الهندسية لترقية فئة دبابتك وقدراتها القتالية المتنوعة.',
  'Multiplayer browser tank shooter—blast geometric shapes to level up stats and evolve into specialized multi-barrel tanks.',
  'ارفع سرعة الحركة واختراق الرصاص (Bullet Penetration) مبكراً؛ فاختراق الرصاص يحدد من يكسب تبادل الطلقات المباشر.',
  'Invest early skill points into Bullet Penetration and Reload—penetration dictates who wins head-on bullet clashes.',
  '["الخماسيات الزرقاء في الوسط تمنح أكبر قدر من الخبرة.","اضغط E لتفعيل الإطلاق التلقائي.","اختر تطوّر الدبابة عند المستوى 15 و30 و45."]'::jsonb,
  '["Center pentagons give huge XP—watch for snipers.","Press E to toggle auto-fire cleanly.","Plan stat points around your Level 45 class goal."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Drive Tank","actionAr":"تحريك الدبابة"},{"keys":["Mouse"],"actionEn":"Aim & Fire","actionAr":"تصويب وإطلاق"},{"keys":["E"],"actionEn":"Auto-Fire Toggle","actionAr":"إطلاق تلقائي"}]'::jsonb,
  'https://diep.io/',
  'Web',
  'Action',
  'Medium',
  '10-25 min',
  '',
  '[]'::jsonb,
  array['tanks', 'shooter', 'upgrade', 'io']::text[],
  '2026-01-27T10:00:00Z'::timestamptz
),
(
  'haxball',
  'هاكس بول (HaxBall)',
  'HaxBall',
  'لعبة كرة قدم فيزيائية ثنائية الأبعاد تعتمد على المهارة والتمرير الجماعي في غرف فورية بالمتصفح.',
  'Skill-based 2D multiplayer physics soccer played inside low-latency browser rooms—pure positioning and passing mastery.',
  'التمرير والزوايا أهم من الركض خلف الكرة؛ اضغط X أو مسطرة المسافة للتسديد وتوجيه الكرة عبر الحواف.',
  'Play clean one-two passes and wall bounces instead of ball-chasing—use Space or X to kick cleanly into open corners.',
  '["ابقَ خلف الكرة دائماً عند الدفاع.","استخدم الجدران لتجاوز المدافعين.","العب في غرف 3v3 أو 4v4 لأفضل تكتيك."]'::jsonb,
  '["Stay goal-side of the ball on defense.","Bank wall passes around aggressive defenders.","3v3 and 4v4 rooms offer peak teamplay."]'::jsonb,
  '[{"keys":["W","A","S","D"],"actionEn":"Move Player","actionAr":"تحريك اللاعب"},{"keys":["Space","X"],"actionEn":"Kick Ball","actionAr":"ركل الكرة"}]'::jsonb,
  'https://www.haxball.com/play',
  'Web',
  'Arcade',
  'Medium',
  '10-25 min',
  '',
  '[]'::jsonb,
  array['soccer', 'physics', 'multiplayer', 'competitive']::text[],
  '2026-01-26T10:00:00Z'::timestamptz
),
(
  'gartic-phone',
  'غارتيك فون (Gartic Phone)',
  'Gartic Phone',
  'لعبة رسم وتخمين جماعية مرحة مع الأصدقاء تحوّل الجمل المكتوبة إلى رسومات متتالية ونتائج مضحكة.',
  'Beloved multiplayer Telephone-meets-Pictionary party game where prompts morph hilariously through drawings and guesses.',
  'اكتب جملة طريفة ومحددة بصرياً ثم ارسم ما يصلك قبل انتهاء الوقت وشاهد التحولات الكوميدية في نهاية الجولة.',
  'Write vivid visual prompts, sketch friend descriptions fast before the timer ends, and laugh through the reveal album.',
  '["اكتب جملاً واضحة يسهل رسمها سريعاً.","ارسم الملامح الرئيسية أولاً.","جرّب وضع Animation مع المجموعات الكبيرة."]'::jsonb,
  '["Write visual prompts rather than abstract puns.","Block in big shapes before small details.","Try Animation or Knock-off modes with friends."]'::jsonb,
  '[{"keys":["Mouse","Touch"],"actionEn":"Draw","actionAr":"الرسم"},{"keys":["Keyboard"],"actionEn":"Write Prompts","actionAr":"كتابة الجمل"},{"keys":["Ctrl+Z"],"actionEn":"Undo Stroke","actionAr":"تراجع"}]'::jsonb,
  'https://garticphone.com/',
  'Web',
  'Arcade',
  'Easy',
  '15-40 min',
  'https://garticphone.com/images/thumb.png',
  '["https://garticphone.com/images/thumb.png"]'::jsonb,
  array['party', 'drawing', 'multiplayer', 'friends']::text[],
  '2026-01-25T10:00:00Z'::timestamptz
),
(
  'skribbl-io',
  'سكريبل (skribbl.io)',
  'skribbl.io',
  'لعبة رسم وتخمين سريعة بالمتصفح يتناوب فيها اللاعبون على رسم الكلمة المختارة بينما يسارع البقية لتخمينها.',
  'Classic browser Pictionary party game where one player illustrates a secret word while others race to guess it in chat.',
  'كلما خمنت الكلمة بشكل أسرع حصلت على نقاط أعلى؛ وفي الغرف الخاصة يمكنك إضافة قائمة كلمات عربية مخصصة.',
  'Faster guesses earn bigger scores, and private rooms let you paste custom word lists for friends.',
  '["راقب عدد الحروف والتلميحات أعلى اللوحة.","استخدم أداة الدلو (F) لتعبئة الخلفيات بسرعة.","استفد من تنبيه \"is close!\" في الدردشة."]'::jsonb,
  '["Watch word dashes and revealed letters at the top.","Use F (Fill) to color big regions quickly.","Watch chat for \"is close!\" hints."]'::jsonb,
  '[{"keys":["Mouse"],"actionEn":"Draw on Canvas","actionAr":"الرسم"},{"keys":["B","E","F"],"actionEn":"Brush / Eraser / Fill","actionAr":"فرشاة / ممحاة / دلو"},{"keys":["Enter"],"actionEn":"Submit Guess","actionAr":"إرسال التخمين"}]'::jsonb,
  'https://skribbl.io/',
  'Web',
  'Puzzle',
  'Easy',
  '10-30 min',
  'https://skribbl.io/img/thumbnail.png',
  '["https://skribbl.io/img/thumbnail.png"]'::jsonb,
  array['drawing', 'guessing', 'party', 'word-game']::text[],
  '2026-01-24T10:00:00Z'::timestamptz
),
(
  'geofs-flight-sim',
  'جيو إف إس (GeoFS - محاكي طيران 3D)',
  'GeoFS',
  'محاكي طيران ثلاثي الأبعاد مجاني بالكامل في المتصفح يتيح لك التحليق فوق خريطة العالم الحقيقية بصور الأقمار الصناعية.',
  'Free global 3D browser flight simulator powered by satellite terrain—fly airliners, jets, or gliders anywhere on Earth.',
  'اختر الطائرة والمطار من القائمة السفلية، ثم ارفع طاقة المحرك تدريجياً بالأرقام أو مفتاح + واستعد للإقلاع السلس.',
  'Pick any airport or aircraft from the bottom bar, throttle up smoothly with 0-9 or +/-, and pull back gently to lift off.',
  '["اضغط G لرفع أو إنزال عجلات الهبوط.","اضغط C لتبديل زوايا الكاميرا الخارجية وقمرة القيادة.","جرّب التحليق فوق مدينتك بكتابة اسمها في Location."]'::jsonb,
  '["Press G to toggle landing gear after takeoff.","Tap C to switch cockpit and chase cameras.","Fly over real landmarks via Location search."]'::jsonb,
  '[{"keys":["↑","↓","←","→"],"actionEn":"Pitch & Roll","actionAr":"التوجيه والارتفاع"},{"keys":["0","9"],"actionEn":"Throttle Power","actionAr":"قوة المحرك"},{"keys":["G"],"actionEn":"Landing Gear","actionAr":"عجلات الهبوط"},{"keys":["C"],"actionEn":"Switch Camera","actionAr":"تبديل الكاميرا"}]'::jsonb,
  'https://www.geo-fs.com/geofs.php',
  'Web',
  'Sci-Fi',
  'Medium',
  '15-45 min',
  '',
  '[]'::jsonb,
  array['flight-sim', '3d', 'simulation', 'free']::text[],
  '2026-01-23T10:00:00Z'::timestamptz
),
(
  'townscaper-web',
  'تاون سكايبر (Townscaper Web)',
  'Townscaper (Web)',
  'تجربة بناء مدن ساحلية مريحة وفنية بالمتصفح؛ انقر لإنشاء بيوت وقباب وأبراج ملونة تنبض بالحياة تلقائياً.',
  'Cozy instant island town builder in the browser—click anywhere on the grid to conjure colorful cottages, arches, and spires.',
  'لا توجد أهداف معقدة أو موارد؛ انقر بالزر الأيسر لإضافة مكعبات ملونة وبالزر الأيمن للإزالة لتشكيل جسور وحدائق تلقائياً.',
  'Pure relaxing creativity with zero timers—Left Click to build pastel blocks and Right Click to carve arches, alleys, and gardens.',
  '["أحط فناءً مغلقاً بالمنازل ليظهر بداخله حديقة وشجر تلقائياً.","ارفع البناء فوق الماء على أعمدة لإنشاء قلاع عائمة.","اختر ألواناً متناسقة من القائمة الجانبية."]'::jsonb,
  '["Enclose a courtyard to spawn charming gardens.","Create rings over water to trigger floating propeller islands.","Drag to orbit and inspect alleys from street level."]'::jsonb,
  '[{"keys":["Left Click"],"actionEn":"Place Block","actionAr":"بناء"},{"keys":["Right Click"],"actionEn":"Remove Block","actionAr":"إزالة"},{"keys":["Drag","Scroll"],"actionEn":"Orbit & Zoom","actionAr":"تدوير وتكبير"}]'::jsonb,
  'https://oskarstalberg.com/Townscaper/',
  'Web',
  'Sci-Fi',
  'Easy',
  '10-30 min',
  '',
  '[]'::jsonb,
  array['cozy', 'city-builder', 'creative', 'sandbox']::text[],
  '2026-01-22T10:00:00Z'::timestamptz
)
on conflict (slug) do update set
  title_ar = excluded.title_ar,
  title_en = excluded.title_en,
  summary_ar = excluded.summary_ar,
  summary_en = excluded.summary_en,
  guide_ar = excluded.guide_ar,
  guide_en = excluded.guide_en,
  tips_ar = excluded.tips_ar,
  tips_en = excluded.tips_en,
  controls_json = excluded.controls_json,
  external_url = excluded.external_url,
  platform = excluded.platform,
  genre = excluded.genre,
  difficulty = excluded.difficulty,
  playtime_label = excluded.playtime_label,
  cover_url = excluded.cover_url,
  screenshots = excluded.screenshots,
  tags = excluded.tags;
