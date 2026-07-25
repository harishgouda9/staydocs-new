-- 0011_guest_feedback.sql — Guest feedback requests, Max only (docs/12 P5 Part C).
-- Apply in the Supabase SQL editor AFTER 0010_channex_room_scope.sql.
-- Additive and idempotent. Does NOT touch the no_double_booking exclusion
-- constraint or lib/availability.ts — the only change to `bookings` is one new
-- nullable-by-default consent flag.
--
-- Shape deliberately mirrors 0005_whatsapp.sql: one settings row per property,
-- one log row per send attempt, log INSERTs SERVER-ONLY (service role), owners
-- SELECT their own through the property chain (owns_property()).
--
-- Gating note: the feature is Max-only and the gate lives in the server action +
-- the cron via property_tier(property_id) = 'max' (0007). Like the WhatsApp
-- summary, it stays inert until BSP keys AND a SEPARATE approved template exist —
-- a review request is a different template from the daily summary, so it must be
-- approved on its own before anything sends.

-- ─────────────────────────────────────────────────────────────────────────────
-- bookings.feedback_opt_in — did this guest say yes at check-in?
-- Only guests who opted in are ever messaged (the consent note on the settings
-- screen states this). Default false = silence: an existing booking, or one taken
-- before this migration, is never messaged retroactively.
-- ─────────────────────────────────────────────────────────────────────────────
alter table bookings
  add column if not exists feedback_opt_in boolean not null default false;

-- ─────────────────────────────────────────────────────────────────────────────
-- feedback_settings — one row per property: on/off, checkout-day send time, and
-- the review link the message points at.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists feedback_settings (
  property_id       uuid primary key references properties(id) on delete cascade,
  enabled           boolean not null default false,
  send_time_local   time    not null default '11:00',
  google_review_url text,
  timezone          text    not null default 'Asia/Kolkata',
  updated_at        timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- feedback_log — one audit row per send attempt. `guest_ref` is a MASKED
-- reference (first name + last 4 digits), never the full phone number: this table
-- is read by the settings screen, and docs/02-TRD §7 keeps guest PII out of
-- anything we surface or ship to analytics.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists feedback_log (
  id                  uuid primary key default gen_random_uuid(),
  property_id         uuid not null references properties(id) on delete cascade,
  booking_id          uuid references bookings(id) on delete set null,
  guest_ref           text not null,
  send_date           date not null,
  status              text not null,         -- 'sent' | 'failed'
  provider_message_id text,
  error               text,
  created_at          timestamptz not null default now()
);

create index if not exists feedback_log_property_date_idx
  on feedback_log (property_id, send_date desc);

-- One successful request per booking, ever — a guest is asked once, and a cron
-- re-run (or a second checkout-day pass) can never message them twice.
create unique index if not exists feedback_log_sent_once_idx
  on feedback_log (booking_id)
  where (status = 'sent');

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security (mirrors whatsapp_log, docs/05 §8).
-- ─────────────────────────────────────────────────────────────────────────────
alter table feedback_settings enable row level security;
alter table feedback_log      enable row level security;

-- settings: full control, yours iff the parent property is yours
drop policy if exists feedback_settings_owner_all on feedback_settings;
create policy feedback_settings_owner_all on feedback_settings
  for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- log: owner SELECT own; INSERT is server-only (service role bypasses RLS)
drop policy if exists feedback_log_owner_select on feedback_log;
create policy feedback_log_owner_select on feedback_log
  for select
  using (public.owns_property(property_id));

-- Table privileges. No INSERT on feedback_log for `authenticated` — the cron
-- writes those rows with the service role.
grant select, insert, update, delete on feedback_settings to authenticated;
grant select                        on feedback_log      to authenticated;
