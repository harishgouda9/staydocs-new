# Channex Build — Session Handoff (through CX3 code-complete)

Paste this into a new chat to continue the Channex integration with full context. Updated 10 Jul 2026 after the CX3 build session. Supersedes the "through CX2" version; everything from that file is carried forward here. CX0–CX2 facts were verified against the live repo, the Windows toolchain, and live Channex staging docs. CX3 status below is precise about what IS and IS NOT yet verified.

---

## 1. Where we are

- **CX0 (preconditions):** build baseline confirmed — `npm run build` runs after the Next 15/React 19 upgrade. (Vercel Pro cron change, Channex account, partnerships email, Supabase pg_cron/pg_net check are owner ops, tracked in `docs/09` CX0 — do them in parallel; they don't block code.)
- **CX1 (migration 0006 + plan tiers):** committed. `supabase/migrations/0006_channex.sql` applied to Supabase; `lib/database.types.ts` updated.
- **CX2 (client, outbox, availability, placement):** committed, gate-green (owner confirmed the commit exists before CX3 started).
- **CX3 (connect flow + room types + full sync + coexistence guard):** **CODE COMPLETE this session — gates NOT finished.**
  - ✅ `npm test` green on Windows: **365 pass / 1 skip, 40 files** (baseline 359/39 + the 6 new `channex-fullsync` tests).
  - ⚠️ `npx tsc --noEmit` output was **never pasted** — type-check is UNCONFIRMED. Run it first thing.
  - ⚠️ `npm run lint` / `npm run audit:tokens` — not confirmed. (An editor-side lint fix was applied to `components/channels/InstantSyncSection.tsx` after the build, so lint was at least partially exercised; re-run both.)
  - ⚠️ Staging gate NOT run yet (connect test property from UI → room types visible in Channex dashboard → full sync lands → guard test both directions).
  - ⚠️ **NOT committed.**
- **NEXT:** finish the CX3 gates (§9), commit, then CX4 (webhook ingestion + revisions + ack + switchover adoption).

## 2. Working model (how this collaboration actually works)

- **Claude writes/edits files directly** in `C:\Users\Harish gouda\Desktop\StayDocs App`. All CX1–CX3 code landed this way, not as snippets.
- **The owner runs the terminal.** Claude cannot run `git`, `npm`, or `npx tsc` against this repo: `.git` rejects Claude's writes, and tests/build run on Windows Node. After every phase the owner runs `npx tsc --noEmit` then `npm test` and pastes the result — that is the gate.
- **Claude's sandbox cannot reliably read file contents back** (the Linux mount injects phantom NUL bytes on read — it once made `tsc` report false "invalid character" errors on a clean file). Writes are fine; sandbox read-back verification is not. The Windows `tsc`/`vitest` is the source of truth, always. (Claude's host-side Read tool worked fine this session; the hazard is bash/mount reads.)

## 3. Environment hazard (still live)

The repo lives on the **OneDrive-synced Desktop**, which corrupted files three times in the CX2 session: truncated committed blobs, recurring stale `.git\index.lock` (fix: `Remove-Item ".git\index.lock" -Force`), and a corrupt `.git\index` (fix: `Remove-Item ".git\index" -Force; git reset` — rebuilds from HEAD, working tree untouched). The owner was offered the move to `C:\dev\staydocs` before CX3 and **chose to stay on Desktop** — the risk stands. If a commit ever shows mass deletions or garbage filenames, do NOT commit; run the index rebuild above.

## 4. What CX1 delivered (migration 0006 + tiers)

`supabase/migrations/0006_channex.sql` (idempotent, house style) + `lib/database.types.ts`. Additive only.

- Tables: `channex_connections` (PK property_id; `channex_property_id` unique; `status` 'setup'|'active'|'error'|'disabled'; `active_channel_types booking_source[]`; `last_full_sync_at`; `sync_error`), `channex_room_types` (`room_ids uuid[]`, `occupancy`, `base_rate numeric`, `channex_room_type_id`/`channex_rate_plan_id` unique nullable), `channex_outbox` (bigint identity PK; kind availability|restrictions; status pending|sent|failed; attempts; next_attempt_at; index `channex_outbox_pending_idx`), `channex_booking_revisions` (revision_id PK; FK to bookings reference-only).
- `channels.sync_method text not null default 'ical' check in ('ical','channex')` — the DB-level coexistence marker.
- `plan_tier` enum ('free','pro','max'); `subscriptions.tier plan_tier NOT NULL DEFAULT 'pro'` (because the existing create-order route inserts rows without a tier — without the default, `current_user_tier()` would misread a live Pro subscriber as free; Max checkout must set `tier='max'` explicitly at insert). `current_user_tier()` SECURITY DEFINER, returns 'free' on no active row.
- `current_user_is_pro()` left byte-for-byte unchanged (already true for pro OR max). Redefining it via `current_user_tier()` would be a deliberate money-path change.
- RLS: owner SELECT via `owns_property()` on connections/room_types/booking_revisions; ALL writes service-role only (mirrors `whatsapp_log`); `channex_outbox` has no owner SELECT at all.

