# 05 — Backend Schema (Supabase / Postgres)

**Product:** StayDocs v1.0 · **Date:** 2 June 2026

Tables, the double-booking guarantee, RLS, and the new tables for OCR metering and WhatsApp. SQL is illustrative — Claude Code should produce final migrations and you paste them into the Supabase SQL editor. **RLS on every table.**

---

## 1. Entity overview

```
auth.users (Supabase)
   └─ properties (owner_id → users)
        ├─ rooms
        │    ├─ bookings            ← conflict constraint lives here
        │    └─ day_overrides       ← blocks + price overrides
        ├─ channels                 ← OTA iCal (read-only import)
        └─ whatsapp_recipients
subscriptions (owner_id)            ← Razorpay one-time orders
notification_prefs / notifications (owner_id)
ocr_usage (owner_id, month)         ← free-tier metering
whatsapp_log (property_id, date)    ← send audit
```

## 2. Core tables

```sql
create extension if not exists btree_gist;   -- needed for the exclusion constraint

create table properties (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  location text,
  created_at timestamptz default now()
);

create table rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name text not null,
  capacity int not null default 2,
  default_price numeric(10,2) not null default 0,
  -- unguessable token for this room's PUBLIC iCal export feed (F7 export)
  ical_export_token text not null unique default encode(gen_random_bytes(16),'hex'),
  created_at timestamptz default now()
);

create type booking_status as enum ('confirmed','pending','cancelled');
create type booking_source as enum ('walk_in','call','direct','airbnb','booking','agoda','mmt');

create table bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid unique,                  -- client-generated, for idempotent offline-queue replay (F8)
  room_id uuid not null references rooms(id) on delete cascade,
  guest_name text not null,
  guest_phone text,
  guest_email text,
  total_guests int default 1,
  check_in date not null,
  check_out date not null,
  total_amount numeric(10,2) default 0,
  paid_amount numeric(10,2) default 0,
  source booking_source not null default 'walk_in',
  channel_reservation_id text,            -- OTA UID, for idempotent import
  complimentary_breakfast boolean default false,
  status booking_status not null default 'confirmed',
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  check (check_out > check_in)
);
```

## 3. The double-booking guarantee (the most important code in the app)

```sql
-- a generated date range per booking, half-open [check_in, check_out)
alter table bookings
  add column during daterange
  generated always as (daterange(check_in, check_out, '[)')) stored;

-- physically reject two overlapping non-cancelled stays in the same room
alter table bookings
  add constraint no_double_booking
  exclude using gist (
    room_id with =,
    during  with &&
  ) where (status <> 'cancelled');

-- helpful indexes
create index bookings_room_dates_idx on bookings (room_id, check_in, check_out);
create index bookings_channel_uid_idx on bookings (channel_reservation_id);
```

This makes an overlapping insert **impossible at the database level**, even under a race between two devices. The server's create/edit action must catch the unique/exclusion violation and translate it into a friendly `ConflictError` (with the conflicting booking looked up for the message). Owner-blocked dates are checked in the server action against `day_overrides` (below); optionally enforce them with a second exclusion via a combined availability view.

```sql
create table day_overrides (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  date date not null,
  price_override numeric(10,2),
  is_blocked boolean default false,
  note text,
  created_at timestamptz default now(),
  unique (room_id, date)
);
```

## 4. OTA channels — two-way iCal sync (import + export, F7)

```sql
create table channels (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  channel_type booking_source not null,     -- airbnb/booking/agoda/mmt
  ical_url text not null,                    -- the OTA's feed we IMPORT from
  room_mapping jsonb,                        -- {feed_room: room_id}
  last_synced_at timestamptz,
  sync_error text,
  auto_sync_enabled boolean default true,
  created_at timestamptz default now()
);
```

**Import** = upsert keyed on `channel_reservation_id` (the iCal UID), idempotent on re-sync. Imported events are tagged with their `source`.

**Export** = the public, tokenized feed at `/api/ical/export/[rooms.ical_export_token].ics`. It is generated on the fly from `bookings` (non-cancelled) + `day_overrides` (blocked) for that room — **no extra table needed**. Privacy: `SUMMARY:Unavailable` only, never guest PII. Echo prevention: when serving the feed an OTA will import, exclude `bookings` whose `source` = that OTA.

**Import-conflict resolution** — because the exclusion constraint forbids overlaps, an overlapping imported booking can't be inserted; capture it here instead of dropping it:

