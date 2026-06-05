# 01 — Product Requirements Document (PRD)

**Product:** StayDocs · **Version:** 1.0 (first real build) · **Date:** 2 June 2026 · **Owner:** Hari

---

## 1. One-line product definition

StayDocs is a mobile-first PWA that lets a small property owner and their front-desk staff **take and manage every booking — direct, walk-in, call, and OTA — in one place, and never give the same room to two guests.**

## 2. The problem (in the owner's words, not ours)

A 10–25 room property in Gokarna/Goa/Coorg takes bookings from many places at once: a walk-in at the gate, a phone call, a WhatsApp enquiry, and screenshots from Airbnb / Booking.com / Agoda / MakeMyTrip. Today this lives in a paper register, an Excel sheet, and four OTA apps. The recurring disasters:

- **Double-booking:** two guests sent to the same room on the same night — angry guest, refund, bad review.
- **Slow front desk:** entering or checking a booking takes too long when a guest is standing right there.
- **Manual re-typing:** OTA bookings arrive as screenshots that someone retypes into the register.
- **Staff aren't in the loop:** the owner knows today's arrivals; the cleaning/kitchen staff don't.

**60–70% of these bookings are direct/walk-in/call** — which StayDocs fully controls. That is where the product wins.

## 3. Target user

- **Primary buyer & user:** owner/manager of a 10–25 room hotel, homestay, or guesthouse in coastal/hill India. Smartphone-first, WhatsApp-native, **not technical**. Price-sensitive.
- **Secondary user:** front-desk / reception staff who add and look up bookings during the day.
- **Recipient (not a user):** kitchen/housekeeping staff who receive the daily WhatsApp summary.

## 4. Positioning & promise

**Headline:** "Never give the same room to two guests. Every booking — walk-in, call, and online — on one screen, synced across Airbnb, Booking.com, Agoda and MakeMyTrip."

The honest, defensible promise: *from your side, you will never double-book a room (instant, guaranteed), and your online listings are kept in sync automatically (near-real-time).* Two-way iCal sync (F7) publishes your blocks back to the OTAs so they stop selling rooms you've already filled directly — but because OTAs refresh on their own ~1–4 hour schedule, cross-platform blocking is near-real-time, not instant, and a clash is still possible inside that window. Lead every demo with the walk-in/conflict flow, then show "and it blocks those same dates on your Airbnb and Booking.com automatically." Avoid jargon (PWA, iCal, OCR, channel) in anything an owner sees — say "your online listings" and "keeps your calendars in sync."

## 5. The features (this version)

Priority order = build order. P0 = the product is pointless without it. F1–F2 are the hero; **F7 is the named secondary core feature.**

### F1 — Fast direct/walk-in booking (P0, the hero)
- Add a booking in **under 30 seconds**: guest name, room, check-in, check-out, source (walk-in/call/direct). Everything else optional.
- Smart defaults: check-in = today, check-out = tomorrow, price = room default, source = walk-in.
- **Live conflict check while typing/selecting** — see F3.
- Walk-in preset (one tap: source = walk-in, check-in = now).
- Edit and cancel from the booking detail. Cancel never deletes the row.

### F2 — "Never double-book" conflict prevention (P0, the motto)
- When a booking is added or edited, StayDocs checks the chosen room+dates against all existing non-cancelled bookings **and** owner-blocked dates.
- If they overlap, the save is **blocked** with a clear message naming the conflicting booking and offering: pick another room, change dates, or view the conflict.
- This is enforced at **three layers**: instant client-side check (UX), server-side check (authority), and a **database constraint** that makes an overlapping insert physically impossible even if two staff save at the same instant (see TRD + schema). This is what makes the promise true rather than marketing.

