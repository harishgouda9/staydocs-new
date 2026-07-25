# 09 — Channex Build Prompts, v3: iCal + Channex COEXIST (paste one phase per fresh Claude Code session)

**Decision change (4 Jul):** iCal sync is **kept permanently**, not replaced. StayDocs runs two sync engines side by side: **calendar link (iCal)** — free-ish, hours-lag, works today — and **instant sync (Channex)** — real-time, per-property COGS, the premium tier feature. Nothing existing gets deleted or rewritten.

**The one rule that makes coexistence safe (enforced in code, never by convention):**
> **A property syncs each OTA through exactly ONE method — calendar link OR instant sync, never both.** Both active for the same OTA on the same property = every booking arrives twice = duplicates or conflict spam. Every phase below respects this invariant; CX3 builds the guard.

**Session rules (same as 06-IMPLEMENTATION-PLAN):** one phase = one fresh session. After each phase run the 4 gates (`type-check`, `lint`, `test`, `audit:tokens`), test on your phone, skim the diff, commit. Never let a session touch the Razorpay money path unattended. Reference docs: `/docs/07-CHANNEX-MIDDLEWARE.md`, `/docs/08-PLANS-V2.md`. Stack is **Next 15.5 / React 19** (`await cookies()`, `params` as Promise, `serverExternalPackages`) — not the Next 14 in older docs.

**Do-not-touch list for every phase:** `lib/ical/*`, `app/api/ical/*`, the iCal cron entries, `lib/availability.ts`, the `no_double_booking` exclusion constraint, and the three-layer conflict guarantee. Channex code is ADDITIVE. Any prompt result that modifies these files (except the explicitly listed shared extractions) gets rejected at diff review.

---

## CX0 — Preconditions + owner setup (BEFORE CX1; first two are blocking)

1. **Clean build baseline (blocking).** `npm run build` has not run since the Next 15.5 / React 19 upgrade. Run it; if it fails, fix in a dedicated session ("Fix the production build errors from the Next 15 upgrade — no feature work") and commit.
2. **iCal cron upgrade (now permanent, not interim).** Since iCal stays a shipping feature, the daily `sync-all` cron is a permanent product defect on Vercel Hobby. Upgrade to Vercel Pro and set `/api/ical/sync-all` to `*/30 * * * *`. Calendar-link sync becomes "updates every ~30 minutes" — honest, sellable copy.
3. Create a free account at **staging.channex.io** → generate API key.
4. `.env.local` + Vercel env (server-only): `CHANNEX_API_KEY`, `CHANNEX_API_URL=https://staging.channex.io/api/v1`, `CHANNEX_WEBHOOK_SECRET` (long random), `CHANNEX_ENABLED=false`.
5. Email partnerships@channex.io: per-property fee at 10/50/200 properties, whether a small PMS can start below the $130 WhiteLabel tier, INR billing, MMT/Goibibo specifics. **Gates production go-live and final plan pricing (docs/08 §0).**
6. In Supabase: confirm `pg_cron` and `pg_net` extensions are available (Dashboard → Database → Extensions).
7. Scope note: Channex launch channels are **Airbnb + Booking.com** (Channex provides test accounts). MakeMyTrip/Goibibo needs each property's direct MMT contract first — on Channex it's a per-property follow-up; **until then MMT stays on calendar link or manual entry** (coexistence makes this a non-event).

---

## CX1 — Migration 0006 + plan tiers (schema only, additive)

