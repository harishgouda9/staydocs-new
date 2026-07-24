-- 0009_property_scope.sql — per-property scoping backstops (docs/12 P3).
-- Apply in the Supabase SQL editor AFTER 0008_active_property.sql.
-- Additive and idempotent; does NOT touch bookings, the no_double_booking
-- exclusion constraint, or lib/availability.ts. P3 adds guards AROUND the
-- conflict engine, never inside it.

-- ─────────────────────────────────────────────────────────────────────────────
-- notifications.property_id — which property an alert is about (docs/12 P3).
-- NULL means account-level (billing, renewals): those show on every property.
-- Existing rows stay NULL on purpose — they pre-date multi-property and belong to
-- the account, not to one property.
-- ─────────────────────────────────────────────────────────────────────────────
alter table notifications
  add column if not exists property_id uuid references properties(id) on delete cascade;

-- The drawer reads "this property's rows + account-level rows, newest first".
create index if not exists notifications_owner_property_created_idx
  on notifications (owner_id, property_id, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- whatsapp_* already carry property_id (0005_whatsapp.sql): whatsapp_settings is
-- keyed by it, recipients and log reference it. Only the per-property read indexes
-- were missing — add them so a multi-property account doesn't scan.
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists whatsapp_recipients_property_idx
  on whatsapp_recipients (property_id, active);

create index if not exists whatsapp_log_property_date_idx
  on whatsapp_log (property_id, send_date desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- sync_conflicts is read per property by the channels screen (it already carries
-- property_id from 0002_channels.sql) — index the open-conflicts lookup.
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists sync_conflicts_property_status_idx
  on sync_conflicts (property_id, status, created_at desc);

-- ─────────────────────────────────────────────────────────────────────────────
-- channels: the per-property list read (and the Layer 3 mapping check below).
-- ─────────────────────────────────────────────────────────────────────────────
create index if not exists channels_property_idx on channels (property_id);

-- ─────────────────────────────────────────────────────────────────────────────
-- LAYER 3 BACKSTOP — a channel's room_mapping may only reference rooms of the
-- channel's OWN property. Enforced as a trigger rather than only at connect time:
-- connect-time validation lives in one action today, but sync/ingest/switchover
-- all rewrite channels rows, and any future writer would silently bypass a
-- code-only check. A trigger cannot drift — it is the one place the invariant
-- cannot be forgotten. The connect action ALSO validates, so the owner gets
-- friendly copy instead of a raw constraint error on the happy path.
-- ─────────────────────────────────────────────────────────────────────────────
create or replace function public.channels_mapping_in_property()
returns trigger
language plpgsql as $$
declare
  mapped uuid[];
  stray  int;
begin
  -- room_mapping = { mode: 'room'|'room_type', room_ids: uuid[] }
  select coalesce(array_agg(value::text::uuid), '{}')
    into mapped
    from jsonb_array_elements(coalesce(new.room_mapping->'room_ids', '[]'::jsonb));

  if array_length(mapped, 1) is null then
    return new; -- nothing mapped yet
  end if;

  select count(*)
    into stray
    from unnest(mapped) as m(room_id)
    left join rooms r on r.id = m.room_id
   where r.id is null or r.property_id <> new.property_id;

  if stray > 0 then
    raise exception
      'channel room_mapping references % room(s) outside property %', stray, new.property_id
      using errcode = 'check_violation';
  end if;

  return new;
end $$;

drop trigger if exists channels_mapping_in_property_trg on channels;
create trigger channels_mapping_in_property_trg
  before insert or update of room_mapping, property_id on channels
  for each row execute function public.channels_mapping_in_property();
