# Phase 4A — drag-select + book + note in ActionPanel

## Steps
1. Update types: extend `DayOverride` + `OverrideInput` to include `note` (`lib/bookings.ts`).
2. Backend: extend `lib/actions/overrides.ts` to read/write `day_overrides.note` (note-only, clear when empty).
3. Client optimistic: extend `lib/hooks/useDayOverrides.ts` + optimistic update logic to support note rollback.
4. Demo mode: extend `lib/demo-store.ts` demoSetOverrides to persist note in `sessionStorage`.
5. UI: add `components/sheets/NoteSheet.tsx` (textarea + Save).
6. UI: add `components/sheets/BookingQuickAddSheet.tsx` to open `QuickAddForm` prefilled (room + check_in/out).
7. UI: redesign `components/calendar/ActionPanel.tsx` to include:
   - Primary “Book these dates” (disabled when selection includes any booked/blocked night)
   - “Block these dates” secondary toggle
   - “Add a note” button opening NoteSheet
   - “Price per night” input + Save (existing)
8. Logic: update `components/calendar/RoomCalendar.tsx` for:
   - drag threshold (must cross ≥1 cell to count as drag; otherwise tap)
   - selection pill copy with en-dash
   - book form prefill (check_out = lastSelected + 1)
   - disable Book based on booked OR blocked nights
9. Rendering: update `components/calendar/CalendarCell.tsx` to show note dot (ink-3) when a date has a note; keep blocked ban icon.
10. Wiring: compute per-date note presence in `RoomCalendar` and pass to `CalendarCell`.
11. Tests:
   - update `__tests__/RoomCalendar.test.tsx` for drag-threshold behavior
   - add tests for Book prefill + disablement + booking creates booked cells
   - add tests for Add-note persistence + dot indicator
   - ensure Esc/backdrop/X clears selection

## Progress
- [ ] Created plan/TODO
- [ ] Step 1: extend types with note
- [ ] Step 2: backend note persistence
- [ ] Step 3: optimistic + rollback for note
- [ ] Step 4: demo mode note persistence
- [ ] Step 5: NoteSheet UI
- [ ] Step 6: BookingQuickAddSheet UI
- [ ] Step 7: ActionPanel redesign
- [ ] Step 8: RoomCalendar drag threshold + pill copy + disable Book
- [ ] Step 9-10: CalendarCell dot + wiring
- [ ] Step 11: tests + run vitest
