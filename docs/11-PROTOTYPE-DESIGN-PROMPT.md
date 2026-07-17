# 11 — StayDocs Prototype: Screen-Design Prompt

**Purpose:** paste the prompt below (everything after the divider) into a prototype generator (Figma Make, v0, Claude, etc.) to produce a high-fidelity clickable prototype of StayDocs. Every screen, button, option, and state below was extracted from the live codebase on 4 Jul 2026 — this is the app as built, plus the new pricing model and the Max-only auto-feedback feature.

**Pricing interpretation encoded (owner: verify):** plans are per property. Pro ₹999/mo = 1 property, 25 rooms, all Pro features **including instant sync**. Max ₹1,499/mo = 1 property, 100 rooms, everything in Pro + auto feedback asking + priority support. Free tier retained (1 property, 5 rooms, calendar link only). An account may hold several properties, each with its own plan. If instant sync was meant to be Max-only, move one line in the paywall section.

---

# PROMPT START

Design a high-fidelity mobile app prototype for **StayDocs** — a mobile-first PWA that lets small Indian property owners (10–25 room homestays/hotels in Gokarna/Goa/Coorg) manage every booking — walk-in, phone, direct, and online (Airbnb, Booking.com, Agoda, MakeMyTrip) — in one place and **never double-book a room**. Primary user: a 50-year-old non-technical owner and their front-desk staff. Tone: calm, trustworthy, fast — never flashy.

## 1. Design system (hard rules — no deviations)

**Canvas & layout:** app column centered, max-width 440px, mobile-first. Background `canvas #FBF9F6`.

**The only 23 colors permitted:**
canvas #FBF9F6 · surface #FFFFFF · surface-muted #F4F1EC · hairline #EBE8E3 · past-fill #ECEAE6 · beige #FBEEE0 · sage-tint #D9EADD · sage #4A7C59 · sage-bg #EDF2EE · amber #C7923A · amber-tint #FFF4E3 · amber-border #E8C78A · brick #B04A3F · brick-tint #F6EDEC · ink #1F1D1B · ink-2 #6B6560 · ink-3 #A8A39C · ch-airbnb #C26660 · ch-booking #1E3D6B · ch-agoda #D19238 · ch-mmt #7A4A8A · ch-direct #3D9960 · ch-manual #8A8580

**Color roles:** amber = brand accent, active nav tab, pending status. Sage = confirmed status, "Available", today ring, positive states. Ink = primary CTAs, FAB, selected states, primary text. Brick = destructive, cancelled, errors, conflicts, unread dot. Channel colors = small source dots/stripes ONLY, never large fills.

**Type:** Inter only, weights 400/500/600. Never bold-700, never italic. Sentence case everywhere. No emoji, no exclamation marks in product copy.

**Spacing (px):** 4, 8, 12, 14, 16, 20, 24, 32, 40, 48. **Heights:** inputs/buttons 48, sticky CTA 52, top bar 56, bottom nav 88. **Radius:** calendar cells 6, inputs/pills 10, cards 14, sheet tops 20, circles 999.

**Copy rule (critical):** never show technical jargon to the owner. Forbidden words in UI: channel, iCal, OCR, API, PWA, Channex, ARI, sync engine. Say instead: "your online sites", "calendar link", "instant sync", "read a booking from a screenshot", "keep your calendars in sync".

**Status pills:** confirmed = sage-bg + sage dot · pending = amber-tint + amber dot · cancelled = brick-tint + brick dot.

**Every data screen has a skeleton state** (surface-muted bars, radius 6, subtle shimmer): Today = greeting bar + stat tiles + 3 card skeletons; lists = 6 card skeletons; calendars = grid of cell skeletons. Never a blank screen or bare spinner.

## 2. Navigation model

- **Bottom nav (88px, 4 tabs + center FAB):** Today · Calendar · (FAB) · Bookings · Settings. Active tab = amber icon + label; inactive = ink-3. FAB = 56px ink circle, white plus icon, raised 12px with 3px canvas ring, label "Add booking". FAB hidden on detail/settings sub-screens and while sheets are open.
- **Top bar (56px):** property name ("Your property") left; right side: sync pill + notification bell (brick unread dot) + account avatar (opens Account sheet).
- **Sync pill states:** "Sync calendars" (idle) · "Syncing…" (spinner) · "Couldn't sync — try again" (brick) · tooltip "Connect a channel first to sync" when no channels. Properties on instant sync show a sage "Instant" pill variant instead.
- Detail screens push over tabs with a back chevron ("Back to bookings", "Back to settings", "Back to calendars").

