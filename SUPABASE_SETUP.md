# Supabase Setup Guide for PlayForge Hub

PlayForge Hub works out-of-the-box in **Local Demo Mode** (`localStorage`) when environment variables are omitted. Follow these steps to connect a production **Supabase** backend with authentication, PostgreSQL persistence, Row Level Security (RLS), and safe play-count RPCs.

---

## 1. Create a Supabase Project
1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and click **New Project**.
2. Choose a project name (e.g., `playforge-hub`), strong database password, and closest region.
3. Wait ~1 minute for provisioning to complete.

---

## 2. Run the Database Schema & Seed Migration
1. Open your Supabase project → **SQL Editor** → **New Query**.
2. Copy the entire contents of [`supabase/schema.sql`](./supabase/schema.sql) and paste it into the editor.
3. Click **Run** (`Ctrl+Enter`).
4. Run [`supabase/migrations/20261220_studio_generation_quota.sql`](./supabase/migrations/20261220_studio_generation_quota.sql) to install the Studio quota and generation-log tables/RPCs.
5. To enable the daily challenges, run [`supabase/migrations/add_daily_challenges_xp_streaks.sql`](./supabase/migrations/add_daily_challenges_xp_streaks.sql) first, followed by [`supabase/migrations/add_daily_trivia_xp.sql`](./supabase/migrations/add_daily_trivia_xp.sql). These migrations install the server-only daily quiz cache and authenticated profile reads; daily challenge results are recorded by Vercel server functions.
6. To enable the social broadcast radar, run [`supabase/migrations/add_radar_broadcast_log.sql`](./supabase/migrations/add_radar_broadcast_log.sql). The broadcast log is service-role-only; authorized admins read it through a guarded RPC.
7. After running `supabase/admin_setup.sql` (see Admin Dashboard Setup below), run [`supabase/migrations/add_mobile_games_admin_support.sql`](./supabase/migrations/add_mobile_games_admin_support.sql) to extend the existing `managed_games` catalog constraint and guarded save RPC for `mobile_official` records. If you rerun `admin_setup.sql` later, reapply this migration afterward; it does not change admin RLS or permission policies.
8. Verify in **Table Editor** that the following tables exist and `external_games` contains 6 pre-seeded games:
   - `profiles`
   - `external_games`
   - `community_games`
   - `game_likes`
   - `game_bookmarks`
   - `game_comments`
   - `creator_follows`
   - `game_reports`
   - `user_studio_quotas`
   - `studio_generation_logs`
   - `daily_trivia_sets` (server-only; no client read policy)
   - `radar_broadcast_log` (service-role-only; read through its admin RPC)

---

## 3. Configure Authentication (Email + Optional Google OAuth)
1. Navigate to **Authentication → Providers**.
2. **Email** is enabled by default. For smoother local testing, you may optionally toggle **Confirm email** off under *Email Provider* settings.
3. *(Optional)* To enable **Google OAuth**:
   - Create an OAuth 2.0 Client ID in Google Cloud Console.
   - Add Supabase's callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) to Google's Authorized Redirect URIs.
   - Paste the Client ID and Client Secret into Supabase's Google provider settings.
4. Under **Authentication → URL Configuration**, add your local and production origins (e.g., `http://localhost:5173`) to **Site URL** and **Redirect URLs**.

---

## 4. Connect Frontend Environment Variables
1. Copy `.env.example` to `.env.local`:
   ```bash
   cp .env.example .env.local
   ```
2. In Supabase, go to **Project Settings → API** and copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public key** or **publishable key** → one of `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY`
3. Save `.env.local` and restart the Vite dev server:
   ```bash
   npm run dev
   ```

---

## 5. Deploy to Vercel
1. Import the GitHub repository into Vercel and keep the project root set to the repository root.
2. Use `npm run build` as the build command and `dist` as the output directory.
3. Add `VITE_SUPABASE_URL`, exactly one of `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_ADMIN_EMAIL` under **Project Settings → Environment Variables** for each deployment environment. For browser-based Studio generation, also configure server-only `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY`; `SUPABASE_URL` may be configured explicitly or server functions fall back to `VITE_SUPABASE_URL`. `GEMINI_MODEL` is optional and defaults to `gemini-2.5-flash`. The daily challenges require a dedicated high-entropy server-only `DAILY_GUESS_SECRET`; Trivia uses `DAILY_TRIVIA_SECRET` when configured and otherwise falls back to `DAILY_GUESS_SECRET`. The optional Trivia Arabic translation also uses server-only `GEMINI_API_KEY`. Never use the service-role key for token signing, prefix server secrets with `VITE_`, or expose them to browser code.
4. Configure server-only `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID`, and `DISCORD_WEBHOOK_URL` in Vercel for Radar broadcasts. Add the same high-entropy `CRON_SECRET` as a GitHub Actions repository secret named `CRON_SECRET`; the scheduled workflow skips safely until this secret is configured. Never prefix these secrets with `VITE_`.
5. The root `vercel.json` provides crawler-only social metadata rewrites, SPA fallback routing for direct links, and security response headers.
6. In Supabase **Authentication → URL Configuration**, set the production site URL and add `https://<your-domain>/auth/callback` to **Redirect URLs**. If Google sign-in is enabled, keep Supabase's own callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) in Google's **Authorized Redirect URIs**.

## 6. Admin Dashboard Setup
1. Run [`supabase/admin_setup.sql`](./supabase/admin_setup.sql) in the Supabase SQL Editor. Reapply `supabase/migrations/add_mobile_games_admin_support.sql` afterward to enable the Official Mobile Games catalog. If `admin_setup.sql` is rerun, apply the Mobile migration again after it so the mobile catalog discriminator remains enabled.
2. After creating and confirming your admin account, add the first admin row using the commented bootstrap SQL at the end of that migration, replacing `owner@example.com` with the account email. The database row is mandatory; `VITE_ADMIN_EMAIL` is an additional owner configuration, not a substitute for RLS.
3. Sign in with that account and open `/forge-admin` directly. No public navigation link is provided.
4. The Radar Bot tab is restricted to owners and admins with `can_edit_games`; its read RPC and broadcast endpoint apply the same permission gate.
5. For ownership transfer, add the buyer's email, update `VITE_ADMIN_EMAIL` in Vercel, redeploy, then let the buyer sign in and remove the previous owner. The database prevents removing the last remaining administrator.

## 7. Security Architecture Highlights
- **Auto Profile Trigger:** `handle_new_user()` automatically creates a unique `@username` row in `public.profiles` on every sign-up.
- **Safe Play Counter RPC:** `increment_game_plays(target_game_id uuid)` runs as `SECURITY DEFINER` so visitors can increment `plays_count` without exposing public `UPDATE` rights on `community_games`.
- **HTML5 Payload Limit:** `community_games.html_code` enforces `octet_length(html_code) <= 512000` (500 KB) directly at the database level alongside client-side sanitization and strict `<iframe sandbox="allow-scripts">` isolation.
