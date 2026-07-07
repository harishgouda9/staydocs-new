# 07 — Channex Middleware Integration (research verdict + system design)

**Product:** StayDocs · **Date:** 4 July 2026 (v3 — coexistence: iCal is KEPT alongside Channex, per owner decision) · **Status:** adds "instant sync" (Channex) as a second engine next to F7's "calendar link" (iCal)
**Verified against:** docs.channex.io (rate limits, PMS integration guide, certification tests, webhook collection), channex.io/pricing — all fetched 4 Jul 2026.

---

## 0. Reconciliation with the 3 Jul research doc (read this first)

The prior research doc and this one agree on the architecture fundamentals (webhook = trigger → pull by ID → ack; server-side outbox with batching + backoff; catch the exclusion violation into `sync_conflicts` — its "Option A" is exactly §3.2 here; parallel run before trusting Channex alone — now moot since iCal is kept permanently). Where they disagree, here is the resolution with evidence:

**Corrections this doc takes FROM the 3 Jul doc:**
- **Exchange rate ₹95.22/USD** (not ₹83–86). All economics below and in 08-PLANS-V2 updated.
- **MMT is not flip-a-switch on Channex.** Channex's MMT guide requires a direct MakeMyTrip contract per property (sign-up, property details, images, listing "ready to connect") before Channex can even test. Consequence: launch Channex with **Airbnb + Booking.com first** (Channex provides test accounts for both); MMT/Goibibo is a documented but property-gated follow-up. §1 below is corrected accordingly.
- **Build baseline first.** `npm run build` has not run since the Next 15.5 / React 19 upgrade (SESSION-HANDOFF §8.1). No integration work on an unverified build — now a hard precondition in 09 CX0.
- **Catch SQLSTATE `23P01` specifically** in the webhook ingest (not a generic error) — folded into 09 CX4.
- **The timing question is legitimate** — see §0.1.

**Corrections this doc makes TO the 3 Jul doc:**
- **"$30 Standard is the right tier" is not supported by Channex's own positioning.** channex.io/pricing: Standard is "for Individual properties … to work directly with Channex"; WhiteLabel is "for tech providers like PMS and Booking Engines." The FAQ is blunter: "We only offer white label services to PMS" and Channex's customers "are only PMS systems." StayDocs embedding sync as a product feature for its customers is the WhiteLabel case. Worse, the 3 Jul break-even math (₹2,856 flat ÷ ₹299 ≈ 10 customers) silently assumes ONE $30 subscription covers ALL StayDocs properties — no source supports that; every Channex statement points to a per-connected-property charge on top of the platform fee. **Neither doc has the real number. The quote email to partnerships@channex.io decides this; do not commit to production or final plan pricing before it arrives.**
- **"Reuse `lib/offline/*` for the outbound queue" doesn't hold.** Verified in code: that outbox is an IndexedDB, client-side offline replay queue. Channex certification inspects a **server-side** queue between the save path and their API. Reuse its *patterns* (status enum, backoff, drain loop), not the module — the Channex outbox is a Postgres table (§3.3).
- **Rate limit garble:** the real limit is 20 ARI calls/min/property = 10 availability + 10 rates/restrictions, per property (docs.channex.io/api-v.1-documentation/rate-limits), not "20 total."

**Their open items, now answered from the live repo:**
- *"Is the sync delay our poll interval or the OTA's refresh limit?"* — Both, split by direction. `vercel.json` runs `/api/ical/sync-all` **once a day at 03:00 UTC** (Hobby-plan limitation), so the **import** lag is mostly self-inflicted and could be cut to ~30 min today with Vercel Pro + `*/30` cron — no middleware needed. The **export** lag (OTAs pulling our .ics every 1–24h) is OTA-side and only middleware fixes it. So Channex's real, unfixable-any-other-way win is the outbound direction + Booking.com/MMT coverage.
- *"Does iCal ingestion write through `lib/actions/bookings.ts`?"* — No. `lib/ical/sync.ts` does direct `supabase.insert` with its own planner; the exclusion constraint (Layer 3) still protects it, but Layer 2's shared path is bypassed. The Channex ingest (09 CX4) must write through the shared conflict-checked action — this fixes the gap rather than copying it.

### 0.1 Should this be built this month at all? (the strategic gate)

