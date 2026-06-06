-- 0005_whatsapp.sql — WhatsApp daily-summary tables (docs/05-BACKEND-SCHEMA §6,
-- docs/02-TRD §5, 03-APP-FLOW Flow D). The WhatsApp slice of the originally
-- planned 0004_ocr_whatsapp migration; OCR shipped separately as 0004_ocr_usage,
-- so the WhatsApp tables land here. Apply in the Supabase SQL editor AFTER 0001.
--
-- Adds: whatsapp_recipients (staff numbers per property), whatsapp_settings
-- (one row per property — on/off + send time), and whatsapp_log (one audit row
-- per send attempt). Log INSERTs are SERVER-ONLY (service role); owners only read
-- their own. RLS reaches everything through the property chain (owns_property()).
--
-- Pro-gating note: turning the summary ON requires an active subscription. The
-- gate lives in the server action via current_user_is_pro() (ships with the
-- billing migration 0003). Until billing exists that function is absent and the
-- action treats everyone as free → the toggle stays off and the screen shows the
-- upsell, exactly like the OCR cap. The cron only sends for enabled properties,
-- so nothing goes out until a Pro owner enables it.

-- ─────────────────────────────────────────────────────────────────────────────
-- whatsapp_recipients — staff numbers that receive the daily summary (docs/05 §6)
--   phone_e164 is stored as +91XXXXXXXXXX; the server action validates the shape.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists whatsapp_recipients (
  id          uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name        text,
  phone_e164  text not null,                 -- +91XXXXXXXXXX
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

create index if not exists whatsapp_recipients_property_idx
  on whatsapp_recipients (property_id);
-- One row per number per property (re-adding a number is idempotent).
create unique index if not exists whatsapp_recipients_property_phone_idx
  on whatsapp_recipients (property_id, phone_e164);

-- ─────────────────────────────────────────────────────────────────────────────
-- whatsapp_settings — one row per property: on/off + send time (docs/05 §6)
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists whatsapp_settings (
  property_id     uuid primary key references properties(id) on delete cascade,
  enabled         boolean not null default false,
  send_time_local time    not null default '08:00',
  timezone        text    not null default 'Asia/Kolkata',
  updated_at      timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- whatsapp_log — one audit row per send attempt (docs/05 §6). Written by the cron
-- with the service role; owners SELECT/UPDATE their own. No INSERT for the API
-- role (server-insert only, docs/05 §8).
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists whatsapp_log (
  id                  uuid primary key default gen_random_uuid(),
  property_id         uuid not null references properties(id) on delete cascade,
  recipient_phone     text not null,
  send_date           date not null,
  status              text not null,         -- 'sent' | 'failed'
  provider_message_id text,
  error               text,
  created_at          timestamptz not null default now()
);

create index if not exists whatsapp_log_prop_date_idx
  on whatsapp_log (property_id, send_date);
-- One successful send per (property, recipient, day) — lets the cron skip a
-- recipient already delivered today, so a re-run never double-sends or double-bills.
create unique index if not exists whatsapp_log_sent_once_idx
  on whatsapp_log (property_id, recipient_phone, send_date)
  where (status = 'sent');

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security (docs/05 §8). Owners reach every table through the property
-- chain; cron writes (whatsapp_log inserts) go via the service role (bypasses RLS).
-- ─────────────────────────────────────────────────────────────────────────────
alter table whatsapp_recipients enable row level security;
alter table whatsapp_settings   enable row level security;
alter table whatsapp_log        enable row level security;

-- recipients: full control, yours iff the parent property is yours
drop policy if exists whatsapp_recipients_owner_all on whatsapp_recipients;
create policy whatsapp_recipients_owner_all on whatsapp_recipients
  for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- settings: full control, yours iff the parent property is yours
drop policy if exists whatsapp_settings_owner_all on whatsapp_settings;
create policy whatsapp_settings_owner_all on whatsapp_settings
  for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- log: owner SELECT/UPDATE own (mark read / inspect); INSERT is server-only
drop policy if exists whatsapp_log_owner_select on whatsapp_log;
create policy whatsapp_log_owner_select on whatsapp_log
  for select
  using (public.owns_property(property_id));

drop policy if exists whatsapp_log_owner_update on whatsapp_log;
create policy whatsapp_log_owner_update on whatsapp_log
  for update
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- Table privileges for the API roles (RLS still gates rows above). No INSERT on
-- whatsapp_log for `authenticated` — those rows are written by the service role.
grant select, insert, update, delete on whatsapp_recipients to authenticated;
grant select, insert, update, delete on whatsapp_settings   to authenticated;
grant select, update                 on whatsapp_log        to authenticated;