> Read `/docs/07-CHANNEX-MIDDLEWARE.md` §3.3 and `/docs/08-PLANS-V2.md` §3, plus `supabase/migrations/0002_channels.sql` and `0003_billing.sql` for house style (idempotent guards, RLS helper functions, comment conventions).
>
> Write `supabase/migrations/0006_channex.sql` — print the SQL for me to paste into the Supabase SQL editor, exactly like earlier migrations:
> 1. Tables `channex_connections`, `channex_room_types`, `channex_outbox`, `channex_booking_revisions` per docs/07 §3.3, with the indexes shown.
> 2. **Coexistence guard, DB level:** add `sync_method text not null default 'ical' check (sync_method in ('ical','channex'))` to `channels`. Partial unique index guaranteeing one active sync path per OTA per property: the existing `channels` table keys iCal feeds by (property, channel_type); add `channex_connections.active_channel_types booking_source[] not null default '{}'` recording which OTAs that property syncs via Channex. Enforcement is in the server actions (CX3) — the columns make state auditable and queryable.
> 3. RLS on all new tables: owner SELECT via the existing property-chain helper; INSERT/UPDATE/DELETE service-role only (mirror `whatsapp_log`). `channex_outbox` needs no owner SELECT.
> 4. `plan_tier` enum (`'free','pro','max'`, guarded create), `subscriptions.tier plan_tier`, backfill existing active subscriptions to `'pro'`, `current_user_tier()` SQL function (security definer, mirrors `current_user_is_pro()`; returns 'free' on no active row). Keep `current_user_is_pro()` working (true for pro OR max).
> 5. Do NOT touch `bookings`, the exclusion constraint, `sync_conflicts`, or any existing column of `channels` beyond the addition above.
>
> Update `lib/database.types.ts` for the new tables/columns/enum. No UI, no routes, no other files.

**Gate:** migration applies clean on a Supabase branch DB; re-run is a no-op; existing iCal sync still works end-to-end (run a manual `/api/sync/manual` against a test channel); all existing tests green. Commit.

## CX2 — Channex client, outbox core, rate limiter, availability math (pure + server libs)

> Read `/docs/07-CHANNEX-MIDDLEWARE.md` (§2 facts table, §3.1) and `lib/ical/import.ts` (style + planner), `lib/availability.ts` (fixtures/semantics), `lib/errors.ts` (typed errors).
>
> Build, with unit tests for every pure module:
> 1. `lib/channex/client.ts` — thin server-only fetch wrapper: `user-api-key` header from `CHANNEX_API_KEY`, base `CHANNEX_API_URL`, JSON errors mapped to a typed `ChannexError` (status + code); NO retries here (the outbox owns retries). Methods: createProperty, createRoomType, createRatePlan, postAvailability, postRestrictions, getBookingRevision, getBookingRevisionsFeed, ackBookingRevision, createWebhook. **Fetch https://docs.channex.io/api-v.1-documentation/ari.md and the hotels/room-types/rate-plans collection pages first and match the exact request/response shapes — do not guess field names; confirm how rates are expressed for INR.**
> 2. `lib/channex/availability.ts` — PURE: `computeTypeAvailability(roomIds, bookings, blocks, dateFrom, dateTo)` → per-date counts, half-open `[check_in, check_out)` semantics identical to `lib/availability.ts`. Properties under test: never negative; a cancelled booking frees the night; a block on 1 of N rooms reduces the count by exactly 1. **Bookings imported via iCal count as occupancy like any other booking** — this is how the two engines stay consistent: Channex availability is computed from the one shared `bookings` table, whatever the booking's origin.
> 3. `lib/channex/outbox.ts` — `enqueueAri(...)` (wired into write paths in CX5) and `processOutbox(propertyId?)`: claim pending rows due now, **coalesce per property into one availability call + one restrictions call**, per-property cap of 10/min per endpoint, on 429/5xx exponential `next_attempt_at` (60s, 2m, 4m, 8m, 15m; 5 attempts → `failed` + owner notification), on success mark `sent`. **NEW server-side Postgres queue — do NOT reuse `lib/offline/*`** (that is the client IndexedDB offline replay queue; certification inspects a server-side queue). Borrow its patterns (status enum, drain loop, backoff), not its module.
> 4. `lib/channex/placement.ts` — extract the room-placement planner from `lib/ical/import.ts` (any-free-room-in-set; conflict when all full) into a shared module both engines import. **`lib/ical/import.ts` keeps its public API and all its tests green via re-export — iCal behavior must be bit-identical after this refactor.** This is the ONLY permitted touch to an iCal file in the entire build, and it is import-path-only.
>
> Everything server-only except the pure modules. No routes, no UI, no server-action changes.