## 3. Screens

### 3.1 Splash
Centered StayDocs logo on canvas, 600ms fade, then route. Thin sage progress bar only if load exceeds 1.5s.

### 3.2 Login
Fields: Email, Password (48px inputs, inline validation "Enter a valid email"). Primary ink CTA "Sign in". Links: "Forgot password?", "Create account". Below a hairline divider, secondary button: **"Try without signing in"** → demo mode. Forgot-password and reset-password screens: single field + CTA each.

### 3.3 Signup → Onboarding
Signup: email + password + CTA. Onboarding (one screen, two sections): "Property name" (placeholder "Sunrise Homestay"), "Location" (placeholder "Town or city"); then "Your rooms" repeater — each row: room name (placeholder "Deluxe 101"), "Sleeps" (numeric stepper), "Price per night" (₹ numeric keypad); "+ Add a room" adds rows; must add at least one room. CTA "Continue" → Today.

### 3.4 Today (T1 — the home screen)
Top to bottom:
1. **Demo hero banner** (demo mode only, dismissible): explains this is a demo, CTA to create account.
2. **Greeting:** "Good morning, Hari" (time-aware, first name only).
3. **Tappable stats strip** (3 columns, tapping opens Statistics): "Rooms taken" (e.g. 6/10) · "Revenue today" (₹ compact, e.g. ₹7.5K) · "Pending today" (₹ amount outstanding).
4. **Search field:** "Search guests or bookings" with clear button.
5. **Check-ins section:** header "Check-ins" + count; compact booking cards: guest name, room name, nights, source dot (channel color), status pill, paid/pending amount; overflow menu per card (view, edit, mark paid, cancel). Empty state: "No check-ins today".
6. **Check-outs section:** same card format. Empty: "No check-outs today". Both empty: "No arrivals or departures today." with a prompt to add a booking.
Pull-to-refresh. Offline banner ("You're offline — reconnect to save") slides under the top bar when offline.

### 3.5 Add-booking sheet (FAB tap — bottom sheet, radius 20 top)
Title "New booking". Four tiles (2×2, icon + label + sub-label):
1. **Quick add** — "Direct or phone"
2. **Walk-in guest** — "Guest at the desk" (presets: source walk-in, check-in today)
3. **From screenshot** — "Read a booking"
4. **Connect channel** — routes to Channels screen
Back/close affordance.

### 3.6 Quick add (QA — the hero flow; must feel 30-seconds fast)
Fields in order:
1. **Guest name** ("Who's staying") — the only required field.
2. **Room** — dropdown "Choose a room" showing **only rooms available for the chosen dates**; unavailable rooms listed disabled with "— booked". If none: "No rooms free for these dates".
3. **Check-in / Check-out** — two date chips, default today → tomorrow; numeric-friendly date picker; per-date hints "Date is available" (sage) / "Date is unavailable" (brick).
4. Optional (collapsed group "Optional"): Phone, Guests (stepper), Total amount (₹ keypad), Amount paid (₹ keypad), Booking source (segmented: Walk-in · Phone call · Direct · Airbnb · Booking.com · Agoda · MakeMyTrip), Note ("Anything to remember — early check-in, extra bed, allergies").
5. **Live availability line** between room and CTA: sage "Available" or brick "Booked — conflicts with {guest}".
6. Sticky CTA (52px, ink): **"Add booking"** — disabled while a conflict is shown.
**Conflict banner (brick-tint card, brick dot):** "Room 3 is booked 12–14 Jun by Ramesh." + three actions: [Pick another room] [Change dates] [View conflict]. Tone helpful, not alarming — a blocked double-booking is the product working.
Offline variant: CTA becomes "Save offline" with a provisional badge on the resulting card.