The 3 Jul doc's hardest point stands: the live DB has **one real owner (2 properties) out of ~10 signups, most abandoned at onboarding**, and the earlier V1-scope work explicitly deferred a middleware sync layer until ~30 paying customers. Building certification-grade infrastructure for customers who don't exist yet is spending runway on a problem you don't have.

The honest counterweights: (a) the import lag pilots feel today is mostly the daily cron — fixable this week for $20/mo without Channex; (b) iCal's outbound blocking will stay hours-slow forever, and Booking.com/MMT iCal coverage for multi-room hotels is poor-to-nonexistent, so OTA sync as a *paid promise* is not deliverable on iCal; (c) staging is free, and phases CX1–CX5 cost time, not money — the $130/mo clock starts only at production.

**Resolution encoded in this plan:** owner has decided to proceed, with iCal kept permanently as the free/cheap tier of sync (his call — the demand signal is his pilots, which the data can't see yet). The plan de-risks it: iCal cron fix immediately (now a permanent product improvement, not interim), build against free staging, the economics gate (§1 condition 1) and the certification gate sit BEFORE any recurring spend, and nothing existing is deleted at any point. If pilots convert to paid before certification completes, the timing question answers itself; if they don't, stop at CX5 having spent ₹0/month — iCal still works for everyone.

---

## 1. Verdict: compatible, and the right move — with three conditions

Channex fits StayDocs' stack and market. But it is not a drop-in replacement for iCal; it is a certified PMS integration with a live review gate. Proceed only with these three conditions accepted:

1. **Economics gate:** Channex WhiteLabel = **$130/month flat (~₹12,400 at ₹95.22/USD)** + an undisclosed **per-property fee** ("only for properties with active channels"). Email partnerships@channex.io for the per-property quote BEFORE going to production — ask explicitly whether a small PMS can start on a cheaper tier and what the per-property charge is at 10/50/200 properties. The flat fee alone needs ~31 paying Pro properties at ₹399 to cover. Staging is free — build and certify first, pay only at go-live.
2. **Certification gate:** Channex runs a **live screenshare review**. They watch you change a price in the StayDocs UI and verify the API call fires from your real code path. Scripts, test harnesses, and timer-based full syncs fail. Expect 2–4 weeks from code-complete to production credentials.
3. **Data-model gate:** Channex thinks in **room types + rate plans with availability counts**, not physical rooms. StayDocs books physical rooms. A mapping layer (§4) is mandatory. The good news: `lib/ical/channels.ts` already models `mode: "room" | "room_type"` with room-ID sets, and `lib/ical/import.ts` already places incoming bookings into "any free room in the mapped set" — that planner logic survives the migration almost unchanged.

### Why Channex beats iCal for StayDocs specifically

- **MakeMyTrip/Goibibo:** the current build's MMT import ("paste your Ingo calendar link") does not work for most Indian hotel properties — MMT doesn't reliably expose iCal. Channex has a documented MMT/Goibibo connection — but it is **gated per property by a direct MakeMyTrip contract** (property signs up with MMT, uploads details/images, listing made "ready to connect") before Channex can test it. So: a real path where iCal has none, but not launch-week scope. Launch with Airbnb + Booking.com (Channex ships test accounts for both); add MMT per property as owners clear MMT's side.
- **Latency:** iCal export is OTA-pull, 1–4h (sometimes 24h) lag. Channex pushes availability to OTAs in near-real-time and delivers OTA bookings by webhook in seconds. The overselling window shrinks from hours to seconds.
- **Vercel Hobby fit improves:** iCal import needed a 30-min cron (Vercel Pro). Channex bookings arrive via webhook — no polling cron at all. The only frequent job (outbox sweeper) moves into Supabase pg_cron (free).
- **All 4 target OTAs supported:** Airbnb, Booking.com, Agoda, MakeMyTrip/Goibibo, plus 25+ others later.

### What you take on (revised for coexistence — nothing is given up)

- The Free tier keeps its 1 calendar-link channel; instant sync (Channex) is paid-only, so Channex COGS only ever attaches to paying users (see 08-PLANS-V2.md).
- Complexity: two sync engines maintained forever — an outbox, rate limiter, webhook ingestion, mapping layer, plus the one-method-per-OTA invariant and its guards (~2–3× the sync code). This is the permanent tax of coexistence; the payment for it is that free users cost nothing and paid users get a real "instant" differentiator.

---

## 2. Channex facts the design is built on (verified)

| Fact | Value | Design consequence |
|---|---|---|
| Rate limit | **20 ARI calls/min/property** (10 availability + 10 rates/restrictions) | Per-property token bucket + batching. A 100-room property fits in 1 batched call — room count is irrelevant to rate limits. |
| 429 handling | No requests processed until window expires | Exponential backoff; pause property queue 60s on any 429/5xx |
| Payload cap | 10 MB per JSON call | Full sync = 2 calls (500 days availability; 500 days rates+restrictions) |
| Update rule | **Delta updates only.** Timer-based full sync = certification failure | Outbox driven by write-path events, not polling. Nightly full sync allowed (max 1/24h, staggered, off-peak) |
| Bookings | Webhook `booking` event → **pull** `GET /booking_revisions/:id` → **ack** (`POST /booking_revisions/:id/ack`). Never `GET /bookings` | Webhook is a trigger only. Unacked bookings re-fire `non_acked_booking` after 30 min — ack even when processing fails (park the revision in sync_conflicts instead) |
| Webhook ordering | **Out of order delivery is documented behavior** | Never apply webhook payload data directly; always pull current state by ID |
| Webhook auth | No HMAC. Custom shared-secret header + HTTPS | `X-Staydocs-Channex-Secret` header, constant-time compare, reject fast |
| Webhook retries | 10 attempts, exponential, ~24h window, on 5xx | Endpoint must return 200 quickly; do work async |
| Global webhooks | One endpoint for ALL properties (`is_global: true`) | One `/api/channex/webhook` route; payload carries `property_id` |
| ARI webhook | Includes `user_id` of change author | Echo prevention: ignore `ari` events caused by our own API key |
| Account model | One Channex account for the whole PMS; properties/room types/rate plans created via API | Service-level `CHANNEX_API_KEY` (server-only env), never per-owner keys |
| Environments | staging.channex.io (free) → production after certification | All build phases run against staging |
| Unmapped bookings | `booking_unmapped_room` / `booking_unmapped_rate` events | Route to sync_conflicts + owner notification; high priority (overbooking risk) |

---

## 3. Architecture

```
[ StayDocs PWA client ]  (unchanged — conflict engine Layers 1–3 stay exactly as-is)
        |
        v
[ Next.js server on Vercel ]
   lib/actions/bookings.ts ──┐  every conflict-checked write ALSO enqueues
   lib/actions/overrides.ts ─┤  an ARI delta (same transaction) ──────────┐
   lib/actions/rooms.ts ─────┘                                            v
                                                              [ channex_outbox (Postgres) ]
   /api/channex/webhook   <── booking / ari / sync_error / non_acked ── Channex
   /api/channex/process-outbox  <── pg_cron (Supabase, every minute) + waitUntil kick
        |   batches pending rows per property → ≤ 20 calls/min/property
        v
[ Channex staging/production API ]  ── pushes to ──> Airbnb · Booking.com · Agoda · MMT/Goibibo
```

**Source of truth never moves.** Supabase `bookings` + the `no_double_booking` exclusion constraint remain the authority. Channex is a projection of StayDocs state (availability out) and a feed of external events (bookings in). Every imported booking passes the same three-layer conflict path as a walk-in. This is why the integration cannot corrupt the calendar: worst case, an OTA booking that can't fit becomes a `sync_conflicts` row + notification — never a silent overwrite, exactly like the iCal design.

### 3.1 Outbound: ARI push (StayDocs → Channex → OTAs)

1. **Change detection (certification requirement: event-driven, not polling).** Every server action that changes availability — create/edit/cancel booking, block/unblock date, price override, room added to a synced room type — inserts a `channex_outbox` row **in the same transaction** as the write. If the write rolls back, no push happens. No triggers-on-timer, no DB polling loop.
2. **Immediate dispatch.** After commit, the action fires `waitUntil(processOutbox(propertyId))` — the update usually reaches Channex within seconds.
3. **Sweeper.** Supabase pg_cron calls `/api/channex/process-outbox` (Bearer `CRON_SECRET`) every minute to retry failures and pick up anything the immediate dispatch missed. Backoff: pause a property's queue 60s after any 429/5xx, exponential up to 15 min, max 5 attempts, then mark failed + owner notification.
4. **Batching.** The processor coalesces all pending rows per property into **one availability call and one restrictions call** (Channex explicitly prefers this; 10 MB ceiling is unreachable at ≤100 rooms).
5. **Availability math.** For each (channex room type, date): `availability = count(member rooms) − count(member rooms with a non-cancelled booking covering that night) − count(member rooms blocked that night)`. Pure function in `lib/channex/availability.ts`, unit-tested against the same fixtures as `lib/availability.ts`.
6. **Full sync** = 500 days, 2 calls: on first connect, on manual "Resync" button, and nightly per property (staggered minutes, off-peak IST) — within Channex's 1/24h allowance.

### 3.2 Inbound: bookings (OTA → Channex → StayDocs)

1. Channex POSTs to `/api/channex/webhook` (global webhook, events: `booking`, `booking_unmapped_room`, `booking_unmapped_rate`, `non_acked_booking`, `sync_error`, `ari`).
2. Verify shared-secret header → 401 fast on mismatch. Return 200 immediately; process via `waitUntil`.
3. **Pull, don't trust:** fetch `GET /booking_revisions/:id` (webhooks arrive out of order — the pull returns current truth).
4. **Idempotency:** insert revision id into `channex_booking_revisions` (unique) — a replayed webhook becomes a no-op.
5. Map Channex room type → StayDocs room set → **reuse the import planner** (`lib/ical/import.ts` logic, renamed `lib/channex/placement.ts`): assign to any free physical room; all full → `sync_conflicts` row + notification, and push availability 0 for those dates so the OTA stops selling.
6. Insert/modify/cancel through the **existing conflict-checked server path** (Layer 2 + Layer 3). New booking: `source` = channel, `channel_reservation_id` = Channex booking id, status confirmed.
7. **Always ack** the revision — success or parked-as-conflict — so `non_acked_booking` never fires for handled revisions.
8. Recompute + enqueue ARI for affected dates (the booking consumed a room; other OTAs must hear about it within seconds).

### 3.3 Mapping layer (the one real schema addition)

New migration `0006_channex.sql`:

```sql
-- Per-property Channex link (only synced properties have a row → only they cost money)
create table channex_connections (
  property_id uuid primary key references properties(id) on delete cascade,
  channex_property_id text not null unique,
  status text not null default 'setup',        -- 'setup' | 'active' | 'error' | 'disabled'
  last_full_sync_at timestamptz,
  sync_error text,
  created_at timestamptz default now()
);

-- StayDocs room group ↔ Channex room type + its single rate plan
create table channex_room_types (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references properties(id) on delete cascade,
  name text not null,                           -- "Deluxe Double"
  room_ids uuid[] not null,                     -- member physical rooms
  occupancy int not null default 2,
  base_rate numeric(10,2) not null,             -- pushed as the rate plan price
  channex_room_type_id text unique,
  channex_rate_plan_id text unique,
  created_at timestamptz default now()
);

-- Outbox: the delta queue (certification's "queue or outbox" requirement)
create table channex_outbox (
  id bigint generated always as identity primary key,
  property_id uuid not null references properties(id) on delete cascade,
  kind text not null check (kind in ('availability','restrictions')),
  date_from date not null,
  date_to date not null,                        -- inclusive; processor expands + coalesces
  channex_room_type_id text,                    -- null = all room types (full-sync marker)
  status text not null default 'pending',       -- 'pending' | 'sent' | 'failed'
  attempts int not null default 0,
  next_attempt_at timestamptz default now(),
  created_at timestamptz default now()
);
create index channex_outbox_pending_idx on channex_outbox (property_id, status, next_attempt_at);

-- Inbound idempotency + audit
create table channex_booking_revisions (
  revision_id text primary key,                 -- Channex revision UUID
  channex_booking_id text not null,
  property_id uuid references properties(id) on delete cascade,
  kind text,                                    -- 'new' | 'modified' | 'cancelled'
  staydocs_booking_id uuid references bookings(id) on delete set null,
  outcome text not null,                        -- 'applied' | 'conflict' | 'error'
  raw jsonb,
  processed_at timestamptz default now()
);
```

RLS: owner SELECT on all four via property chain; INSERT/UPDATE service-role only (same pattern as `whatsapp_log`). `sync_conflicts` and `notifications` are reused as-is. `booking_source` enum, `bookings.channel_reservation_id`, exclusion constraint: **no changes**.

### 3.4 Supabase compatibility — no friction

Everything Channex needs is standard Postgres + HTTPS: the outbox is a table; the sweeper is pg_cron (built into Supabase) calling the Vercel route via `pg_net`; RLS is bypassed correctly by the service-role client already used for iCal sync and WhatsApp logs; Realtime keeps working (imported bookings appear on the Today screen like any insert). Region stays Mumbai. Nothing about Channex touches auth or client code.

### 3.5 Failure modes and answers

| Failure | Handling |
|---|---|
| Channex down / 5xx on push | Outbox rows stay pending; backoff; owner sees "sync delayed" only after repeated failure; nightly full sync self-heals |
| Webhook lost (their 24h retry exhausted) | `non_acked_booking` safety net + nightly reconciliation: pull unacked feed (`GET /booking_revisions/feed`) on the daily cron |
| OTA booking, no free room | `sync_conflicts` + availability 0 push + notification — calendar never corrupted (DB constraint is final word) |
| Two staff + OTA race on same room | Exclusion constraint rejects the loser exactly as today; OTA loser becomes a conflict row |
| Our own ARI echo | `ari` webhook `user_id` = our key → ignore |
| Duplicate webhook delivery | `channex_booking_revisions` PK makes replay a no-op |
| Rate limit 429 | Property queue pauses 60s, exponential backoff, batched retry |
| Unmapped room/rate booking | Conflict row + high-priority notification ("fix mapping now — overbooking risk") |

---

## 4. Coexistence model (decision revised 4 Jul: iCal is KEPT, not replaced)

StayDocs runs two sync engines permanently, as two product features:

| | Calendar link (iCal, existing) | Instant sync (Channex, new) |
|---|---|---|
| Latency | ~30 min import (with Vercel Pro cron) / 1–24h export (OTA-side, unfixable) | Seconds, both directions |
| COGS | ~₹0 | Per-property fee + share of $130/mo flat |
| OTA coverage | Airbnb ✓ · Booking.com weak (multi-room hotels mostly unsupported) · MMT effectively ✗ | Airbnb ✓ · Booking.com ✓ · Agoda ✓ · MMT (gated by direct MMT contract per property) |
| Tier | Free: 1 channel · Pro/Max: unlimited | Pro: 1 property · Max: 3 properties |

**The invariant that makes this safe: one sync method per OTA per property, enforced server-side in both connect paths.** Same property, same OTA, both engines = every booking ingested twice. Mixed setups across OTAs are fine and expected (Airbnb+Booking.com on instant sync, MMT on calendar link) — availability is always computed from the one shared `bookings` table, so whichever engine imports a booking, the other engine's pushes see it.

Two coexistence-specific mechanisms (built in 09 CX3–CX5):
1. **Switchover adoption:** when an OTA moves from calendar link to instant sync, previously imported bookings keep their iCal keys (`channelType:uid`) while Channex re-sends existing reservations under new keys (`channex:bookingId`). The ingest adopts exact-match bookings (same property, source, dates) instead of duplicating them.
2. **Cross-engine ARI push:** an iCal-imported booking (e.g. MMT) on a Channex-connected property must trigger an instant-sync availability push, or Airbnb keeps selling a room MMT just took.

Sequencing: build against free staging behind `CHANNEX_ENABLED` → certification → production credentials → parallel run on 1–2 real properties for 1–2 weeks → open instant sync to paying tiers. iCal keeps working for everyone throughout — there is no cutover day and nothing gets deleted.

## 5. Open items (owner actions, not code)

- [ ] **This week, before any Channex code:** run `npm run build` and fix whatever the Next 15 upgrade broke — commit a clean baseline (SESSION-HANDOFF §8.1)
- [ ] **Permanent iCal cron fix (calendar link is now a kept feature):** upgrade Vercel to Pro and set `/api/ical/sync-all` to `*/30 * * * *` — cuts import lag from ~24h to ~30 min for ~$20/mo and makes "updates every 30 minutes" honest product copy
- [ ] Create free Channex staging account; generate API key → `.env.local` `CHANNEX_API_KEY`
- [ ] Email partnerships@channex.io: per-property fee at 10/50/200 properties, whether a small PMS can start below WhiteLabel, INR billing, MMT/Goibibo onboarding specifics — **before** production commit and before finalizing Max pricing
- [ ] Confirm rate-plan currency/format for INR when building CX2 (read docs.channex.io/api-v.1-documentation/ari at build time)
- [ ] Decide the ₹299 vs ₹399 Pro price contradiction (see 08-PLANS-V2 §0) — the code says ₹399, the 3 Jul research says the pricing work landed on ₹299
- [ ] Book certification only after CX5 gates pass