```sql
create table sync_conflicts (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  channel_id uuid references channels(id) on delete cascade,
  room_id uuid references rooms(id) on delete set null,
  incoming_uid text,                         -- the OTA event UID
  incoming_guest text,
  incoming_check_in date,
  incoming_check_out date,
  conflicting_booking_id uuid references bookings(id) on delete set null,
  status text not null default 'open',       -- 'open' | 'resolved' | 'ignored'
  raw_event jsonb,
  created_at timestamptz default now()
);
create index sync_conflicts_open_idx on sync_conflicts (property_id, status);
```
On import: try the upsert; on exclusion-constraint violation, insert a `sync_conflicts` row (status `open`) and raise a `sync_error` notification. The owner resolves it (cancel/move one side). Never silently drop, never corrupt the calendar.

## 5. OCR usage metering (free-tier cap)

```sql
create table ocr_usage (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  month date not null,                       -- date_trunc('month', now())::date
  scan_count int not null default 0,
  unique (owner_id, month)
);
```
Server flow on `/api/ocr/scan`: `select` this month's row — if free user and `scan_count >= FREE_OCR_CAP (10)` return `{capped:true}` — else process, then `insert ... on conflict (owner_id,month) do update set scan_count = ocr_usage.scan_count + 1`. Pro users skip the cap check.

## 6. WhatsApp tables

```sql
create table whatsapp_recipients (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name text,
  phone_e164 text not null,                  -- +91XXXXXXXXXX
  active boolean default true,
  created_at timestamptz default now()
);

create table whatsapp_settings (
  property_id uuid primary key references properties(id) on delete cascade,
  enabled boolean default false,
  send_time_local time default '08:00',
  timezone text default 'Asia/Kolkata'
);

create table whatsapp_log (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  recipient_phone text not null,
  send_date date not null,
  status text not null,                      -- 'sent' | 'failed'
  provider_message_id text,
  error text,
  created_at timestamptz default now()
);
create index whatsapp_log_prop_date_idx on whatsapp_log (property_id, send_date);
```
The daily cron reads `whatsapp_settings` (enabled), `whatsapp_recipients` (active), and today's `bookings`, builds the body, sends via the BSP, and writes one `whatsapp_log` row per recipient. Inserts to `whatsapp_log` are **server-only** (service role).

## 7. Subscriptions, notifications, prefs

```sql
create type plan_type as enum ('monthly','annual');
create type sub_status as enum ('pending','active','expired');

create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan plan_type,
  status sub_status not null default 'pending',
  razorpay_order_id text,
  razorpay_payment_id text,
  period_start timestamptz,
  period_end timestamptz,
  created_at timestamptz default now()
);

create table notification_prefs (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  daily_summary_enabled boolean default true,
  booking_alerts_enabled boolean default true,
  sync_failure_alerts_enabled boolean default true
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  type text not null,                        -- booking_new | sync_error | payment_received | conflict_blocked | whatsapp_failed
  title text not null,
  body text,
  related_entity_id uuid,
  related_entity_type text,
  read boolean default false,
  created_at timestamptz default now()
);
create index notifications_owner_unread_idx on notifications (owner_id, read);
```
`current_user_is_pro()` SQL helper: true if an `active` subscription with `period_end > now()` exists. Free-tier limits (2 rooms / 30 bookings-per-month / 10 OCR) are checked in server actions, gated by this helper.

## 8. Row-Level Security (every table)
- Enable RLS on all tables.
- Owner-scoped policies: a row is visible/editable only if its `owner_id = auth.uid()`, or its `property_id`/`room_id` chains up to a property the user owns. Write helper SQL functions for the chained checks.
- `notifications`, `whatsapp_log`: **SELECT/UPDATE** by owner; **INSERT** only via service role (server).
- `ocr_usage`, `sync_conflicts`: owner can SELECT/UPDATE own; writes via server.
- **`ical_export_token` / the export route are intentionally public** (OTAs fetch anonymously) — this is the one read path that bypasses RLS, which is safe because the feed carries zero PII. Treat the token like a password; rotate on demand.
- Demo mode never touches these tables (sessionStorage only).

## 9. Migrations order
1. `0001_core.sql` — extensions, properties, rooms (incl. `ical_export_token`), bookings + **exclusion constraint**, day_overrides, enums, RLS.
2. `0002_channels.sql` — channels + `sync_conflicts` + indexes + RLS.
3. `0003_billing_notifs.sql` — subscriptions, notification_prefs, notifications, `current_user_is_pro()`, RLS.
4. `0004_ocr_whatsapp.sql` — ocr_usage, whatsapp_recipients, whatsapp_settings, whatsapp_log, RLS.

Test each on a Supabase **branch DB** before applying to production. The exclusion constraint is the one to verify hardest: write a test that tries to insert two overlapping bookings in the same room and asserts the second fails.
