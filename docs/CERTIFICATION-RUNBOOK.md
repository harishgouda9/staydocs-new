# Channex certification runbook (CX5)

How each of the 14 Channex PMS certification tests
(docs.channex.io → PMS Certification Tests) is triggered from the **real
StayDocs UI**, and which code path produces the API call. The reviewer
watches a screenshare: perform the UI action, capture the returned task id
from the staging logs, paste it into the certification form. Nothing below
uses a script, a test harness, or a timer — that is exactly what fails
certification.

**Setup before the run:** staging env (`CHANNEX_API_URL=https://staging.channex.io/api/v1`,
`CHANNEX_ENABLED=true`), one property connected (Settings → Channels → Instant
sync), at least 3 room groups ("room types") created so multi-rate tests have
material, pg_cron jobs installed (SQL at the bottom).

## Test-by-test map

| # | Certification test | StayDocs UI action | Code path (file:line) |
|---|---|---|---|
| 1 | Full data update (500 days, 2 calls, realistic variation) | Settings → Channels → Instant sync → **Resync** (also fires on first room-group creation and nightly via cron) | `lib/actions/channex.ts:538` `triggerFullSync` → `lib/channex/sync.ts:53` `fullSync` — values built from real `bookings` + `day_overrides`, so the pattern varies date by date |
| 2 | Single date update, single rate | Calendar → pick a room → pick one date → **Set price** | `lib/actions/overrides.ts:115` → `lib/channex/write-hooks.ts:52` → outbox row `kind:'restrictions'` → `lib/channex/outbox.ts:304` `buildRestrictionValues` → `POST /restrictions` (`lib/channex/client.ts:201`) |
| 3 | Single date update, multiple rates — **one batched call** | Set prices on dates in several room groups quickly (each save enqueues; the drain coalesces) | `lib/channex/outbox.ts:83` `coalesceOutbox` — N pending rows per property collapse to ONE `/restrictions` call (unit-tested in `__tests__/channex-outbox.test.ts`) |
| 4 | Multiple date ranges, multiple rates — one call | Calendar → multi-drag a date range → Set price, repeat on another room group | same as 3 — span union + room-type union in `coalesceOutbox` |
| 5 | Min stay update | **Not supported by StayDocs's model** (one rate plan per room group, rate-only) — declared in test 14's questionnaire | n/a (`RestrictionValue` in `lib/channex/client.ts:115` carries the fields if ever needed) |
| 6 | Stop sell update | Calendar → select dates → **Block** — StayDocs pushes availability 0 for those nights (the inventory-level equivalent; no stop_sell flag in the owner model — declare in test 14) | `lib/actions/overrides.ts:115` → outbox `kind:'availability'` → `lib/channex/outbox.ts:245` `buildAvailabilityValues` (blocked nights subtract) |
| 7 | Multiple restrictions update | Same as 5 — rate + availability only; CTA/CTD/min-max stay declared unsupported | n/a |
| 8 | Half-year update | Calendar → multi-drag across months → Set price (up to 366 days per save) | `lib/actions/overrides.ts:115`; span = min..max date in `lib/channex/deltas.ts` `pushOverrideDeltas` |
| 9 | Single date availability update (booking drops inventory) | Today → **+ Add booking** (Quick Add) → save a 1-night booking in a synced room | `lib/actions/bookings.ts:153` (createBooking, after the conflict-checked insert commits) → `lib/channex/write-hooks.ts:42` → `enqueueAri` (`lib/channex/outbox.ts:128`) → `after()` kick `processOutbox` (`lib/channex/outbox.ts:157`) → `POST /availability` (`lib/channex/client.ts:198`) |
| 10 | Multiple date availability update | Add/edit/cancel bookings across ranges; an **edit pushes BOTH the old and new spans** (`lib/actions/bookings.ts:224`), a cancel frees its span (`lib/actions/bookings.ts:290`) | same pipeline as 9; batching per test 3 |
| 11 | Booking receiving (create/modify/cancel + ack) | Make a test booking in the Channex staging Booking CRS app → appears in StayDocs in seconds (CX4 gate — screenshots taken 2026-07-18) | `app/api/channex/webhook/route.ts:37` → `lib/channex/ingest-run.ts:44` `ingestBookingRevision` — pulls `GET /booking_revisions/:id` (never trusts the payload), acks every revision (`lib/channex/client.ts:219`) |
| 12 | Rate limits | Nothing to demo live — by construction ≤ 2 calls per property per drain cycle (1 availability + 1 restrictions), 429 pauses the property's queue with exponential backoff 60s→15m | `lib/channex/outbox.ts:83` (coalesce), `lib/channex/outbox.ts:35` (backoff schedule), `lib/channex/client.ts:26` (`retryable`) |
| 13 | Update logic (deltas on change, full sync ≤ 1/24h off-peak) | Standing behavior: every push originates from a real save path (rows above); the ONLY timed full sync is the nightly pg_cron at 03:30 IST | write hooks: `lib/actions/bookings.ts:153,224,290`, `lib/actions/overrides.ts:115`, `lib/actions/rooms.ts:107`, iCal cross-engine `lib/ical/sync.ts:134`; sweeper `app/api/channex/process-outbox/route.ts` |
| 14 | Extra notes (questionnaire) | Answers below | — |