### 3.7 From screenshot (OCR, 3 stages)
Stage 1: upload/paste zone ("Screenshot preview"), paste-from-clipboard support, source auto-guess chips (Airbnb/Booking.com/Agoda/MakeMyTrip/WhatsApp/Email). Free users see remaining scans ("7 of 10 free scans left this month"); at cap → soft upsell modal, never an error. Rate-limit note: "One scan at a time — wait a moment and try again."
Stage 2 (reading): image preview + 4 staggered skeleton text bars, "Reading… about 10 seconds".
Stage 3 (review): pre-filled Quick-add form; low-confidence fields flagged with an **amber dot** ("check this"); CTA **"Save booking"** → same conflict check as Quick add; "Discard" secondary. Failure state: "Couldn't read that one — add it manually?" → opens Quick add with whatever parsed.

### 3.8 Calendar tab (two view modes, segmented "Calendar view": **By room** · **Timeline**)
**By room (C1):** vertical list of room cards, each with room name, tonight's status, and a 7-day availability strip (mini cells colored by state); "No upcoming check-ins" empty note; tap → Room calendar. Helper text: "Tap a room to block dates or set prices."
**Timeline:** horizontal grid — rooms as rows × next 14 dates as columns; booking bars span nights with channel-colored left stripe + guest name; tap/drag empty cells to select → sticky CTA "Book these dates". Helper: "Every room across the dates — tap or drag to book."

### 3.9 Room calendar (C2 — per-room month grid)
Month header with chevrons. Cells 44×72, radius 6, **exactly 9 states**: past-blank · past-booked (channel stripe at 40%) · empty spacer · available (white, hairline, price shown) · upcoming-booked (beige, strikethrough numeral, channel stripe + guest initial) · today (sage-tint + 2px sage ring — never red/amber) · selected (ink fill, white text) · multi-selected (ink, 6px gaps) · blocked-by-owner (surface-muted, dashed border, ban icon).
Tap/drag selects dates → **bottom action drawer** (grab handle, radius 20): selection summary ("2 nights · 14–16 Jun", "Across separate dates" when non-contiguous), hero ink action **"Book these dates"**, secondary actions: **Block these dates** / **Open these dates**, **Add a note** (opens note sheet), **Price per night** card (₹ input + Save, validation "Enter a valid amount."), **Clear selection**, **Edit dates**.

### 3.10 Bookings tab (B1)
Search ("Search guest or room") + filter chips: **All · Upcoming · Today · Past · Cancelled**. Paginated list (20/page, infinite scroll) of booking cards: guest, room, date range, nights, source dot, status pill, amount + pending badge. Empty states per filter: "No bookings yet. Tap + to add your first booking." / "No upcoming bookings. Tap + to add one." / "No check-ins or stays today." / "No past bookings yet." / "No cancelled bookings." / "No bookings match that search."

### 3.11 Booking detail (B2)
Hero: guest name + status pill + source badge. Cards: **Dates** (check-in/out, nights), **Room**, **Guests**, **Payment** (Total, Paid, Balance; CTA "Mark balance paid" when pending), **Source**, **Note**. Actions row: **Call** (tel link) · **Share** (share sheet, "Copied" toast fallback) · **Edit** · **Cancel** (confirm dialog; cancel = status change, card stays in history struck through, never deleted). Edit reuses the Quick-add form pre-filled; date/room changes re-run the conflict check.

### 3.12 Statistics (from Today stats strip)
Date-range picker ("From"/"To" + presets). Tiles: **Revenue** (₹) · **Bookings** (count) · **Occupancy** (%) · **ADR** (₹ avg/night) · **Check-ins / outs** · **Pending** (₹). Source breakdown bar: Walk-in / Call / Direct / Airbnb / Booking.com / Agoda / MakeMyTrip with channel-colored dots + percentages. "Back" chevron.

### 3.13 Settings (S1 — grouped list)
Group "Your plan & tools":
- **StayDocs Pro** — "Unlimited rooms, bookings, and more" (shows current plan pill: Free / Pro / Max) → Paywall
- **Rooms** — "Add a room or change its usual price" → Rooms settings
- **Keep my online calendars in sync** — "Airbnb, Booking.com, Agoda, MakeMyTrip" → Channels
- **WhatsApp daily summary** — "A morning message to your team" → WhatsApp screen
- **Guest feedback requests** — "Ask happy guests for a review" + **Max pill** → Auto-feedback screen (NEW)
Group "Support & legal": Help & support ("Get in touch with us"), Privacy policy, Terms of service. Sign out (brick text) at bottom. Account sheet (from top-bar avatar): "Your account" — Profile · Settings shortcuts.