## 5. What CX2 delivered (`lib/channex/*` + tests)

- **`client.ts`** — server-only fetch wrapper. `user-api-key` header, base `CHANNEX_API_URL`, typed `ChannexError(status, code, details)` with `.retryable` (429/5xx/network) and `.isRateLimit`. NO retries (the outbox owns them). Methods: createProperty/createRoomType/createRatePlan/createWebhook, postAvailability/postRestrictions, getBookingRevision/getBookingRevisionsFeed/ackBookingRevision. INR rate sent as decimal string ("1500.00"). **CX3 added `getWebhooks()`** (GET /webhooks) for idempotent webhook registration.
- **`availability.ts`** (PURE) — `computeTypeAvailability(roomIds, bookings, blocks, dateFrom, dateTo)` → `{date: freeRoomCount}`. Half-open `[check_in, check_out)`, identical to `lib/availability.ts`. iCal-origin bookings count like any other — both engines read the one `bookings` table. `eachNight()` is UTC-based.
- **`placement.ts`** (PURE) — extracted from `lib/ical/import.ts` (`buildOccupancy`, `overlapIn`, `findFreeRoom`, `replaceInterval`, `placeStay`); `import.ts` re-imports, byte-identical behavior, full iCal suite passed. The ONLY permitted iCal touch, already done.
- **`outbox.ts`** — server-side Postgres queue (NOT `lib/offline/*`). `BACKOFF_SCHEDULE_SECONDS = [60,120,240,480,900]`, `nextAttemptDelaySeconds()` (null after 5 → failed), `coalesceOutbox(rows)` → ≤2 calls (min..max span, union of room types; a null room-type marker subsumes specifics), `enqueueAri()`, `processOutbox(propertyId?)`. A 200 with `meta.warnings` is a non-retryable failure — never marked "sent". **CX3 made 4 internals exported** (`loadConnection`, `buildAvailabilityValues`, `buildRestrictionValues`, `assertNoBlockingWarnings`) and added `status` to `ConnectionRef`/`loadConnection`'s select — export-keyword + one select-field change only.
- Tests: channex-availability (10), channex-placement (5), channex-outbox (6). `enqueueAri`/`processOutbox` get wired into write paths in **CX5**.

## 6. What CX3 delivered (THIS SESSION — code complete, gates pending)

