-- 0001_core.sql — StayDocs core schema
-- Source of truth: docs/05-BACKEND-SCHEMA.md §2–§3, §8.
-- Apply in the Supabase SQL editor. Idempotent-ish: uses `if not exists` where
-- Postgres allows it. The exclusion constraint in §3 IS the product — see
-- supabase/tests/0001_no_double_booking.test.sql to verify it.

-- ─────────────────────────────────────────────────────────────────────────────
-- Extensions
-- ─────────────────────────────────────────────────────────────────────────────
create extension if not exists btree_gist;   -- required for the exclusion constraint
create extension if not exists pgcrypto;      -- gen_random_uuid / gen_random_bytes

-- ─────────────────────────────────────────────────────────────────────────────
-- Enums
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  create type booking_status as enum ('confirmed','pending','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type booking_source as enum ('walk_in','call','direct','airbnb','booking','agoda','mmt');
exception when duplicate_object then null; end $$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists properties (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  location   text,
  created_at timestamptz not null default now()
);

create table if not exists rooms (
  id                uuid primary key default gen_random_uuid(),
  property_id       uuid not null references properties(id) on delete cascade,
  name              text not null,
  capacity          int  not null default 2,
  default_price     numeric(10,2) not null default 0,
  -- unguessable token for this room's PUBLIC iCal export feed (F7 export)
  ical_export_token text not null unique default encode(gen_random_bytes(16),'hex'),
  created_at        timestamptz not null default now()
);

create table if not exists bookings (
  id                     uuid primary key default gen_random_uuid(),
  client_id              uuid unique,            -- client-generated, idempotent offline-queue replay (F8)
  room_id                uuid not null references rooms(id) on delete cascade,
  guest_name             text not null,
  guest_phone            text,
  guest_email            text,
  total_guests           int default 1,
  check_in               date not null,
  check_out              date not null,
  total_amount           numeric(10,2) default 0,
  paid_amount            numeric(10,2) default 0,
  source                 booking_source not null default 'walk_in',
  channel_reservation_id text,                   -- OTA UID, for idempotent import
  complimentary_breakfast boolean default false,
  status                 booking_status not null default 'confirmed',
  notes                  text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint bookings_dates_chk check (check_out > check_in),
  -- generated half-open date range [check_in, check_out)
  during daterange generated always as (daterange(check_in, check_out, '[)')) stored
);

-- ─────────────────────────────────────────────────────────────────────────────
-- The double-booking guarantee (docs/05-BACKEND-SCHEMA §3 — the most important
-- code in the app). Physically rejects two overlapping non-cancelled stays in
-- the same room, even under a race between two devices.
-- ─────────────────────────────────────────────────────────────────────────────
do $$ begin
  alter table bookings
    add constraint no_double_booking
    exclude using gist (
      room_id with =,
      during  with &&
    ) where (status <> 'cancelled');
exception when duplicate_object or duplicate_table then null; end $$;

create index if not exists bookings_room_dates_idx on bookings (room_id, check_in, check_out);
create index if not exists bookings_channel_uid_idx on bookings (channel_reservation_id);

create table if not exists day_overrides (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references rooms(id) on delete cascade,
  date            date not null,
  price_override  numeric(10,2),
  is_blocked      boolean default false,
  note            text,
  created_at      timestamptz not null default now(),
  unique (room_id, date)
);

-- keep bookings.updated_at honest
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists bookings_set_updated_at on bookings;
create trigger bookings_set_updated_at
  before update on bookings
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────────
-- Ownership helpers (SECURITY DEFINER so RLS policies don't recurse)
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.owns_property(p_property_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from properties
    where id = p_property_id and owner_id = auth.uid()
  );
$$;

create or replace function public.owns_room(p_room_id uuid)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from rooms r
    join properties p on p.id = r.property_id
    where r.id = p_room_id and p.owner_id = auth.uid()
  );
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security — owner-scoped on every table (docs/05-BACKEND-SCHEMA §8)
-- ─────────────────────────────────────────────────────────────────────────────
alter table properties     enable row level security;
alter table rooms          enable row level security;
alter table bookings       enable row level security;
alter table day_overrides  enable row level security;

-- properties: a row is yours iff owner_id = auth.uid()
drop policy if exists properties_owner_all on properties;
create policy properties_owner_all on properties
  for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- rooms: yours iff the parent property is yours
drop policy if exists rooms_owner_all on rooms;
create policy rooms_owner_all on rooms
  for all
  using (public.owns_property(property_id))
  with check (public.owns_property(property_id));

-- bookings: yours iff the parent room chains up to a property you own
drop policy if exists bookings_owner_all on bookings;
create policy bookings_owner_all on bookings
  for all
  using (public.owns_room(room_id))
  with check (public.owns_room(room_id));

-- day_overrides: same chain as bookings
drop policy if exists day_overrides_owner_all on day_overrides;
create policy day_overrides_owner_all on day_overrides
  for all
  using (public.owns_room(room_id))
  with check (public.owns_room(room_id));

-- Table privileges for the API roles (RLS still gates row visibility above)
grant select, insert, update, delete
  on properties, rooms, bookings, day_overrides
  to authenticated;
