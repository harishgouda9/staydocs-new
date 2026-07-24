# Staydocs - Planned Engineering Tasks

## Step 1: UI Compact Bar
- [x] Inspect `components/calendar/RoomCalendar.tsx` to see how `ActionPanel` is opened/closed and what data is passed
- [x] Update `components/calendar/ActionPanel.tsx` to render a compact bottom toolbar (still bottom, slimmer)
- [x] Ensure booking/date actions still work (Book, Block/Open, Add note, Price save, Close)

## Step 2: Fix Quick Add / Add Booking save + availability messaging
- [x] Inspect `lib/availability.ts` and `lib/bookings.ts` for range semantics (night [d,d+1) vs check-out handling)
- [x] Update `components/forms/QuickAddForm.tsx` availability hint logic so check-in/check-out hints don’t show incorrect booked/unavailable state
- [x] Verify booking submit mutation wiring so saving works in demo + account modes

## Step 3: Settings - Add/Edit Rooms management
- [x] Inspect existing settings components for any room-related UI (`components/settings/*`)
- [x] Add a “Rooms” section allowing demo + account users to add/edit rooms
- [x] Wire to existing store/mutations (no new dependencies)

## Step 4: Free plan room limit 2 → 5 (upgrade to Pro past 5)
- [x] Locate quota enforcement logic (`lib/pro.ts`, billing/quota related code)
- [x] Update quota check + error mapping so free allows up to 5 rooms
- [x] Ensure upgrade CTA triggers only when > 5 rooms

## Step 5: Tests
- [x] Add/adjust unit tests for availability + quota + room management rendering
- [x] Run `npm test`

## Step 6: Build + verification
- [x] Run `npm run build` — clean, warnings only (PWA disabled-in-dev notice + known Supabase/Edge-runtime notice), no compile errors. Verified 18 Jul 2026.
- [x] Re-run `npm test`
