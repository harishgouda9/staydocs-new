-- 0010_channex_room_scope.sql — Layer 3 backstop for Channex room groups (docs/12 P3).
-- Apply in the Supabase SQL editor AFTER 0009_property_scope.sql.
-- Additive and idempotent; does NOT touch bookings, the no_double_booking
-- exclusion constraint, or lib/availability.ts.

-- ─────────────────────────────────────────────────────────────────────────────
-- channex_room_types.room_ids carries the SAME risk 0009 closed for
-- channels.room_mapping: a stored array of room ids that could drift from the
-- rooms' real property_id (a hand-edited row, a restored backup). The instant-
-- sync ingest path (lib/channex/ingest-store.ts) places bookings into whichever
-- rooms a group lists, so a drifted group is a wrong-property write waiting to
-- happen. createRoomTypeGroup validates this at creation (docs/12 P3, Layer 2);
-- this trigger is the same "cannot drift" backstop 0009 gave channels — a
-- future writer of this table gets the invariant for free instead of having to
-- remember it.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.channex_room_types_in_property()
returns trigger
language plpgsql as $$
declare
  stray int;
begin
  if new.room_ids is null or array_length(new.room_ids, 1) is null then
    return new; -- nothing mapped yet
  end if;

  select count(*)
    into stray
    from unnest(new.room_ids) as m(room_id)
    left join rooms r on r.id = m.room_id
   where r.id is null or r.property_id <> new.property_id;

  if stray > 0 then
    raise exception
      'channex_room_types references % room(s) outside property %', stray, new.property_id
      using errcode = 'check_violation';
  end if;

  return new;
end $$;

drop trigger if exists channex_room_types_in_property_trg on channex_room_types;
create trigger channex_room_types_in_property_trg
  before insert or update of room_ids, property_id on channex_room_types
  for each row execute function public.channex_room_types_in_property();
