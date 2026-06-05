# 03 — App Flow

**Product:** StayDocs v1.0 · **Date:** 2 June 2026

How users move through the app. Screens use short IDs. The four flows that matter most (walk-in add, conflict, OCR, WhatsApp setup) are drawn step-by-step.

---

## 1. Navigation model

- **4 bottom-nav tabs + center FAB:** Today · Calendar · Bookings · Settings. FAB = "Add booking."
- **Two entry paths into the app:** Sign in (real account) or **Try without signing in** (demo mode — the in-person sales tool).
- Detail/sub-screens (booking detail, OCR, channel setup, paywall) push over the tabs and hide the FAB.

## 2. Top-level map

```
Launch ──▶ Splash ──▶ [logged in?]
   ├─ no  ──▶ Login (L1) ──┬─ Sign in ──▶ Today
   │                       ├─ Create account (signup) ──▶ Onboarding (property+rooms) ──▶ Today
   │                       └─ Try without signing in ──▶ Demo Today (demo banner shown)
   └─ yes ──▶ [has property?] ─ no ──▶ Onboarding ──▶ Today
                              └ yes ──▶ Today

Bottom nav: Today (T) · Calendar (C) · Bookings (B) · Settings (S)
FAB (＋) ──▶ Add-booking sheet ──▶ { Quick add · From screenshot (OCR) · Walk-in · Connect channel }
```

## 3. Screen inventory

| ID | Screen | Purpose |
|---|---|---|
| SPL | Splash | Branded launch; resolves auth/session. |
| L1 | Login | Email/password + "Try without signing in." |
| SU | Signup | Create account; then onboarding. |
| ON | Onboarding | Property name + location + add rooms (name, capacity, default price). |
| T1 | Today | Hero. Demo banner (if demo). Today's check-ins/check-outs, quick stats, sync + bell. |
| C1 | Calendars | List of rooms, each with a 7-day availability strip. |
| C2 | Room calendar | Per-room month grid; tap/drag dates to block/price; shows bookings. |
| B1 | Bookings list | Filterable (All/Upcoming/Today/Past/Cancelled), searchable, paginated. |
| B2 | Booking detail | Stay + payment + source; mark balance paid; edit; cancel; share. |
| ADD | Add-booking sheet | The 4 entry tiles from the FAB. |
| QA | Quick add | The fast walk-in/direct form (the hero flow). |
| OCR | From screenshot | Upload/paste → read → review → save. |
| PAY | Paywall | Pro plans; Razorpay checkout. |
| S1 | Settings | Account, integrations, support, legal. |
| WA | WhatsApp summary | Toggle, send time, recipients, live preview. |
| CH | Channels | Two-way iCal: connect OTA imports + copy the StayDocs export link to paste into each OTA. |
| NOTE | Notifications drawer | New bookings, sync/WhatsApp alerts, payment. |

## 4. Flow A — Fast walk-in / direct booking (the hero) ⭐

Goal: a guest is at the desk; staff books a room in under 30 seconds.

```
T1 → tap FAB ＋ ──▶ ADD sheet
ADD → tap "Walk-in guest" ──▶ QA (preset: source = Walk-in, check-in = today)
QA:
  1. Guest name        [type]                       (only required field)
  2. Room              [dropdown — shows only AVAILABLE rooms for the dates]
  3. Check-in / out    [two date chips; default today → tomorrow]
  4. (optional) phone, guests, amount paid
  ── live availability: as room+dates resolve, a green "Available" or
     red "Booked — conflicts with {guest}" line appears instantly (Layer 1) ──
  5. tap "Add booking"
       ├─ available ──▶ server confirms (Layer 2/3) ──▶ optimistic card on T1 + toast "Booking added"
       └─ conflict  ──▶ inline ConflictError: "Room {x} is booked {dates} by {guest}."
                       Options: [Pick another room] [Change dates] [View conflict]
```

Design intent: the **available-rooms-only dropdown** means conflicts are usually avoided *before* they happen; the conflict block is the safety net. Big tap targets, numeric keypad for amounts, no scrolling needed for the required fields.

## 5. Flow B — Conflict prevention (safety net) ⭐

Triggers on any create/edit (walk-in, full add, OCR save, date change in edit).

```
User saves a room+date range
   ▼
Layer 1 (client): overlaps a loaded booking/blocked date? — yes ──▶ block Save, show which
   ▼ (passes)
Layer 2 (server action): re-check in transaction — overlap? ──▶ return ConflictError
   ▼ (passes)
Layer 3 (Postgres exclusion constraint): physically rejects overlap (race-safe) ──▶ ConflictError
   ▼ (passes)
Write succeeds ──▶ optimistic UI confirmed ──▶ analytics: conflict_prevented? no / booking_created
```
On any conflict the UI shows the conflicting guest + dates and 3 recovery options. A blocked save is a **success of the product**, not an error — copy and tone should reflect that ("That room's taken those nights — here's what's free").