### New files
- **`lib/tiers.ts`** — `TIER_LIMITS` (docs/08 §3 FINAL: free 1 prop/0 instant/5 rooms/1 ical/30 bookings/10 ocr · pro 2/1/25/50 total/∞ · max 5/3/25/100 total/∞), `currentUserTier(supabase)` (RPC, any error ⇒ 'free', fail-closed), pure `instantSyncCapReached(count, tier)`. CX6 routes the other enforcement points through this object; `lib/pro.ts` untouched.
- **`lib/channex/sync.ts`** — `FULL_SYNC_DAYS = 500`, pure `fullSyncSpan(today)` (inclusive span, exactly 500 nights), `fullSync(propertyId, client?)`: refuses missing/disabled connection → builds values via the CX2 outbox builders with a `[null]` room-type marker span → **exactly ONE postAvailability + ONE postRestrictions** (real per-date values from bookings/day_overrides; restrictions = one value per rate plan, rate = `base_rate` as decimal string) → asserts no `meta.warnings` → stamps `last_full_sync_at`, status 'active', clears sync_error. Throws `ChannexError` (`no_room_types` when nothing to push).
- **`lib/actions/channex.ts`** ("use server"; results serializable `{ok:true} | {ok:false, code, friendly, channelId?}`, codes: disabled/auth/quota/ical_active/not_connected/validation/error; never throws across the boundary):
  - `getInstantSyncState()` — one round trip for the UI: `enabled` (CHANNEX_ENABLED read server-side), tier, limit, used, per-property connection + room types. RLS-scoped user client.
  - `connectProperty(propertyId)` — flag check → auth → ownership → **idempotent/retry-safe**: existing live connection ⇒ just re-ensure webhook; previously disabled ⇒ quota re-check then status→'setup' (Channex property is reused, not recreated) → tier cap (`instantSyncCapReached`, server-side; free=0 always refused) → `channex.createProperty` (title, currency INR, timezone Asia/Kolkata, country IN, property_type hotel, settings `{state_length: 500, min_stay_type: 'both', allow_availability_autoupdate_on_modification: false, allow_availability_autoupdate_on_cancellation: false}`) → service-role insert `channex_connections` (status 'setup') → `ensureGlobalWebhook()`.
  - `ensureGlobalWebhook()` (private) — check-then-create keyed on `is_global && callback_url`: `callback_url = ${NEXT_PUBLIC_APP_URL}/api/channex/webhook`, `event_mask "booking;booking_unmapped_room;booking_unmapped_rate;non_acked_booking;sync_error;ari"`, `property_id: null, is_global: true, is_active: true, send_data: true, headers: {"X-Staydocs-Channex-Secret": CHANNEX_WEBHOOK_SECRET}`. Missing env → friendly failure; connection row already exists so tapping connect again retries only this step.
  - `createRoomTypeGroup({propertyId, name, roomIds, occupancy, baseRate})` — zod-validated; rooms must be owner's + one property; **a room may belong to only ONE group** (double-sell guard); Channex room type (`count_of_rooms = roomIds.length`, occ fields, room_kind 'room') + ONE "Standard Rate" plan (`options: [{occupancy, is_primary: true, rate: 0}]`, currency INR, sell_mode per_room, rate_mode manual — real price goes out via restrictions) → service-role insert → **best-effort `fullSync`** (swallowed on failure; Resync/nightly self-heals).
  - `activateOtaChannel(propertyId, otaType)` — **guard direction 1**: any channels row for (property, OTA) with `sync_method='ical'` (array query — there can be several feeds, one per room; `maybeSingle` would error) ⇒ refuse `{code:'ical_active', channelId: first, friendly: "This property already syncs <OTA> by calendar link. Switch it to instant sync?"}`. Otherwise append OTA to `active_channel_types` (service-role, Set-dedup, status→'active'). Idempotent if already active.
  - `switchOtaToChannex(channelId)` — authorizes via RLS; **retires ALL iCal channels for that (property, OTA)** — `update channels set auto_sync_enabled=false, sync_method='channex' where property_id=? and channel_type=? and sync_method='ical'` (retiring only the tapped one would leave sibling per-room feeds pulling) — then records the OTA active. **No booking rows modified. The switched channel row (`sync_method='channex'`) IS the durable adoption flag CX4 reads** (adoption = match by property + source + exact dates against iCal `channelType:uid` keys; Channex keys will be prefixed `channex:`). Channel update runs FIRST so a failure of the second write leaves the OTA merely paused, never doubled.
  - `disconnectProperty(propertyId)` — connection status→'disabled', `active_channel_types=[]` (row kept so the Channex-side mapping survives reconnect); switched channels revert to `sync_method='ical'` but auto_sync stays OFF (owner re-enables deliberately; nothing double-imports by itself).
  - `triggerFullSync(propertyId)` — the "Resync" button; maps `no_room_types` → "Create a room group first, then resync."
