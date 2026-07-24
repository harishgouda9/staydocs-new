# 12 — Multi-Property + Per-Property Plans: Build Prompts

**Date:** 18 Jul 2026 · Supersedes the plan numbers in `08-PLANS-V2.md` §2 and replaces phase CX6 of `09-CHANNEX-BUILD-PROMPTS.md`. Channex phases CX1–CX5 remain valid; where CX3 checks "instant-sync property count per account," it now checks "this property's own plan is pro or max."

**The model:** plans are **per property**. Every property independently carries free / pro / max:

| Per property | Free | **Pro ₹999/mo · ₹9,990/yr** | **Max ₹1,499/mo · ₹14,990/yr** |
|---|---|---|---|
| Rooms | 5 | 25 | 100 |
| Bookings | 30/mo | Unlimited | Unlimited |
| Screenshot reads (OCR) | 10/mo | Unlimited | Unlimited |
| Calendar link (iCal) | 1 site | All sites | All sites |
| **Instant sync (Channex)** | — | ✓ this property | ✓ this property |
| WhatsApp daily summary | — | ✓ | ✓ |
| Guest feedback requests | — | — | ✓ |
| Support | Email | Priority | Priority |

An account can hold multiple properties (constant `MAX_PROPERTIES_PER_ACCOUNT = 10`), each created on Free, each upgraded separately. One Razorpay order = one property × one tier × one period.

**Session rules (unchanged):** one prompt = one fresh Claude Code session; 4 gates + phone test + diff skim + commit after each; Razorpay routes = propose diff, wait for approval; never touch `lib/availability.ts`, the exclusion constraint, or `lib/ical/*` beyond what a prompt explicitly names. Run these in order — P1 is schema and everything else depends on it.

---

## P1 — Per-property subscriptions (schema + billing core) *(replaces CX6; merge into 0006 migration if CX1 not yet run)*

