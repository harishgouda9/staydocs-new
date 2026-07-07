-- 0006_channex.sql — Channex "instant sync" mapping layer + plan tiers (additive).
-- Source of truth: docs/07-CHANNEX-MIDDLEWARE.md §3.3 (the four Channex tables)
-- and docs/08-PLANS-V2.md §3 (plan_tier + current_user_tier). Apply in the
-- Supabase SQL editor AFTER 0005_whatsapp.sql. Idempotent: `if not exists` +
-- guarded enum, so a re-run is a no-op (09 CX1 gate).
--
-- ADDITIVE ONLY. Does NOT touch bookings, the no_double_booking exclusion
-- constraint, sync_conflicts, or any existing column of channels beyond the single
-- sync_method addition below. iCal sync is unaffected. The one-method-per-OTA-per-
-- property invariant is ENFORCED in the server actions (09 CX3); the two columns
-- added here (channels.sync_method, channex_connections.active_channel_types) only
-- make that state auditable and queryable.

-- ─────────────────────────────────────────────────────────────────────────────
-- Enum — plan tier. Guarded (create type has no `if not exists`). plan_type
-- (monthly/annual billing period, 0003) is unchanged; plan_tier is the plan.
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  create type plan_tier as enum ('free', 'pro', 'max');
exception when duplicate_object then null; end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- channex_connections — per-property Channex link (docs/07 §3.3). Only synced
-- properties have a row, so only they ever cost money. active_channel_types
-- records which OTAs this property syncs via Channex; the matching iCal channels
-- carry sync_method='ical'. Together they make the one-method-per-OTA invariant
-- queryable — enforcement lives in the connect actions (CX3).
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists channex_connections (
  property_id          uuid primary key references properties(id) on delete cascade,
  channex_property_id  text not null unique,
  status               text not null default 'setup',           -- 'setup' | 'active' | 'error' | 'disabled'
  active_channel_types booking_source[] not null default '{}',  -- OTAs synced via Channex on this property
  last_full_sync_at    timestamptz,
  sync_error           text,
  created_at           timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- channex_room_types — StayDocs room group ↔ Channex room type + its single rate
-- plan (docs/07 §3.3 / §4 mapping layer). room_ids = the member physical rooms.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists channex_room_types (
  id                   uuid primary key default gen_random_uuid(),
  property_id          uuid not null references properties(id) on delete cascade,
  name                 text not null,                    -- "Deluxe Double"
  room_ids             uuid[] not null,                  -- member physical rooms
  occupancy            int not null default 2,
  base_rate            numeric(10,2) not null,           -- pushed as the rate-plan price
  channex_room_type_id text unique,
  channex_rate_plan_id text unique,
  created_at           timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- channex_outbox — the ARI delta queue (certification's server-side outbox,
-- docs/07 §3.1/§3.3). A conflict-checked write enqueues a row in the same
-- transaction; the sweeper coalesces pending rows per property into ≤2 calls.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists channex_outbox (
  id                   bigint generated always as identity primary key,
  property_id          uuid not null references properties(id) on delete cascade,
  kind                 text not null check (kind in ('availability', 'restrictions')),
  date_from            date not null,
  date_to              date not null,                    -- inclusive; processor expands + coalesces
  channex_room_type_id text,                             -- null = all room types (full-sync marker)
  status               text not null default 'pending',  -- 'pending' | 'sent' | 'failed'
  attempts             int not null default 0,
  next_attempt_at      timestamptz not null default now(),
  created_at           timestamptz not null default now()
);

create index if not exists channex_outbox_pending_idx
  on channex_outbox (property_id, status, next_attempt_at);

-- ─────────────────────────────────────────────────────────────────────────────
-- channex_booking_revisions — inbound idempotency + audit (docs/07 §3.2/§3.3). A
-- replayed webhook (revision_id PK) becomes a no-op. The FK to bookings is a
-- reference only (on delete set null); the bookings table itself is not altered.
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists channex_booking_revisions (
  revision_id         text primary key,                 -- Channex revision UUID
  channex_booking_id  text not null,
  property_id         uuid references properties(id) on delete cascade,
  kind                text,                             -- 'new' | 'modified' | 'cancelled'
  staydocs_booking_id uuid references bookings(id) on delete set null,
  outcome             text not null,                    -- 'applied' | 'conflict' | 'error'
  raw                 jsonb,
  processed_at        timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Coexistence guard (DB level, auditable — enforcement is in the CX3 actions).
-- Tag every existing iCal channel with sync_method='ical'; a channel moved to
-- instant sync reads 'channex'. One method per OTA per property.
-- ─────────────────────────────────────────────────────────────────────────────
alter table channels
  add column if not exists sync_method text not null default 'ical'
    check (sync_method in ('ical', 'channex'));

-- ─────────────────────────────────────────────────────────────────────────────
-- subscriptions.tier — which paid tier an active subscription grants. Defaults to
-- 'pro' so a row created by the (unchanged) create-order route carries 'pro', which
-- keeps current_user_tier() correct the moment that row flips to 'active'. Max
-- checkout (a later phase) sets tier='max' explicitly at insert. Existing active
-- rows are grandfathered to 'pro' (docs/08 §3).
-- ─────────────────────────────────────────────────────────────────────────────
alter table subscriptions
  add column if not exists tier plan_tier not null default 'pro';

update subscriptions
  set tier = 'pro'
  where status = 'active' and tier is distinct from 'pro';

-- ─────────────────────────────────────────────────────────────────────────────
-- current_user_tier() — the caller's active tier, or 'free' when there is no
-- active row. Mirrors current_user_is_pro(): SECURITY DEFINER (ignores the read
-- policy) but scoped to auth.uid() so a user can only ask about themselves; STABLE.
-- current_user_is_pro() is intentionally LEFT UNCHANGED — its exists() check
-- already returns true for any active Pro/Max row, so it keeps working (true for
-- pro OR max) without re-touching the Pro-gating money path in this phase.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.current_user_tier()
returns plan_tier
language sql security definer set search_path = public stable as $$
  select coalesce(
    (select tier
       from subscriptions
      where owner_id = auth.uid()
        and status = 'active'
        and period_end > now()
      order by period_end desc
      limit 1),
    'free'::plan_tier
  );
$$;

grant execute on function public.current_user_tier() to authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security (mirrors whatsapp_log, docs/05 §8). Owners SELECT their own
-- Channex rows through the property chain; every INSERT/UPDATE/DELETE is
-- service-role only (no write policy, no write grant). channex_outbox is an
-- internal queue — no owner SELECT at all.
-- ─────────────────────────────────────────────────────────────────────────────
alter table channex_connections       enable row level security;
alter table channex_room_types        enable row level security;
alter table channex_outbox            enable row level security;
alter table channex_booking_revisions enable row level security;

-- connections: owner reads own (via property chain); server (service role) writes
drop policy if exists channex_connections_owner_select on channex_connections;
create policy channex_connections_owner_select on channex_connections
  for select
  using (public.owns_property(property_id));

-- room types: owner reads own; server writes
drop policy if exists channex_room_types_owner_select on channex_room_types;
create policy channex_room_types_owner_select on channex_room_types
  for select
  using (public.owns_property(property_id));

-- booking revisions: owner audit read; property_id is null for unmapped/error
-- revisions, so owns_property(null) = false keeps those server-only.
drop policy if exists channex_booking_revisions_owner_select on channex_booking_revisions;
create policy channex_booking_revisions_owner_select on channex_booking_revisions
  for select
  using (public.owns_property(property_id));

-- channex_outbox: no owner-facing policy — internal queue, service role only.

-- Table privileges. SELECT only for `authenticated` on the three owner-readable
-- tables (RLS still gates which rows). No grant on channex_outbox. All writes go
-- through the service role, which bypasses RLS.
grant select on channex_connections       to authenticated;
grant select on channex_room_types        to authenticated;
grant select on channex_booking_revisions to authenticated;
