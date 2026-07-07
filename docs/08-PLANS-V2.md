# 08 — Plans v2: Pro + Max (stress-tested)

**Date:** 4 July 2026 (v2 — FX and prior-research reconciliation) · Supersedes PRD §7 pricing table.
**FX basis: ₹95.22/USD** (verified in the 3 Jul research doc; the v1 of this file used a stale ₹86).

---

## 0. Unresolved contradiction the owner must decide first

The 3 Jul research doc states the Hormozi-framework pricing work landed on **₹299/month** — but `lib/billing.ts` charges **₹399** and the owner's current instruction says ₹399 Pro / ₹999 Max. These can't all be true. Decide once, in writing, before CX6 is built:

| Pro price | Break-even on Channex's $130/mo flat fee (₹12,378) | Room for per-property COGS |
|---|---|---|
| ₹299 | ~41 paying properties | Very thin — ₹299 − ₹130 WhatsApp+Channex ≈ margin only if per-property fee < ₹150 |
| ₹399 | ~31 paying properties | Workable per §2 below |

At today's customer count (one real owner), either price is academic — which is exactly why the number must be settled by the pilot conversions, not by this document. This file uses ₹399/₹999 as instructed; every number lives in `lib/billing.ts` as a one-line change.

---

## 1. Your proposal, stress-tested honestly

Proposed: **Pro ₹399/mo — up to 25 rooms, up to 3 extra properties (4 total). Max ₹999/mo — up to 100 rooms, up to 6 extra properties (7 total).** Stated reason: rate limiting.

### What's wrong with it

**1. "For rate limiting" is the wrong justification — room caps don't rate-limit anything.**
Channex's limit is **20 ARI calls/min/property**, and one batched call carries all rooms of a property regardless of count. A 100-room property and a 5-room property cost identical API traffic. Your own API's real cost drivers (OCR scans, WhatsApp messages) are already capped separately. Room caps are a *positioning* tool, not a protection mechanism. Keep them, but stop reasoning from rate limits — reason from COGS.

**2. The real COGS driver is properties with active channels — and your proposal gives them away.**
Channex bills per connected property on top of the platform fee ("we only charge for properties with active channels" — channex.io/pricing). Quote pending, but assume ₹95–285/property/mo ($1–3 at ₹95.22):

| Plan | Revenue | Worst-case Channex COGS (4 / 7 synced properties @ ₹145) | + WhatsApp ₹30/prop | Margin |
|---|---|---|---|---|
| Pro ₹399, all 4 synced | ₹399 | ₹580 | ₹120 | **−₹301 LOSS** |
| Max ₹999, all 7 synced | ₹999 | ₹1,015 | ₹210 | **−₹226 LOSS** |

Before the ₹12,400/mo Channex flat fee, before OCR, Vercel, Supabase. As proposed, your best customers (multi-property owners who sync everything) are your biggest losses. That's inverted.

Note: the 3 Jul research doc computed a 10-customer break-even by assuming the $30 Standard plan covers all StayDocs properties on one subscription. Channex's own FAQ ("we only offer white label services to PMS"; Standard is "for individual properties … to work directly with Channex") doesn't support that. Until the quote email says otherwise, plan on WhiteLabel $130 + per-property.

**3. 25 rooms on Pro means your entire market never needs Max.**
PRD §3: target = 10–25 room properties. A 25-room Pro cap covers 100% of your stated market; Max's 100 rooms serves properties you don't target. Max will sell — but on **multi-property sync**, not room count. Position it that way.

### What's right about it

Two paid tiers are correct — multi-property owners (one owner, 2–3 guesthouses, very common in Gokarna/Goa) are real and underserved, and a ₹999 anchor makes ₹399 feel cheap. The property counts (4 / 7) are fine as *management* limits. The fix is one move: **gate OTA sync per property, not per plan.**

## 2. Corrected structure (recommended)

The unit that costs you money = a property with Channex connected. So that's the unit the tiers meter:

Coexistence update (4 Jul): iCal stays as a permanent feature — "calendar link" — alongside Channex "instant sync". Two sync limits, two cost profiles: calendar-link channels cost ~₹0, instant-sync properties carry the Channex per-property fee.

**FINAL structure (4 Jul, council-reviewed — see `council-quick-2026-07-04.md`, 3/3 advisor convergence):**

| | Free | **Pro ₹399/mo · ₹3,990/yr** | **Max ₹999/mo · ₹9,990/yr** |
|---|---|---|---|
| Properties (manage, 1-click switch) | 1 | **2** | **5** |
| Rooms per property | 5 | **25** | 25 (**100 total**) |
| Calendar-link channels (iCal, ~30 min) | 1 | Unlimited | Unlimited |
| **Instant-sync properties (Channex, seconds)** | **0** | **1** | **3** (+₹149/mo each extra) |
| Bookings | 30/mo | Unlimited | Unlimited |
| Conflict prevention | ✓ | ✓ | ✓ |
| OCR screenshot import | 10/mo | Unlimited | Unlimited |
| WhatsApp daily summary | — | ✓ | ✓ (all properties) |
| Support | Email | Priority | Priority |