### 3.14 Rooms settings
"Your rooms" list: name, sleeps, usual price, edit chevron. "+ Add a room" → sheet: "Room name" ("What you call this room"), "Sleeps", "Usual price per night" → "Add room" / "Save changes". Cap behavior: Free = 5 rooms, Pro = 25, Max = 100 — hitting the cap opens the Upgrade modal (never an error).

### 3.15 Channels (CH — the sync hub; two sections)

**Section A — "Instant sync"** (Pro/Max; free users see the upgrade card). Property-level card: status ("On — updates in seconds", sage) + per-site chips (Airbnb · Booking.com · Agoda · MakeMyTrip) each showing "Instant" (sage) / "Calendar link" (ink-3) / "Off". Buttons: **"Turn on"** (first-time setup wizard), **"Switch"** (per site — moves a site from calendar link to instant sync with confirmation sheet: "Faster updates. Your existing bookings are kept. The calendar link for this site turns off." → success toast "Switched to instant sync. The calendar link is now off for that site."), **"Re-sync everything"** (→ "Everything re-synced.").
**Room groups sub-screen** (instant-sync setup): "Add a room group" → sheet: "Group name" (placeholder "Deluxe room"), room multi-select checklist, "Sleeps", "Nightly price (₹)" → "Save room group" → toast "Room group saved — your rooms and prices are on their way out." List of groups with edit/delete. MakeMyTrip chip shows an info note: "MakeMyTrip needs a direct agreement first — we'll guide you."

**Section B — "Calendar link"** (all tiers; free = 1 site). Per-OTA connect cards (Airbnb, Booking.com, Agoda, MakeMyTrip — each with its channel-color dot):
- **Connect flow** ("Connect a site", 3 steps): 1) "Paste the calendar link" (input); 2) "Which room?" — choice: "One room / Maps to a single room" (dropdown "Pick a room") OR "A room type / One listing, several rooms" (multi-select); 3) **"Test and connect"** → "Connecting…" → success with first-sync result.
- **Connected card:** status line "Synced 2h ago" (sage) or "Sync error" (brick) + chevron → manage: last sync, auto-sync toggle, disconnect.
- **Export link card** ("Sync the other way"): **"Copy link"** ("Copied" state) + collapsible "How to paste it" steps: "Open your listing's calendar settings on the booking site." → "Find 'import calendar' or 'connect another calendar'." → "Paste this link and save it as 'StayDocs'." + rotate-link action ("New link ready — re-paste it into that site."). Inline honesty note: "Online sites refresh every 1–4 hours, so this isn't instant. Your own bookings are protected immediately."
- **Rule shown in UI:** a site syncs ONE way per property — activating instant sync for a site disables its calendar link (and vice versa), with the switch flow offered instead of an error.

**Sync conflict card** (appears in Channels and as a notification): brick-tint card "An online site sent a booking that clashes" — shows incoming (site, dates) vs existing booking, actions: [Keep mine] [Take the online booking] [View details]. Never auto-resolved.

### 3.16 WhatsApp daily summary (WA — Pro/Max)
Toggle "Send daily summary". "Send time" (time picker, default 8:00 AM). Recipients list: name (optional) + "WhatsApp number" (validation: "Enter a valid Indian mobile number, e.g. 98765 43210.") + "+ Add number". **Live preview card** styled like a WhatsApp message: "Good morning {property}. StayDocs summary for {date}: • Ramesh — 2 guests — Room 3 — In 12 Jun / Out 14 Jun — Paid ₹2,000 / Pending ₹500 · Breakfast incl." + header "2 check-ins · 1 check-out today". Save → "Saved." Free users: upsell card instead of the form.

