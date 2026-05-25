# FlagTech Wage Calculator

Standalone wage calculator for FlagTech. Tracks workers, clients (Outlier accounts), weekly hours, and computes:

- Wages owed per worker per week (USD + NGN)
- Revenue per client per week (USD)
- Margin per assignment (client rate − worker rate) × hours
- Grand totals across the week

Built as a separate Next.js app — does NOT touch FlagIQ OS. Has its own Supabase project, deploys on its own Vercel URL.

## Setup (15 minutes, one time)

### 1. Create a fresh Supabase project

Go to https://supabase.com/dashboard → "New project". Give it a name like `flagtech-wage-calc`. Pick a region close to Lagos (Frankfurt or London). Save the database password somewhere safe.

### 2. Run the schema

Open the Supabase dashboard → SQL Editor → New query. Paste the entire contents of `supabase/schema.sql` and click Run. You should see four tables created: `workers`, `clients`, `time_entries`, `fx_rates`.

### 3. Wire up env vars

```bash
cd wage-calculator
cp .env.local.example .env.local
```

Open `.env.local` and paste:

- `NEXT_PUBLIC_SUPABASE_URL` — from Supabase → Project Settings → API → Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — from Supabase → Project Settings → API → anon public key
- `APP_PASSWORD` — the shared password your team will enter to sign in. Pick something strong. Anyone with this password can use the calculator.

### 4. Install + run locally

```bash
npm install
npm run dev
```

Open http://localhost:3010

### 5. Deploy to Vercel

```bash
# from the wage-calculator folder
vercel
```

When prompted, set the three env vars from step 3 in the Vercel dashboard (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `APP_PASSWORD`). Done — your team gets a private URL behind a password.

## How to use it

**First time:** Go to the **Workers** tab and add each of your workers (name + default USD hourly rate). Go to the **Clients** tab and add each Outlier account/client (name + default client-side hourly rate — what the client pays per hour).

**Each week:**
1. Open the **Payroll** tab
2. Pick the week (defaults to current week, Monday-start)
3. Enter the NGN/USD FX rate for that week (this is locked per week so historical calculations don't shift)
4. For each worker working on each client that week, click "Add entry", pick the worker + client, and enter hours
5. The page live-calculates wages (USD + NGN), client revenue, and margin

**Each week's data is saved to Supabase the moment you type it.** No save button.

## Security model — read this

**This app is gated by a single shared team password** (the `APP_PASSWORD` env var). It works like this:

- A Next.js middleware (`middleware.ts`) sits in front of every page and API route.
- If your browser doesn't have a valid session cookie, you get redirected to `/login`.
- You type the password → the server compares it to `APP_PASSWORD` → on match, sets an HttpOnly cookie that lasts 30 days.
- All subsequent requests carry the cookie, middleware lets them through.

**To rotate the password** (e.g., a teammate leaves):
1. Update `APP_PASSWORD` in your `.env.local` (locally) or in Vercel → Settings → Environment Variables (prod)
2. Redeploy (Vercel auto-redeploys on env var change)
3. Everyone is signed out instantly — they'll re-enter the new password

**Why this is enough for an MVP.** The Supabase anon key is exposed in the browser (it has to be — the React app runs there). But since the middleware blocks every page load without a valid session cookie, nobody hostile ever reaches the JavaScript that contains the key. Effectively, the password protects the anon key.

**When to upgrade to proper auth** (each user with their own login, plus Row-Level Security on the database):
- You have more than ~10 users
- You need to track who entered which hours
- A worker leaves and you want their access revoked without changing everyone else's password

When you're ready, the Supabase schema is already shaped for this — enable RLS on each table and add policies tied to `auth.uid()`. Until then, the password gate is fine.

## Architecture (so you know where to extend)

```
wage-calculator/
├── middleware.ts           Password gate — redirects to /login if no session
├── app/
│   ├── layout.tsx          Root layout + global styles
│   ├── page.tsx            Main app — tab switcher
│   ├── globals.css         Tailwind base
│   ├── login/
│   │   └── page.tsx        Password entry form
│   └── api/
│       ├── login/route.ts  Validates password, sets session cookie
│       └── logout/route.ts Clears session cookie
├── components/
│   ├── PayrollView.tsx     The main work surface
│   ├── WorkersView.tsx     CRUD for workers
│   ├── ClientsView.tsx     CRUD for clients
│   ├── WeekSelector.tsx    Week picker (Mon-start)
│   ├── FxRateInput.tsx     FX rate input per week
│   └── ui/                 Button, Input, Card primitives
├── lib/
│   ├── supabase.ts         Supabase client singleton
│   ├── types.ts            TypeScript types matching schema
│   ├── calculations.ts     Pure functions for wages/revenue/margin
│   └── utils.ts            Week helpers, formatters
└── supabase/
    └── schema.sql          Paste this into Supabase SQL Editor
```

## What's next (v1.1 ideas)

- Worker portal: each worker logs in and sees only their own hours/wages
- Auto-import from Outlier CSV
- Payment status tracking (pending / paid / receipt #)
- Monthly summaries + downloadable payslips (PDF)
- Multi-currency clients (some pay in EUR, GBP)

Built with: Next.js 14 · Supabase · Tailwind · TypeScript
