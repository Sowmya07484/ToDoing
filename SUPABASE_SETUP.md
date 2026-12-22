# ToDoing Supabase Setup & Deployment Guide

This project integrates Supabase PostgreSQL, Supabase Auth, and Supabase Edge Functions while keeping Guest Mode (`localStorage`) functional as an automatic fallback.

## 1. Environment Variables

Copy `.env.example` to `.env`:

```sh
cp .env.example .env
```

Fill in your Supabase project values (browser-safe publishable/anon key **only**):

```env
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_OR_PUBLISHABLE_KEY
```

Never place `SUPABASE_SERVICE_ROLE_KEY` in `.env` or any `VITE_*` variable.

## 2. Apply SQL Migration

Run [supabase/migrations/0001_initial_schema.sql](supabase/migrations/0001_initial_schema.sql) using either the Supabase CLI or the Supabase Dashboard SQL Editor.

### Option A: Supabase CLI

```sh
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

### Option B: Supabase Dashboard SQL Editor

1. Open your Supabase project dashboard -> **SQL Editor** -> **New query**.
2. Paste the full contents of `supabase/migrations/0001_initial_schema.sql` and run it.
3. Verify the five tables exist in **Table Editor**:
   - `profiles`
   - `daily_progress`
   - `missions`
   - `battle_results`
   - `player_inventory`

## 3. Deploy Edge Functions

Deploy both Edge Functions (`game-action` and `migrate-guest`):

```sh
supabase functions deploy game-action
supabase functions deploy migrate-guest
```

Supabase automatically injects `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` into deployed Edge Functions. Verify in **Dashboard -> Edge Functions** that both functions are active and have JWT verification enabled (`verify_jwt = true`).

## 4. Manual Supabase Dashboard Setup Checklist

1. **Authentication -> Providers -> Email**:
   - Ensure **Email** provider is enabled.
   - Choose whether **Confirm email** is enabled or disabled (the app supports both: if enabled, sign-up prompts the user to verify email before signing in).
2. **Authentication -> URL Configuration**:
   - Set **Site URL** to `http://127.0.0.1:4179` (or your production URL).
   - Add **Redirect URLs**: `http://127.0.0.1:4179`, `http://localhost:4179` (plus your deployed domain when hosting).
3. **Database -> Replication / Backups & RLS Verification**:
   - Confirm RLS is enabled on all 5 tables in `public`.
   - Confirm `auth.users` trigger `on_auth_user_created` is active so new sign-ups automatically receive starter `profiles`, `daily_progress` (Day 1), and starter outfits in `player_inventory`.
4. **Edge Functions Secrets**:
   - Confirm `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are present in the Edge Functions runtime (managed automatically by Supabase).

## 5. Run & Verify

```sh
npm install
npm run build
npm run dev
```

Open `http://127.0.0.1:4179`.