### F3 — Functional screenshot OCR (P1)
- Owner uploads or pastes an OTA confirmation screenshot; a vision-AI reads it and pre-fills a booking (guest name, check-in, check-out, room, total, source) for one-tap confirm.
- Low-confidence fields are flagged for the owner to correct before saving.
- The OCR'd booking goes through the **same conflict check** as a manual one.
- **Free tier: capped** (default 10 scans/calendar-month). **Pro: unlimited.** Usage is metered server-side; when a free user hits the cap, show an upgrade prompt, never an error.

### F4 — Automatic WhatsApp daily summary (P1)
- Every morning at a set time (default 8:00 AM IST), StayDocs sends the day's summary to the property's staff WhatsApp numbers **automatically** via a WhatsApp Business provider.
- Each summary lists, per relevant booking: **guest name, total guests, room, check-in date, check-out date, paid amount, pending amount, and (optional) complimentary breakfast.** Plus a one-line header (property name + date + counts of check-ins/check-outs).
- Owner manages recipients (add/remove staff numbers) and the send time, and can toggle it off.
- **Reality the build must respect:** WhatsApp requires a pre-approved *utility template* for scheduled business-initiated messages. The fixed wording of the template is approved once; the per-day content (the booking lines) is a dynamic variable generated each morning. So the *data* is fully dynamic and complete, but the surrounding template wording is not free-text-editable per send. Owner-facing copy should say "Edit summary settings," not promise arbitrary text.

### F5 — Splash & skeleton screens (P1)
- Branded splash on app launch (installed PWA + first web load).
- Skeleton loaders on every screen that fetches data (today, calendar, room calendar, bookings list, booking detail, OCR review). No spinners-on-blank-screens.

### F6 — Performance, load management & error handling (P0, cross-cutting)
- Treated as a requirement, not polish. Targets and standards are in the TRD §6. In short: instant-feeling navigation, optimistic updates with rollback, paginated/virtualized lists, retries with backoff for network actions, friendly error states everywhere, offline read of cached data, and crash/error monitoring.

### F7 — Two-way iCal sync across all platforms (P1, the SECONDARY core feature) ⭐
This is a named core feature, not an afterthought. It has two halves:
- **Import (read):** StayDocs pulls bookings from each connected OTA — Airbnb, Booking.com, Agoda, MakeMyTrip — via the listing's iCal URL, so OTA bookings appear next to your direct ones and your staff never manually book over them.
- **Export (publish):** StayDocs publishes its own per-room iCal feed (a link) containing every booking and block it knows about — direct, walk-in, call, and imported. You paste that link once into each OTA's "import another calendar" setting, and the OTAs then automatically block those dates. **This is what stops an OTA from selling a room you've already filled directly** — the gap the old plan couldn't close.
- Together this is genuine cross-platform sync (import **and** export) without paying for a channel manager.
- **Honest limitation — must be shown in the UI:** OTAs refresh imported calendars on their own schedule, roughly every 1–4 hours (sometimes up to 24h). So export-based blocking is **near-real-time, not instant**; inside that lag window a cross-platform double-booking is still possible. Your own/direct side is always protected instantly by F2. Real-time cross-OTA prevention would require channel-manager APIs (Beds24/Hostaway-style) — see §9.
- **Privacy:** the export feed contains dates and "Unavailable" blocks only — **no guest names or phone numbers** (the link is unauthenticated, so no personal data ever leaves StayDocs).
- **Conflict handling on import:** an imported OTA booking that overlaps an existing StayDocs booking cannot be silently inserted (the database forbids overlaps). It is surfaced to the owner as a "sync conflict to resolve," never dropped and never allowed to corrupt the calendar.
- Tiering: Free = 1 connected channel (import) + export feed; Pro = all channels.