> Read `/docs/12-MULTI-PROPERTY-BUILD-PROMPTS.md` (the table above), `supabase/migrations/0003_billing.sql`, `lib/billing.ts`, `lib/pro.ts`, `lib/actions/billing.ts`, and the Razorpay routes. **Money path: propose the Razorpay-route diff and wait for my approval before writing it.**
>
> 1. Migration (new `0006_...sql`, or fold into the CX1 Channex migration if it hasn't been applied yet — check `supabase/migrations/` first and tell me which you did):
>    - `plan_tier` enum (`'free','pro','max'`, guarded create).
>    - `subscriptions`: add `property_id uuid references properties(id) on delete cascade` and `tier plan_tier`. Backfill: every existing `active` subscription gets `tier='pro'` and `property_id` = that owner's first property. Index `(property_id, status)`.
>    - New SQL helpers, SECURITY DEFINER, mirroring `current_user_is_pro()`'s error-safe style: `property_tier(p_property_id uuid) returns plan_tier` ('free' when no active row or period expired) and `property_is_paid(p_property_id uuid) returns boolean`. Keep `current_user_is_pro()` working during transition: true if ANY of the user's properties is paid (grep every caller and list them in your summary so we migrate them in P1–P4).
>    - `ocr_usage`: add `property_id` (nullable during backfill, then required for new rows); metering becomes per property per month; unique `(property_id, month)`.
> 2. `lib/billing.ts`: `PLAN_PRICING` = tier × period matrix (pro 99900/999000 paise; max 149900/1499000 paise), `planAmountPaise(tier, period)` server-authoritative; keep `annualSavingsPercent()` working for both tiers (~17%). `lib/pro.ts` → `lib/tiers.ts`: `TIER_LIMITS` exactly per the table above, per-property; `MAX_PROPERTIES_PER_ACCOUNT = 10`; keep old exports as shims delegating to the active property (temporary — flagged with TODO(P3)).
> 3. Server enforcement now takes a property: room create (per-property cap), booking create (per-property monthly cap for free), OCR route (per-property metering), WhatsApp settings (property must be paid), channel connect (free = 1 calendar-link site for THAT property), Channex connect (property must be paid). Every check reads `property_tier(property_id)` — never account-level.
> 4. Razorpay: `create-order` accepts `{propertyId, tier, period}` — verify the property belongs to `auth.uid()` server-side, derive amount server-side, write pending subscription row WITH property_id + tier. `verify` marks that row active. `renewal-reminders` cron iterates per property. Paywall page: gets a property context (from the switcher in P2; until then, the user's first property), shows both plan cards with the new prices and "per property" framing, "No auto-charge" copy preserved.
> 5. Tests: amount derivation for all four SKUs; `property_tier` fallbacks; per-property caps (a Free property blocks at 5 rooms while the same owner's Pro property allows 25); OCR metering isolated per property; a booking on property B never counts against property A's monthly cap.

**Gate:** migration applies + re-applies cleanly on a branch DB; existing Pro user's first property reads as pro, their second property (if any) reads as free; test-card upgrade of a specific property flips only that property. Commit.

## P1a — Three billing periods: monthly / six-month / annual (run immediately after P1, or fold into P1 if it hasn't been run yet)

> Read `lib/billing.ts`, `supabase/migrations/0003_billing.sql` (the `plan_type` enum), `app/paywall/page.tsx` / `components/billing/PaywallClient.tsx`, `lib/actions/billing.ts`, the Razorpay routes. **Money path: propose the Razorpay-route diff, wait for approval.**
>
> 1. Period model: `Period = 'monthly' | 'half_yearly' | 'annual'`. DB: guarded `alter type plan_type add value if not exists 'half_yearly'` (print the SQL for me to paste; note Postgres enum-add must run outside a transaction in the SQL editor). Existing rows untouched.
> 2. `lib/billing.ts` pricing matrix (paise), single source of truth:
>    - Pro: monthly 99900 · half_yearly 549000 (₹5,490, "save ~9%") · annual 999000 (₹9,990, "save ~17%")
>    - Max: monthly 149900 · half_yearly 819000 (₹8,190, "save ~9%") · annual 1499000 (₹14,990, "save ~17%")
>    Savings percentages computed, not hardcoded (generalize `annualSavingsPercent()` to `savingsPercent(tier, period)` vs monthly×months). Period lengths for `period_end`: 1 / 6 / 12 months from activation (date-fns, IST).
> 3. Paywall: the billing toggle becomes a **3-segment control** — "Monthly · 6 months · Annual" (48px, radius 10, active segment ink fill white text, house tokens only). Each plan card shows the selected period's price with unit ("₹5,490 / 6 months"), a per-month equivalent line in ink-2 ("works out to ₹915/month"), and the savings pill (amber-tint) on 6-month and annual segments. Copy stays "No auto-charge — we'll remind you to renew."
> 4. `create-order` accepts the new period value; amount ALWAYS derived server-side from the matrix; `verify` writes `plan='half_yearly'` and the correct `period_start/period_end`. Renewal-reminder cron needs no logic change (it reads `period_end`) — confirm and say so.
> 5. Tests: 6 SKU amounts (2 tiers × 3 periods); `period_end` math for each period incl. month-length edges; savings-percent function; paywall renders the right price/savings per segment; an existing `annual` row still reads correctly.

**Gate:** test-card purchase on the 6-month segment → subscription row `half_yearly`, `period_end` exactly +6 months IST, property unlocks; all 4 gates green. Commit.

## P2 — Property switcher + create property (the top-bar flow)

> Read `components/shell/TopBar.tsx`, `components/shell/AccountSheet.tsx`, `app/(auth)/onboarding/*` (property+rooms creation — reuse, don't duplicate), `lib/hooks/useProfile.ts`, and `/docs/04-UIUX-BRIEF` rules in `CLAUDE.md`.
>
> 1. The **left side of the top bar** (property name) becomes the **property switcher trigger**: property name + a chevron-down + the property's plan pill (Free grey / Pro amber-tint / Max amber). 56px bar height unchanged.
> 2. Tapping opens a bottom sheet (radius 20, grab handle) titled "Your properties": one row per property — name, location, plan pill, room count, a sage check on the active one. Tap a row → switch active property → sheet closes → every tab re-renders with that property's data (skeletons while loading, per house rules). Below the list: "+ Add a property" (ink, 48px) → reuses the onboarding property+rooms form as a pushed screen (NOT the auth onboarding route — extract the form component if needed so both use it); new property starts on Free; respect `MAX_PROPERTIES_PER_ACCOUNT`. Last row: "Manage plan" → paywall for the ACTIVE property.
> 3. Active-property state: server-persisted (`profiles.active_property_id` or equivalent — check what exists; add a column if needed with RLS owner-only) + mirrored client-side. On sign-in, default to the persisted property, else first property. Demo mode: switcher renders with the demo property + a disabled "Add a property" showing the demo note.
> 4. The account/avatar sheet on the right keeps Profile/Settings only — remove any property concerns from it. Profile screen lists all properties with their plan pills and per-property "Manage plan" links.
> 5. Tests: switching updates the greeting/property name and empties+refetches lists; creating a second property lands on Free with 5-room cap; switcher hidden (plain label) when the account has exactly one property? — NO: always show the chevron so owners discover multi-property; with one property the sheet simply has one row + Add.

**Gate:** create a second property on the phone, switch back and forth — Today/Calendar/Bookings each show only the active property's data with no flash of the other property's content. Commit.

## P3 — Property-scope isolation guards (the "multi-property conflict engine", done right)

> Read `lib/actions/bookings.ts`, `lib/actions/overrides.ts`, `lib/actions/rooms.ts`, `lib/actions/channels.ts`, `lib/hooks/keys.ts`, `lib/hooks/useBookingsData.ts`, `supabase/migrations/0001_core.sql` (RLS helpers `owns_property`/`owns_room`).
>
> Context: the DB exclusion constraint already makes cross-property double-bookings impossible (rooms are property-scoped). The risk multi-property introduces is **wrong-property writes and cross-property data bleed**. Build three layers, mirroring the conflict engine's philosophy:
>
> 1. **Layer 1 — client scoping.** Every React Query key gains the active `propertyId` (extend `lib/hooks/keys.ts`; sweep all hooks). Switching properties must never serve another property's cached rows — assert via a test that changing the active property changes every key. Forms (Quick add, OCR review, edit, block/price, channel connect) carry an explicit `propertyId` captured WHEN THE FORM OPENED, displayed in the sheet header ("Adding to: Sunrise Homestay") whenever the account has >1 property — so a mid-flow switch cannot silently retarget a write.
> 2. **Layer 2 — server assertion.** New `lib/property-guard.ts`: `assertPropertyScope(supabase, {propertyId, roomId?, bookingId?, channelId?})` — verifies the row chains to `propertyId` AND the property belongs to `auth.uid()`; returns a typed `ScopeError` ("That room belongs to a different property") on mismatch. EVERY write action takes an explicit `propertyId` argument and calls the guard first — no write may derive the property implicitly from the room alone. OCR save, iCal import executor, and (later) Channex ingest included: a channel's `room_mapping` may only reference rooms of the channel's own property — validate on connect AND on every sync run.
> 3. **Layer 3 — DB backstop.** Composite integrity checks in SQL where cheap: `channels.property_id` must match the property of every mapped room (validate in a trigger or in the connect action — pick the simplest that can't drift; explain your choice). Notifications and WhatsApp settings/log rows already carry property_id — verify and index for per-property reads; notification rows render with a property name prefix when the account has >1 property ("Sunrise Homestay: an online site sent a booking…").
> 4. Tests (the point of this phase): a booking write with propertyId=A and roomId belonging to B → `ScopeError`, nothing written; query-key sweep — no hook without propertyId in its key; channel mapped to rooms of another property → rejected at connect and flagged at sync; switcher race — open Quick add on A, switch to B in another tab, submit → write lands on A (the form's captured property) and the UI for B never shows it.

**Gate:** all tests green; manually on the phone: two properties, add bookings to each, switch rapidly — zero bleed, zero wrong-property rows in the DB (verify with SQL). Commit.

## P4 — Channels screen: instant sync hero, calendar link demoted

> Read `components/channels/ChannelsScreen.tsx`, `InstantSyncSection.tsx`, `ExportLinkCard.tsx`, `CLAUDE.md` design tokens (23 colors, no others; Inter 400/500/600; no emoji; sentence case; owner words only — never Channex/iCal/API).
>
> 1. Reorder the screen: **"Instant sync" is the hero section at top**; "Calendar link" collapses to a secondary section below.
> 2. Instant sync hero card (sage-bg background, radius 14, sage left-accent bar): title "Instant sync", subtitle "Your rooms update on every site in seconds." Three benefit rows (Lucide icons, strokeWidth 1.75, sage; 14px text): "Bookings from Airbnb, Booking.com and Agoda appear instantly" · "A walk-in here blocks the room everywhere in seconds" · "No copy-pasting calendar links". Beneath: a small comparison strip — two mini rows: "Instant sync — updates in seconds" (sage dot) vs "Calendar link — updates every 30 minutes to a few hours" (ink-3 dot) — visual, not tabular; no new colors. CTA logic: paid property + not connected → ink 48px "Turn on instant sync"; Free property → the card shows an amber-tint upsell footer "Included with Pro — ₹999/month for this property" + "See plans" → paywall; connected → status chips per site (existing InstantSyncSection behavior) inside the hero.
> 3. Calendar link section: collapsed by default under a plain row "Calendar link" + a **sage-bg "Free" pill** + chevron (expand/collapse). Expanded content = the existing connect cards + export-link card, unchanged behavior. Helper line at top: "The simple way — works on every plan, updates on each site's own schedule." Free property with its 1 site connected: cap notice per existing pattern.
> 4. The one-method-per-OTA invariant and Switch flow (CX3) stay exactly as specced; the Switch confirmation sheet gains one benefit line from the hero copy.
> 5. Demo mode: hero renders fully with a demo note; nothing network. Tests: tier-conditional CTA rendering (free vs pro vs max property), collapse state persistence in-session, and the existing channels tests stay green.

**Gate:** on the phone — a Free property shows the hero with upsell + expandable free calendar-link section; a Pro property shows "Turn on instant sync"; audit:tokens passes (no new hex). Commit.

---

## Standing cautions

- Per-property plans mean **every** gate reads `property_tier(property_id)` — if you find any `current_user_is_pro()` caller left after P1–P4, migrate it; the account-level helper is transition scaffolding only.
- Razorpay diffs reviewed by the owner before merge, always.
- `no_double_booking`, `lib/availability.ts`, the three-layer conflict engine: untouched. P3 adds scope guards AROUND them, never inside them.
- Copy stays in owner words: "instant sync", "calendar link", "your properties" — never Channex/iCal/plan_tier jargon on screen.
