-- 0002_concurrent_double_booking.test.sql — PRINT-ONLY, run by hand.
-- Proves Layer 3 (the no_double_booking exclusion constraint) is race-safe:
-- two devices saving an overlapping booking for the same room at the same
-- instant — exactly one wins (02-TRD §3).
--
-- A single SQL editor runs statements serially, so true concurrency needs TWO
-- sessions. Open two SQL editor tabs on the SAME project (Session A + Session B)
-- and run the blocks in the order shown. Requires 0001_core.sql applied and at
-- least one room you own. Replace :room_id with a real rooms.id (uuid).
--
-- Expected result: Session B's COMMIT fails with
--   ERROR: conflicting key value violates exclusion constraint "no_double_booking"
--   SQLSTATE 23P01
-- while Session A commits cleanly. Then clean up.

-- ── Session A ────────────────────────────────────────────────────────────────
-- 1) Start a transaction and insert, but DO NOT commit yet.
begin;
insert into bookings (room_id, guest_name, check_in, check_out, source, status)
values (':room_id', 'Racer A', '2026-09-10', '2026-09-13', 'walk_in', 'confirmed');
-- ...leave this transaction open and switch to Session B.

-- ── Session B ────────────────────────────────────────────────────────────────
-- 2) Insert an OVERLAPPING booking for the same room. This statement BLOCKS,
--    waiting on Session A's uncommitted row (the gist exclusion index serialises
--    the overlap check).
begin;
insert into bookings (room_id, guest_name, check_in, check_out, source, status)
values (':room_id', 'Racer B', '2026-09-12', '2026-09-15', 'walk_in', 'confirmed');
-- (this hangs — that is correct; go back to Session A)

-- ── Session A ────────────────────────────────────────────────────────────────
-- 3) Commit. Session A wins.
commit;

-- ── Session B ────────────────────────────────────────────────────────────────
-- 4) The moment A commits, B's blocked insert resolves to a constraint failure:
--      ERROR: conflicting key value violates exclusion constraint "no_double_booking"
--    Roll back the now-doomed transaction.
rollback;

-- ── Cleanup (either session) ─────────────────────────────────────────────────
delete from bookings where guest_name in ('Racer A', 'Racer B') and room_id = ':room_id';

-- PASS = Session A committed, Session B raised SQLSTATE 23P01. The overlap was
-- physically impossible even under a simultaneous two-device race.
