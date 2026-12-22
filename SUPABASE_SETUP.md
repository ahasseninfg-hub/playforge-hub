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
4. To enable Daily Trivia, run [`supabase/migrations/add_daily_challenges_xp_streaks.sql`](./supabase/migrations/add_daily_challenges_xp_streaks.sql) followed by [`supabase/migrations/add_daily_trivia_xp.sql`](./supabase/migrations/add_daily_trivia_xp.sql). The daily quiz cache is server-only; profile reads are authenticated and challenge results are recorded by Vercel functions.
5. To enable the social broadcast radar, run [`supabase/migrations/add_radar_broadcast_log.sql`](./supabase/migrations/add_radar_broadcast_log.sql). The broadcast log is service-role-only; authorized admins read it through a guarded RPC.
6. After running `supabase/admin_setup.sql` (see Admin Dashboard Setup below), run [`supabase/migrations/add_mobile_games_admin_support.sql`](./supabase/migrations/add_mobile_games_admin_support.sql) to extend the existing `managed_games` catalog constraint and guarded save RPC for `mobile_official` records.
7. Run [`supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql`](./supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql) after `admin_setup.sql` and the Mobile Games migration. It enables section scopes, AI Hub tables, owner-only append-only audit logs, and scoped RLS/storage policies. If you rerun `admin_setup.sql`, reapply the Mobile Games migration and then this enterprise migration.
8. Finally, run [`supabase/migrations/add_developer_game_submissions.sql`](./supabase/migrations/add_developer_game_submissions.sql). It adds private submissions, the approved-only public view, and platform-scoped review policies. Configure an optional Resend key only if email notifications are desired.
9. Verify in **Table Editor** that the following tables exist and `external_games` contains 6 pre-seeded games:
   - `profiles`
   - `external_games`
   - `community_games`
   - `game_likes`
   - `game_bookmarks`
   - `game_comments`
   - `creator_follows`
   - `game_reports`
   - `game_submissions` (developer-owned requests; public listing uses the safe approved-only view)
   - `daily_trivia_sets` (server-only; no client read policy)
   - `radar_broadcast_log` (service-role-only; read through its admin RPC)
   - `managed_ai_offers` and `managed_ai_news` (public visible content; scoped moderator writes)
   - `admin_activity_logs` (owner-only read; append-only)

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
3. Add `VITE_SUPABASE_URL`, exactly one of `VITE_SUPABASE_ANON_KEY` or `VITE_SUPABASE_PUBLISHABLE_KEY`, and `VITE_ADMIN_EMAIL` under **Project Settings → Environment Variables** for each deployment environment. Server-side radar and daily challenge functions use existing server-only Supabase credentials; `GEMINI_API_KEY` is optional for Arabic Radar/Trivia translation, with optional model overrides. Radar reports safe translation status/error codes in Dry Run and broadcast results. Trivia uses `DAILY_TRIVIA_SECRET` when configured and otherwise accepts the legacy `DAILY_GUESS_SECRET` signing-secret fallback. Resend variables for developer-submission notices are optional. Never prefix server secrets with `VITE_` or expose them to browser code.
4. Configure server-only `CRON_SECRET`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHANNEL_ID`, and `DISCORD_WEBHOOK_URL` in Vercel for Radar broadcasts. Add the same high-entropy `CRON_SECRET` as a GitHub Actions repository secret named `CRON_SECRET`; the scheduled workflow skips safely until this secret is configured. Never prefix these secrets with `VITE_`.
5. The root `vercel.json` provides crawler-only social metadata rewrites, SPA fallback routing for direct links, and security response headers.
6. In Supabase **Authentication → URL Configuration**, set the production site URL and add `https://<your-domain>/auth/callback` to **Redirect URLs**. If Google sign-in is enabled, keep Supabase's own callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) in Google's **Authorized Redirect URIs**.

## 6. Admin Dashboard Setup
1. Run [`supabase/admin_setup.sql`](./supabase/admin_setup.sql), then apply `supabase/migrations/add_mobile_games_admin_support.sql`, [`supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql`](./supabase/migrations/add_enterprise_admin_ai_hub_and_audit.sql), and `supabase/migrations/add_developer_game_submissions.sql` in that order. Reapply them after any later rerun of `admin_setup.sql`.
2. After creating and confirming your admin account, add the first admin row using the commented bootstrap SQL at the end of that migration, replacing `owner@example.com` with the account email. The database row is mandatory; `VITE_ADMIN_EMAIL` is an additional owner configuration, not a substitute for RLS.
3. Sign in with that account and open `/forge-admin` directly. No public navigation link is provided.
4. Radar Bot, AI content, game catalogs, game submissions, complaints, announcements, and settings are gated by granular section scopes; the database enforces the same scopes. The audit log is available only to the primary owner.
5. For ownership transfer, add the buyer's email, update `VITE_ADMIN_EMAIL` in Vercel, redeploy, then let the buyer sign in and remove the previous owner. The database prevents removing the last remaining administrator.

## 7. Security Architecture Highlights
- **Auto Profile Trigger:** `handle_new_user()` automatically creates a unique `@username` row in `public.profiles` on every sign-up.
- Legacy `community_games` tables and Studio-related migrations are retained without destructive changes for existing data; the old creation hub and generation function are no longer part of the application.
- **HTML5 Payload Limit:** legacy `community_games.html_code` remains constrained to 500 KB and its historical sandbox player remains strictly isolated.