**Gate:** unit tests for availability math (including iCal-origin bookings reducing counts), coalescing (N rows → ≤2 calls), backoff schedule, placement conflicts; the full existing iCal test suite passes unchanged. Commit.

## CX3 — Property connect flow + room types + full sync + the mutual-exclusion guard

> Read `/docs/07-CHANNEX-MIDDLEWARE.md` §3.1 (full sync = 500 days, exactly 2 calls), `app/(tabs)/settings/channels/page.tsx`, `lib/actions/channels.ts` (existing iCal connect patterns — these stay working).
>
> Build, gated behind `CHANNEX_ENABLED` and tier check (`current_user_tier` + `TIER_LIMITS.instantSyncProperties` from docs/08 — enforce server-side):
> 1. Server actions `lib/actions/channex.ts`: `connectProperty` (creates Channex property with INR currency → inserts `channex_connections`), `createRoomTypeGroup` (name, member-rooms picker, occupancy, base rate → Channex room type + one "Standard Rate" rate plan → insert `channex_room_types`), `activateOtaChannel(otaType)`, `disconnectProperty`, `triggerFullSync`.
> 2. **The coexistence guard (the critical piece):** in `activateOtaChannel` — if an active iCal channel exists for that (property, OTA), refuse with a typed error whose friendly copy offers the switchover flow ("This property already syncs Booking.com by calendar link. Switch it to instant sync?"). Symmetrically, in the EXISTING `lib/actions/channels.ts` iCal connect action, add one server-side check: refuse to add an iCal channel for an OTA that property syncs via Channex. Two small guards, one invariant, both directions. `switchOtaToChannex(channelId)`: marks the iCal channel `auto_sync_enabled=false, sync_method='channex'`, records the OTA in `active_channel_types`, and flags that OTA's existing imported bookings for adoption (CX4 step 4). No booking rows are modified.
> 3. `fullSync(propertyId)` in `lib/channex/sync.ts`: 500 days from today — ONE availability call (all room types) + ONE restrictions call (all rate plans, rate = `base_rate`), stamp `last_full_sync_at`. Real varied values from the DB, not uniform placeholders (certification reviews the data pattern).
> 4. Settings UI: the Channels screen becomes a two-section list — "Calendar link" (existing UI, untouched behavior) and "Instant sync" (new). Owner language only: "calendar link — updates every 30 minutes" vs "instant sync — updates in seconds"; never Channex/ARI/API/iCal. Per-OTA status chips show which method is active. Skeletons + optimistic states per house rules. Free tier: instant-sync section shows the upgrade card; calendar-link section works exactly as today.
> 5. On first connect: register the **global webhook once** (idempotent check-then-create) with `event_mask: "booking;booking_unmapped_room;booking_unmapped_rate;non_acked_booking;sync_error;ari"`, `callback_url` = `${NEXT_PUBLIC_APP_URL}/api/channex/webhook`, header `X-Staydocs-Channex-Secret: ${CHANNEX_WEBHOOK_SECRET}`, `send_data: true`, `is_global: true`.
>
> Demo mode: both sections render with fake data, zero network.

**Gate:** connect a test property on Channex staging from the UI; room types appear in the Channex dashboard; full sync lands (task IDs + Channex logs). **Guard test:** with an active Booking.com iCal channel, activating Booking.com instant sync is refused with the switchover offer; after switching, re-adding a Booking.com calendar link is refused. Existing iCal channels on other properties are untouched and still syncing. Commit.

## CX4 — Webhook ingestion + booking revisions + ack + switchover adoption