Why these numbers (council reasoning): Pro at 25 rooms/property because the ICP is 10–25 rooms — a 15-room cap would price the top half of the target market out of the entry plan, and room caps carry zero COGS. Max at 5 properties / 100 rooms total because generosity there is free and serves the common 2–3-guesthouse owner; Max's real sell is multi-property + 3× instant sync, not room count. One method per OTA per property (enforced in code — see docs/07 §4); an owner can run Airbnb+Booking.com on instant sync and MMT on a calendar link at the same property.

### Instant sync: no free tier, no self-serve trial (council 3/3)

Asked and answered: can instant sync be free or 14-day-trialed? **Technically yes, strategically no.**

- **Free tier:** a Channex-connected property bills per month forever — free users would be permanent negative COGS. Dead on arrival.
- **14-day self-serve trial:** Razorpay one-time orders cannot auto-convert a trial into payment; room-mapping + OTA-side connection eats days 1–6 of 14; and expiry leaves half-connected OTA state — an owner who *believes* rooms are synced when they aren't is precisely the disaster the product promises to prevent. In a word-of-mouth market, one trial-lapsed double-booking is fatal.
- **What replaces the trial:** the free/trial experience is the calendar link (already built, ₹0 COGS, "updates every 30 minutes"); instant sync is **paid-only with founder-installed concierge onboarding** — at the current scale, personal setup IS the de-risking mechanism for a non-technical owner. Optional sales lever (founder discretion, not a product feature): first-month satisfaction guarantee on Pro.

### Auto review-asking for Max users: not now (council 3/3)

OTA guests already receive review requests from the OTA itself, and OTA-provided guest numbers are usually masked — so the feature reduces to consent-gated, marketing-category WhatsApp (~₹0.8/msg) aimed only at direct/walk-in guests, for a tier with zero customers today. **Decision: do not build this quarter.** Validate manually first: founder personally sends Google-review asks for one pilot's direct guests for a month; build only if owners bring it up unprompted. If it ever ships: Max-only, direct/walk-in guests only, explicit opt-in at checkout, Google-review link (not OTA links).

Worst-case Channex COGS becomes: Pro ₹145 on ₹399 (~64% gross margin), Max ₹435 on ₹999 (~56%) — before the flat fee, which needs ~31 Pro-equivalents to clear. Free tier keeps its calendar-link channel (near-zero COGS, preserves the PRD promise); **instant sync** becomes the cleanest upgrade trigger you have — the ladder is speed, not access.

**Decision gates:** if Channex quotes >₹200/property/mo, raise Max to ₹1,199 or cut included instant-sync properties to 2. If the quote makes even Pro-with-1-instant-sync-property unprofitable at the chosen price point (₹299 or ₹399, §0), instant sync moves to Max-only — Pro still sells on unlimited calendar-link channels, which cost you nothing. Keep every number in `lib/billing.ts` so this is a one-line change.

## 3. Schema + code deltas (small)

- `plan_type` enum stays (`monthly`/`annual` = billing period). Add `plan_tier` enum: `'free' | 'pro' | 'max'`; add `tier plan_tier` column to `subscriptions`; `current_user_is_pro()` → keep for back-compat, add `current_user_tier()`.
- `lib/billing.ts`: `PLAN_PRICING` becomes tier × period matrix (pro/max × monthly/annual: 39900 / 399000 / 99900 / 999000 paise). `lib/pro.ts` caps become per-tier constants (FINAL, council-reviewed): `TIER_LIMITS = { free: {properties:1, instantSyncProperties:0, roomsPerProperty:5, totalRooms:5, icalChannels:1, bookingsPerMonth:30, ocrPerMonth:10}, pro: {properties:2, instantSyncProperties:1, roomsPerProperty:25, totalRooms:50, icalChannels:Infinity, bookingsPerMonth:Infinity, ocrPerMonth:Infinity}, max: {properties:5, instantSyncProperties:3, roomsPerProperty:25, totalRooms:100, icalChannels:Infinity, bookingsPerMonth:Infinity, ocrPerMonth:Infinity} }`. Note Max's total-room cap (100) binds before 5×25=125 — both checks enforced at room create.
- Enforcement points (all server-side, all already exist as patterns): property create action, room create action (per-property count), Channex connect action (synced-property count), OCR route, booking create.
- Paywall: two cards, outcome language ("Sync 3 properties with Airbnb, Booking.com, Agoda and MakeMyTrip automatically"), Razorpay one-time Orders unchanged — just two more SKU amounts, server-authoritative via `planAmountPaise(tier, period)`.
- Grandfathering: existing active Pro rows get `tier = 'pro'` backfill in the migration.
