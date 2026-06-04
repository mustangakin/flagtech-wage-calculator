-- FlagTech Wage Calculator — Supabase Schema
-- Paste this entire file into Supabase Dashboard → SQL Editor → New query → Run

create extension if not exists "pgcrypto";

-- =========================================================
-- WORKERS — the AI specialists you pay
-- =========================================================
create table if not exists workers (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null,
  email               text,
  phone               text,
  payment_method      text,         -- e.g. "GTBank transfer", "OPay", "USDT"
  bank_details        text,         -- free-text: account name / number / bank
  default_rate_ngn    numeric(10,2) not null default 0,  -- what we pay per hour (NGN)
  active              boolean not null default true,
  notes               text,
  created_at          timestamptz not null default now()
);

create index if not exists idx_workers_active on workers(active);

-- =========================================================
-- CLIENTS — the platforms / accounts you work on (Outlier, etc.)
-- =========================================================
create table if not exists clients (
  id                       uuid primary key default gen_random_uuid(),
  name                     text not null,           -- e.g. "Outlier — Coding Tasks"
  description              text,
  default_client_rate_usd  numeric(10,2) not null default 0,  -- what the client pays you per hour
  active                   boolean not null default true,
  notes                    text,
  created_at               timestamptz not null default now()
);

create index if not exists idx_clients_active on clients(active);

-- =========================================================
-- TIME ENTRIES — hours a worker put in on a client during a specific week
-- One row per (worker, client, week_starting). Week starts on Tuesday.
-- =========================================================
create table if not exists time_entries (
  id                      uuid primary key default gen_random_uuid(),
  worker_id               uuid not null references workers(id) on delete cascade,
  client_id               uuid not null references clients(id) on delete cascade,
  week_starting           date not null,            -- always a Tuesday
  hours                   numeric(8,2) not null default 0,
  worker_rate_override    numeric(10,2),            -- nullable (NGN); falls back to worker.default_rate_ngn
  client_rate_override    numeric(10,2),            -- nullable; falls back to client.default_client_rate_usd
  notes                   text,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique(worker_id, client_id, week_starting)
);

create index if not exists idx_time_entries_week on time_entries(week_starting);
create index if not exists idx_time_entries_worker on time_entries(worker_id);
create index if not exists idx_time_entries_client on time_entries(client_id);

-- auto-update updated_at on every change
create or replace function touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists trg_time_entries_touch on time_entries;
create trigger trg_time_entries_touch
  before update on time_entries
  for each row execute function touch_updated_at();

-- =========================================================
-- FX RATES — NGN per 1 USD, locked per week
-- Locked per week so historical calculations don't drift.
-- =========================================================
create table if not exists fx_rates (
  id              uuid primary key default gen_random_uuid(),
  week_starting   date not null unique,
  ngn_per_usd     numeric(10,2) not null,
  created_at      timestamptz not null default now()
);

-- =========================================================
-- HELPFUL VIEW — entries enriched with computed wages, revenue, margin
-- The app can compute these client-side too, but this is handy for ad-hoc SQL.
-- =========================================================
create or replace view v_payroll as
select
  te.id,
  te.week_starting,
  te.hours,
  w.id   as worker_id,
  w.name as worker_name,
  c.id   as client_id,
  c.name as client_name,
  coalesce(te.worker_rate_override, w.default_rate_ngn)            as worker_rate_ngn,
  coalesce(te.client_rate_override, c.default_client_rate_usd)     as client_rate_usd,
  te.hours * coalesce(te.worker_rate_override, w.default_rate_ngn) as worker_wage_ngn,
  te.hours * coalesce(te.client_rate_override, c.default_client_rate_usd) as client_revenue_usd,
  te.hours * (
    coalesce(te.client_rate_override, c.default_client_rate_usd)
    - coalesce(te.worker_rate_override, w.default_rate_ngn)
  ) as margin_ngn,
  te.notes,
  te.created_at,
  te.updated_at
from time_entries te
join workers w on w.id = te.worker_id
join clients c on c.id = te.client_id;

-- =========================================================
-- NOTE ON SECURITY (READ THIS)
-- =========================================================
-- RLS is intentionally OFF for the MVP. Anyone with the anon key can read/write.
-- This is acceptable because:
--   (a) the URL is private to your team
--   (b) Vercel password protection can be added in 30 seconds
--
-- When you're ready to add auth, do this:
--   alter table workers      enable row level security;
--   alter table clients      enable row level security;
--   alter table time_entries enable row level security;
--   alter table fx_rates     enable row level security;
--
-- and add policies tied to auth.uid().

-- =========================================================
-- USER PROFILES — tracks login roles for each Supabase auth user
-- =========================================================
create table if not exists user_profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  role           text not null check (role in ('super_admin', 'finance_admin', 'worker_admin', 'worker')),
  worker_id      uuid references workers(id) on delete set null,
  display_name   text,
  admin_rate_ngn numeric(10,2),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists idx_user_profiles_role      on user_profiles(role);
create index if not exists idx_user_profiles_worker_id on user_profiles(worker_id);

-- =========================================================
-- MIGRATION: rename legacy 'admin' role to 'finance_admin'
-- Run this once if you have existing rows with role = 'admin'
-- =========================================================
-- UPDATE user_profiles SET role = 'finance_admin' WHERE role = 'admin';

-- =========================================================
-- MIGRATION: add admin_rate_ngn column to user_profiles
-- Run this once on an existing database
-- =========================================================
-- ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS admin_rate_ngn numeric(10,2);

-- =========================================================
-- RLS POLICIES — allow all authenticated users full access
-- Run these if RLS is enabled on your tables (default in new Supabase projects)
-- =========================================================
create policy "auth_all" on workers
  for all to authenticated using (true) with check (true);

create policy "auth_all" on clients
  for all to authenticated using (true) with check (true);

create policy "auth_all" on time_entries
  for all to authenticated using (true) with check (true);

create policy "auth_all" on fx_rates
  for all to authenticated using (true) with check (true);

-- =========================================================
-- RATE CHANGE LOG — audit trail for worker rate edits
-- =========================================================
create table if not exists rate_change_log (
  id              uuid primary key default gen_random_uuid(),
  worker_id       uuid not null references workers(id) on delete cascade,
  old_rate        numeric(10,2) not null,
  new_rate        numeric(10,2) not null,
  changed_by_id   uuid references auth.users(id) on delete set null,
  changed_by_name text,
  changed_at      timestamptz not null default now()
);

create index if not exists idx_rcl_worker  on rate_change_log(worker_id);
create index if not exists idx_rcl_changed on rate_change_log(changed_at desc);

alter table rate_change_log enable row level security;

create policy "auth_all" on rate_change_log
  for all to authenticated using (true) with check (true);
