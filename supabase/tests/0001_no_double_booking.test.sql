-- 0001_no_double_booking.test.sql
-- Verifies the `no_double_booking` exclusion constraint from 0001_core.sql.
-- Inserts two OVERLAPPING bookings in the same room and asserts the SECOND FAILS.
--
-- Run AFTER 0001_core.sql in the Supabase SQL editor, AND after at least one
-- auth user exists (sign up a test user first). It owns its data via a real
-- auth.users id, creates throwaway property/room/bookings, asserts, then
-- DELETEs everything it made — so a passing run leaves the database untouched.
--
-- Expected output:  NOTICE:  PASS — overlapping booking rejected (SQLSTATE 23P01)

do $$
declare
  v_owner   uuid;
  v_prop    uuid;
  v_room    uuid;
  v_blocked boolean := false;
begin
  -- Use a real auth user (FK target). Bail clearly if none exists yet.
  select id into v_owner from auth.users limit 1;
  if v_owner is null then
    raise exception 'No auth.users row found — create a test user before running this test.';
  end if;

  -- Throwaway property + room owned by that user.
  insert into properties (owner_id, name, location)
    values (v_owner, '__test_property__', 'Test')
    returning id into v_prop;

  insert into rooms (property_id, name, capacity, default_price)
    values (v_prop, '__test_room__', 2, 1000)
    returning id into v_room;

  -- Booking 1: 12–14 Jun (occupies nights of 12 and 13).
  insert into bookings (room_id, guest_name, check_in, check_out, source, status)
    values (v_room, 'Guest A', date '2026-06-12', date '2026-06-14', 'walk_in', 'confirmed');

  -- Booking 2: 13–15 Jun — OVERLAPS night of 13 in the SAME room. Must fail.
  begin
    insert into bookings (room_id, guest_name, check_in, check_out, source, status)
      values (v_room, 'Guest B', date '2026-06-13', date '2026-06-15', 'walk_in', 'confirmed');
    -- If we reach here the constraint did NOT fire — that is a hard failure.
  exception
    when exclusion_violation then           -- SQLSTATE 23P01
      v_blocked := true;
  end;

  if not v_blocked then
    -- Clean up before failing so we don't leave test rows behind.
    delete from properties where id = v_prop;
    raise exception 'FAIL — overlapping booking was ACCEPTED; the exclusion constraint is not protecting this room.';
  end if;

  -- Sanity: a cancelled overlap is allowed (constraint only covers status <> cancelled).
  insert into bookings (room_id, guest_name, check_in, check_out, source, status)
    values (v_room, 'Guest C (cancelled)', date '2026-06-13', date '2026-06-15', 'walk_in', 'cancelled');

  -- Sanity: an adjacent, non-overlapping booking (half-open) is allowed.
  insert into bookings (room_id, guest_name, check_in, check_out, source, status)
    values (v_room, 'Guest D', date '2026-06-14', date '2026-06-16', 'walk_in', 'confirmed');

  -- Tidy up — cascade removes the room + all test bookings.
  delete from properties where id = v_prop;

  raise notice 'PASS — overlapping booking rejected (SQLSTATE 23P01); cancelled overlap and adjacent stay allowed.';
end $$;
