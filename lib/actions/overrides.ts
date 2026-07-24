"use server";

/**
 * Owner day-override writes (05-BACKEND-SCHEMA §3, 03-APP-FLOW C2). The calendar
 * ActionPanel blocks/unblocks dates and sets per-night prices. RLS (owns_room)
 * gates every row to the signed-in owner; a blocked date then counts as
 * unavailable in the same availability math a booking does.
 *
 * Like the booking action, this NEVER throws across the boundary — it returns a
 * serializable OverrideResult. Read-modify-write so a price edit doesn't wipe a
 * block (and vice-versa), and a fully-cleared row is deleted to keep the table
 * tidy — exactly the demo store's semantics.
 */
import { getCurrentUser, getServerClient } from "@/lib/supabase";
import { assertPropertyScope } from "@/lib/property-guard";
import { channexAfterOverrideWrite } from "@/lib/channex/write-hooks";
import type { DayOverride, OverrideInput, OverrideResult } from "@/lib/bookings";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const OVERRIDE_COLUMNS = "id,room_id,date,price_override,is_blocked,note";

function authFailure(): OverrideResult {
  return { ok: false, kind: "AuthError", friendly: "Your session expired. Please sign in again." };
}
function serverFailure(friendly = "We couldn't save that change. Please try again."): OverrideResult {
  return { ok: false, kind: "ServerError", friendly };
}

interface OverrideRow {
  id: string;
  room_id: string;
  date: string;
  price_override: number | null;
  is_blocked: boolean | null;
  note: string | null;
}

/** Block/unblock and/or price the given dates of a room. */
export async function setDayOverrides(input: OverrideInput): Promise<OverrideResult> {
  const user = await getCurrentUser();
  if (!user) return authFailure();

  const dates = Array.from(new Set(input.dates)).filter((d) => DATE_RE.test(d));
  if (!input.roomId || dates.length === 0) return serverFailure("Pick at least one valid date.");
  if (dates.length > 366) return serverFailure("That's too many days at once.");
  if (input.priceOverride != null && (!Number.isFinite(input.priceOverride) || input.priceOverride < 0)) {
    return serverFailure("Enter a valid price.");
  }

  const supabase = await getServerClient();

  // LAYER 2 (docs/12 P3): the room must belong to the property the calendar panel
  // captured when it opened — never inferred from the roomId. A mid-flow property
  // switch therefore cannot block or re-price the wrong property's nights.
  const scope = await assertPropertyScope(supabase, {
    propertyId: input.propertyId,
    roomId: input.roomId,
  });
  if (!scope.ok) return { ok: false, kind: "ScopeError", friendly: scope.friendly };

  const { data: existingRows, error: readErr } = await supabase
    .from("day_overrides")
    .select(OVERRIDE_COLUMNS)
    .eq("room_id", input.roomId)
    .in("date", dates);
  if (readErr) return serverFailure();

  const existing = new Map((existingRows ?? []).map((r) => [(r as OverrideRow).date, r as OverrideRow]));

  const toUpsert: Array<{
    room_id: string;
    date: string;
    is_blocked: boolean;
    price_override: number | null;
    note: string | null;
  }> = [];
  const toClear: string[] = [];
  for (const date of dates) {
    const prev = existing.get(date);
    const isBlocked = input.isBlocked !== undefined ? input.isBlocked : (prev?.is_blocked ?? false);
    const price = input.priceOverride !== undefined ? input.priceOverride : (prev?.price_override ?? null);

    // Note is independent of block/price. Undefined => keep as-is.
    // null/empty => clear.
    const note =
      input.note !== undefined
        ? input.note === null || input.note.trim() === ""
          ? null
          : input.note.trim()
        : (prev?.note ?? null);

    // Fully cleared row: delete it to keep the table tidy.
    if (!isBlocked && price == null && note == null) {
      toClear.push(date);
    } else {
      toUpsert.push({ room_id: input.roomId, date, is_blocked: isBlocked, price_override: price, note });
    }
  }

  if (toClear.length > 0) {
    const { error } = await supabase.from("day_overrides").delete().eq("room_id", input.roomId).in("date", toClear);
    if (error) return serverFailure();
  }

  let saved: OverrideRow[] = [];
  if (toUpsert.length > 0) {
    const { data, error } = await supabase
      .from("day_overrides")
      .upsert(toUpsert, { onConflict: "room_id,date" })
      .select(OVERRIDE_COLUMNS);
    if (error) return serverFailure();
    saved = (data ?? []) as OverrideRow[];
  }

  // CX5 delta detection: a block/unblock changes availability, a price change
  // rides the restrictions endpoint (docs/09 CX5). A note-only save changes
  // nothing Channex sees. Both writes above committed before this line.
  const blockChanged = input.isBlocked !== undefined;
  const priceChanged = input.priceOverride !== undefined;
  if (blockChanged || priceChanged) {
    await channexAfterOverrideWrite(input.roomId, dates, { blockChanged, priceChanged });
  }

  const overrides: DayOverride[] = saved.map((r) => ({
    id: r.id,
    room_id: r.room_id,
    date: r.date,
    price_override: r.price_override,
    is_blocked: r.is_blocked,
    note: r.note,
  }));
  return { ok: true, overrides };
}