### 3.17 Guest feedback requests (NEW — Max only; Free/Pro see upsell card with Max pill)
- Toggle "Ask guests for feedback".
- Explainer card: "After checkout, StayDocs sends a WhatsApp message asking your guest to leave a review. Works for walk-in, phone, and direct guests — booking sites already ask your online guests themselves."
- "When to ask": checkout day, time picker (default 11:00 AM).
- "Review link": input for the property's Google review URL + helper "Paste your Google review link".
- Consent note: "Guests are asked at check-in if they'd like a message — only guests who say yes get one."
- **Live preview card** (WhatsApp style): "Thank you for staying with {property}, {guest}. If you enjoyed your stay, would you leave us a review? {link}"
- Log list: guest, date sent, delivered/failed dot.

### 3.18 Paywall (PAY — NEW per-property pricing)
Header: "Plans are per property" + property selector when the account has more than one property (each property carries its own plan pill).
Billing period toggle: **Monthly · Annual** (annual shows "~17% saving": Pro ₹9,990/yr, Max ₹14,990/yr).
Two plan cards:
- **Pro — ₹999/mo per property:** Up to 25 rooms · Unlimited bookings · Unlimited screenshot reading · WhatsApp daily summary · Keep calendars in sync — calendar links for all sites **and instant sync (updates in seconds)** · Priority email support. CTA "Get Pro".
- **Max — ₹1,499/mo per property** (amber "Best for bigger properties" tag): Everything in Pro · Up to 100 rooms · **Guest feedback requests** (auto review-asking) · Priority support. CTA "Get Max".
Free tier row beneath: "Free — 1 property, 5 rooms, 30 bookings a month, 10 screenshot reads, 1 calendar link."
Payment note: "No auto-charge — we'll remind you to renew." Razorpay checkout opens on CTA. Success state: "Pro unlocked" (sage) → back to Today. Failure: "We couldn't start the payment. Please try again."
**Upgrade modal** (triggered by any cap hit — rooms, bookings, scans, instant sync, feedback): compact sheet naming what was hit + the plan that unlocks it + CTA "Upgrade to Pro" / "Upgrade to Max" + "Close".

### 3.19 Notifications drawer (bell tap — right/top drawer)
Header "Notifications" + "Mark all read". Grouped: Today · Yesterday · This week · Earlier. Row types (icon + title + body + time): new online booking (source dot), sync conflict (brick) → conflict card, sync error (brick), payment received (sage), WhatsApp send failed (brick), feedback request delivered (Max). Empty: "You're all caught up".

### 3.20 Profile
Name, email, property list (each with plan pill + "manage plan"), change password, sign out.

### 3.21 Demo mode (runs through the whole app)
Persistent amber-tint demo banner: "This is a demo — create an account to connect your own sites." Seeded realistic data (rooms "Sea View", "Garden"…). All writes work locally; demo limits (2 rooms/30 bookings/10 scans) open the Upgrade→Signup modal. Channels screen shows disabled connect flows with the demo note.

## 4. Cross-cutting states (design all of them)
- **Loading:** skeletons per §1 — never spinners on blank.
- **Optimistic writes:** cards appear instantly with a subtle pending shimmer; rollback + brick toast on failure.
- **Toasts:** success (sage dot) / failure (brick dot + "Try again" action), e.g. "Booking added", "Saved.", "Something went wrong. Please try again."
- **Offline:** banner + cached reads; write CTAs become "Save offline".
- **Errors:** friendly full-screen fallback per route ("Something went wrong" + retry), never a stack trace.

## 5. Prototype flows to wire (clickable)
1. Login → Today → FAB → Walk-in guest → Quick add → conflict shown → "Pick another room" → saved → card on Today.
2. FAB → From screenshot → upload → reading → review (2 amber dots) → Save booking.
3. Calendar → By room → Room calendar → drag 3 dates → Block these dates.
4. Settings → Keep my online calendars in sync → connect Airbnb calendar link (3 steps) → then "Switch" Airbnb to instant sync (confirm sheet) → status chip flips to "Instant".
5. Settings → StayDocs Pro → paywall → toggle Annual → Get Max → success → Guest feedback requests now unlocked → configure + preview.
6. Bell → sync conflict notification → conflict card → "Keep mine".
7. Rooms settings → add 6th room on Free → Upgrade modal.

# PROMPT END
