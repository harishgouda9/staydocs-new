-- 0002_channels.sql — two-way iCal sync (import + export, F7)
-- Source of truth: docs/05-BACKEND-SCHEMA.md §4 and docs/02-TRD.md §5B.
-- Apply in the Supabase SQL editor AFTER 0001_core.sql.
--
-- Adds: channels (OTA iCal connections we IMPORT from + a per-channel EXPORT
-- token), sync_conflicts (an overlapping import is captured here, never dropped),
-- and notifications (a sync_error alert is raised on every captured conflict).
-- The notifications table is defined here because import needs it; the billing
-- migration (0003, docs §7) re-declares it with `if not exists`, so this is safe.

-- ─────────────────────────────────────────────────────────────────────────────
-- channels — one row per connected OTA feed (docs/05 §4)
--   room_mapping shape (handles both listing styles, docs/02-TRD §5B 5–6):
--     { "mode": "room",      "room_ids": ["<uuid>"] }              -- one feed → one room
--     { "mode": "room_type", "room_ids": ["<uuid>", "<uuid>", …] } -- one listing = N rooms
--   export_token is THIS channel's PUBLIC, echo-safe export feed (separate from a
--   room's generic rooms.ical_export_token); rotate on demand if a link leaks.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists channels (
  id                 uuid primary key default gen_random_uuid(),
  property_id        uuid not null references properties(id) on delete cascade,
  channel_type       booking_source not null,                 -- airbnb/booking/agoda/mmt
  ical_url           text not null,                           -- the OTA feed we IMPORT from
  room_mapping       jsonb not null default '{}'::jsonb,       -- mode + room_ids (above)
  export_token       text not null unique
                       default encode(gen_random_bytes(16), 'hex'),
  last_synced_at     timestamptz,
  sync_error         text,
  auto_sync_enabled  boolean not null default true,
  created_at         timestamptz not null default now()
);

create index if not exists channels_property_idx on channels (property_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- sync_conflicts — an imported OTA booking that clashes with an existing one
-- can't be inserted (the no_double_booking exclusion constraint forbids it), so
-- we capture it here instead of dropping it (docs/05 §4, docs/02-TRD §5B import).
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists sync_conflicts (
  id                     uuid primary key default gen_random_uuid(),
  property_id            uuid not null references properties(id) on delete cascade,
  channel_id             uuid references channels(id) on delete cascade,
  room_id                uuid references rooms(id) on delete set null,
  incoming_uid           text,                                -- the OTA event UID (keyed)
  incoming_guest         text,
  incoming_check_in      date,
  incoming_check_out     date,
  conflicting_booking_id uuid references bookings(id) on delete set null,
  status                 text not null default 'open',        -- 'open' | 'resolved' | 'ignored'
  raw_event              jsonb,
  created_at             timestamptz not null default now()
);

create index if not exists sync_conflicts_open_idx on sync_conflicts (property_id, status);
-- One open conflict per (channel, incoming uid) — keeps re-syncs from piling up
-- duplicate rows for the same unresolved clash.
create unique index if not exists sync_conflicts_open_uid_idx
  on sync_conflicts (channel_id, incoming_uid)
  where (status = 'open');

-- ─────────────────────────────────────────────────────────────────────────────
-- notifications — owner-facing alerts (docs/05 §7). Defined here because import
-- raises a 'sync_error' notification on every captured conflict. INSERT is
-- server-only (service role); owners SELECT/UPDATE their own.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists notifications (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users(id) on delete cascade,
  type                text not null,            -- booking_new | sync_error | payment_received | …
  title               text not null,
  body                text,
  related_entity_id   uuid,
  related_entity_type text,
  read                boolean not null default false,
  created_at          timestamptz not null default now()
);

create index if not exists notifications_owner_unread_idx on notifications (owner_id, read);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security (docs/05 §8). Owners reach channels/sync_conflicts through
-- the property chain; writes during sync go via the service role (bypasses RLS).
-- ─────────────────────────────────────────────────────────────────────────────
alter table channels       enable row level security;
alter table sync_conflicts enable row level security;
alter table notifications  enable row level security;

-- channels: yours iff the parent property is yours
drop policy if exists channels_owner_all on channels;
create policy channels_owner_all on channels
  for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- sync_conflicts: owner can SEE and RESOLVE (update status) own rows; the server
-- (service role) inserts them — no insert policy for authenticated.
drop policy if exists sync_conflicts_owner_select on sync_conflicts;
create policy sync_conflicts_owner_select on sync_conflicts
  for select
  using (public.owns_property(property_id));

drop policy if exists sync_conflicts_owner_update on sync_conflicts;
create policy sync_conflicts_owner_update on sync_conflicts
  for update
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- notifications: owner SELECT/UPDATE (mark read) own; INSERT server-only
drop policy if exists notifications_owner_select on notifications;
create policy notifications_owner_select on notifications
  for select
  using (owner_id = auth.uid());

drop policy if exists notifications_owner_update on notifications;
create policy notifications_owner_update on notifications
  for update
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Table privileges for the API roles (RLS still gates rows above). No INSERT on
-- sync_conflicts/notifications for `authenticated` — those are written by the
-- service role during sync.
grant select, insert, update, delete on channels       to authenticated;
grant select, update                 on sync_conflicts to authenticated;
grant select, update                 on notifications  to authenticated;