## 6. Flow C — Screenshot OCR import

```
ADD → "From screenshot" ──▶ OCR stage 1 (upload or paste; clipboard listener)
  [free user at cap?] — yes ──▶ soft upsell modal "You've used 10/10 free scans this month" → PAY
   ▼ no
OCR stage 2 (reading): image preview + skeleton; "Reading… ~10s"
   ▼  (client-compressed image → /api/ocr/scan → vision LLM → JSON)
OCR stage 3 (review): pre-filled fields; low-confidence fields show an amber dot
   → user edits if needed → tap "Save booking"
        ──▶ goes through Flow B conflict check ──▶ saved (or conflict shown)
   → "Discard" returns to ADD
On scan failure: "Couldn't read that one — add it manually?" → QA prefilled with whatever parsed.
```

## 7. Flow D — WhatsApp daily summary setup

```
S1 → "WhatsApp daily summary" ──▶ WA
WA:
  • Toggle "Send daily summary"  (Pro only; free users see upsell)
  • Send time (default 8:00 AM)
  • Recipients: list of staff numbers [+ Add number]  (owner confirms staff agreed)
  • Live preview card showing exactly the message format with today's data
  • Save
Then automatically (no user action):
  cron daily 02:30 UTC (08:00 IST) ──▶ build body from today's bookings ──▶ BSP send per recipient
     ──▶ log each send ──▶ on failure retry ×2 ──▶ if still failing, in-app alert to owner
```
Owner-facing copy never promises free-text editing of the message wording (template is fixed); it promises control over *time, recipients, and on/off*, and shows the exact preview.

## 8. Flow E — Demo → paid (the sales path)

```
L1 "Try without signing in" ──▶ Demo Today (realistic seeded data, demo banner)
   owner taps around: calendar, add a walk-in, see conflict block, see WhatsApp preview, OCR preview
   demo limits (2 rooms / 30 bookings / 10 scans) — on hit ──▶ DemoLimits modal ──▶ Signup
Signup ──▶ Onboarding ──▶ Today (fresh, real account — demo data is NOT migrated)
Upgrade to Pro from any limit or Settings ──▶ PAY ──▶ Razorpay ──▶ "Pro unlocked" ──▶ Today
```

## 8b. Flow F — Two-way iCal channel sync (secondary core) ⭐

Two directions. The owner does both once per OTA, guided.

```
S1 → "Keep my online calendars in sync" ──▶ CH (Channels)

PART 1 — IMPORT (bring OTA bookings in)
CH → pick OTA (Airbnb/Booking/Agoda/MMT) ──▶ "Connect"
   1. Paste the OTA's calendar (iCal) link   [input]
   2. Map it to a room                        [dropdown]
   3. "Test & connect" — first sync runs
   ──▶ OTA bookings now appear on your calendar with that source.
   ──▶ If an imported booking clashes with an existing one — it is NOT silently added;
     a "Sync conflict — resolve" card appears (which booking stays is your call).

PART 2 — EXPORT (push your blocks back to the OTA)
CH → room → "Sync the other way" ──▶ shows the room's StayDocs calendar link
   1. [Copy link]
   2. Guided steps: "In Airbnb → Calendar → Availability → Connect another calendar →
      paste this link." (Per-OTA mini-guides for Booking/Agoda/MMT.)
   3. Confirmation: "Done — Airbnb will now block these dates automatically."
   ──▶ Honest note shown inline: "Online sites refresh every 1–4 hours, so this isn't
     instant. Your own bookings are protected immediately."

Status per channel: green "Synced 2h ago" / brick "Sync error" + chevron to manage.
Manage screen: last sync time, auto-sync toggle, re-copy/rotate export link, disconnect.
```
Copy rule: never show a raw iCal URL as the headline or use the word "iCal" to the owner — call it "your calendar link" and "keep your calendars in sync."

## 9. Empty / error / offline states (must all exist)
- **Empty:** no bookings yet (Today, Bookings) — friendly prompt + "Add your first booking." No rooms — onboarding nudge. No notifications — "You're all caught up."
- **Conflict:** as Flow B.
- **OCR fail / cap:** as Flow C.
- **Offline:** read cached Today/Bookings; writes show "You're offline — reconnect to save."
- **Sync/WhatsApp failure:** in-app notification + a status dot on the relevant settings row.
- **Sync conflict (import overlap):** a "resolve" card listing the clashing OTA booking vs the existing one, with a choice — never auto-resolved, never silently dropped (Flow F, Part 1).