- **`lib/hooks/useInstantSync.ts`** — TanStack Query over `getInstantSyncState`; **demo mode returns `demoInstantSyncState()` fixture with ZERO network** (pro tier, 1/1 used, "Seaview Homestay", Booking.com on instant sync, one live "Deluxe room" group at ₹1,800).
- **`components/channels/InstantSyncSection.tsx`** — the new section: own skeleton/error/retry states; returns `null` when `!enabled && !demo` (screen looks exactly like today with the flag off); **free tier (limit 0) renders the upgrade card** (Lock, "Updates in seconds, not hours", → /paywall); per property: connect CTA card, or connected card with StatusChip (On / Setting up / Needs attention), `syncedAgo(lastFullSyncAt)`, per-OTA rows with MethodChip (**Instant sync / Calendar link / Not connected**) + Turn on/Switch buttons, room-group list (₹ via `formatINR`, "finishing setup" when not live), Add a room group, Resync everything, Turn off. `ical_active` refusal opens the switchover confirm. All copy owner-language; never Channex/ARI/API/iCal. (Note: an editor-side lint cleanup removed an unused local in this file after the build — current file on disk is canonical.)
- **`components/channels/InstantSyncFlows.tsx`** — `AddRoomGroupFlow` (Sheet: name, room multi-pick with rooms-in-another-group disabled, Sleeps select 1–6, numeric ₹ input) and `SwitchToInstantConfirm` (centered modal, sage Zap, server's friendly copy, "The calendar link stops pulling so bookings never arrive twice. Your existing bookings stay exactly where they are.").
- **`__tests__/channex-fullsync.test.ts`** — 6 tests: span = exactly 500 nights from today, year-boundary/leap correctness, FULL_SYNC_DAYS = 500, tier caps free 0 / pro 1 / max 3. All green.

### Edited files
- **`lib/actions/channels.ts`** — **guard direction 2** in `connectChannel`: refuse an iCal connect when `channex_connections` (not disabled) has that OTA in `active_channel_types` ("This property already syncs <OTA> instantly. Turn off instant sync for it first to use a calendar link."). PLUS three defensive guards beyond the CX3 letter (flagged to owner, accepted at test time): `syncChannelNow` refuses `sync_method='channex'` channels; `syncMyChannels` filters them out (returns pullable count); `setChannelAutoSync` refuses re-enabling them. Rationale: after switchover the iCal row still exists — one "Sync now" tap would double-ingest; the iCal cron only honors `auto_sync_enabled`, but manual paths didn't. Helper `friendlySwitched()` gives owner-language copy.
- **`components/channels/ChannelsScreen.tsx`** — two-section list: "**Calendar link** — Updates every 30 minutes." (existing import/export UI unchanged inside it) then "**Instant sync** — Updates in seconds, both directions." Switched channels (`sync_method='channex'`) are filtered OUT of the calendar-link list (they appear as Instant chips in the new section). **Demo mode now renders BOTH sections from fixtures with zero network** (DEMO_ROOMS mirror the demo store's Sea View/Garden; one Airbnb calendar link "synced 20m ago"; Booking.com on instant sync via the hook fixture); every demo action flashes "This is a demo — create an account…"; the signup CTA card moved to the bottom. Real-mode behavior otherwise untouched.
- **`lib/channex/client.ts`** — added `getWebhooks()` + `ChannexWebhook` type (additive).
- **`lib/channex/outbox.ts`** — export keywords on 4 internals; `ConnectionRef` gained `status` (fullSync refuses disabled connections; `pushPlan` behavior unchanged).

### CX3 design decisions a future session must not silently undo
1. One sync method per OTA per property — enforced server-side in BOTH connect paths + the three manual-path guards.
2. Switchover retires **all** iCal feeds of that (property, OTA) and touches **no** booking rows; the switched row is the CX4 adoption flag (no schema addition needed).
3. Free tier is refused server-side (limit 0) even though the UI never shows it a connect button.
4. `fullSync` = exactly 2 HTTP calls, values built by the same code the outbox uses — the certification-reviewed data pattern is real per-date availability, uniform per-plan base rate.
5. `connectProperty` is retry-safe at every step (existing row ⇒ webhook-only; disabled row ⇒ reactivate, never a second Channex property).

## 7. Channex API — verified shapes (CX3 added the property-create fields)

Docs are `.md` URLs under `https://docs.channex.io/api-v.1-documentation/` (also `?ask=` and `sitemap.md`). Staging base: `https://staging.channex.io/api/v1`. Auth header `user-api-key`.

- **Property** `POST /properties` — `{property:{title*, currency*, email, phone, zip_code, country, state, city, address, longitude, latitude, timezone, facilities, property_type, group_id, settings:{state_length(100–730), min_stay_type, allow_availability_autoupdate_on_*, cut_off_time, cut_off_days, max_day_advance, min_price, max_price}, content, logo_url, website}}` → 201 `{data:{id,...}}`. Only title+currency required at creation; email/phone/address become required when connecting the first OTA channel (Channex-side, concierge step). `GET /properties`, `GET /properties/options`, `PUT/DELETE /properties/:id` (delete blocked with channels unless `?force=true`).
- **Room type** `POST /room_types` — `{room_type:{property_id, title, count_of_rooms, occ_adults, occ_children, occ_infants, default_occupancy, room_kind:"room"}}` → 201.
- **Rate plan** `POST /rate_plans` — `{rate_plan:{title, property_id, room_type_id, options:[{occupancy, is_primary:true, rate:0}], currency:"INR", sell_mode:"per_room", rate_mode:"manual"}}` → 201. Push real prices via restrictions after create.
- **Availability** `POST /availability` — `{values:[{property_id, room_type_id, date | date_from+date_to, availability:int}]}`. **Rates/restrictions** `POST /restrictions` — `{values:[{property_id, rate_plan_id, date|date_from+date_to, rate, min_stay_*, closed_to_*, stop_sell}]}`; rate = decimal string "200.00" or integer minor units. Both return `{data:[{id,type:"task"}], meta:{warnings:[]}}` — **a 200 can carry rejected values in `meta.warnings`; always inspect.**
- **Webhook** `POST /webhooks` — `{webhook:{callback_url, event_mask, property_id, is_global, is_active, send_data, headers, request_params}}`; global = `property_id:null, is_global:true`; `GET /webhooks` lists (`data[].attributes.{callback_url,is_global,...}`). No HMAC — custom secret header, constant-time compare (CX4).
- **Bookings inbound:** webhook is a trigger only (out-of-order delivery documented — never trust payload). `GET /booking_revisions/:id`, `GET /booking_revisions/feed?filter[property_id]=&order[inserted_at]=asc`, `POST /booking_revisions/:id/ack`. Events: booking, booking_new/modification/cancellation, booking_unmapped_room (mutes unmapped_rate), non_acked_booking (30 min), ari (carries user_id — ignore our own key), sync_error.
- **Rate limit:** 20 ARI calls/min/property (10 availability + 10 rates); one batched call carries all rooms.
- **Errors:** 401 unauthorized, 422 validation_error (+details), 404 resource_not_found, 400 bad_request, 429 http_too_many_requests.
- **Launch scope:** Airbnb + Booking.com first (Channex ships test accounts). MMT/Goibibo gated per property by a direct MMT contract — until then MMT stays on calendar link or manual (coexistence makes this a non-event).

## 8. Do-not-touch list + session rules (unchanged)

Do not touch: `lib/ical/*` (CX2 placement extraction already done), `app/api/ical/*`, iCal cron entries, `lib/availability.ts`, the `no_double_booking` exclusion constraint, the three-layer conflict guarantee. Channex code is ADDITIVE. (`lib/actions/channels.ts` is NOT on the list — CX3's guards there were in-spec.)

One phase = one fresh session. Gates after each phase: `npx tsc --noEmit` (no npm script), `npm run lint`, `npm test`, `npm run audit:tokens`. Test on the phone, skim the diff, commit. Never touch the Razorpay money path unattended. Stack: Next 15.5 / React 19 (`await cookies()`, `params` as Promise, `serverExternalPackages`). Reference docs: `docs/07-CHANNEX-MIDDLEWARE.md`, `docs/08-PLANS-V2.md`, `docs/09-CHANNEX-BUILD-PROMPTS.md`. UI rules: 23 color tokens only, Inter 400/500/600 (never 700/bold/italic), Lucide strokeWidth 1.75, sentence case, no emoji/exclamations, owner language (never channel/iCal/OCR/PWA/Channex/ARI/API).

## 9. CX3 — remaining gate checklist (do this before CX4)

1. `Remove-Item ".git\index.lock" -Force -ErrorAction SilentlyContinue` (OneDrive habit).
2. **`npx tsc --noEmit`** — paste output (silence = clean). This was never confirmed.
3. `npm run lint` and `npm run audit:tokens` — paste output.
4. Env (`.env.local`, server-only except APP_URL): `CHANNEX_API_KEY`, `CHANNEX_API_URL=https://staging.channex.io/api/v1`, `CHANNEX_WEBHOOK_SECRET`, `NEXT_PUBLIC_APP_URL` (webhook registration fails friendly without it), `CHANNEX_ENABLED=true` for the test run.
5. Staging gate: `npm run dev` → Settings → channels screen → Turn on instant sync → Add a room group → verify in the Channex staging dashboard: property, room type, "Standard Rate" plan, and full-sync task IDs in their logs (or press "Resync everything").
6. **Guard test (the phase's point):** with an active Booking.com calendar link on the same property — "Turn on" Booking.com instant sync must refuse and offer the switch; accept the switch; then adding a Booking.com calendar link must refuse; a calendar link on ANOTHER property must still sync normally. Also confirm: "Sync now" on the switched (now hidden) channel path is refused server-side, and demo mode renders both sections with zero network requests (DevTools network tab).
7. Commit:
   ```
   Remove-Item ".git\index.lock" -Force -ErrorAction SilentlyContinue
   git add lib/tiers.ts lib/channex/sync.ts lib/channex/client.ts lib/channex/outbox.ts lib/actions/channex.ts lib/actions/channels.ts lib/hooks/useInstantSync.ts components/channels/ __tests__/channex-fullsync.test.ts docs/CHANNEX-BUILD-HANDOFF.md
   git commit -m "feat(channex): connect flow, room type groups, 500-day full sync, coexistence guard both directions (CX3)"
   ```
   Skim the diff first — if it shows mass deletions or garbage filenames, STOP and rebuild the index (§3).