> Read `/docs/07-CHANNEX-MIDDLEWARE.md` §3.2 and §3.5, `lib/channex/placement.ts`, `lib/actions/bookings.ts` (the conflict-checked write path — Channex writes go THROUGH it, unlike the iCal engine's direct inserts; do not copy that older pattern), and the `sync_conflicts` insert pattern in `lib/ical/sync.ts`.
>
> Build `/app/api/channex/webhook/route.ts` + `lib/channex/ingest.ts`:
> 1. Verify `X-Staydocs-Channex-Secret` (constant-time compare) → 401 on mismatch. Validate payload shape with zod. Return 200 fast; process via `waitUntil`.
> 2. `booking` event → **pull** `GET /booking_revisions/:id` (webhooks arrive out of order — never trust webhook payload data). Insert revision id into `channex_booking_revisions` first (PK dedupe — on conflict do nothing and stop).
> 3. Map `channex_room_type_id` → member rooms → placement planner → write through the conflict-checked booking path: new → insert (`source` = the OTA from the revision; `channel_reservation_id` = `channex:` + Channex booking id — **prefixed, so it can never collide with iCal's `channelType:uid` keys in the same column**); modified → update via the same edit path (re-check conflicts; if it can't fit → conflict row, keep old state); cancelled → cancel (status change, never delete).
> 4. **Switchover adoption (dedupe across engines):** if the property has bookings flagged for adoption (CX3 switchover) — before inserting a `new` revision, look for a non-cancelled booking with the same property, same `source`, exact same `check_in`/`check_out`, whose `channel_reservation_id` has that OTA's iCal prefix. Match → ADOPT: update its `channel_reservation_id` to the Channex key (keep the room assignment), outcome `'adopted'`. No match → normal insert. This is what prevents duplicate rows when an OTA re-sends its existing future reservations after connecting via Channex.
> 5. On placement failure or constraint violation: catch the exclusion violation **specifically** (Postgres SQLSTATE `23P01` via the error `code` — no blanket catch) → `sync_conflicts` row + notification + **enqueue availability-0 push for those dates**, outcome `'conflict'`. This is the industry "overbooking" case — the OTA guest is already confirmed in the real world; the row must land somewhere visible and alert loudly.
> 6. **Always ack** — success, adoption, conflict, or error-after-parking. Record outcome in `channex_booking_revisions`.
> 7. `booking_unmapped_room`/`booking_unmapped_rate` → sync_conflicts + high-priority notification ("A booking arrived for an unmapped room category — fix mapping now"). `non_acked_booking` → Sentry warning + re-run ingest. `sync_error` → existing sync_error notification type. `ari` → ignore if `user_id` is our key, else log.
> 8. After any applied change: recompute + `enqueueAri` for the affected room type/date span, then `waitUntil(processOutbox(propertyId))`.
>
> Tests: dedupe on replay; adoption matches exactly-once (second identical revision is a replay no-op); conflict parked + still acked; cancelled frees availability; modified-that-can't-fit leaves the original untouched; secret rejection; a booking imported via ICAL for a DIFFERENT OTA on the same property is never adopted or disturbed.

**Gate:** create/modify/cancel a manual test booking on Channex staging (Booking CRS app) → appears/updates/cancels in StayDocs on your phone in seconds; conflict case produces a conflict card, not a corrupted calendar; every revision acked in Channex; simultaneously, an iCal channel on another property still imports normally. Commit. **This is certification test 11 — screenshot it.**

## CX5 — Outbound wiring: delta detection in the write paths + sweeper

> Read `/docs/07-CHANNEX-MIDDLEWARE.md` §3.1 and `lib/actions/bookings.ts`, `lib/actions/overrides.ts`, `lib/actions/rooms.ts`, and `lib/ical/sync.ts`.
>
> 1. In every availability-changing server action (create/edit/cancel booking, block/unblock, price override, room membership change in a synced category): if the property has an active `channex_connections` row, call `enqueueAri` **inside the same transaction**, covering exactly the affected date span (old AND new spans on edits), then `waitUntil(processOutbox(propertyId))` after commit. Price override → `kind:'restrictions'`; everything else → `'availability'`. No polling, no timers — certification's "detects changes as they happen" requirement, living in the real save paths.
> 2. **Cross-engine push (coexistence-specific):** when the ICAL import path (`lib/ical/sync.ts`) inserts/updates/cancels a booking on a Channex-connected property (e.g. MMT still on calendar link while Airbnb+Booking.com run instant sync), that changes availability too — add the same post-write `enqueueAri` hook there (an additive call at the end of its executor, not a rewrite). An MMT booking must reach Airbnb within seconds via Channex, even though it arrived by iCal.
> 3. `/app/api/channex/process-outbox/route.ts`: Bearer `CRON_SECRET`; runs `processOutbox()` across properties with pending rows.
> 4. Print (do not auto-run) the Supabase SQL for pg_cron: every minute, `pg_net` POST to `${APP_URL}/api/channex/process-outbox` with the Bearer header; a nightly staggered full sync per connected property (off-peak IST); a nightly unacked-feed reconciliation call.
> 5. Add `docs/CERTIFICATION-RUNBOOK.md`: map each Channex certification test (1–14) to the exact StayDocs UI action that triggers it, the code path (file:line), and the pre-flight checklist answers.
>
> Tests: an edited booking enqueues BOTH date spans; a rolled-back transaction enqueues nothing; multiple changes batch into one call; an iCal-imported booking on a Channex-connected property enqueues an ARI push; the same booking on a NON-Channex property enqueues nothing.

**Gate:** change a price in the UI → restrictions call in Channex staging logs within ~5s; add a booking → availability drops on the Channex dashboard; sync a test iCal event into a Channex-connected property → availability push fires; kill the network mid-push → sweeper recovers. 4 gates green. Commit. **Now book certification.**

## CX6 — SUPERSEDED (do not run)

> Replaced by per-property pricing. The account-wide Pro/Max model this phase described is obsolete. Its billing/schema work is done in **P1** (`docs/12`); its remaining slice — finishing the paywall UI, completing the per-property gating sweep, and the Max guest-feedback feature — is **P5** in `docs/12-MULTI-PROPERTY-BUILD-PROMPTS.md`. Run P5, not this.

<details><summary>Original CX6 (archived)</summary>

> Read `/docs/08-PLANS-V2.md` fully (including §0 — the ₹299 vs ₹399 decision must be made by the owner BEFORE this session), `lib/billing.ts`, `lib/pro.ts`, `app/paywall/page.tsx`, `lib/actions/billing.ts`, the Razorpay routes. **Money path: propose the diff, wait for my approval before writing Razorpay-route changes.**
>
> 1. `lib/billing.ts`: tier × period `PLAN_PRICING` (amounts per the owner's §0 decision), `planAmountPaise(tier, period)` server-authoritative. `lib/pro.ts` → `lib/tiers.ts` with the exact `TIER_LIMITS` object from docs/08 §3 (FINAL, council-reviewed: free 1 property/5 rooms/1 calendar link/0 instant sync; pro 2 properties/25 rooms each/unlimited calendar links/1 instant sync; max 5 properties/25 rooms each/100 rooms total/unlimited calendar links/3 instant sync). Keep old exports as shims. **No trial logic anywhere — instant sync is paid-only by design (docs/08 "no free tier, no self-serve trial"); do not add trial flags, trial expiry, or trial UI.**
> 2. Enforce server-side at: property create (total cap), room create (BOTH per-property cap AND Max's 100 total-rooms cap), iCal channel connect (free = 1 channel — this check exists; route it through TIER_LIMITS), Channex connect (instant-sync property cap), OCR route, booking create. Cap hits return the existing `QuotaExceeded` shape → upsell UI, never an error state.
> 3. Paywall: two plan cards + period toggle, outcome copy only ("Keep your online calendars in sync" for calendar link; "Instant sync with Airbnb and Booking.com — updates in seconds" as the Pro/Max differentiator), annual savings line, "No auto-charge" copy preserved. `create-order`/`verify` accept `{tier, period}`, amount derived server-side; `subscriptions.tier` written on verify.
> 4. Property switcher: one-tap switcher in the top bar when the account has >1 property — respect existing design tokens; no new dependencies.
>
> Tests: amount derivation per tier/period; every cap predicate including the two-limit sync split; free→pro→max unlock matrix; free user still connects exactly 1 calendar-link channel (unchanged PRD promise).

**Gate:** test-card payment upgrades to each tier; caps flip correctly; existing Pro users still Pro (backfill); free-tier iCal behavior identical to before the build. Commit.

## CX7 — SUPERSEDED (do not run) → see P6 in `docs/12`

> The current, per-property-aware production-cutover prompt is **P6** in `docs/12-MULTI-PROPERTY-BUILD-PROMPTS.md`. It folds in per-property plans, the P5 guest-feedback feature, and the same coexistence-hardening steps below. Run P6.

<details><summary>Original CX7 (archived — superseded by P6)</summary>

> Preconditions I confirm manually first: certification passed, production Channex credentials live, `CHANNEX_API_URL` flipped to production, `CHANNEX_ENABLED=true`, and a **parallel run** — 1–2 real properties with Channex active alongside their existing iCal channels (different OTAs per the invariant) for 1–2 weeks, availability spot-checked for the same dates with zero divergence.
>
> 1. **Invariant audit:** a script/test that scans for any (property, OTA) with BOTH an active iCal channel and Channex activation — must return zero rows; wire it into the test suite as a DB-state assertion helper and into a weekly notification if violated in prod.
> 2. **iCal export guard:** the tokenized `.ics` export stays (it is how calendar-link OTAs see StayDocs bookings), but the export helper UI must warn when the owner is about to paste an export link into an OTA that property syncs via instant sync ("Booking.com already updates instantly — no need to add the calendar link there").
> 3. **Switchover UX polish:** the "switch to instant sync" flow from CX3 gets a confirmation sheet explaining what changes (faster updates, existing bookings kept, calendar link paused for that OTA) and a way back (`switchOtaToIcal` — deactivate the OTA in Channex, re-enable the iCal channel; adoption flags cleared).
> 4. **Ops dashboard minimum:** the Channels screen shows per-method health — last calendar-link sync time per channel (exists), last instant-sync push + last received booking per property (new, from `channex_outbox`/`channex_booking_revisions`), and open `sync_conflicts` count. Owner language throughout.
> 5. Update `CLAUDE.md` (two-engine rule + do-not-touch list) and `docs/BUILD_LOG.md`.
>
> Full test suite + Lighthouse + phone pass. Tag `v1.1.0-dual-sync`.

**Gate:** all 4 gates green; invariant audit returns zero; a direct booking still hard-blocks conflicts; one property runs Airbnb+Booking.com on instant sync AND MMT on calendar link simultaneously with correct availability everywhere. Commit, tag, deploy.

---

## Standing traps (every phase)

- **One sync method per OTA per property** — the invariant. Both guards (iCal side + Channex side) must hold server-side; UI copy is not enforcement.
- iCal files are read-only for this build except the CX2 planner extraction (import-path-only) and the CX5 additive `enqueueAri` hook — anything else touching `lib/ical/*` is a diff-review rejection.
- Webhooks arrive **out of order** → always pull by ID, never apply payload state.
- **Ack everything**, even failures (park first, ack second).
- Delta pushes fire from **real save paths in the same transaction** — timer-based full sync or polling loops fail certification.
- One batched call per property per endpoint per cycle; ≤10+10 calls/min/property; 429 → pause that property 60s, exponential backoff.
- `channel_reservation_id` namespaces never collide: iCal = `channelType:uid`, Channex = `channex:bookingId`.
- The exclusion constraint is the final authority; Channex writes go through `lib/actions/bookings.ts`, never around it.
- Secrets server-only. Owner-facing copy: "calendar link" / "instant sync" / "room categories" — never Channex/ARI/API/iCal.
