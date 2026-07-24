-- 0008_active_property.sql — which property the owner is currently looking at
-- (docs/12 P2). Additive; nothing here changes billing, bookings, or the
-- no_double_booking exclusion constraint.
--
-- Apply in the Supabase SQL editor AFTER 0007_per_property_plans.sql.
-- Idempotent: `if not exists` throughout, so a re-run is a no-op.
--
-- There was no `profiles` table before this — the owner's name/email live in
-- auth.users metadata and every screen independently picked "the first property by
-- created_at". P2 needs ONE durable answer to "which property am I on?", so this
-- adds the smallest possible profile row: the active property pointer. Identity
-- stays in auth.users; do not grow this table into a second source of truth for it.

create table if not exists profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  -- Null is valid and means "not chosen yet" — the app falls back to the owner's
  -- first property. on delete set null so deleting the active property cannot
  -- strand the owner on a dangling id.
  active_property_id uuid references properties(id) on delete set null,
  updated_at         timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- Row-Level Security — a row is yours iff it IS you. The owner writes this one
-- themselves (unlike subscriptions), because it is a harmless UI preference: the
-- worst a forged write could do is point you at your own other property. The
-- with-check on the FK is enforced by properties' own RLS at read time, and the
-- server action validates ownership before writing.
-- ─────────────────────────────────────────────────────────────────────────────
alter table profiles enable row level security;

drop policy if exists profiles_self_all on profiles;
create policy profiles_self_all on profiles
  for all
  using (id = auth.uid())
  with check (id = auth.uid());

grant select, insert, update on profiles to authenticated;