**Test 14 questionnaire answers:** min stay through/arrival — not supported
(single rate plan, rate-only pushes); unsupported restrictions — min/max stay,
CTA, CTD, stop_sell flag (inventory closure is expressed as availability 0 via
date blocking); multi-room bookings — supported (one StayDocs booking per room
stay, grouped by Channex booking id); multi-rate — one rate plan per room type
by design; credit cards — not consumed (no PCI scope; guest payment stays on
the OTA side).

## Pre-flight checklist answers

1. **"Does your code emit a change event your integration observes?"** Yes —
   every availability-changing server action calls a `channexAfter*Write` hook
   immediately after its conflict-checked write commits
   (`lib/channex/write-hooks.ts`). No polling, no DB triggers, no timers.
2. **"Outbox/queue between PMS and the Channex client?"** Yes — the
   `channex_outbox` Postgres table (`supabase/migrations/0006_channex.sql:60`).
   Save paths insert deltas; `processOutbox` drains, coalesces and pushes.
3. **"429 handling?"** Backoff, never dropped — the property's rows are
   rescheduled 60s → 2m → 4m → 8m → 15m, then marked failed + owner notified
   (`lib/channex/outbox.ts:333` `scheduleRetry`). The nightly full sync
   self-heals anything that exhausted its retries.
4. **"Where is `POST /availability` called from?"**
   `lib/channex/outbox.ts:229` (delta drain) and `lib/channex/sync.ts:78`
   (full sync), both through `lib/channex/client.ts:198`.
5. **"Delete your certification test code — does it still work?"** There is no
   certification test code. Every trigger above is a production UI action; the
   test files only exercise the same modules with fakes.

## Failure-recovery demo (the "kill the network" gate)

Stop the dev tunnel / disconnect mid-push: the outbox rows stay `pending`
(attempts+1, `next_attempt_at` backed off). The every-minute pg_cron sweeper
calls `/api/channex/process-outbox`, which drains them on the next due tick —
no user action, no data loss. Watch `channex_outbox` rows flip
`pending → sent`.

## pg_cron SQL (run manually in the Supabase SQL editor — do NOT auto-run)

Replace `APP_URL` and `CRON_SECRET`. Requires the `pg_cron` and `pg_net`
extensions (Dashboard → Database → Extensions).

```sql
-- 1. Sweeper: every minute, drain due channex_outbox rows (docs/07 §3.1 step 3).
select cron.schedule(
  'channex-outbox-sweeper',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'APP_URL/api/channex/process-outbox',
    headers := jsonb_build_object(
      'Authorization', 'Bearer CRON_SECRET',
      'Content-Type', 'application/json'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- 2. Nightly full sync, off-peak IST (22:00 UTC = 03:30 IST). The route walks
--    connected properties SEQUENTIALLY, so they are naturally staggered and
--    stay within Channex's 1-per-24h full-sync allowance (docs/07 §3.1 step 6).
select cron.schedule(
  'channex-nightly-full-sync',
  '0 22 * * *',
  $$
  select net.http_post(
    url     := 'APP_URL/api/channex/process-outbox?task=full-sync',
    headers := jsonb_build_object(
      'Authorization', 'Bearer CRON_SECRET',
      'Content-Type', 'application/json'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- 3. Nightly unacked-feed reconciliation (docs/07 §3.5 "webhook lost" net):
--    pulls GET /booking_revisions/feed and re-runs ingest — replays dedupe and
--    re-ack, so nothing double-imports. 22:20 UTC = 03:50 IST.
select cron.schedule(
  'channex-nightly-reconcile',
  '20 22 * * *',
  $$
  select net.http_post(
    url     := 'APP_URL/api/channex/process-outbox?task=reconcile',
    headers := jsonb_build_object(
      'Authorization', 'Bearer CRON_SECRET',
      'Content-Type', 'application/json'
    ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  );
  $$
);

-- Inspect / remove:
--   select jobid, jobname, schedule from cron.job;
--   select cron.unschedule('channex-outbox-sweeper');
```