### F8 — Works offline (P1)
- The app **opens and is usable without a connection.** Today, Bookings, and the calendar read from a local cache (last-known data).
- Adding, editing, and cancelling a booking works offline too — changes save **locally** and **sync automatically when the connection returns.** The front desk never stops working because the wifi dropped.
- **Honest rule (must reach the UI):** the instant double-booking guarantee is an *online* guarantee. A booking made offline is **provisional** until it syncs; if it conflicts at sync time (e.g. an OTA booking arrived for the same room), it surfaces as a sync conflict to resolve — same pattern as import (F7). Offline copy: "Saved offline — will sync when you're back online."
- **v1 scope:** one front-desk device per property (the norm for 10–25 rooms) with a local write-queue + auto-sync. True multi-device real-time offline-first (two reception devices entering bookings at once, offline) is a **scale upgrade** via a sync engine (PowerSync) — deferred, but the schema is built forward-compatible so it isn't a rewrite later.

## 6. Supporting features (carried from the validated demo)
Auth (email/password) + **demo mode** (no signup, the sales tool) · property + rooms setup · per-room calendar with date blocking and price overrides · bookings list + detail · in-app notifications · settings (profile, notifications, recipients, billing) · Razorpay Pro subscription · monitoring. *(OTA iCal sync is no longer here — it's now a named core feature, F7.)*

## 7. Tiers & pricing

| | Free | Pro — ₹399/mo or ₹3,990/yr |
|---|---|---|
| Rooms | 2 | Unlimited |
| Bookings | 30 / month | Unlimited |
| Direct/walk-in + conflict prevention | ✓ | ✓ |
| OCR screenshot import | 10 scans / month | Unlimited |
| WhatsApp auto-summary | ✗ | ✓ |
| iCal sync — import + export (F7) | 1 channel + export feed | All channels |
| Support | Email | Priority |

Every paid feature in this table **works at launch.** Do not list anything that doesn't.

## 8. Success metrics

- **Validation gate (pre-build is already passed; next gate is post-pilot):** ≥ 5 properties using StayDocs as their daily booking tool for 2+ weeks; ≥ 3 converting to paid.
- **Activation:** % of new accounts that add their property + ≥ 3 real bookings in week one.
- **Core-value proof:** number of conflict warnings shown (a blocked double-booking is the product working) and weekly active front-desk use.
- **Retention:** % of paying properties still active at day 30 / day 60.
- **Referral:** referrals per active property (your market spreads by word of mouth — measure it).

## 9. Out of scope for v1 (say no on purpose)
**Real-time** channel-manager API integrations (Beds24/Hostaway-style instant cross-OTA sync) · **multi-device real-time offline-first** (PowerSync/CRDT — v1 is single-device offline with a sync queue) · dynamic pricing · public booking page · payment collection from guests · ID-card OCR · per-hotel WhatsApp sender numbers · multi-language UI (Hindi/regional comes after Gokarna PMF) · staff logins with roles · Android/iOS native rewrite · social login.

> Note: two-way OTA sync **is in scope** for v1 via iCal import + export (F7). What stays out is *real-time* sync — iCal is OTA-refresh-limited to ~1–4 hours. Building real-time prevention means licensing channel-manager APIs, a much larger effort to revisit only if pilots demand and pay for it.

## 10. Risks & honest unit economics
- **WhatsApp COGS:** one BSP account (~₹1,000–2,500/mo flat platform fee) + ~₹0.13–0.15 per utility message (+18% GST). A few staff × one message/day ≈ ₹10–30/property/month in messages. The flat fee is a fixed business cost spread across all Pro users — fine once you have ~10 paying properties; a cost you eat before that. *Verify current BSP pricing at build time.*
- **OCR COGS:** ~₹1–2 per scan to a vision API. The free-tier cap (10/mo) bounds the downside; Pro is revenue-covered.
- **Concentration risk:** Gokarna is tiny and tight-knit. One bad bug in front of guests damages referrals. The conflict engine and error handling are therefore P0, not P1.
- **Single-operator risk:** you are the only person who can fix the money path or a corrupted booking. Keep the money path simple (one-time Razorpay orders, no fragile recurring webhooks) and budget for a part-time dev once revenue allows.
